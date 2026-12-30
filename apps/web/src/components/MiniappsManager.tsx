import React, { useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Puzzle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MinigameManifest } from '@lan-quiz/shared';
import { apiFetch, saveTextFileCrossPlatform, SERVER_BASE } from '../lib/api';
import { MinigameFrame } from './MiniappFrame';

const AI_SYSTEM_INSTRUCTION = `Bạn là chuyên gia phát triển trò chơi web giáo dục cho nền tảng "Lớp Học Vui".
Hãy tạo một trò chơi hoàn chỉnh chạy trong iframe theo đúng chuẩn API được đính kèm bên dưới.

Yêu cầu kỹ thuật bắt buộc:
1. Đóng gói các file ở thư mục gốc của file .zip gồm: manifest.json (khai báo id, name, version, description, cover, hasStage, entrypoints), settings.html, teacher.html, player.html, và stage.html (nếu hasStage = true).
2. Nhúng <link rel="stylesheet" href="/shared.css" /> và <script src="/miniapp-sdk.js"></script> vào tất cả các file HTML.
3. Sử dụng MiniappSDK.sql.exec / query để lưu câu hỏi và cấu hình trong settings.html.
4. Sử dụng MiniappSDK.net để đồng bộ thời gian thực giữa teacher.html, stage.html và player.html.
5. Sử dụng MiniappSDK.host (addPoints, grantAchievement, writeHistoryLog) để ghi điểm, thành tích và nhật ký HTML.`;

export const MiniappsManager: React.FC<{
  socket: Socket | null;
  initialOpenAiModal?: boolean;
  onConsumedAiModal?: () => void;
}> = ({ socket, initialOpenAiModal, onConsumedAiModal }) => {
  const [miniapps, setMiniapps] = useState<MinigameManifest[]>([]);
  const [screen, setScreen] = useState<'grid' | 'settings'>('grid');
  const [selected, setSelected] = useState<MinigameManifest | null>(null);
  const [search, setSearch] = useState('');
  const [showAiModal, setShowAiModal] = useState(Boolean(initialOpenAiModal));
  const [importMsg, setImportMsg] = useState('');

  // 4-step AI creation state
  const [teacherIdea, setTeacherIdea] = useState('');
  const [apiDocText, setApiDocText] = useState('');
  const [copiedFullPrompt, setCopiedFullPrompt] = useState(false);
  const [savedDocMsg, setSavedDocMsg] = useState('');

  const loadMiniapps = async () => {
    const list = await apiFetch<MinigameManifest[]>('/api/miniapps');
    setMiniapps(list);
  };

  useEffect(() => {
    loadMiniapps();
  }, []);

  useEffect(() => {
    if (showAiModal && !apiDocText) {
      fetch(`${SERVER_BASE}/api/docs/api-reference`)
        .then((r) => (r.ok ? r.text() : ''))
        .then((txt) => setApiDocText(txt))
        .catch(() => {});
    }
  }, [showAiModal, apiDocText]);

  useEffect(() => {
    if (initialOpenAiModal) {
      setShowAiModal(true);
      onConsumedAiModal?.();
    }
  }, [initialOpenAiModal]);

  useEffect(() => {
    if (!socket) return;
    const onChanged = () => loadMiniapps();
    socket.on('data:miniapps_changed', onChanged);
    return () => {
      socket.off('data:miniapps_changed', onChanged);
    };
  }, [socket]);

  const handleImportZip = async (
    e: React.ChangeEvent<HTMLInputElement>,
    closeAiOnSuccess = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg('Đang nạp trò chơi...');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch(`${SERVER_BASE}/api/miniapps/import`, {
        method: 'POST',
        body: formData,
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Nạp trò chơi thất bại');
      setImportMsg(`Đã thêm: ${body.manifest.name}`);
      await loadMiniapps();
      if (closeAiOnSuccess) {
        setShowAiModal(false);
      }
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Lỗi nạp trò chơi');
    } finally {
      e.target.value = '';
    }
  };

  const buildCombinedPrompt = () => {
    const ideaPart = teacherIdea.trim()
      ? teacherIdea.trim()
      : '(Giáo viên chưa nhập mô tả cụ thể — hãy đề xuất một trò chơi lớp học thú vị và dễ chơi)';
    return [
      AI_SYSTEM_INSTRUCTION,
      '---',
      '## YÊU CẦU TRÒ CHƠI CỦA GIÁO VIÊN',
      ideaPart,
      '---',
      '## TÀI LIỆU THAM KHẢO API (api-reference.md)',
      apiDocText || '(Không tải được nội dung api-reference.md, hãy dùng nút Tải tài liệu API bên cạnh)',
    ].join('\n\n');
  };

  const handleCopyFullPrompt = async () => {
    const combined = buildCombinedPrompt();
    await navigator.clipboard.writeText(combined);
    setCopiedFullPrompt(true);
    setTimeout(() => setCopiedFullPrompt(false), 2200);
  };

  const handleSaveApiDoc = async () => {
    let text = apiDocText;
    if (!text) {
      const res = await fetch(`${SERVER_BASE}/api/docs/api-reference`);
      if (!res.ok) return;
      text = await res.text();
      setApiDocText(text);
    }
    const saved = await saveTextFileCrossPlatform('api-reference.md', text, 'text/markdown;charset=utf-8;');
    setSavedDocMsg(`Đã lưu: ${saved}`);
    setTimeout(() => setSavedDocMsg(''), 3500);
  };

  const filtered = miniapps.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase())
  );

  if (screen === 'settings' && selected) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', padding: '60px 20px 20px', gap: 12, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="lq-btn lq-btn-secondary" style={{ borderRadius: 12 }} onClick={() => setScreen('grid')}>
            <ArrowLeft size={16} />
            <span>Quay lại</span>
          </button>
          <strong style={{ fontSize: 18 }}>Thiết lập: {selected.name}</strong>
        </div>
        <div className="surface-card" style={{ flex: 1, padding: 6, overflow: 'hidden' }}>
          <MinigameFrame manifest={selected} role="settings" />
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <h2 className="page-title">Kho Trò Chơi</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            placeholder="Tìm trò chơi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1', width: 200, background: '#fff' }}
          />
          <label className="lq-btn lq-btn-primary" style={{ cursor: 'pointer', borderRadius: 12 }}>
            <Upload size={16} />
            <span>Nạp trò chơi (.zip)</span>
            <input type="file" accept=".zip" onChange={(e) => handleImportZip(e, false)} style={{ display: 'none' }} />
          </label>
          <button className="lq-btn lq-btn-secondary" style={{ borderRadius: 12 }} onClick={() => setShowAiModal(true)}>
            <Sparkles size={16} color="var(--vd-gold)" />
            <span>Tạo trò chơi với AI</span>
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="lq-badge lq-badge-live" style={{ marginBottom: 14, padding: '6px 12px' }}>
          {importMsg}
        </div>
      )}

      <div className="grid-uniform">
        {filtered.map((m) => (
          <div
            key={m.id}
            onClick={() => {
              setSelected(m);
              setScreen('settings');
            }}
            className="surface-card"
            style={{ cursor: 'pointer', padding: 0, overflow: 'hidden', position: 'relative', transition: 'transform 0.15s ease' }}
          >
            {m.cover ? (
              <img
                src={`${SERVER_BASE}/minigames/${m.id}/${m.cover.replace(/^\.?\//, '')}`}
                alt={m.name}
                style={{ width: '100%', height: 132, objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <div
                style={{
                  height: 132,
                  background: 'linear-gradient(135deg, #e0edff 0%, #ede9fe 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--vd-blue)',
                }}
              >
                <Puzzle size={42} />
              </div>
            )}

            <div style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{m.name}</div>
              {!m.isBuiltin && (
                <button
                  className="lq-btn lq-btn-danger"
                  title="Gỡ trò chơi"
                  style={{ minHeight: 28, padding: '4px 8px', borderRadius: 8 }}
                  onClick={async (e) => {
                    e.stopPropagation();
                    await apiFetch(`/api/miniapps/${m.id}`, { method: 'DELETE' });
                    loadMiniapps();
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Spacious 4-Step AI Creation Modal */}
      {showAiModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 60,
          }}
          onClick={() => setShowAiModal(false)}
        >
          <div
            className="surface-card"
            style={{
              width: 860,
              maxWidth: '94vw',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Sparkles size={22} color="var(--vd-gold)" />
                <h2 style={{ margin: 0, fontSize: 20 }}>Tạo Trò Chơi Mới Với AI</h2>
              </div>
              <button
                className="lq-btn lq-btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', borderRadius: 10 }}
                onClick={() => setShowAiModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Step 1 */}
              <div style={{ padding: 16, borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>
                  Bước 1. Nhập mô tả ý tưởng trò chơi của thầy/cô
                </div>
                <textarea
                  rows={4}
                  placeholder="Ví dụ: Tạo trò chơi Chiếc nón kỳ diệu cho 40 học sinh. Giáo viên quay nón trên màn hình chiếu, học sinh đoán chữ cái trên điện thoại..."
                  value={teacherIdea}
                  onChange={(e) => setTeacherIdea(e.target.value)}
                  style={{
                    width: '100%',
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    fontFamily: 'inherit',
                    fontSize: 14,
                    background: '#fff',
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Step 2 */}
              <div style={{ padding: 16, borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                  Bước 2. Sao chép tin nhắn đã gộp sẵn (Mẫu hệ thống + Ý tưởng + Tài liệu API)
                </div>
                <div style={{ fontSize: 13, color: 'var(--vd-mute)', marginBottom: 12 }}>
                  Hệ thống tự động gộp yêu cầu ở Bước 1 cùng tài liệu <code>api-reference.md</code> ({apiDocText ? `${apiDocText.length.toLocaleString()} ký tự` : 'đang tải...'}).
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    className="lq-btn lq-btn-primary"
                    style={{ borderRadius: 10 }}
                    onClick={handleCopyFullPrompt}
                  >
                    {copiedFullPrompt ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedFullPrompt ? 'Đã sao chép tin nhắn hoàn chỉnh!' : 'Sao chép tin nhắn hoàn chỉnh'}</span>
                  </button>
                  <button
                    type="button"
                    className="lq-btn lq-btn-secondary"
                    style={{ borderRadius: 10 }}
                    onClick={handleSaveApiDoc}
                  >
                    <Download size={16} />
                    <span>Lưu api-reference.md</span>
                  </button>
                  {savedDocMsg && (
                    <span className="lq-badge lq-badge-live" style={{ alignSelf: 'center', padding: '4px 10px' }}>
                      {savedDocMsg}
                    </span>
                  )}
                </div>
              </div>

              {/* Step 3 */}
              <div style={{ padding: 16, borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
                  Bước 3. Gửi cho AI (Gemini, ChatGPT, Claude...)
                </div>
                <div style={{ fontSize: 14, color: 'var(--vd-mute)' }}>
                  Dán tin nhắn vừa sao chép vào khung chat của AI và yêu cầu AI xuất ra các file HTML/JSON rồi nén thành một file <code>.zip</code>.
                </div>
              </div>

              {/* Step 4 */}
              <div style={{ padding: 16, borderRadius: 14, background: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    Bước 4. Nạp file .zip trò chơi vào ứng dụng
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--vd-mute)' }}>
                    Chọn file <code>.zip</code> vừa tải về từ AI để thêm ngay vào Kho Trò Chơi.
                  </div>
                </div>
                <label className="lq-btn lq-btn-primary" style={{ cursor: 'pointer', borderRadius: 10 }}>
                  <Upload size={16} />
                  <span>Nạp trò chơi (.zip)</span>
                  <input
                    type="file"
                    accept=".zip"
                    onChange={(e) => handleImportZip(e, true)}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
