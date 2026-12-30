import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { MotionConfig } from 'framer-motion';
import {
  Gamepad2,
  History,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Puzzle,
  Settings,
  Trophy,
  Tv,
  Users,
} from 'lucide-react';
import {
  ClassRecord,
  LiveSessionState,
  MinigameManifest,
  SessionPlayerSnapshot,
} from '@lan-quiz/shared';
import { apiFetch, isTauriEnv, SERVER_BASE, tauriInvoke } from '../lib/api';
import { MinigameFrame } from '../components/MiniappFrame';
import { FloatingControlPill } from '../components/FloatingControlPill';
import { WelcomeScreen } from '../components/WelcomeScreen';
import { HomeAndHonors } from '../components/HomeAndHonors';
import { ClassesManager, renderClassAvatarBg } from '../components/ClassesManager';
import { MiniappsManager } from '../components/MiniappsManager';
import { SessionHistory } from '../components/SessionHistory';
import { SettingsPanel } from '../components/SettingsPanel';

interface NetworkInfo {
  interfaces: Array<{ name: string; address: string; isPreferred: boolean }>;
  selectedIp: string;
  port: number;
  joinUrl: string;
  qrDataUrl: string;
}

interface ClassWithCount extends ClassRecord {
  student_count?: number;
}

type NavTab = 'home' | 'honors' | 'live' | 'classes' | 'miniapps' | 'history' | 'settings';

export const TeacherPage: React.FC = () => {
  const [booting, setBooting] = useState(true);
  const [teacherName, setTeacherName] = useState('');
  const [needsWelcome, setNeedsWelcome] = useState(false);

  const [nav, setNav] = useState<NavTab>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [homeTarget, setHomeTarget] = useState<'home' | 'honors'>('home');
  const [scrollRequestKey, setScrollRequestKey] = useState(0);

  const [lanEnabled, setLanEnabled] = useState(true);
  const [serverReady, setServerReady] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showQrHelp, setShowQrHelp] = useState(false);
  const [firewallStatus, setFirewallStatus] = useState<{
    status: string;
    blockedLikely?: boolean;
    message: string;
  } | null>(null);
  const [fixingFirewall, setFixingFirewall] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const [hasSecondaryMonitor, setHasSecondaryMonitor] = useState(!isTauriEnv());
  const [stageActive, setStageActive] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [autoOpenStage, setAutoOpenStage] = useState(true);
  const [transcreenWindowMode, setTranscreenWindowMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [openAiModalOnce, setOpenAiModalOnce] = useState(false);

  const [sessionState, setSessionState] = useState<LiveSessionState | null>(null);
  const [showRosterDrawer, setShowRosterDrawer] = useState(false);

  // Live Room Setup
  const [classes, setClasses] = useState<ClassWithCount[]>([]);
  const [miniapps, setMiniapps] = useState<MinigameManifest[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedGameId, setSelectedGameId] = useState('quiz-4-options');
  const [sessionTitle, setSessionTitle] = useState('Hoạt động lớp học');
  const [sessionError, setSessionError] = useState('');

  // Incident modal
  const [incidentStudent, setIncidentStudent] = useState<SessionPlayerSnapshot | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('50');
  const [adjustReason, setAdjustReason] = useState('Khuyến khích / xử lý sự cố');

  const socketRef = useRef<Socket | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const loadFirewallStatus = async () => {
    try {
      const fw = await apiFetch<{ status: string; blockedLikely?: boolean; message: string }>('/api/system/firewall-check');
      setFirewallStatus(fw);
    } catch {
      // ignore
    }
  };

  const handleOpenLanFirewall = async () => {
    setFixingFirewall(true);
    try {
      if (isTauriEnv()) {
        await tauriInvoke('open_lan_firewall', { port: networkInfo?.port || 3001 });
      } else {
        await apiFetch('/api/system/firewall-allow', { method: 'POST' });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Không thể mở quyền tường lửa.');
    } finally {
      setFixingFirewall(false);
      await loadFirewallStatus();
    }
  };

  const loadNetworkInfo = async () => {
    try {
      const info = await apiFetch<NetworkInfo>('/api/network/info');
      setNetworkInfo(info);
      setServerReady(true);
      loadFirewallStatus();
      return true;
    } catch {
      setServerReady(false);
      return false;
    }
  };

  const loadLauncherData = async () => {
    try {
      const [cls, mgs, lan, cfg] = await Promise.all([
        apiFetch<ClassWithCount[]>('/api/classes'),
        apiFetch<MinigameManifest[]>('/api/miniapps'),
        apiFetch<{ enabled: boolean }>('/api/system/lan-status'),
        apiFetch<{
          teacher_name: string;
          reduced_motion: boolean;
          auto_open_stage: boolean;
          transcreen_window_mode: boolean;
          sound_enabled: boolean;
        }>('/api/settings'),
      ]);
      setClasses(cls);
      setMiniapps(mgs);
      setLanEnabled(lan.enabled);
      setReducedMotion(cfg.reduced_motion);
      setAutoOpenStage(cfg.auto_open_stage !== false);
      setTranscreenWindowMode(Boolean(cfg.transcreen_window_mode));
      setSoundEnabled(cfg.sound_enabled !== false);
      if (cfg.teacher_name) {
        setTeacherName(cfg.teacher_name);
        setNeedsWelcome(false);
      } else {
        setNeedsWelcome(true);
      }
      if (cls.length > 0 && !selectedClassId) setSelectedClassId(cls[0].id);
      if (mgs.length > 0 && !mgs.some((m) => m.id === selectedGameId)) {
        setSelectedGameId(mgs[0].id);
      }
    } catch {
      // ignore
    }
  };

  const connectSocket = () => {
    if (socketRef.current) socketRef.current.disconnect();
    const socket = io(SERVER_BASE || window.location.origin, {
      auth: { role: 'teacher' },
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('system:lan_status', (payload: { enabled: boolean }) => {
      setLanEnabled(payload.enabled);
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

    socket.on('data:classes_changed', () => {
      apiFetch<ClassWithCount[]>('/api/classes').then(setClasses).catch(() => {});
    });

    socket.on('data:miniapps_changed', () => {
      apiFetch<MinigameManifest[]>('/api/miniapps').then(setMiniapps).catch(() => {});
    });
  };

  useEffect(() => {
    const boot = async () => {
      let alive = await loadNetworkInfo();
      if (!alive && isTauriEnv()) {
        try {
          await tauriInvoke('start_lan_server');
          await new Promise((r) => setTimeout(r, 900));
          alive = await loadNetworkInfo();
        } catch {
          // ignore
        }
      }
      if (alive) {
        await loadLauncherData();
      }
      connectSocket();
      setBooting(false);
    };
    boot();

    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // Check secondary monitor status only when in Live Room in Tauri
  useEffect(() => {
    if (!isTauriEnv() || nav !== 'live') return;
    const checkMonitors = async () => {
      try {
        const info = await tauriInvoke<{ has_secondary: boolean }>('get_monitors_info');
        setHasSecondaryMonitor(info.has_secondary);
        if (!info.has_secondary && stageActive) {
          await tauriInvoke('close_stage_window').catch(() => {});
          setStageActive(false);
        }
      } catch {
        // ignore
      }
    };
    checkMonitors();
    const id = setInterval(checkMonitors, 3000);
    return () => clearInterval(id);
  }, [nav, stageActive]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const onScroll = () => {
      setIsScrolled(el.scrollTop > 40);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [needsWelcome, booting]);

  const handleToggleLan = async () => {
    if (!serverReady && isTauriEnv()) {
      await tauriInvoke('start_lan_server');
      await new Promise((r) => setTimeout(r, 800));
      await loadNetworkInfo();
      await loadLauncherData();
      connectSocket();
    }
    const res = await apiFetch<{ enabled: boolean }>('/api/system/lan-toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !lanEnabled }),
    });
    setLanEnabled(res.enabled);
  };

  const handleStageToggle = async () => {
    if (!isTauriEnv()) {
      window.open('/stage', '_blank', 'noopener,noreferrer');
      return;
    }
    if (!hasSecondaryMonitor && !transcreenWindowMode) return;
    if (stageActive) {
      await tauriInvoke('close_stage_window');
      setStageActive(false);
    } else {
      await tauriInvoke('open_stage_window', {
        allowWindowed: transcreenWindowMode,
        preferFullscreen: true,
      });
      setStageActive(true);
    }
  };

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId) return;
    setSessionError('');
    try {
      await apiFetch('/api/sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: selectedClassId,
          gameId: selectedGameId,
          title: sessionTitle.trim() || 'Hoạt động lớp học',
        }),
      });
      setSidebarCollapsed(true);

      // Automatically open Stage window when starting a session if secondary monitor or Transcreen mode is active
      if (isTauriEnv() && autoOpenStage && (hasSecondaryMonitor || transcreenWindowMode)) {
        try {
          await tauriInvoke('open_stage_window', {
            allowWindowed: transcreenWindowMode,
            preferFullscreen: true,
          });
          setStageActive(true);
        } catch {
          // ignore if monitor disconnected
        }
      }
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Không thể bắt đầu phòng thi');
    }
  };

  const handleSidebarClick = (id: NavTab) => {
    if (id === 'home' || id === 'honors') {
      setNav(id);
      setHomeTarget(id);
      setScrollRequestKey((k) => k + 1);
      return;
    }
    setNav(id);
    if (mainRef.current) mainRef.current.scrollTop = 0;
    setIsScrolled(false);
    if (id === 'live') loadLauncherData();
  };

  const handleVisibleHomeSection = useCallback((sec: 'home' | 'honors') => {
    setNav((prev) => (prev === 'home' || prev === 'honors' ? sec : prev));
  }, []);

  if (booting) {
    return null;
  }

  if (needsWelcome) {
    return (
      <WelcomeScreen
        onComplete={(name) => {
          setTeacherName(name);
          setNeedsWelcome(false);
        }}
      />
    );
  }

  const isSessionActive = Boolean(sessionState && sessionState.session.status !== 'ENDED');
  const isUnifiedHomeVisible = nav === 'home' || nav === 'honors';

  const navItems: Array<{ id: NavTab; icon: React.ReactNode; label: string }> = [
    { id: 'home', icon: <Home size={18} />, label: 'Trang chủ' },
    { id: 'honors', icon: <Trophy size={18} />, label: 'Vinh danh' },
    { id: 'live', icon: <Gamepad2 size={18} />, label: 'Phòng Thi' },
    { id: 'classes', icon: <Users size={18} />, label: 'Lớp học' },
    { id: 'miniapps', icon: <Puzzle size={18} />, label: 'Kho Trò Chơi' },
    { id: 'history', icon: <History size={18} />, label: 'Lịch sử' },
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <div className={`app-shell ${reducedMotion ? 'reduced-motion' : ''}`}>
        {/* Left Navigation Sidebar */}
        <aside className={`app-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div
              style={{
                padding: sidebarCollapsed ? '4px 0 12px' : '4px 6px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: sidebarCollapsed ? 'center' : 'space-between',
                gap: 8,
              }}
            >
              {!sidebarCollapsed && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <img
                    src="/logo.svg"
                    alt="Lớp Học Vui"
                    style={{ width: 28, height: 28, borderRadius: 8, flexShrink: 0 }}
                  />
                  <span className="vd-gt" style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap' }}>
                    Lớp Học Vui
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--vd-mute)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              </button>
            </div>
            {navItems.map((item) => (
              <button
                key={item.id}
                title={item.label}
                className={`sidebar-nav-btn ${nav === item.id ? 'active' : ''}`}
                onClick={() => handleSidebarClick(item.id)}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}
          </div>

          <div style={{ borderTop: '1px solid #e6ebf2', paddingTop: 10 }}>
            <button
              title="Cài đặt"
              className={`sidebar-nav-btn ${nav === 'settings' ? 'active' : ''}`}
              onClick={() => handleSidebarClick('settings')}
            >
              <Settings size={18} />
              {!sidebarCollapsed && <span>Cài đặt</span>}
            </button>
          </div>
        </aside>

        {/* Layer 1: Continuous Fixed Gradient Background */}
        <div className="app-bg-layer" />

        {/* Floating Top-Right Control Pill */}
        <FloatingControlPill
          lanEnabled={lanEnabled}
          serverReady={serverReady}
          isSessionActive={isSessionActive}
          isScrolled={isScrolled}
          networkInfo={networkInfo}
          firewallWarning={firewallStatus}
          fixingFirewall={fixingFirewall}
          onFixFirewall={handleOpenLanFirewall}
          onRefreshNetwork={loadNetworkInfo}
          onToggleLan={handleToggleLan}
          onOpenQr={() => {
            setShowQrHelp(false);
            setShowQrModal(true);
          }}
        />

        {/* Layer 2: Main Scrollable Content */}
        <main ref={mainRef} className="app-main" style={{ background: 'transparent' }}>
          {isUnifiedHomeVisible && (
            <HomeAndHonors
              teacherName={teacherName}
              reducedMotion={reducedMotion}
              socket={socketRef.current}
              scrollContainerRef={mainRef}
              targetSection={homeTarget}
              scrollRequestKey={scrollRequestKey}
              onVisibleSectionChange={handleVisibleHomeSection}
              onNavigate={(tab, openAi) => {
                if (openAi) setOpenAiModalOnce(true);
                handleSidebarClick(tab);
              }}
            />
          )}

          {nav === 'classes' && <ClassesManager socket={socketRef.current} />}

          {nav === 'miniapps' && (
            <MiniappsManager
              socket={socketRef.current}
              initialOpenAiModal={openAiModalOnce}
              onConsumedAiModal={() => setOpenAiModalOnce(false)}
            />
          )}

          {nav === 'history' && <SessionHistory socket={socketRef.current} />}

          {nav === 'settings' && (
            <SettingsPanel
              teacherName={teacherName}
              onTeacherNameChange={setTeacherName}
              reducedMotion={reducedMotion}
              onToggleReducedMotion={setReducedMotion}
              autoOpenStage={autoOpenStage}
              onToggleAutoOpenStage={setAutoOpenStage}
              transcreenWindowMode={transcreenWindowMode}
              onToggleTranscreenWindowMode={setTranscreenWindowMode}
              soundEnabled={soundEnabled}
              onToggleSoundEnabled={setSoundEnabled}
              onFixFirewall={handleOpenLanFirewall}
              fixingFirewall={fixingFirewall}
              onFirewallChecked={(fw) => setFirewallStatus(fw)}
            />
          )}

          {nav === 'live' && (
            <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', padding: isSessionActive ? '14px 16px' : '64px 28px 28px', position: 'relative', zIndex: 1 }}>
              {!isSessionActive ? (
                <form
                  onSubmit={handleStartSession}
                  style={{ maxWidth: 1060, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}
                >
                  <div className="page-header" style={{ marginBottom: 0 }}>
                    <h2 className="page-title">Phòng Thi</h2>
                  </div>

                  {sessionError && (
                    <div style={{ padding: 12, borderRadius: 12, background: 'var(--status-incident-bg)', color: 'var(--status-incident)', fontSize: 14 }}>
                      {sessionError}
                    </div>
                  )}

                  {/* Two Large Visual Picker Boxes */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
                    {/* Box 1: Pick Class */}
                    <div className="surface-card">
                      <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>1. Chọn lớp học</h3>
                      {classes.length === 0 ? (
                        <div className="empty-state" style={{ padding: 24 }}>
                          <div>Chưa có lớp học nào.</div>
                          <button
                            type="button"
                            className="lq-btn lq-btn-secondary"
                            onClick={() => handleSidebarClick('classes')}
                          >
                            Tạo lớp mới
                          </button>
                        </div>
                      ) : (
                        <div className="picker-grid">
                          {classes.map((c, idx) => (
                            <div
                              key={c.id}
                              onClick={() => setSelectedClassId(c.id)}
                              className={`picker-card ${selectedClassId === c.id ? 'selected' : ''}`}
                            >
                              <div
                                style={{
                                  width: '100%',
                                  height: 68,
                                  borderRadius: 10,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: '#fff',
                                  fontWeight: 800,
                                  fontSize: 20,
                                  ...renderClassAvatarBg(c.avatar_url, idx),
                                }}
                              >
                                {!c.avatar_url?.startsWith('data:image/') && c.name}
                              </div>
                              <div style={{ fontWeight: 700, fontSize: 14 }}>Lớp {c.name}</div>
                              <div style={{ fontSize: 12, color: 'var(--vd-mute)' }}>
                                {c.student_count ?? 0} học sinh
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Box 2: Pick Game */}
                    <div className="surface-card">
                      <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>2. Chọn trò chơi</h3>
                      <div className="picker-grid">
                        {miniapps.map((m) => (
                          <div
                            key={m.id}
                            onClick={() => setSelectedGameId(m.id)}
                            className={`picker-card ${selectedGameId === m.id ? 'selected' : ''}`}
                          >
                            {m.cover ? (
                              <img
                                src={`${SERVER_BASE}/minigames/${m.id}/${m.cover.replace(/^\.?\//, '')}`}
                                alt={m.name}
                                style={{ width: '100%', height: 68, objectFit: 'cover', borderRadius: 10 }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: '100%',
                                  height: 68,
                                  borderRadius: 10,
                                  background: 'linear-gradient(135deg, #e0edff 0%, #ede9fe 100%)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: 'var(--vd-blue)',
                                }}
                              >
                                <Puzzle size={28} />
                              </div>
                            )}
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{m.name}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Session Title + Start Button */}
                  <div className="surface-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      placeholder="Tên buổi thi..."
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      style={{ flex: 1, minWidth: 220, padding: '10px 14px', borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 15 }}
                    />
                    <button
                      type="submit"
                      className="lq-btn lq-btn-primary"
                      style={{ minHeight: 44, padding: '0 24px', borderRadius: 12, fontSize: 15 }}
                      disabled={!selectedClassId}
                    >
                      <Play size={16} />
                      <span>Bắt đầu phòng thi</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {/* Minimal Session Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, paddingRight: 190, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>{sessionState!.session.title}</strong>
                    <span className="lq-badge lq-badge-offline">Lớp {sessionState!.classInfo.name}</span>
                    <button
                      className={`lq-btn ${stageActive ? 'lq-btn-success' : 'lq-btn-primary'}`}
                      style={{ minHeight: 32, padding: '4px 12px', fontSize: 13, borderRadius: 10 }}
                      disabled={!hasSecondaryMonitor && !transcreenWindowMode}
                      title={
                        hasSecondaryMonitor || transcreenWindowMode
                          ? 'Trình chiếu lên TV / Máy chiếu / Transcreen'
                          : 'Kết nối màn hình phụ hoặc bật chế độ Transcreen trong Cài đặt'
                      }
                      onClick={handleStageToggle}
                    >
                      <Tv size={15} />
                      <span>{stageActive ? 'Đang trình chiếu' : 'Trình chiếu'}</span>
                    </button>
                    <button
                      className="lq-btn lq-btn-secondary"
                      style={{ minHeight: 32, padding: '4px 12px', fontSize: 13, borderRadius: 10 }}
                      onClick={() => setShowRosterDrawer(!showRosterDrawer)}
                    >
                      <Users size={15} />
                      <span>Sĩ số ({sessionState!.onlineCount}/{sessionState!.participants.length})</span>
                    </button>
                    <button
                      className="lq-btn lq-btn-danger"
                      style={{ minHeight: 32, padding: '4px 12px', fontSize: 13, borderRadius: 10 }}
                      onClick={async () => {
                        await apiFetch('/api/sessions/end', { method: 'POST' });
                        if (stageActive && isTauriEnv()) {
                          await tauriInvoke('close_stage_window');
                          setStageActive(false);
                        }
                      }}
                    >
                      Kết thúc
                    </button>
                  </div>

                  {/* Full-space Miniapp Teacher Iframe + Optional Roster Drawer */}
                  <div style={{ flex: 1, display: 'flex', gap: 12, minHeight: 0 }}>
                    <div className="surface-card" style={{ flex: 1, padding: 4, overflow: 'hidden' }}>
                      <MinigameFrame
                        manifest={sessionState!.manifest}
                        role="teacher"
                        sessionId={sessionState!.session.id}
                        participants={sessionState!.participants}
                        onlineCount={sessionState!.onlineCount}
                        socket={socketRef.current}
                      />
                    </div>

                    {showRosterDrawer && (
                      <div className="surface-card" style={{ width: 300, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                          <strong>Sĩ số & Xử lý</strong>
                          <button
                            className="lq-btn lq-btn-secondary"
                            style={{ minHeight: 26, padding: '2px 8px', fontSize: 12, borderRadius: 8 }}
                            onClick={() => setShowRosterDrawer(false)}
                          >
                            Đóng
                          </button>
                        </div>
                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {sessionState!.participants.map((p) => (
                            <div
                              key={p.studentId}
                              style={{
                                padding: 8,
                                borderRadius: 10,
                                border: '1px solid #e2e8f0',
                                background: '#fff',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{p.fullName}</div>
                                <div style={{ fontSize: 11, color: 'var(--vd-mute)' }}>
                                  {p.sessionPoints} điểm • {p.connectionStatus === 'ONLINE' ? 'Trực tuyến' : 'Ngoại tuyến'}
                                </div>
                              </div>
                              <button
                                className="lq-btn lq-btn-secondary"
                                style={{ minHeight: 24, padding: '2px 8px', fontSize: 11, borderRadius: 8 }}
                                onClick={() => setIncidentStudent(p)}
                              >
                                Xử lý
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </main>

        {/* Clean QR Session Modal */}
        {showQrModal && networkInfo && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 60,
            }}
            onClick={() => setShowQrModal(false)}
          >
            <div className="surface-card" style={{ width: 380, textAlign: 'center', padding: 24 }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '0 0 12px' }}>Quét mã vào phòng thi</h3>
              <img
                src={networkInfo.qrDataUrl}
                alt="Mã QR"
                title={networkInfo.joinUrl}
                style={{ width: 230, height: 230, cursor: 'help' }}
              />
              <div style={{ margin: '10px 0 14px' }}>
                <button
                  type="button"
                  onClick={() => setShowQrHelp((v) => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2563eb',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    fontFamily: 'inherit',
                  }}
                >
                  Không thể kết nối?
                </button>
                {showQrHelp && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 12,
                      borderRadius: 10,
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      color: '#1e3a8a',
                      fontSize: 12.5,
                      lineHeight: 1.45,
                      textAlign: 'left',
                    }}
                  >
                    <div>
                      Nếu điện thoại quay vòng không vào được, hãy chuyển Wi-Fi sang Private hoặc bấm Mở quyền LAN
                    </div>
                    <button
                      type="button"
                      className="lq-btn lq-btn-primary"
                      style={{ marginTop: 8, width: '100%', minHeight: 34, fontSize: 12.5, borderRadius: 8 }}
                      disabled={fixingFirewall}
                      onClick={handleOpenLanFirewall}
                    >
                      {fixingFirewall ? 'Đang mở quyền...' : 'Mở quyền kết nối LAN (1 chạm)'}
                    </button>
                  </div>
                )}
              </div>
              <button className="lq-btn lq-btn-primary" style={{ borderRadius: 10 }} onClick={() => setShowQrModal(false)}>
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* Incident Modal */}
        {incidentStudent && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 60,
            }}
            onClick={() => setIncidentStudent(null)}
          >
            <div className="surface-card" style={{ width: 400, padding: 24 }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ marginTop: 0 }}>Xử lý sự cố: {incidentStudent.fullName}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label>
                  <div style={{ fontSize: 13 }}>Cộng / trừ điểm (+/-):</div>
                  <input
                    type="number"
                    value={adjustDelta}
                    onChange={(e) => setAdjustDelta(e.target.value)}
                    style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                  />
                </label>
                <label>
                  <div style={{ fontSize: 13 }}>Lý do:</div>
                  <input
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                  />
                </label>
                <button
                  className="lq-btn lq-btn-primary"
                  style={{ borderRadius: 10 }}
                  onClick={async () => {
                    await apiFetch('/api/live/incident/adjust-points', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        studentId: incidentStudent.studentId,
                        deltaPoints: Number(adjustDelta),
                        reason: adjustReason,
                      }),
                    });
                    setIncidentStudent(null);
                  }}
                >
                  Lưu điều chỉnh điểm
                </button>
                <button
                  className="lq-btn lq-btn-danger"
                  style={{ borderRadius: 10 }}
                  onClick={async () => {
                    await apiFetch('/api/live/incident/rebind', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ studentId: incidentStudent.studentId }),
                    });
                    setIncidentStudent(null);
                  }}
                >
                  Đặt lại kết nối thiết bị
                </button>
                <button className="lq-btn lq-btn-secondary" style={{ borderRadius: 10 }} onClick={() => setIncidentStudent(null)}>
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};
