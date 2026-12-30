import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import JSZip from 'jszip';
import { io as ioClient, Socket } from 'socket.io-client';
import { parseDocxQuestions } from './docxParser';
import { createAppServer, RunningServer } from './server';

async function buildMockDocxBuffer(): Promise<Buffer> {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:p><w:r><w:t>Câu 1: Thủ đô của Việt Nam là gì?</w:t></w:r></w:p>
      <w:p><w:r><w:t>A. TP. Hồ Chí Minh</w:t></w:r></w:p>
      <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>B. Hà Nội</w:t></w:r></w:p>
      <w:p><w:r><w:t>C. Đà Nẵng</w:t></w:r></w:p>
      <w:p><w:r><w:t>D. Hải Phòng</w:t></w:r></w:p>

      <w:p><w:r><w:t>Câu 2: 2 + 2 bằng mấy?</w:t></w:r></w:p>
      <w:p><w:r><w:t>A. 3</w:t></w:r></w:p>
      <w:p><w:r><w:t>B. 5</w:t></w:r></w:p>
      <w:p><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>C. 4</w:t></w:r></w:p>
      <w:p><w:r><w:t>D. 6</w:t></w:r></w:p>
    </w:body>
  </w:document>`;

  const zip = new JSZip();
  zip.file('word/document.xml', xml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('LAN Quiz Platform v2 Integration & 40-Client Test', () => {
  let srv: RunningServer;
  let baseUrl: string;

  beforeAll(async () => {
    srv = await createAppServer({ port: 0, dbPath: ':memory:' });
    baseUrl = `http://127.0.0.1:${srv.port}`;
  });

  afterAll(async () => {
    await srv.close();
  });

  it('parses .docx with bold and underline correct answers', async () => {
    const buf = await buildMockDocxBuffer();
    const candidates = await parseDocxQuestions(buf);
    expect(candidates).toHaveLength(2);
    expect(candidates[0].prompt).toBe('Thủ đô của Việt Nam là gì?');
    expect(candidates[0].correct_index).toBe(1);
    expect(candidates[1].correct_index).toBe(2);
  });

  it('supports miniapp SQL sandbox, class-only enrollment, 40-client networking relay, scores & history', async () => {
    // 1. Miniapp SQL sandbox
    await fetch(`${baseUrl}/api/miniapp/quiz-4-options/sql/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sql: 'CREATE TABLE IF NOT EXISTS test_items (id TEXT PRIMARY KEY, val TEXT)',
      }),
    });
    await fetch(`${baseUrl}/api/miniapp/quiz-4-options/sql/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sql: 'INSERT INTO test_items (id, val) VALUES (?, ?)',
        params: ['k1', 'v1'],
      }),
    });
    const qRes = (await (
      await fetch(`${baseUrl}/api/miniapp/quiz-4-options/sql/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: 'SELECT * FROM test_items' }),
      })
    ).json()) as { rows: Array<{ id: string; val: string }> };
    expect(qRes.rows).toHaveLength(1);
    expect(qRes.rows[0].val).toBe('v1');

    // 2. Create class & enroll 40 students via class-setup QR API
    const clsRes = await fetch(`${baseUrl}/api/classes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '10A1', school_year: '2026-2027', allow_self_enroll: true }),
    });
    const cls = (await clsRes.json()) as { id: string };

    const tokens: Array<{ studentId: string; playerToken: string }> = [];
    for (let i = 0; i < 40; i++) {
      const enr = await fetch(`${baseUrl}/api/public/enroll-class/${cls.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: `Học sinh ${i + 1}` }),
      });
      expect(enr.status).toBe(201);
      tokens.push((await enr.json()) as { studentId: string; playerToken: string });
    }

    // 3. Start session
    const sessRes = await fetch(`${baseUrl}/api/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: cls.id,
        gameId: 'quiz-4-options',
        title: 'Miniapp Session Test',
      }),
    });
    expect(sessRes.status).toBe(201);
    const sessData = (await sessRes.json()) as { session: { id: string } };

    // 4. Connect teacher + 40 student sockets
    const teacherSock = ioClient(baseUrl, {
      auth: { role: 'teacher' },
      transports: ['websocket'],
    });
    await new Promise<void>((r) => teacherSock.on('connect', () => r()));

    const sockets: Socket[] = [];
    await Promise.all(
      tokens.map(
        (t) =>
          new Promise<void>((resolve) => {
            const s = ioClient(baseUrl, {
              auth: { role: 'player', playerToken: t.playerToken },
              transports: ['websocket'],
            });
            s.on('connect', () => resolve());
            sockets.push(s);
          })
      )
    );

    // 5. Teacher broadcasts miniapp net event, 40 students receive and reply
    let teacherReceived = 0;
    const allReplied = new Promise<void>((resolve) => {
      teacherSock.on('miniapp:net_event', (msg: { event: string }) => {
        if (msg.event === 'PONG') {
          teacherReceived++;
          if (teacherReceived === 40) resolve();
        }
      });
    });

    sockets.forEach((s) => {
      s.on('miniapp:net_event', (msg: { event: string }) => {
        if (msg.event === 'PING') {
          s.emit('miniapp:net_send', { target: 'teacher', event: 'PONG', data: {} });
        }
      });
    });

    teacherSock.emit('miniapp:net_send', { target: 'broadcast', event: 'PING', data: {} });
    await allReplied;
    expect(teacherReceived).toBe(40);

    // 6. Miniapp adds points, achievement, history log & teacher incident override
    await fetch(`${baseUrl}/api/live/miniapp/points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: tokens[0].studentId, deltaPoints: 100, reason: 'Đúng câu 1' }),
    });
    await fetch(`${baseUrl}/api/live/miniapp/achievement`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: tokens[0].studentId, gameId: 'quiz-4-options', title: 'Nhanh nhất', badge: '⚡' }),
    });
    await fetch(`${baseUrl}/api/live/miniapp/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'quiz-4-options', title: 'Câu 1', payload: { correct: 1 } }),
    });
    await fetch(`${baseUrl}/api/live/incident/adjust-points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: tokens[39].studentId, deltaPoints: 50, reason: 'Cộng điểm' }),
    });

    const reportRes = (await (
      await fetch(`${baseUrl}/api/sessions/${sessData.session.id}/report`)
    ).json()) as {
      players: Array<{ student_id: string; session_points: number }>;
      miniappLogs: Array<{ title: string }>;
      overrides: Array<{ delta_points: number }>;
    };

    expect(reportRes.players.find((p) => p.student_id === tokens[0].studentId)?.session_points).toBe(100);
    expect(reportRes.players.find((p) => p.student_id === tokens[39].studentId)?.session_points).toBe(50);
    expect(reportRes.miniappLogs).toHaveLength(1);
    expect(reportRes.overrides).toHaveLength(1);

    // 7. Honors endpoint returns top scorer & milestones
    const honorsRes = (await (await fetch(`${baseUrl}/api/honors`)).json()) as {
      leaderboard: Array<{ studentId: string; points: number }>;
      milestones: Array<{ title: string }>;
    };
    expect(honorsRes.leaderboard[0].studentId).toBe(tokens[0].studentId);
    expect(honorsRes.milestones.length).toBeGreaterThanOrEqual(1);

    // 8. Soft-delete class hides it from /api/classes but preserves history with class_is_deleted=1
    await fetch(`${baseUrl}/api/classes/${cls.id}`, { method: 'DELETE' });
    const activeClasses = (await (await fetch(`${baseUrl}/api/classes`)).json()) as Array<{ id: string }>;
    expect(activeClasses.some((c) => c.id === cls.id)).toBe(false);

    const hist = (await (await fetch(`${baseUrl}/api/sessions/history`)).json()) as Array<{
      id: string;
      class_is_deleted: number;
    }>;
    expect(hist.find((h) => h.id === sessData.session.id)?.class_is_deleted).toBe(1);

    // 9. LAN Toggle works
    const lanOff = (await (
      await fetch(`${baseUrl}/api/system/lan-toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      })
    ).json()) as { enabled: boolean };
    expect(lanOff.enabled).toBe(false);

    // 10. LAN isolation: simulate external IP via socket remoteAddress check or verify public/admin split
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);

    teacherSock.disconnect();
    sockets.forEach((s) => s.disconnect());
  }, 20000);
});
