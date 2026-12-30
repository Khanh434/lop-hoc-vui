import crypto from 'crypto';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';
import express, { Request, Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import { Server as SocketIOServer } from 'socket.io';
import {
  closeAllMiniappDatabases,
  createDatabase,
  DbHandle,
  getMiniappDatabase,
} from './db';
import { parseDocxQuestions } from './docxParser';
import { generateQrDataUrl, getPrimaryLanIp, listLanInterfaces } from './network';
import { MiniappManager } from './miniappManager';
import { SessionManager } from './sessionManager';

export interface AppServerOptions {
  port?: number;
  dbPath?: string;
  webDistPath?: string;
  minigamesPath?: string;
  isInMemoryDb?: boolean;
}

export interface RunningServer {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  db: DbHandle;
  miniappManager: MiniappManager;
  sessionManager: SessionManager;
  port: number;
  close: () => Promise<void>;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const uploadUnlimited = multer({
  storage: multer.memoryStorage(),
});

function isLocalhostRequest(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || '';
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1'
  );
}

function isSocketLocalhost(handshakeAddress: string): boolean {
  return (
    handshakeAddress === '127.0.0.1' ||
    handshakeAddress === '::1' ||
    handshakeAddress === '::ffff:127.0.0.1'
  );
}

const PUBLIC_LAN_PREFIXES = [
  '/play',
  '/enroll/',
  '/api/public/',
  '/api/health',
  '/minigames/',
  '/shared.css',
  '/miniapp-sdk.js',
  '/sound-engine.js',
  '/assets/',
  '/logo.',
  '/socket.io/',
];

function isPublicLanPath(reqPath: string): boolean {
  return PUBLIC_LAN_PREFIXES.some((p) => reqPath.startsWith(p));
}

export async function createAppServer(
  options: AppServerOptions = {}
): Promise<RunningServer> {
  const isInMemory = options.isInMemoryDb ?? options.dbPath === ':memory:';
  const db = createDatabase(options.dbPath);
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
    pingInterval: 10000,
    pingTimeout: 15000,
  });

  const miniappManager = new MiniappManager(
    options.minigamesPath || process.env.LAN_QUIZ_MINIGAMES_DIR
  );
  const sessionManager = new SessionManager(db, io, miniappManager);

  // LAN Gate & Role Isolation middleware:
  // 1) When Server LAN is turned off, block external LAN devices completely.
  // 2) Even when Server LAN is on, block external LAN devices from admin APIs & teacher UI.
  app.use((req, res, next) => {
    const isLocal = isLocalhostRequest(req);
    if (!isLocal) {
      if (!sessionManager.isLanEnabled()) {
        res.status(503).send('Máy chủ LAN đang tạm tắt bởi giáo viên.');
        return;
      }
      if (!isPublicLanPath(req.path)) {
        if (req.path.startsWith('/api/')) {
          res.status(403).json({ error: 'Không có quyền truy cập API quản trị từ thiết bị ngoài.' });
          return;
        }
        res.redirect('/play');
        return;
      }
    }
    next();
  });

  // Socket.IO connection handling
  io.on('connection', (socket) => {
    try {
      const role = (socket.handshake.auth?.role as string) || 'player';
      const isLocal = isSocketLocalhost(socket.handshake.address || '');
      if ((role === 'teacher' || role === 'stage') && !isLocal) {
        socket.disconnect(true);
        return;
      }
      if (role === 'player' && !sessionManager.isLanEnabled()) {
        socket.emit('player:kicked_rebind', {
          reason: 'Server LAN hiện đang tắt.',
        });
        socket.disconnect(true);
        return;
      }
      if (role === 'teacher') {
        socket.join('role:teacher');
        socket.emit('system:lan_status', { enabled: sessionManager.isLanEnabled() });
        socket.emit('session:state', sessionManager.getLiveState());
      } else if (role === 'stage') {
        socket.join('role:stage');
        socket.emit('session:state', sessionManager.getLiveState());
      } else {
        socket.join('role:player');
        const token = socket.handshake.auth?.playerToken as string | undefined;
        if (token) {
          const reg = sessionManager.registerPlayerSocket(socket, token);
          if (!reg) {
            socket.emit('player:token_invalid');
          }
        }
        socket.emit('session:state', sessionManager.getLiveState());
      }

      socket.on('player:auth', (data: { playerToken: string }) => {
        try {
          if (!data?.playerToken) return;
          const reg = sessionManager.registerPlayerSocket(socket, data.playerToken);
          if (!reg) {
            socket.emit('player:token_invalid');
          } else {
            socket.emit('player:auth_ok', reg);
            socket.emit('session:state', sessionManager.getLiveState());
          }
        } catch (err) {
          console.error('player:auth error:', err);
        }
      });

      socket.on(
        'miniapp:net_send',
        (payload: {
          target: 'broadcast' | 'teacher' | 'stage' | 'player';
          targetStudentId?: string;
          event: string;
          data: unknown;
        }) => {
          try {
            sessionManager.relayNetMessage(role, socket, payload);
          } catch (err) {
            console.error('miniapp:net_send error:', err);
          }
        }
      );

      socket.on('disconnect', () => {
        try {
          sessionManager.handleDisconnect(socket);
        } catch (err) {
          console.error('disconnect error:', err);
        }
      });
    } catch (err) {
      console.error('socket connection error:', err);
    }
  });

  // ==========================================
  // REST API: Health, Network, Settings, Firewall
  // ==========================================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: Date.now(), lanEnabled: sessionManager.isLanEnabled() });
  });

  app.get('/api/system/lan-status', (_req, res) => {
    res.json({ enabled: sessionManager.isLanEnabled() });
  });

  app.post('/api/system/lan-toggle', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    sessionManager.setLanEnabled(enabled);
    res.json({ enabled: sessionManager.isLanEnabled() });
  });

  app.get('/api/docs/api-reference', (_req, res) => {
    const docsDir = process.env.LAN_QUIZ_DOCS_DIR;
    const docPath = docsDir
      ? path.join(docsDir, 'api-reference.md')
      : path.resolve(__dirname, '../../../docs/api-reference.md');
    if (!fs.existsSync(docPath)) {
      res.status(404).json({ error: 'Không tìm thấy tài liệu api-reference.md' });
      return;
    }
    res.setHeader('Content-Disposition', 'attachment; filename="api-reference.md"');
    res.type('text/markdown; charset=utf-8').sendFile(docPath);
  });

  app.get('/api/network/info', async (req: Request, res: Response) => {
    const addr = httpServer.address();
    const actualPort =
      typeof addr === 'object' && addr ? addr.port : options.port ?? 3001;
    const requestedIp = req.query.ip as string | undefined;
    const targetPath = (req.query.path as string) || '/play';
    const interfaces = listLanInterfaces();

    const savedIpRow = db
      .prepare("SELECT value FROM app_settings WHERE key = 'preferred_ip'")
      .get() as { value: string } | undefined;

    const selectedIp =
      requestedIp && interfaces.some((i) => i.address === requestedIp)
        ? requestedIp
        : savedIpRow && interfaces.some((i) => i.address === savedIpRow.value)
          ? savedIpRow.value
          : getPrimaryLanIp();

    const joinUrl = `http://${selectedIp}:${actualPort}${targetPath}`;
    const qrDataUrl = await generateQrDataUrl(joinUrl);

    res.json({
      interfaces,
      selectedIp,
      port: actualPort,
      joinUrl,
      qrDataUrl,
    });
  });

  app.get('/api/settings', (_req, res) => {
    const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const map: Record<string, string> = {};
    for (const r of rows) map[r.key] = r.value;
    res.json({
      teacher_name: map.teacher_name || '',
      preferred_ip: map.preferred_ip || '',
      server_port: Number(map.server_port || process.env.PORT || 3001),
      default_countdown_sec: Number(map.default_countdown_sec || 20),
      auto_off_delay_sec: Number(map.auto_off_delay_sec || 0),
      reduced_motion: map.reduced_motion === '1',
      prefer_stage_fullscreen: map.prefer_stage_fullscreen !== '0',
      auto_open_stage: map.auto_open_stage !== '0',
      transcreen_window_mode: map.transcreen_window_mode === '1',
      sound_enabled: map.sound_enabled !== '0',
    });
  });

  app.post('/api/settings', (req, res) => {
    const {
      teacher_name,
      preferred_ip,
      server_port,
      default_countdown_sec,
      auto_off_delay_sec,
      reduced_motion,
      prefer_stage_fullscreen,
      auto_open_stage,
      transcreen_window_mode,
      sound_enabled,
    } = req.body;
    const upsert = db.prepare(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    if (teacher_name !== undefined) upsert.run('teacher_name', String(teacher_name).trim());
    if (preferred_ip !== undefined) upsert.run('preferred_ip', String(preferred_ip));
    if (server_port !== undefined) upsert.run('server_port', String(server_port));
    if (default_countdown_sec !== undefined) {
      upsert.run('default_countdown_sec', String(default_countdown_sec));
    }
    if (auto_off_delay_sec !== undefined) {
      upsert.run('auto_off_delay_sec', String(auto_off_delay_sec));
      sessionManager.setAutoOffDelaySec(Number(auto_off_delay_sec));
    }
    if (reduced_motion !== undefined) {
      upsert.run('reduced_motion', reduced_motion ? '1' : '0');
    }
    if (prefer_stage_fullscreen !== undefined) {
      upsert.run('prefer_stage_fullscreen', prefer_stage_fullscreen ? '1' : '0');
    }
    if (auto_open_stage !== undefined) {
      upsert.run('auto_open_stage', auto_open_stage ? '1' : '0');
    }
    if (transcreen_window_mode !== undefined) {
      upsert.run('transcreen_window_mode', transcreen_window_mode ? '1' : '0');
    }
    if (sound_enabled !== undefined) {
      upsert.run('sound_enabled', sound_enabled ? '1' : '0');
    }
    res.json({ ok: true });
  });

  app.get('/api/system/firewall-check', (_req, res) => {
    const addr = httpServer.address();
    const actualPort =
      typeof addr === 'object' && addr ? addr.port : options.port ?? 3001;

    if (process.platform !== 'win32') {
      res.json({
        platform: process.platform,
        port: actualPort,
        status: 'UNKNOWN',
        blockedLikely: false,
        message: 'Chỉ hỗ trợ kiểm tra Windows Firewall trên hệ điều hành Windows.',
      });
      return;
    }

    const psScript = [
      `$prof = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.IPv4Connectivity -ne 'Disconnected' })`,
      `$isPublic = ($prof | Where-Object { $_.NetworkCategory -eq 'Public' }).Count -gt 0`,
      `$cat = if ($isPublic) { 'Public' } elseif ($prof.Count -gt 0) { [string]$prof[0].NetworkCategory } else { 'Unknown' }`,
      `$portFilter = Get-NetFirewallPortFilter -Protocol TCP -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq '${actualPort}' }`,
      `$portRules = @($portFilter | Get-NetFirewallRule -ErrorAction SilentlyContinue | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' })`,
      `$hasPortAllow = ($portRules | Where-Object { $_.Action -eq 'Allow' -and ($_.Profile -eq 'Any' -or ($_.Profile -match $cat)) }).Count -gt 0`,
      `$nodeRules = @(Get-NetFirewallApplicationFilter -Program '*node.exe' -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' })`,
      `$hasNodeBlock = ($nodeRules | Where-Object { $_.Action -eq 'Block' -and ($_.Profile -eq 'Any' -or ($_.Profile -match $cat)) }).Count -gt 0`,
      `$hasNodeAllow = ($nodeRules | Where-Object { $_.Action -eq 'Allow' -and ($_.Profile -eq 'Any' -or ($_.Profile -match $cat)) }).Count -gt 0`,
      `[PSCustomObject]@{ networkCategory=$cat; hasPortAllow=$hasPortAllow; hasNodeAllow=$hasNodeAllow; hasNodeBlock=$hasNodeBlock } | ConvertTo-Json -Compress`,
    ].join('; ');

    exec(
      `powershell -NoProfile -NonInteractive -Command "${psScript.replace(/"/g, '\\"')}"`,
      { timeout: 6000 },
      (err, stdout) => {
        const commandHint = `netsh advfirewall firewall add rule name="LANQuiz-${actualPort}" dir=in action=allow protocol=TCP localport=${actualPort} profile=any`;
        if (err || !stdout.trim()) {
          res.json({
            platform: 'win32',
            port: actualPort,
            status: 'WARN',
            blockedLikely: false,
            message: 'Không thể đọc tự động trạng thái Windows Firewall.',
            commandHint,
            details: {
              networkCategory: 'Unknown',
              hasPortAllow: false,
              hasNodeAllow: false,
              hasNodeBlock: false,
              nodePath: process.execPath,
            },
          });
          return;
        }

        try {
          const parsed = JSON.parse(stdout.trim()) as {
            networkCategory: string;
            hasPortAllow: boolean;
            hasNodeAllow: boolean;
            hasNodeBlock: boolean;
          };
          const hasAnyAllow = parsed.hasPortAllow || parsed.hasNodeAllow;
          const blockedLikely =
            parsed.hasNodeBlock ||
            (parsed.networkCategory === 'Public' && !hasAnyAllow);

          let message = `Tường lửa và mạng LAN đã sẵn sàng cho cổng ${actualPort}.`;
          if (parsed.hasNodeBlock) {
            message =
              'Phát hiện quy tắc tường lửa đang chặn node.exe. Điện thoại sẽ không vào được cho đến khi bấm Mở quyền LAN hoặc chuyển Wi-Fi sang Private.';
          } else if (parsed.networkCategory === 'Public' && !hasAnyAllow) {
            message = `Wi-Fi đang ở chế độ Public và chưa mở cổng ${actualPort}. Điện thoại có thể quay vòng không tải được trang.`;
          }

          res.json({
            platform: 'win32',
            port: actualPort,
            status: blockedLikely ? 'WARN' : 'OK',
            blockedLikely,
            message,
            commandHint,
            details: {
              ...parsed,
              nodePath: process.execPath,
            },
          });
        } catch {
          res.json({
            platform: 'win32',
            port: actualPort,
            status: 'WARN',
            blockedLikely: false,
            message: 'Không thể phân tích trạng thái Windows Firewall.',
            commandHint,
          });
        }
      }
    );
  });

  app.post('/api/system/firewall-allow', (_req, res) => {
    const addr = httpServer.address();
    const actualPort =
      typeof addr === 'object' && addr ? addr.port : options.port ?? 3001;

    if (process.platform !== 'win32') {
      res.status(400).json({ error: 'Chỉ hỗ trợ trên Windows.' });
      return;
    }

    const nodePath = process.execPath.replace(/'/g, "''");
    const inner = [
      `Get-NetFirewallApplicationFilter -Program '*node.exe' -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue | Where-Object { $_.Action -eq 'Block' } | Remove-NetFirewallRule -ErrorAction SilentlyContinue`,
      `netsh advfirewall firewall delete rule name='LANQuiz-${actualPort}' | Out-Null`,
      `netsh advfirewall firewall add rule name='LANQuiz-${actualPort}' dir=in action=allow protocol=TCP localport=${actualPort} profile=any | Out-Null`,
      `if (Test-Path '${nodePath}') { netsh advfirewall firewall delete rule name='LANQuiz-Node' | Out-Null; netsh advfirewall firewall add rule name='LANQuiz-Node' dir=in action=allow program='${nodePath}' profile=any | Out-Null }`,
    ].join('; ');
    const encoded = Buffer.from(inner, 'utf16le').toString('base64');

    exec(
      `powershell -NoProfile -NonInteractive -Command "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}'"`,
      { timeout: 30000 },
      (err) => {
        if (err) {
          res.status(500).json({
            error: 'Không thể tự động mở quyền (người dùng đã hủy UAC hoặc thiếu quyền Admin).',
          });
          return;
        }
        res.json({ ok: true });
      }
    );
  });

  // ==========================================
  // Classes & Students CRUD + Class-Only Enrollment
  // ==========================================

  app.get('/api/classes', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.is_active = 1) as student_count
         FROM classes c WHERE COALESCE(c.is_deleted, 0) = 0 ORDER BY c.created_at DESC`
      )
      .all();
    res.json(rows);
  });

  app.post('/api/classes', (req, res) => {
    const { name, school_year = '', allow_self_enroll = true, avatar_url = null } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Tên lớp không được để trống' });
      return;
    }
    const id = crypto.randomUUID();
    const join_code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO classes (id, name, school_year, join_code, allow_self_enroll, avatar_url, is_deleted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      String(name).trim(),
      String(school_year).trim(),
      join_code,
      allow_self_enroll ? 1 : 0,
      avatar_url ? String(avatar_url) : null,
      now,
      now
    );
    io.to('role:teacher').emit('data:classes_changed');
    res.status(201).json(db.prepare('SELECT * FROM classes WHERE id = ?').get(id));
  });

  app.patch('/api/classes/:id', (req, res) => {
    const { name, school_year, allow_self_enroll, avatar_url } = req.body;
    const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy lớp' });
      return;
    }
    db.prepare(
      `UPDATE classes
       SET name = COALESCE(?, name),
           school_year = COALESCE(?, school_year),
           allow_self_enroll = COALESCE(?, allow_self_enroll),
           avatar_url = COALESCE(?, avatar_url),
           updated_at = ?
       WHERE id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      school_year !== undefined ? String(school_year).trim() : null,
      allow_self_enroll !== undefined ? (allow_self_enroll ? 1 : 0) : null,
      avatar_url !== undefined ? String(avatar_url) : null,
      new Date().toISOString(),
      req.params.id
    );
    io.to('role:teacher').emit('data:classes_changed');
    res.json(db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id));
  });

  app.delete('/api/classes/:id', (req, res) => {
    // Soft-delete: hide from active class list while preserving all session history
    db.prepare('UPDATE classes SET is_deleted = 1, updated_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      req.params.id
    );
    io.to('role:teacher').emit('data:classes_changed');
    io.to('role:teacher').emit('data:history_changed');
    res.json({ ok: true });
  });

  app.get('/api/classes/:id/students', (req, res) => {
    const students = db
      .prepare(
        `SELECT id, class_id, full_name, student_code, player_token, total_points, is_active, created_at
         FROM students WHERE class_id = ? AND is_active = 1 ORDER BY full_name ASC`
      )
      .all(req.params.id) as Array<Record<string, unknown>>;

    const achievements = db
      .prepare(
        `SELECT a.* FROM achievements a
         JOIN students s ON s.id = a.student_id
         WHERE s.class_id = ?
         ORDER BY a.created_at DESC`
      )
      .all(req.params.id) as Array<{ student_id: string; badge: string; title: string }>;

    const achByStudent = new Map<string, Array<{ badge: string; title: string }>>();
    for (const a of achievements) {
      const list = achByStudent.get(a.student_id) || [];
      list.push({ badge: a.badge, title: a.title });
      achByStudent.set(a.student_id, list);
    }

    res.json(
      students.map((s) => ({
        ...s,
        achievements: achByStudent.get(String(s.id)) || [],
      }))
    );
  });

  app.post('/api/classes/:id/students', (req, res) => {
    const { full_name, student_code = null } = req.body;
    if (!full_name || !String(full_name).trim()) {
      res.status(400).json({ error: 'Tên học sinh không được để trống' });
      return;
    }
    const id = crypto.randomUUID();
    const player_token = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO students (id, class_id, full_name, student_code, player_token, total_points, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 1, ?)`
    ).run(id, req.params.id, String(full_name).trim(), student_code, player_token, now);
    io.to('role:teacher').emit('data:classes_changed', { classId: req.params.id });
    res
      .status(201)
      .json(
        db
          .prepare(
            'SELECT id, class_id, full_name, student_code, player_token, total_points, is_active, created_at FROM students WHERE id = ?'
          )
          .get(id)
      );
  });

  app.patch('/api/students/:id', (req, res) => {
    const { full_name, student_code } = req.body;
    db.prepare(
      `UPDATE students
       SET full_name = COALESCE(?, full_name),
           student_code = COALESCE(?, student_code)
       WHERE id = ?`
    ).run(
      full_name !== undefined ? String(full_name).trim() : null,
      student_code !== undefined ? student_code : null,
      req.params.id
    );
    io.to('role:teacher').emit('data:classes_changed');
    res.json(
      db
        .prepare(
          'SELECT id, class_id, full_name, student_code, player_token, total_points, is_active, created_at FROM students WHERE id = ?'
        )
        .get(req.params.id)
    );
  });

  app.delete('/api/students/:id', (req, res) => {
    db.prepare('UPDATE students SET is_active = 0 WHERE id = ?').run(req.params.id);
    sessionManager.kickStudent(req.params.id, 'Tên của bạn đã bị giáo viên xóa khỏi danh sách lớp.');
    io.to('role:teacher').emit('data:classes_changed');
    res.json({ ok: true });
  });

  // Class-setup ONLY QR enrollment (when teacher is creating/editing a class)
  app.get('/api/public/class-enroll-info/:classId', (req, res) => {
    const cls = db
      .prepare('SELECT id, name, school_year, allow_self_enroll FROM classes WHERE id = ?')
      .get(req.params.classId) as
      | { id: string; name: string; school_year: string; allow_self_enroll: number }
      | undefined;

    if (!cls) {
      res.status(404).json({ error: 'Không tìm thấy lớp học' });
      return;
    }

    res.json({
      classId: cls.id,
      className: cls.name,
      schoolYear: cls.school_year,
      allowSelfEnroll: cls.allow_self_enroll === 1,
    });
  });

  app.post('/api/public/enroll-class/:classId', (req, res) => {
    const cls = db
      .prepare('SELECT id, name, allow_self_enroll FROM classes WHERE id = ?')
      .get(req.params.classId) as
      | { id: string; name: string; allow_self_enroll: number }
      | undefined;

    if (!cls) {
      res.status(404).json({ error: 'Không tìm thấy lớp học' });
      return;
    }
    if (cls.allow_self_enroll !== 1) {
      res.status(403).json({
        error: 'Giáo viên đã khóa tự đăng ký tên mới cho lớp này.',
      });
      return;
    }

    const fullName = String(req.body?.full_name || '').trim();
    if (!fullName) {
      res.status(400).json({ error: 'Vui lòng nhập họ và tên' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT id FROM students WHERE class_id = ? AND LOWER(full_name) = LOWER(?) AND is_active = 1`
      )
      .get(cls.id, fullName);

    if (existing) {
      res.status(409).json({
        error: 'Tên này đã có trong danh sách lớp.',
      });
      return;
    }

    const id = crypto.randomUUID();
    const playerToken = crypto.randomUUID();
    db.prepare(
      `INSERT INTO students (id, class_id, full_name, player_token, total_points, is_active, created_at)
       VALUES (?, ?, ?, ?, 0, 1, ?)`
    ).run(id, cls.id, fullName, playerToken, new Date().toISOString());

    io.to('role:teacher').emit('data:classes_changed', { classId: cls.id });

    res.status(201).json({
      studentId: id,
      fullName,
      playerToken,
      className: cls.name,
    });
  });

  // Live Game Join (NO self-enrollment allowed during gameplay!)
  app.get('/api/public/join-info', (_req, res) => {
    const live = sessionManager.getLiveState();
    if (!live || live.session.status === 'ENDED') {
      res.json({ active: false });
      return;
    }
    const roster = db
      .prepare(
        `SELECT id, full_name FROM students WHERE class_id = ? AND is_active = 1 ORDER BY full_name ASC`
      )
      .all(live.classInfo.id) as Array<{ id: string; full_name: string }>;

    const onlineIds = new Set(
      live.participants
        .filter((p) => p.connectionStatus === 'ONLINE')
        .map((p) => p.studentId)
    );

    res.json({
      active: true,
      sessionTitle: live.session.title,
      className: live.classInfo.name,
      roster: roster.map((r) => ({
        id: r.id,
        full_name: r.full_name,
        isOnline: onlineIds.has(r.id),
      })),
    });
  });

  app.post('/api/public/claim-roster', (req, res) => {
    try {
      const live = sessionManager.getLiveState();
      if (!live || live.session.status === 'ENDED') {
        res.status(400).json({ error: 'Hiện chưa có phòng chơi nào đang mở' });
        return;
      }
      const { studentId, existingToken } = req.body as {
        studentId: string;
        existingToken?: string;
      };

      const student = db
        .prepare(
          `SELECT id, full_name, player_token FROM students
           WHERE id = ? AND class_id = ? AND is_active = 1`
        )
        .get(studentId, live.classInfo.id) as
        | { id: string; full_name: string; player_token: string }
        | undefined;

      if (!student) {
        res.status(404).json({ error: 'Không tìm thấy học sinh trong lớp' });
        return;
      }

      const participant = live.participants.find((p) => p.studentId === student.id);
      if (
        participant?.connectionStatus === 'ONLINE' &&
        existingToken !== student.player_token
      ) {
        res.status(409).json({
          error:
            'Tên này đang được sử dụng trên một thiết bị khác. Nếu bạn đổi máy, hãy nhờ giáo viên bấm Reset kết nối.',
        });
        return;
      }

      res.json({
        studentId: student.id,
        fullName: student.full_name,
        playerToken: student.player_token,
      });
    } catch (err) {
      console.error('claim-roster error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi máy chủ' });
    }
  });

  // ==========================================
  // Miniapp Registry, Import (.zip) & Platform APIs
  // ==========================================

  app.get('/api/miniapps', (_req, res) => {
    res.json(miniappManager.listMiniapps().map((m) => m.manifest));
  });

  app.post(
    '/api/miniapps/import',
    uploadUnlimited.single('file'),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Chưa tải lên file .zip miniapp' });
          return;
        }
        const manifest = await miniappManager.importFromZip(req.file.buffer);
        io.to('role:teacher').emit('data:miniapps_changed');
        res.status(201).json({ manifest });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Lỗi import miniapp',
        });
      }
    }
  );

  app.delete('/api/miniapps/:gameId', (req, res) => {
    miniappManager.deleteImportedMiniapp(req.params.gameId);
    io.to('role:teacher').emit('data:miniapps_changed');
    res.json({ ok: true });
  });

  // Miniapp Storage (KV) & Sandboxed SQL API
  app.get('/api/miniapp/:gameId/storage', (req, res) => {
    const key = String(req.query.key || '');
    if (!key) {
      res.status(400).json({ error: 'Thiếu key' });
      return;
    }
    const mdb = getMiniappDatabase(req.params.gameId, isInMemory);
    const row = mdb
      .prepare('SELECT value_json FROM kv_store WHERE key = ?')
      .get(key) as { value_json: string } | undefined;
    res.json({ value: row ? JSON.parse(row.value_json) : null });
  });

  app.post('/api/miniapp/:gameId/storage', (req, res) => {
    const { key, value } = req.body as { key: string; value: unknown };
    if (!key) {
      res.status(400).json({ error: 'Thiếu key' });
      return;
    }
    const mdb = getMiniappDatabase(req.params.gameId, isInMemory);
    mdb
      .prepare(
        `INSERT INTO kv_store (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value ?? null), new Date().toISOString());
    res.json({ ok: true });
  });

  app.post('/api/miniapp/:gameId/sql/exec', (req, res) => {
    try {
      const { sql, params = [] } = req.body as { sql: string; params?: unknown[] };
      const mdb = getMiniappDatabase(req.params.gameId, isInMemory);
      const safeParams = (Array.isArray(params) ? params : []) as Array<string | number | null>;
      const info = mdb.prepare(sql).run(...safeParams);
      res.json({
        changes: Number(info.changes),
        lastInsertRowid: Number(info.lastInsertRowid),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'SQL exec error' });
    }
  });

  app.post('/api/miniapp/:gameId/sql/query', (req, res) => {
    try {
      const { sql, params = [] } = req.body as { sql: string; params?: unknown[] };
      const mdb = getMiniappDatabase(req.params.gameId, isInMemory);
      const safeParams = (Array.isArray(params) ? params : []) as Array<string | number | null>;
      const rows = mdb.prepare(sql).all(...safeParams);
      res.json({ rows });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'SQL query error' });
    }
  });

  // Helper endpoint for miniapps that want to parse Word (.docx)
  app.post(
    '/api/miniapp/:gameId/docx-parse',
    upload.single('file'),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Chưa tải lên file .docx' });
          return;
        }
        const candidates = await parseDocxQuestions(req.file.buffer);
        res.json({ candidates });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error ? err.message : 'Không thể đọc file Word (.docx)',
        });
      }
    }
  );

  // Miniapp Host APIs (Points, Achievements, History Logs, Player Status)
  app.post('/api/live/miniapp/points', (req, res) => {
    try {
      const { studentId, deltaPoints, reason = 'Miniapp score' } = req.body;
      sessionManager.addPoints(studentId, Number(deltaPoints), String(reason), 'MINIAPP');
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi' });
    }
  });

  app.post('/api/live/miniapp/achievement', (req, res) => {
    try {
      const { studentId, gameId, title, badge = '🏆' } = req.body;
      sessionManager.grantAchievement(studentId, gameId, title, badge);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi' });
    }
  });

  app.post('/api/live/miniapp/log', (req, res) => {
    const { gameId, title, payload } = req.body;
    sessionManager.writeHistoryLog(gameId, title, payload);
    res.json({ ok: true });
  });

  app.post('/api/live/miniapp/status', (req, res) => {
    const { studentId, statusLabel } = req.body;
    sessionManager.setPlayerStatus(studentId, String(statusLabel ?? ''));
    res.json({ ok: true });
  });

  // ==========================================
  // Live Session & Teacher Incident Controls
  // ==========================================

  app.get('/api/live/state', (_req, res) => {
    res.json(sessionManager.getLiveState());
  });

  app.post('/api/sessions/start', (req, res) => {
    try {
      const { classId, gameId = 'quiz-4-options', title } = req.body;
      const state = sessionManager.createAndActivateSession({
        classId,
        gameId,
        title: title || 'Phiên chơi mới',
      });
      res.status(201).json(state);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể tạo phiên chơi',
      });
    }
  });

  app.post('/api/sessions/end', (_req, res) => {
    sessionManager.endSession();
    io.to('role:teacher').emit('data:history_changed');
    res.json({ ok: true });
  });

  app.post('/api/live/incident/adjust-points', (req, res) => {
    try {
      const { studentId, deltaPoints, reason = 'Điều chỉnh thủ công' } = req.body;
      sessionManager.addPoints(
        studentId,
        Number(deltaPoints),
        String(reason),
        'MANUAL_OVERRIDE'
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi' });
    }
  });

  app.post('/api/live/incident/rebind', (req, res) => {
    const { studentId } = req.body;
    sessionManager.rebindStudentConnection(studentId);
    res.json({ ok: true });
  });

  // ==========================================
  // Honors & Reports
  // ==========================================

  app.get('/api/honors', (req, res) => {
    const classId = req.query.classId as string | undefined;
    const gameId = req.query.gameId as string | undefined;
    const period = (req.query.period as string) || 'all';

    let sinceIso: string | null = null;
    if (period === 'week') {
      sinceIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (period === 'month') {
      sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    }

    const whereClauses: string[] = ['COALESCE(c.is_deleted, 0) = 0', 's.is_active = 1'];
    const params: Array<string | number | null> = [];

    if (classId && classId !== 'ALL') {
      whereClauses.push('gs.class_id = ?');
      params.push(classId);
    }
    if (gameId && gameId !== 'ALL') {
      whereClauses.push('gs.game_id = ?');
      params.push(gameId);
    }
    if (sinceIso) {
      whereClauses.push('gs.started_at >= ?');
      params.push(sinceIso);
    }

    const leaderboard = db
      .prepare(
        `SELECT s.id as studentId, s.full_name as fullName, c.name as className,
                COALESCE(SUM(sp.session_points), 0) as points,
                COUNT(DISTINCT sp.session_id) as sessionsCount,
                (SELECT COUNT(*) FROM achievements a WHERE a.student_id = s.id) as achievementCount
         FROM students s
         JOIN classes c ON c.id = s.class_id
         LEFT JOIN session_players sp ON sp.student_id = s.id
         LEFT JOIN game_sessions gs ON gs.id = sp.session_id
         WHERE ${whereClauses.join(' AND ')}
         GROUP BY s.id
         HAVING points > 0 OR sessionsCount > 0
         ORDER BY points DESC, achievementCount DESC, s.full_name ASC
         LIMIT 50`
      )
      .all(...params) as Array<{
      studentId: string;
      fullName: string;
      className: string;
      points: number;
      sessionsCount: number;
      achievementCount: number;
    }>;

    const milestones = db
      .prepare(
        `SELECT a.id, a.title, a.badge, a.created_at, a.game_id,
                s.full_name as studentName, c.name as className
         FROM achievements a
         JOIN students s ON s.id = a.student_id
         JOIN classes c ON c.id = s.class_id
         WHERE COALESCE(c.is_deleted, 0) = 0
         ORDER BY a.created_at DESC
         LIMIT 20`
      )
      .all();

    const highlights = {
      topScorer: leaderboard[0] || null,
      mostActive:
        [...leaderboard].sort((a, b) => b.sessionsCount - a.sessionsCount)[0] || null,
      mostBadges:
        [...leaderboard].sort((a, b) => b.achievementCount - a.achievementCount)[0] || null,
      totalParticipants: leaderboard.length,
    };

    res.json({
      leaderboard,
      highlights,
      milestones,
    });
  });

  // ==========================================
  // History & Reports
  // ==========================================

  app.get('/api/sessions/history', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT gs.*, c.name as class_name, COALESCE(c.is_deleted, 0) as class_is_deleted,
                (SELECT COUNT(*) FROM session_players sp WHERE sp.session_id = gs.id) as player_count
         FROM game_sessions gs
         JOIN classes c ON c.id = gs.class_id
         ORDER BY gs.started_at DESC
         LIMIT 50`
      )
      .all();
    res.json(rows);
  });

  app.get('/api/sessions/:id/report', (req, res) => {
    const session = db
      .prepare(
        `SELECT gs.*, c.name as class_name, COALESCE(c.is_deleted, 0) as class_is_deleted
         FROM game_sessions gs
         JOIN classes c ON c.id = gs.class_id WHERE gs.id = ?`
      )
      .get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Không tìm thấy phiên chơi' });
      return;
    }

    const players = db
      .prepare(
        `SELECT sp.*, s.full_name FROM session_players sp
         JOIN students s ON s.id = sp.student_id
         WHERE sp.session_id = ? ORDER BY sp.session_points DESC`
      )
      .all(req.params.id);

    const overrides = db
      .prepare(
        `SELECT st.*, s.full_name FROM score_transactions st
         JOIN students s ON s.id = st.student_id
         WHERE st.session_id = ? AND st.source = 'MANUAL_OVERRIDE'
         ORDER BY st.created_at DESC`
      )
      .all(req.params.id);

    const miniappLogs = db
      .prepare(
        `SELECT * FROM session_logs WHERE session_id = ? ORDER BY created_at DESC`
      )
      .all(req.params.id);

    res.json({ session, players, overrides, miniappLogs });
  });

  // ==========================================
  // Serve Miniapps, SDK & Shared CSS
  // ==========================================

  app.use('/minigames/:gameId', (req, res, next) => {
    const resolved = miniappManager.getMiniapp(req.params.gameId);
    if (!resolved) {
      res.status(404).send('Miniapp not found');
      return;
    }
    express.static(resolved.rootDir)(req, res, next);
  });

  const sharedDir = process.env.LAN_QUIZ_SHARED_DIR;
  const sharedCssPath = sharedDir
    ? path.join(sharedDir, 'shared.css')
    : path.resolve(__dirname, '../../../packages/shared/src/shared.css');
  if (fs.existsSync(sharedCssPath)) {
    app.get('/shared.css', (_req, res) => {
      res.sendFile(sharedCssPath);
    });
  }

  const sdkJsPath = sharedDir
    ? path.join(sharedDir, 'miniapp-sdk.js')
    : path.resolve(__dirname, '../../../packages/shared/src/miniapp-sdk.js');
  if (fs.existsSync(sdkJsPath)) {
    app.get('/miniapp-sdk.js', (_req, res) => {
      res.type('application/javascript').sendFile(sdkJsPath);
    });
  }

  const soundJsPath = sharedDir
    ? path.join(sharedDir, 'sound-engine.js')
    : path.resolve(__dirname, '../../../packages/shared/src/sound-engine.js');
  if (fs.existsSync(soundJsPath)) {
    app.get('/sound-engine.js', (_req, res) => {
      res.type('application/javascript').sendFile(soundJsPath);
    });
  }

  // Serve built frontend web app in production
  const webDistDir =
    options.webDistPath ||
    process.env.LAN_QUIZ_WEB_DIST ||
    path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/socket.io') ||
        req.path.startsWith('/minigames')
      ) {
        return next();
      }
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
  }

  const targetPort = options.port ?? Number(process.env.PORT || 3001);
  await new Promise<void>((resolve) => {
    httpServer.listen(targetPort, '0.0.0.0', () => resolve());
  });

  const addr = httpServer.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;

  const close = async () => {
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    db.close();
    closeAllMiniappDatabases();
  };

  return {
    app,
    httpServer,
    io,
    db,
    miniappManager,
    sessionManager,
    port: actualPort,
    close,
  };
}
