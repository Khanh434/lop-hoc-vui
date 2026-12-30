import React, { useEffect, useState } from 'react';
import { Check, Copy, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface NetworkIface {
  name: string;
  address: string;
  isPreferred: boolean;
}

interface FirewallStatus {
  platform: string;
  port: number;
  status: string;
  blockedLikely?: boolean;
  message: string;
  commandHint?: string;
  details?: {
    networkCategory: string;
    hasPortAllow: boolean;
    hasNodeAllow: boolean;
    hasNodeBlock: boolean;
    nodePath: string;
  };
}

export const SettingsPanel: React.FC<{
  teacherName: string;
  onTeacherNameChange: (name: string) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: (val: boolean) => void;
  autoOpenStage: boolean;
  onToggleAutoOpenStage: (val: boolean) => void;
  transcreenWindowMode: boolean;
  onToggleTranscreenWindowMode: (val: boolean) => void;
  soundEnabled: boolean;
  onToggleSoundEnabled: (val: boolean) => void;
  onFixFirewall?: () => Promise<void>;
  fixingFirewall?: boolean;
  onFirewallChecked?: (status: FirewallStatus) => void;
}> = ({
  teacherName,
  onTeacherNameChange,
  reducedMotion,
  onToggleReducedMotion,
  autoOpenStage,
  onToggleAutoOpenStage,
  transcreenWindowMode,
  onToggleTranscreenWindowMode,
  soundEnabled,
  onToggleSoundEnabled,
  onFixFirewall,
  fixingFirewall,
  onFirewallChecked,
}) => {
  const [nameInput, setNameInput] = useState(teacherName);
  const [interfaces, setInterfaces] = useState<NetworkIface[]>([]);
  const [preferredIp, setPreferredIp] = useState('');
  const [serverPort, setServerPort] = useState('3001');
  const [defaultCountdown, setDefaultCountdown] = useState('20');
  const [autoOffDelay, setAutoOffDelay] = useState('0');
  const [preferFullscreen, setPreferFullscreen] = useState(true);
  const [firewall, setFirewall] = useState<FirewallStatus | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setNameInput(teacherName);
  }, [teacherName]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ interfaces: NetworkIface[]; selectedIp: string }>('/api/network/info'),
      apiFetch<{
        teacher_name: string;
        preferred_ip: string;
        server_port: number;
        default_countdown_sec: number;
        auto_off_delay_sec: number;
        prefer_stage_fullscreen: boolean;
        auto_open_stage: boolean;
        transcreen_window_mode: boolean;
        sound_enabled: boolean;
      }>('/api/settings'),
    ]).then(([net, cfg]) => {
      setInterfaces(net.interfaces);
      if (cfg.teacher_name) setNameInput(cfg.teacher_name);
      setPreferredIp(cfg.preferred_ip || net.selectedIp);
      setServerPort(String(cfg.server_port));
      setDefaultCountdown(String(cfg.default_countdown_sec));
      setAutoOffDelay(String(cfg.auto_off_delay_sec ?? 0));
      setPreferFullscreen(cfg.prefer_stage_fullscreen !== false);
      onToggleAutoOpenStage(cfg.auto_open_stage !== false);
      onToggleTranscreenWindowMode(Boolean(cfg.transcreen_window_mode));
      onToggleSoundEnabled(cfg.sound_enabled !== false);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    await apiFetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teacher_name: cleanName,
        preferred_ip: preferredIp,
        server_port: Number(serverPort),
        default_countdown_sec: Number(defaultCountdown),
        auto_off_delay_sec: Number(autoOffDelay),
        reduced_motion: reducedMotion,
        prefer_stage_fullscreen: preferFullscreen,
        auto_open_stage: autoOpenStage,
        transcreen_window_mode: transcreenWindowMode,
        sound_enabled: soundEnabled,
      }),
    });
    if (cleanName) onTeacherNameChange(cleanName);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2400);
  };

  const checkFirewall = async () => {
    const res = await apiFetch<FirewallStatus>('/api/system/firewall-check');
    setFirewall(res);
    onFirewallChecked?.(res);
  };

  const handleOneClickFix = async () => {
    if (onFixFirewall) {
      await onFixFirewall();
    }
    await checkFirewall();
  };

  return (
    <div className="page-shell">
      <div className="page-header">
        <h2 className="page-title">Cài đặt</h2>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 18, alignItems: 'start' }}>
        <div className="surface-card" style={{ minWidth: 0 }}>
          <h3 style={{ marginTop: 0 }}>Cá nhân, Mạng LAN & Trình chiếu</h3>
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên hiển thị giáo viên</div>
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Ví dụ: Cô Lan, Thầy Minh..."
                style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
              />
            </label>

            <label>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Card mạng / IP LAN ưu tiên</div>
              <select
                value={preferredIp}
                onChange={(e) => setPreferredIp(e.target.value)}
                style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff' }}
              >
                {interfaces.map((i) => (
                  <option key={i.address} value={i.address}>
                    {i.name} — {i.address} {i.isPreferred ? '(Khuyên dùng)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Cổng máy chủ</div>
                <input
                  type="number"
                  value={serverPort}
                  onChange={(e) => setServerPort(e.target.value)}
                  style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                />
              </label>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Đếm ngược mặc định (giây)</div>
                <input
                  type="number"
                  value={defaultCountdown}
                  onChange={(e) => setDefaultCountdown(e.target.value)}
                  style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                />
              </label>
            </div>

            <label>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tự tắt máy chủ khi rảnh (giây, 0 = không tự tắt)</div>
              <input
                type="number"
                value={autoOffDelay}
                onChange={(e) => setAutoOffDelay(e.target.value)}
                style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={autoOpenStage}
                onChange={(e) => onToggleAutoOpenStage(e.target.checked)}
              />
              Tự động mở màn hình chiếu khi bắt đầu phòng thi
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={transcreenWindowMode}
                onChange={(e) => onToggleTranscreenWindowMode(e.target.checked)}
              />
              Chế độ cửa sổ chiếu riêng (hỗ trợ Transcreen / trình chiếu không dây)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={preferFullscreen}
                onChange={(e) => setPreferFullscreen(e.target.checked)}
              />
              Phóng toàn màn hình khi có màn hình phụ (HDMI / Máy chiếu)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => onToggleSoundEnabled(e.target.checked)}
              />
              Bật âm thanh tương tác trong trò chơi
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => onToggleReducedMotion(e.target.checked)}
              />
              Giảm hiệu ứng chuyển động (Tiết kiệm tài nguyên)
            </label>

            <button type="submit" className="lq-btn lq-btn-primary" style={{ borderRadius: 10 }}>
              {savedToast ? <Check size={16} /> : null}
              <span>{savedToast ? 'Đã lưu cài đặt!' : 'Lưu cài đặt'}</span>
            </button>
          </form>
        </div>

        <div className="surface-card" style={{ minWidth: 0 }}>
          <h3 style={{ marginTop: 0 }}>Kiểm tra Tường lửa Windows</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="lq-btn lq-btn-secondary" style={{ borderRadius: 10 }} onClick={checkFirewall}>
              <ShieldCheck size={16} />
              <span>Kiểm tra trạng thái tường lửa</span>
            </button>
            <button
              className="lq-btn lq-btn-primary"
              style={{ borderRadius: 10 }}
              disabled={fixingFirewall}
              onClick={handleOneClickFix}
            >
              <ShieldCheck size={16} />
              <span>{fixingFirewall ? 'Đang mở quyền...' : 'Mở quyền kết nối LAN (1 chạm)'}</span>
            </button>
          </div>

          {firewall && (
            <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: firewall.status === 'OK' ? '#f0fdf4' : '#fffbeb', border: `1px solid ${firewall.status === 'OK' ? '#86efac' : '#fcd34d'}`, maxWidth: '100%' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                {firewall.status === 'OK' ? 'Hợp lệ' : 'Cần chú ý'} (Cổng {firewall.port})
              </div>
              <div style={{ fontSize: 13 }}>{firewall.message}</div>
              {firewall.details && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(15, 23, 42, 0.08)', fontSize: 12, color: '#334155', display: 'grid', gap: 4 }}>
                  <div><strong>Thông tin nâng cao:</strong></div>
                  <div>• Loại mạng hiện tại (Profile): <strong>{firewall.details.networkCategory}</strong></div>
                  <div>• Rule cho phép cổng {firewall.port}: <strong>{firewall.details.hasPortAllow ? 'Đã mở' : 'Chưa mở'}</strong></div>
                  <div>• Rule cho phép Node.js: <strong>{firewall.details.hasNodeAllow ? 'Có' : 'Không'}</strong></div>
                  <div>• Rule chặn Node.js (Block): <strong style={{ color: firewall.details.hasNodeBlock ? '#dc2626' : '#16a34a' }}>{firewall.details.hasNodeBlock ? 'Đang chặn' : 'Không có'}</strong></div>
                  <div style={{ wordBreak: 'break-all' }}>• Tiến trình: <code>{firewall.details.nodePath}</code></div>
                </div>
              )}
              {firewall.commandHint && (
                <div style={{ marginTop: 10 }}>
                  <pre
                    style={{
                      margin: 0,
                      padding: 10,
                      background: '#0f172a',
                      color: '#f8fafc',
                      fontSize: 11,
                      borderRadius: 8,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-all',
                    }}
                  >
                    {firewall.commandHint}
                  </pre>
                  <button
                    type="button"
                    className="lq-btn lq-btn-secondary"
                    style={{ marginTop: 8, minHeight: 30, fontSize: 12, borderRadius: 8 }}
                    onClick={() => {
                      navigator.clipboard.writeText(firewall.commandHint || '');
                      setCopiedCmd(true);
                      setTimeout(() => setCopiedCmd(false), 1800);
                    }}
                  >
                    {copiedCmd ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedCmd ? 'Đã sao chép lệnh!' : 'Sao chép lệnh'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
