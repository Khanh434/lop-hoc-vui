import React, { useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import {
  HostToMiniappMessage,
  MiniappToHostMessage,
  MinigameManifest,
  SessionPlayerSnapshot,
  UserRole,
} from '@lan-quiz/shared';
import { apiFetch, SERVER_BASE } from '../lib/api';

interface MiniappFrameProps {
  manifest: MinigameManifest;
  role: UserRole;
  sessionId?: string | null;
  selfStudentId?: string | null;
  selfFullName?: string | null;
  participants?: SessionPlayerSnapshot[];
  onlineCount?: number;
  socket?: Socket | null;
  className?: string;
  style?: React.CSSProperties;
}

export const MinigameFrame: React.FC<MiniappFrameProps> = ({
  manifest,
  role,
  sessionId = null,
  selfStudentId = null,
  selfFullName = null,
  participants = [],
  onlineCount = 0,
  socket = null,
  className,
  style,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);

  const postToApp = (msg: HostToMiniappMessage) => {
    iframeRef.current?.contentWindow?.postMessage(msg, '*');
  };

  // Forward incoming Socket.IO miniapp:net_event to iframe
  useEffect(() => {
    if (!socket || !ready) return;
    const onNetEvent = (payload: {
      event: string;
      data: unknown;
      fromStudentId?: string;
    }) => {
      postToApp({
        type: 'MINIAPP_NET_EVENT',
        payload,
      });
    };
    socket.on('miniapp:net_event', onNetEvent);
    return () => {
      socket.off('miniapp:net_event', onNetEvent);
    };
  }, [socket, ready]);

  // Listen to messages from iframe
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const data = event.data as MiniappToHostMessage | undefined;
      if (!data || typeof data !== 'object' || !('type' in data)) return;

      if (data.type === 'MINIAPP_READY') {
        setReady(true);
      } else if (data.type === 'MINIAPP_NET_SEND') {
        socket?.emit('miniapp:net_send', data.payload);
      } else if (data.type === 'MINIAPP_API_CALL') {
        const { requestId, method, args } = data.payload;
        try {
          let result: unknown = null;
          if (method === 'storage.get') {
            result = await apiFetch(
              `/api/miniapp/${manifest.id}/storage?key=${encodeURIComponent(
                String(args.key || '')
              )}`
            );
          } else if (method === 'storage.set') {
            result = await apiFetch(`/api/miniapp/${manifest.id}/storage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: args.key, value: args.value }),
            });
          } else if (method === 'sql.exec') {
            result = await apiFetch(`/api/miniapp/${manifest.id}/sql/exec`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sql: args.sql, params: args.params }),
            });
          } else if (method === 'sql.query') {
            result = await apiFetch(`/api/miniapp/${manifest.id}/sql/query`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sql: args.sql, params: args.params }),
            });
          } else if (method === 'host.addPoints') {
            result = await apiFetch('/api/live/miniapp/points', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(args),
            });
          } else if (method === 'host.grantAchievement') {
            result = await apiFetch('/api/live/miniapp/achievement', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...args, gameId: manifest.id }),
            });
          } else if (method === 'host.writeHistoryLog') {
            result = await apiFetch('/api/live/miniapp/log', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...args, gameId: manifest.id }),
            });
          } else if (method === 'host.setPlayerStatus') {
            result = await apiFetch('/api/live/miniapp/status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(args),
            });
          }

          postToApp({
            type: 'MINIAPP_API_RESPONSE',
            payload: { requestId, ok: true, data: result },
          });
        } catch (err) {
          postToApp({
            type: 'MINIAPP_API_RESPONSE',
            payload: {
              requestId,
              ok: false,
              error: err instanceof Error ? err.message : 'API error',
            },
          });
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [manifest.id, socket]);

  // Send MINIAPP_INIT
  useEffect(() => {
    if (!ready) return;
    postToApp({
      type: 'MINIAPP_INIT',
      payload: {
        gameId: manifest.id,
        role,
        sessionId,
        selfStudentId,
        selfFullName,
        participants,
        serverBase: SERVER_BASE || window.location.origin,
      },
    });
  }, [ready, manifest.id, role, sessionId, selfStudentId, selfFullName]);

  // Send MINIAPP_PARTICIPANTS
  useEffect(() => {
    if (!ready) return;
    postToApp({
      type: 'MINIAPP_PARTICIPANTS',
      payload: { participants, onlineCount },
    });
  }, [ready, participants, onlineCount]);

  let entry = manifest.entrypoints.player;
  if (role === 'teacher') entry = manifest.entrypoints.teacher;
  else if (role === 'settings') entry = manifest.entrypoints.settings;
  else if (role === 'stage') entry = manifest.entrypoints.stage || manifest.entrypoints.teacher;

  const cleanEntry = entry.replace(/^\.?\//, '');
  const sep = cleanEntry.includes('?') ? '&' : '?';
  const src = `${SERVER_BASE}/minigames/${manifest.id}/${cleanEntry}${sep}role=${role}`;

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title={`${manifest.name} (${role})`}
      className={className}
      style={{
        width: '100%',
        height: '100%',
        border: 'none',
        borderRadius: '10px',
        background: 'transparent',
        ...style,
      }}
      sandbox="allow-scripts allow-same-origin allow-forms"
    />
  );
};
