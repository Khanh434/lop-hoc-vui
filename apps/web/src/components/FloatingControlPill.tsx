import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, ChevronLeft, Copy, Check, Power, QrCode, ShieldCheck } from 'lucide-react';

interface NetworkInfo {
  selectedIp: string;
  port: number;
  joinUrl: string;
}

interface FirewallWarning {
  blockedLikely?: boolean;
  message: string;
}

interface FloatingControlPillProps {
  lanEnabled: boolean;
  serverReady: boolean;
  isSessionActive: boolean;
  isScrolled: boolean;
  networkInfo: NetworkInfo | null;
  firewallWarning?: FirewallWarning | null;
  fixingFirewall?: boolean;
  onFixFirewall?: () => void;
  onRefreshNetwork: () => void;
  onToggleLan: () => void;
  onOpenQr: () => void;
}

export const FloatingControlPill: React.FC<FloatingControlPillProps> = ({
  lanEnabled,
  serverReady,
  isSessionActive,
  isScrolled,
  networkInfo,
  firewallWarning,
  fixingFirewall,
  onFixFirewall,
  onRefreshNetwork,
  onToggleLan,
  onOpenQr,
}) => {
  const [manualExpanded, setManualExpanded] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isScrolled) {
      setManualExpanded(false);
    } else {
      setShowPopover(false);
    }
  }, [isScrolled]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!showPopover) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowPopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPopover(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showPopover]);

  const isCollapsed = isScrolled && !manualExpanded && !showPopover;
  const isOnline = lanEnabled && serverReady;
  const hasFirewallWarn = isOnline && Boolean(firewallWarning?.blockedLikely);
  const dotClass = !isOnline ? 'off' : hasFirewallWarn ? 'warn' : 'on';

  return (
    <div ref={containerRef} className="floating-controls" style={{ right: isCollapsed ? 10 : 18 }}>
      <AnimatePresence mode="wait">
        {isCollapsed ? (
          <motion.button
            key="collapsed-circle"
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.75 }}
            transition={{ duration: 0.18 }}
            onClick={() => setManualExpanded(true)}
            title="Mở rộng điều khiển máy chủ & QR"
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.94)',
              backdropFilter: 'blur(10px)',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              position: 'relative',
              color: 'var(--vd-ink)',
            }}
          >
            <ChevronLeft size={18} />
            <span
              className={`status-dot ${dotClass}`}
              style={{
                position: 'absolute',
                top: 2,
                right: 2,
                width: 8,
                height: 8,
              }}
            />
          </motion.button>
        ) : (
          <motion.div
            key="expanded-pill"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.18 }}
            style={{ position: 'relative' }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 38,
                borderRadius: 999,
                background: 'rgba(255, 255, 255, 0.94)',
                backdropFilter: 'blur(10px)',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 16px rgba(15, 23, 42, 0.09)',
                overflow: 'hidden',
              }}
            >
              <button
                onClick={() => {
                  onRefreshNetwork();
                  setShowPopover((v) => !v);
                }}
                title={
                  !isOnline
                    ? 'Máy chủ đang tắt'
                    : hasFirewallWarn
                      ? firewallWarning?.message
                      : 'Máy chủ đang bật'
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  height: '100%',
                  padding: '0 12px 0 14px',
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--vd-ink)',
                }}
              >
                <span className={`status-dot ${dotClass}`} />
                <span>{isOnline ? 'Máy chủ bật' : 'Máy chủ tắt'}</span>
              </button>

              <div
                style={{
                  width: 1,
                  height: 20,
                  background: '#e2e8f0',
                  flexShrink: 0,
                }}
              />

              <button
                onClick={() => {
                  setShowPopover(false);
                  onRefreshNetwork();
                  onOpenQr();
                }}
                disabled={!lanEnabled}
                title={
                  !lanEnabled
                    ? 'Máy chủ LAN đang tắt'
                    : 'Mở mã QR tham gia'
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  padding: '0 13px 0 11px',
                  border: 'none',
                  background: 'transparent',
                  cursor: !lanEnabled ? 'not-allowed' : 'pointer',
                  opacity: !lanEnabled ? 0.4 : 1,
                  color: 'var(--vd-ink)',
                }}
              >
                <QrCode size={17} />
              </button>
            </div>

            {showPopover && (
              <div
                className="surface-card"
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 0,
                  width: 276,
                  padding: 16,
                  boxShadow: '0 14px 36px rgba(15, 23, 42, 0.16)',
                  zIndex: 50,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Trạng thái máy chủ LAN</div>
                <div style={{ fontSize: 13, color: 'var(--vd-mute)', marginBottom: hasFirewallWarn ? 10 : 12 }}>
                  {networkInfo ? `${networkInfo.selectedIp}:${networkInfo.port}` : 'Đang kết nối...'}
                </div>
                {hasFirewallWarn && firewallWarning && (
                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fcd34d',
                      color: '#92400e',
                      borderRadius: 10,
                      padding: 10,
                      fontSize: 12,
                      lineHeight: 1.45,
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                      <AlertTriangle size={14} />
                      <span>Có thể bị chặn kết nối LAN</span>
                    </div>
                    <div>{firewallWarning.message}</div>
                    {onFixFirewall && (
                      <button
                        className="lq-btn lq-btn-primary"
                        style={{ marginTop: 8, width: '100%', minHeight: 32, fontSize: 12 }}
                        disabled={fixingFirewall}
                        onClick={onFixFirewall}
                      >
                        <ShieldCheck size={14} />
                        <span>{fixingFirewall ? 'Đang mở quyền...' : 'Mở quyền kết nối LAN (1 chạm)'}</span>
                      </button>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <button
                    className={`lq-btn ${lanEnabled ? 'lq-btn-danger' : 'lq-btn-success'}`}
                    style={{ minHeight: 34, fontSize: 13 }}
                    onClick={() => {
                      onToggleLan();
                      setShowPopover(false);
                    }}
                  >
                    <Power size={15} />
                    <span>{lanEnabled ? 'Tắt máy chủ LAN' : 'Bật máy chủ LAN'}</span>
                  </button>
                  {networkInfo && (
                    <button
                      className="lq-btn lq-btn-secondary"
                      style={{ minHeight: 34, fontSize: 13 }}
                      onClick={() => {
                        navigator.clipboard.writeText(networkInfo.joinUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1800);
                      }}
                    >
                      {copiedLink ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copiedLink ? 'Đã sao chép!' : 'Sao chép liên kết'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
