import crypto from 'crypto';
import { Server as SocketIOServer, Socket } from 'socket.io';
import {
  ClassRecord,
  GameSessionRecord,
  LiveSessionState,
  MinigameManifest,
  SessionPlayerSnapshot,
} from '@lan-quiz/shared';
import { DbHandle, runTransaction } from './db';
import { MiniappManager } from './miniappManager';

export class SessionManager {
  private db: DbHandle;
  private io: SocketIOServer;
  private miniappManager: MiniappManager;

  private activeSession: GameSessionRecord | null = null;
  private activeClass: ClassRecord | null = null;
  private activeManifest: MinigameManifest | null = null;

  // studentId -> socketId
  private studentSockets = new Map<string, string>();
  // socketId -> studentId
  private socketStudents = new Map<string, string>();
  private lanEnabled = true;
  private idleTimer: NodeJS.Timeout | null = null;
  private autoOffDelaySec = 0;

  constructor(
    db: DbHandle,
    io: SocketIOServer,
    miniappManager: MiniappManager
  ) {
    this.db = db;
    this.io = io;
    this.miniappManager = miniappManager;
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = 'auto_off_delay_sec'")
      .get() as { value: string } | undefined;
    this.autoOffDelaySec = Number(row?.value || 0);
  }

  public setAutoOffDelaySec(sec: number): void {
    this.autoOffDelaySec = Math.max(0, Number(sec) || 0);
    this.scheduleIdleAutoOff();
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleAutoOff(): void {
    this.clearIdleTimer();
    const hasActiveSession = Boolean(this.activeSession && this.activeSession.status !== 'ENDED');
    if (!this.lanEnabled || this.autoOffDelaySec <= 0 || hasActiveSession) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      const stillIdle = !this.activeSession || this.activeSession.status === 'ENDED';
      if (this.lanEnabled && stillIdle) {
        this.setLanEnabled(false);
      }
    }, this.autoOffDelaySec * 1000);
  }

  public isLanEnabled(): boolean {
    return this.lanEnabled;
  }

  public setLanEnabled(enabled: boolean): void {
    this.lanEnabled = enabled;
    if (!enabled) {
      this.clearIdleTimer();
      for (const [studentId, socketId] of Array.from(this.studentSockets.entries())) {
        const sock = this.io.sockets.sockets.get(socketId);
        if (sock) {
          sock.emit('player:kicked_rebind', {
            reason: 'Giáo viên đã tạm tắt kết nối máy chủ LAN.',
          });
          sock.disconnect(true);
        }
        this.studentSockets.delete(studentId);
        this.socketStudents.delete(socketId);
      }
      this.broadcastParticipants();
    } else {
      this.scheduleIdleAutoOff();
    }
    this.io.to('role:teacher').emit('system:lan_status', { enabled });
  }

  public kickStudent(studentId: string, reason = 'Tên của bạn đã bị xóa khỏi lớp.'): void {
    const socketId = this.studentSockets.get(studentId);
    if (socketId) {
      const sock = this.io.sockets.sockets.get(socketId);
      if (sock) {
        sock.emit('player:kicked_rebind', { reason });
        sock.disconnect(true);
      }
      this.studentSockets.delete(studentId);
      this.socketStudents.delete(socketId);
      this.broadcastParticipants();
    }
  }

  public getLiveState(): LiveSessionState | null {
    if (!this.activeSession || !this.activeClass || !this.activeManifest) {
      return null;
    }

    const participants = this.getParticipantsSnapshot();
    const onlineCount = participants.filter(
      (p) => p.connectionStatus === 'ONLINE'
    ).length;

    return {
      session: this.activeSession,
      classInfo: this.activeClass,
      manifest: this.activeManifest,
      participants,
      onlineCount,
    };
  }

  public createAndActivateSession(params: {
    classId: string;
    gameId: string;
    title: string;
  }): LiveSessionState {
    if (this.activeSession && this.activeSession.status !== 'ENDED') {
      this.endSession();
    }

    const classRow = this.db
      .prepare('SELECT * FROM classes WHERE id = ?')
      .get(params.classId) as ClassRecord | undefined;
    if (!classRow) {
      throw new Error('Không tìm thấy lớp học');
    }

    const miniapp = this.miniappManager.getMiniapp(params.gameId);
    if (!miniapp) {
      throw new Error(`Không tìm thấy miniapp '${params.gameId}'`);
    }

    const sessionId = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO game_sessions (id, class_id, game_id, title, status, started_at)
         VALUES (?, ?, ?, ?, 'IN_PROGRESS', ?)`
      )
      .run(sessionId, params.classId, params.gameId, params.title, now);

    this.activeSession = this.db
      .prepare('SELECT * FROM game_sessions WHERE id = ?')
      .get(sessionId) as unknown as GameSessionRecord;
    this.activeClass = classRow;
    this.activeManifest = miniapp.manifest;
    this.studentSockets.clear();
    this.socketStudents.clear();
    this.clearIdleTimer();

    this.broadcastState();
    return this.getLiveState()!;
  }

  public getParticipantsSnapshot(): SessionPlayerSnapshot[] {
    if (!this.activeSession || !this.activeClass) return [];

    const rows = this.db
      .prepare(
        `SELECT s.id as student_id, s.full_name, s.total_points,
                sp.points_before, sp.session_points, sp.status_label, sp.last_seen_at
         FROM students s
         LEFT JOIN session_players sp
           ON sp.student_id = s.id AND sp.session_id = ?
         WHERE s.class_id = ? AND s.is_active = 1
         ORDER BY COALESCE(sp.session_points, 0) DESC, s.full_name ASC`
      )
      .all(this.activeSession.id, this.activeClass.id) as Array<{
      student_id: string;
      full_name: string;
      total_points: number;
      points_before: number | null;
      session_points: number | null;
      status_label: string | null;
      last_seen_at: string | null;
    }>;

    return rows.map((r) => {
      const isOnline = this.studentSockets.has(r.student_id);
      return {
        studentId: r.student_id,
        fullName: r.full_name,
        pointsBefore: r.points_before ?? r.total_points,
        sessionPoints: r.session_points ?? 0,
        totalPoints: r.total_points,
        connectionStatus: isOnline ? 'ONLINE' : 'OFFLINE',
        statusLabel: r.status_label ?? (isOnline ? 'Sẵn sàng' : 'Offline'),
        lastSeenAt: r.last_seen_at ?? '',
      };
    });
  }

  public registerPlayerSocket(
    socket: Socket,
    playerToken: string
  ): { studentId: string; fullName: string } | null {
    if (!this.activeSession || !this.activeClass) return null;

    const student = this.db
      .prepare(
        'SELECT id, full_name, total_points FROM students WHERE player_token = ? AND class_id = ? AND is_active = 1'
      )
      .get(playerToken, this.activeClass.id) as
      | { id: string; full_name: string; total_points: number }
      | undefined;

    if (!student) return null;

    const oldSocketId = this.studentSockets.get(student.id);
    if (oldSocketId && oldSocketId !== socket.id) {
      this.socketStudents.delete(oldSocketId);
    }

    this.studentSockets.set(student.id, socket.id);
    this.socketStudents.set(socket.id, student.id);

    const now = new Date().toISOString();
    const existingSp = this.db
      .prepare(
        'SELECT id FROM session_players WHERE session_id = ? AND student_id = ?'
      )
      .get(this.activeSession.id, student.id);

    if (!existingSp) {
      this.db
        .prepare(
          `INSERT INTO session_players
           (id, session_id, student_id, snapshot_name, points_before, session_points, points_after, status_label, joined_at, last_seen_at, connection_status)
           VALUES (?, ?, ?, ?, ?, 0, ?, 'Sẵn sàng', ?, ?, 'ONLINE')`
        )
        .run(
          crypto.randomUUID(),
          this.activeSession.id,
          student.id,
          student.full_name,
          student.total_points,
          student.total_points,
          now,
          now
        );
    } else {
      this.db
        .prepare(
          `UPDATE session_players SET last_seen_at = ?, connection_status = 'ONLINE'
           WHERE session_id = ? AND student_id = ?`
        )
        .run(now, this.activeSession.id, student.id);
    }

    this.broadcastParticipants();
    return { studentId: student.id, fullName: student.full_name };
  }

  public handleDisconnect(socket: Socket): void {
    const studentId = this.socketStudents.get(socket.id);
    if (!studentId) return;

    this.socketStudents.delete(socket.id);
    if (this.studentSockets.get(studentId) === socket.id) {
      this.studentSockets.delete(studentId);
    }

    if (this.activeSession) {
      this.db
        .prepare(
          `UPDATE session_players SET connection_status = 'OFFLINE', last_seen_at = ?
           WHERE session_id = ? AND student_id = ?`
        )
        .run(new Date().toISOString(), this.activeSession.id, studentId);
    }

    this.broadcastParticipants();
  }

  // ==========================================
  // Miniapp Platform Networking Relay
  // ==========================================

  public relayNetMessage(
    fromRole: string,
    socket: Socket,
    payload: {
      target: 'broadcast' | 'teacher' | 'stage' | 'player';
      targetStudentId?: string;
      event: string;
      data: unknown;
    }
  ): void {
    const fromStudentId =
      fromRole === 'player' ? this.socketStudents.get(socket.id) : undefined;

    const msg = {
      event: payload.event,
      data: payload.data,
      fromStudentId,
    };

    if (payload.target === 'broadcast') {
      this.io.emit('miniapp:net_event', msg);
    } else if (payload.target === 'teacher') {
      this.io.to('role:teacher').emit('miniapp:net_event', msg);
    } else if (payload.target === 'stage') {
      this.io.to('role:stage').emit('miniapp:net_event', msg);
    } else if (payload.target === 'player' && payload.targetStudentId) {
      const targetSocketId = this.studentSockets.get(payload.targetStudentId);
      if (targetSocketId) {
        this.io.to(targetSocketId).emit('miniapp:net_event', msg);
      }
    }
  }

  // ==========================================
  // Miniapp Scores, Achievements, History & Status APIs
  // ==========================================

  public addPoints(
    studentId: string,
    deltaPoints: number,
    reason: string,
    source: 'MINIAPP' | 'MANUAL_OVERRIDE' = 'MINIAPP'
  ): void {
    if (!this.activeSession) throw new Error('Chưa có phiên chơi nào đang mở');
    const sessionId = this.activeSession.id;
    const now = new Date().toISOString();

    runTransaction(this.db, () => {
      // Ensure session_players row exists even if student is currently offline
      const existingSp = this.db
        .prepare(
          'SELECT id FROM session_players WHERE session_id = ? AND student_id = ?'
        )
        .get(sessionId, studentId);

      if (!existingSp) {
        const st = this.db
          .prepare('SELECT full_name, total_points FROM students WHERE id = ?')
          .get(studentId) as { full_name: string; total_points: number } | undefined;
        if (!st) throw new Error('Không tìm thấy học sinh');

        this.db
          .prepare(
            `INSERT INTO session_players
             (id, session_id, student_id, snapshot_name, points_before, session_points, points_after, status_label, joined_at, last_seen_at, connection_status)
             VALUES (?, ?, ?, ?, ?, 0, ?, '', ?, ?, 'OFFLINE')`
          )
          .run(
            crypto.randomUUID(),
            sessionId,
            studentId,
            st.full_name,
            st.total_points,
            st.total_points,
            now,
            now
          );
      }

      this.db
        .prepare(
          `INSERT INTO score_transactions (id, session_id, student_id, source, delta_points, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          crypto.randomUUID(),
          sessionId,
          studentId,
          source,
          deltaPoints,
          reason,
          now
        );

      if (deltaPoints !== 0) {
        this.db
          .prepare(
            `UPDATE session_players
             SET session_points = session_points + ?, points_after = points_after + ?
             WHERE session_id = ? AND student_id = ?`
          )
          .run(deltaPoints, deltaPoints, sessionId, studentId);

        this.db
          .prepare(
            `UPDATE students SET total_points = total_points + ? WHERE id = ?`
          )
          .run(deltaPoints, studentId);
      }
    });

    this.broadcastParticipants();
  }

  public grantAchievement(
    studentId: string,
    gameId: string,
    title: string,
    badge = '🏆'
  ): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO achievements (id, student_id, session_id, game_id, title, badge, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        studentId,
        this.activeSession?.id ?? null,
        gameId,
        title,
        badge,
        now
      );
  }

  public writeHistoryLog(
    gameId: string,
    title: string,
    payload: unknown
  ): void {
    if (!this.activeSession) return;
    this.db
      .prepare(
        `INSERT INTO session_logs (id, session_id, game_id, title, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        this.activeSession.id,
        gameId,
        title,
        JSON.stringify(payload ?? {}),
        new Date().toISOString()
      );
  }

  public setPlayerStatus(studentId: string, statusLabel: string): void {
    if (!this.activeSession) return;
    this.db
      .prepare(
        `UPDATE session_players SET status_label = ?
         WHERE session_id = ? AND student_id = ?`
      )
      .run(statusLabel, this.activeSession.id, studentId);
    this.broadcastParticipants();
  }

  public rebindStudentConnection(studentId: string): string {
    const newToken = crypto.randomUUID();
    this.db
      .prepare('UPDATE students SET player_token = ? WHERE id = ?')
      .run(newToken, studentId);

    const socketId = this.studentSockets.get(studentId);
    if (socketId) {
      const sock = this.io.sockets.sockets.get(socketId);
      if (sock) {
        sock.emit('player:kicked_rebind', {
          reason: 'Giáo viên đã reset kết nối cho tài khoản này.',
        });
        sock.disconnect(true);
      }
      this.studentSockets.delete(studentId);
      this.socketStudents.delete(socketId);
    }

    this.broadcastParticipants();
    return newToken;
  }

  public endSession(): void {
    if (!this.activeSession) return;

    this.db
      .prepare(`UPDATE game_sessions SET status = 'ENDED', ended_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), this.activeSession.id);

    this.activeSession.status = 'ENDED';
    this.broadcastState();
    this.scheduleIdleAutoOff();
  }

  private broadcastState(): void {
    this.io.emit('session:state', this.getLiveState());
  }

  private broadcastParticipants(): void {
    const participants = this.getParticipantsSnapshot();
    const onlineCount = participants.filter(
      (p) => p.connectionStatus === 'ONLINE'
    ).length;
    this.io.emit('session:participants', {
      participants,
      onlineCount,
    });
  }
}
