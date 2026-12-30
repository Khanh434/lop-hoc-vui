import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { LiveSessionState, SessionPlayerSnapshot } from '@lan-quiz/shared';
import { SERVER_BASE } from '../lib/api';
import { MinigameFrame } from '../components/MiniappFrame';

export const StagePage: React.FC = () => {
  const [sessionState, setSessionState] = useState<LiveSessionState | null>(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(SERVER_BASE || window.location.origin, {
      auth: { role: 'stage' },
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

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
  }, []);

  if (!connected) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--bg-stage)',
          color: 'var(--text-stage)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div style={{ fontSize: 28, fontWeight: 700 }}>Chưa kết nối tới LAN Server</div>
        <div style={{ opacity: 0.7 }}>Hãy bấm "Bật Server" ở bảng điều khiển Giáo viên.</div>
      </div>
    );
  }

  if (!sessionState || sessionState.session.status === 'ENDED') {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--bg-stage)',
          color: 'var(--text-stage)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 32,
          fontWeight: 700,
        }}
      >
        Đang chờ giáo viên mở phòng chơi...
      </div>
    );
  }

  const topPlayers = [...sessionState.participants]
    .sort((a, b) => b.sessionPoints - a.sessionPoints)
    .slice(0, 8);

  return (
    <div
      style={{
        height: '100vh',
        background: 'var(--bg-stage)',
        color: 'var(--text-stage)',
        display: 'flex',
        flexDirection: 'column',
        padding: 24,
        gap: 20,
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 16, opacity: 0.75 }}>Lớp {sessionState.classInfo.name}</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>{sessionState.session.title}</div>
        </div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>
          Online: {sessionState.onlineCount} / {sessionState.participants.length}
        </div>
      </div>

      {sessionState.manifest.hasStage ? (
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20, minHeight: 0 }}>
          <div style={{ background: 'var(--surface-stage)', borderRadius: 16, padding: 12, overflow: 'hidden' }}>
            <MinigameFrame
              manifest={sessionState.manifest}
              role="stage"
              sessionId={sessionState.session.id}
              participants={sessionState.participants}
              onlineCount={sessionState.onlineCount}
              socket={socketRef.current}
            />
          </div>

          <div style={{ background: 'var(--surface-stage)', borderRadius: 16, padding: 20, overflowY: 'auto' }}>
            <h2 style={{ marginTop: 0, fontSize: 22 }}>Bảng Xếp Hạng</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {topPlayers.slice(0, 5).map((p, idx) => (
                <div
                  key={p.studentId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: idx === 0 ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.06)',
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  <span>
                    #{idx + 1} {p.fullName}
                  </span>
                  <span style={{ color: 'var(--brand-accent)' }}>{p.sessionPoints}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, background: 'var(--surface-stage)', borderRadius: 16, padding: 24, overflowY: 'auto' }}>
          <h2 style={{ marginTop: 0, fontSize: 26 }}>Bảng Xếp Hạng Lớp Học</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {topPlayers.map((p, idx) => (
              <div
                key={p.studentId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 18px',
                  borderRadius: 12,
                  background: idx === 0 ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.06)',
                  fontSize: 20,
                  fontWeight: 700,
                }}
              >
                <span>
                  #{idx + 1} {p.fullName}
                </span>
                <span style={{ color: 'var(--brand-accent)' }}>{p.sessionPoints} đ</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
