import React, { useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { ArrowLeft, Calendar, Check, ChevronRight, Copy, Download, History, Users } from 'lucide-react';
import { apiFetch, saveTextFileCrossPlatform } from '../lib/api';

interface HistorySession {
  id: string;
  title: string;
  class_name: string;
  class_is_deleted?: number;
  game_id: string;
  status: string;
  started_at: string;
  ended_at: string | null;
  player_count: number;
}

interface SessionReport {
  session: HistorySession;
  players: Array<{
    student_id: string;
    full_name: string;
    points_before: number;
    session_points: number;
    points_after: number;
  }>;
  overrides: Array<{
    id: string;
    full_name: string;
    delta_points: number;
    reason: string;
    created_at: string;
  }>;
  miniappLogs: Array<{
    id: string;
    title: string;
    payload_json: string;
    created_at: string;
  }>;
}

const IsolatedLogView: React.FC<{ title: string; payloadJson: string }> = ({
  title,
  payloadJson,
}) => {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(payloadJson);
  } catch {
    parsed = {};
  }

  if (typeof parsed.html === 'string' && parsed.html.trim()) {
    const doc = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui,sans-serif;font-size:13px;color:#14213d;}</style></head><body>${parsed.html}</body></html>`;
    return (
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, background: '#fff' }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>{title}</div>
        <iframe
          sandbox=""
          srcDoc={doc}
          title={title}
          style={{ width: '100%', minHeight: 54, border: 'none' }}
        />
      </div>
    );
  }

  const entries = Object.entries(parsed).filter(([, v]) => v !== undefined);
  return (
    <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc', fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{title}</div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', color: 'var(--vd-mute)' }}>
        {entries.map(([k, v]) => (
          <span key={k}>
            {k}: <strong>{String(v)}</strong>
          </span>
        ))}
      </div>
    </div>
  );
};

export const SessionHistory: React.FC<{ socket: Socket | null }> = ({ socket }) => {
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [report, setReport] = useState<SessionReport | null>(null);
  const [copiedTable, setCopiedTable] = useState(false);
  const [exportNotice, setExportNotice] = useState('');

  const loadHistory = () => {
    apiFetch<HistorySession[]>('/api/sessions/history').then(setSessions).catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (!socket) return;
    socket.on('data:history_changed', loadHistory);
    return () => {
      socket.off('data:history_changed', loadHistory);
    };
  }, [socket]);

  const loadReport = async (id: string) => {
    const data = await apiFetch<SessionReport>(`/api/sessions/${id}/report`);
    setReport(data);
  };

  const exportCsv = async () => {
    if (!report) return;
    const header = 'HoTen,DiemTruoc,DiemPhien,TongDiemSau\n';
    const rows = report.players
      .map((p) => `"${p.full_name}",${p.points_before},${p.session_points},${p.points_after}`)
      .join('\n');
    const filename = `${report.session.title || 'ket-qua'}.csv`;
    const saved = await saveTextFileCrossPlatform(filename, '\uFEFF' + header + rows, 'text/csv;charset=utf-8;');
    setExportNotice(`Đã lưu: ${saved}`);
    setTimeout(() => setExportNotice(''), 3500);
  };

  const copyScoreboard = async () => {
    if (!report) return;
    const header = 'Hạng\tHọ và tên\tĐiểm phiên\tTổng điểm';
    const rows = report.players.map(
      (p, idx) => `${idx + 1}\t${p.full_name}\t${p.session_points}\t${p.points_after}`
    );
    await navigator.clipboard.writeText([header, ...rows].join('\n'));
    setCopiedTable(true);
    setTimeout(() => setCopiedTable(false), 2200);
  };

  // Screen 2: Full-width Session Detail
  if (report) {
    return (
      <div className="page-shell">
        <div className="page-header">
          <button
            className="lq-btn lq-btn-secondary"
            style={{ borderRadius: 12 }}
            onClick={() => setReport(null)}
          >
            <ArrowLeft size={16} />
            <span>Quay lại danh sách</span>
          </button>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {exportNotice && (
              <span className="lq-badge lq-badge-live" style={{ padding: '4px 10px' }}>
                {exportNotice}
              </span>
            )}
            <button
              className="lq-btn lq-btn-secondary"
              style={{ borderRadius: 12 }}
              onClick={copyScoreboard}
            >
              {copiedTable ? <Check size={16} /> : <Copy size={16} />}
              <span>{copiedTable ? 'Đã sao chép!' : 'Sao chép bảng điểm'}</span>
            </button>
            <button
              className="lq-btn lq-btn-primary"
              style={{ borderRadius: 12 }}
              onClick={exportCsv}
            >
              <Download size={16} />
              <span>Xuất bảng điểm (.csv)</span>
            </button>
          </div>
        </div>

        <div className="surface-card" style={{ padding: 24 }}>
          <div style={{ marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #e2e8f0' }}>
            <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>{report.session.title}</h2>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'var(--vd-mute)', alignItems: 'center' }}>
              <span>
                Lớp <strong>{report.session.class_name}</strong>{' '}
                {report.session.class_is_deleted === 1 && (
                  <span className="lq-badge lq-badge-offline">Đã lưu trữ</span>
                )}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={14} />
                {new Date(report.session.started_at).toLocaleString('vi-VN')}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={14} />
                {report.players.length} học sinh
              </span>
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, marginBottom: 24 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ padding: 10 }}>Hạng</th>
                <th style={{ padding: 10 }}>Học sinh</th>
                <th style={{ padding: 10 }}>Điểm phiên</th>
                <th style={{ padding: 10 }}>Tổng điểm</th>
              </tr>
            </thead>
            <tbody>
              {report.players.map((p, idx) => (
                <tr key={p.student_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 10, fontWeight: 700 }}>#{idx + 1}</td>
                  <td style={{ padding: 10, fontWeight: 600 }}>{p.full_name}</td>
                  <td style={{ padding: 10, color: 'var(--vd-blue)', fontWeight: 700 }}>+{p.session_points}</td>
                  <td style={{ padding: 10, fontWeight: 600 }}>{p.points_after}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {report.miniappLogs.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Chi tiết trò chơi</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {report.miniappLogs.map((log) => (
                  <IsolatedLogView
                    key={log.id}
                    title={log.title}
                    payloadJson={log.payload_json}
                  />
                ))}
              </div>
            </div>
          )}

          {report.overrides.length > 0 && (
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Điều chỉnh thủ công</h3>
              <ul style={{ fontSize: 13, color: 'var(--vd-mute)', margin: 0, paddingLeft: 20 }}>
                {report.overrides.map((ov) => (
                  <li key={ov.id} style={{ marginBottom: 4 }}>
                    <strong>{ov.full_name}</strong>: {ov.delta_points > 0 ? `+${ov.delta_points}` : ov.delta_points} điểm — {ov.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Screen 1: Full-width Session List
  return (
    <div className="page-shell">
      <div className="page-header">
        <h2 className="page-title">Lịch sử</h2>
      </div>

      {sessions.length === 0 ? (
        <div className="surface-card empty-state">
          <History size={40} opacity={0.45} />
          <h3 style={{ margin: 0, color: 'var(--vd-ink)' }}>Chưa có lịch sử phiên chơi</h3>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => loadReport(s.id)}
              className="surface-card"
              style={{
                padding: '16px 20px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                transition: 'transform 0.14s ease, border-color 0.14s ease',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--vd-ink)' }}>
                  {s.title}
                </div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, color: 'var(--vd-mute)', alignItems: 'center' }}>
                  <span>
                    Lớp <strong>{s.class_name}</strong>{' '}
                    {s.class_is_deleted === 1 && (
                      <span className="lq-badge lq-badge-offline">Đã lưu trữ</span>
                    )}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Users size={14} />
                    {s.player_count} học sinh
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={14} />
                    {new Date(s.started_at).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>

              <ChevronRight size={20} color="var(--vd-mute)" style={{ flexShrink: 0 }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
