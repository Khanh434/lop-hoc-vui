import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { RefreshCw, WifiOff } from 'lucide-react';
import { LiveSessionState, SessionPlayerSnapshot } from '@lan-quiz/shared';
import { apiFetch, SERVER_BASE } from '../lib/api';
import { MinigameFrame } from '../components/MiniappFrame';

interface JoinInfo {
  active: boolean;
  sessionTitle?: string;
  className?: string;
  roster?: Array<{ id: string; full_name: string; isOnline: boolean }>;
}

const TOKEN_STORAGE_KEY = 'lan_quiz_player_token';
const NAME_STORAGE_KEY = 'lan_quiz_player_name';
const ID_STORAGE_KEY = 'lan_quiz_student_id';

export const StudentPage: React.FC = () => {
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null);
  const [playerToken, setPlayerToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [studentId, setStudentId] = useState<string | null>(() =>
    localStorage.getItem(ID_STORAGE_KEY)
  );
  const [studentName, setStudentName] = useState<string | null>(() =>
    localStorage.getItem(NAME_STORAGE_KEY)
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [connected, setConnected] = useState(false);
  const [sessionState, setSessionState] = useState<LiveSessionState | null>(null);

  const socketRef = useRef<Socket | null>(null);

  const loadJoinInfo = async () => {
    try {
      const info = await apiFetch<JoinInfo>('/api/public/join-info');
      setJoinInfo(info);
    } catch {
      setJoinInfo({ active: false });
    }
  };

  useEffect(() => {
    loadJoinInfo();
  }, []);

  useEffect(() => {
    if (!playerToken) return;

    const socket = io(SERVER_BASE || window.location.origin, {
      auth: { role: 'player', playerToken },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setErrorMsg('');
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('player:token_invalid', () => {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(ID_STORAGE_KEY);
      localStorage.removeItem(NAME_STORAGE_KEY);
      setPlayerToken(null);
      setStudentId(null);
      setStudentName(null);
      loadJoinInfo();
    });

    socket.on('player:kicked_rebind', (data: { reason: string }) => {
      setErrorMsg(data.reason);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      setPlayerToken(null);
      loadJoinInfo();
    });

    socket.on('session:state', (state: LiveSessionState | null) => {
      setSessionState(state);
    });

    socket.on(
      'session:participants',
      (payload: { participants: SessionPlayerSnapshot[]; onlineCount: number }) => {
        setSessionState((prev) =>
          prev
            ? {
                ...prev,
                participants: payload.participants,
                onlineCount: payload.onlineCount,
              }
            : prev
        );
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [playerToken]);

  const handleClaim = async (id: string) => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ studentId: string; fullName: string; playerToken: string }>(
        '/api/public/claim-roster',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: id, existingToken: playerToken || undefined }),
        }
      );
      localStorage.setItem(TOKEN_STORAGE_KEY, res.playerToken);
      localStorage.setItem(ID_STORAGE_KEY, res.studentId);
      localStorage.setItem(NAME_STORAGE_KEY, res.fullName);
      setPlayerToken(res.playerToken);
      setStudentId(res.studentId);
      setStudentName(res.fullName);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chọn tên này');
    }
  };

  if (!playerToken) {
    return (
      <div
        style={{
          minHeight: '100vh',
          padding: 16,
          background:
            'radial-gradient(52% 46% at 18% 24%, rgba(220, 236, 255, 0.85), transparent 72%), radial-gradient(46% 44% at 84% 72%, rgba(255, 230, 224, 0.82), transparent 72%), #ffffff',
        }}
      >
        <div className="surface-card" style={{ maxWidth: 460, margin: '24px auto' }}>
          <h2 style={{ marginTop: 0 }}>Vào phòng thi</h2>
          {!joinInfo?.active ? (
            <div>
              <p style={{ color: 'var(--vd-mute)' }}>Hiện chưa có phòng thi nào đang mở.</p>
              <button className="lq-btn lq-btn-primary lq-btn-touch" style={{ width: '100%', borderRadius: 12 }} onClick={loadJoinInfo}>
                <RefreshCw size={18} />
                <span>Thử lại</span>
              </button>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 16, color: 'var(--vd-mute)' }}>
                Lớp <strong>{joinInfo.className}</strong> • {joinInfo.sessionTitle}
              </div>

              {errorMsg && (
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--status-incident-bg)', color: 'var(--status-incident)', marginBottom: 12, fontSize: 14 }}>
                  {errorMsg}
                </div>
              )}

              <div style={{ fontWeight: 600, marginBottom: 10 }}>Chọn tên của bạn:</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
                {joinInfo.roster?.map((r) => (
                  <button
                    key={r.id}
                    className="lq-btn lq-btn-secondary lq-btn-touch"
                    style={{ justifyContent: 'space-between', opacity: r.isOnline ? 0.55 : 1, borderRadius: 12 }}
                    onClick={() => handleClaim(r.id)}
                  >
                    <span>{r.full_name}</span>
                    {r.isOnline && <span className="lq-badge lq-badge-live">Đang tham gia</span>}
                  </button>
                ))}
                {joinInfo.roster?.length === 0 && (
                  <div style={{ fontSize: 14, color: 'var(--vd-mute)' }}>
                    Danh sách lớp đang trống.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const selfSnapshot = sessionState?.participants.find((p) => p.studentId === studentId);

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f5f8ff' }}>
      <header
        style={{
          background: '#fff',
          padding: '10px 16px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{studentName}</div>
          <div style={{ fontSize: 12, color: 'var(--vd-mute)' }}>
            Điểm: <strong>{selfSnapshot?.sessionPoints ?? 0}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {connected ? (
            <span className="lq-badge lq-badge-live">{sessionState?.classInfo.name || 'Đã kết nối'}</span>
          ) : (
            <span className="lq-badge lq-badge-pending" style={{ gap: 4 }}>
              <WifiOff size={12} />
              <span>Đang kết nối lại...</span>
            </span>
          )}
          <button
            className="lq-btn lq-btn-secondary"
            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12, borderRadius: 8 }}
            onClick={() => {
              localStorage.removeItem(TOKEN_STORAGE_KEY);
              localStorage.removeItem(ID_STORAGE_KEY);
              localStorage.removeItem(NAME_STORAGE_KEY);
              setPlayerToken(null);
              setStudentId(null);
              setStudentName(null);
              setSessionState(null);
              loadJoinInfo();
            }}
          >
            Đổi tên
          </button>
        </div>
      </header>

      <main style={{ flex: 1, padding: 12, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {!sessionState || sessionState.session.status === 'ENDED' ? (
          <div className="surface-card" style={{ margin: 'auto', textAlign: 'center', maxWidth: 400 }}>
            <h3 style={{ marginTop: 0 }}>Đã kết nối</h3>
            <p style={{ color: 'var(--vd-mute)', marginBottom: 0 }}>Đang chờ giáo viên mở phòng thi...</p>
          </div>
        ) : (
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <MinigameFrame
              manifest={sessionState.manifest}
              role="player"
              sessionId={sessionState.session.id}
              selfStudentId={studentId}
              selfFullName={studentName}
              participants={sessionState.participants}
              onlineCount={sessionState.onlineCount}
              socket={socketRef.current}
            />
          </div>
        )}
      </main>
    </div>
  );
};
