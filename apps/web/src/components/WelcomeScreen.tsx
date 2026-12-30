import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const WelcomeScreen: React.FC<{
  onComplete: (teacherName: string) => void;
}> = ({ onComplete }) => {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacher_name: trimmed }),
      });
      onComplete(trimmed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background:
          'radial-gradient(52% 46% at 18% 24%, rgba(220, 236, 255, 0.9), transparent 72%), radial-gradient(46% 44% at 84% 72%, rgba(255, 230, 224, 0.85), transparent 72%), #ffffff',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="surface-card"
        style={{ width: '100%', maxWidth: 440, textAlign: 'center', padding: '36px 28px' }}
      >
        <img
          src="/logo.svg"
          alt="Lớp Học Vui"
          style={{
            width: 68,
            height: 68,
            borderRadius: 16,
            marginBottom: 16,
            boxShadow: '0 8px 20px rgba(61, 139, 253, 0.18)',
          }}
        />

        <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 800, color: 'var(--vd-ink)' }}>
          Chào mừng đến với <span className="vd-gt">Lớp Học Vui</span>
        </h1>
        <p style={{ margin: '0 0 24px', fontSize: 14, color: 'var(--vd-mute)' }}>
          Hãy nhập tên của thầy/cô để bắt đầu.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input
            autoFocus
            required
            placeholder="Ví dụ: Cô Lan, Thầy Minh..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{
              padding: '12px 14px',
              fontSize: 16,
              borderRadius: 12,
              border: '1px solid #cbd5e1',
              textAlign: 'center',
              outline: 'none',
            }}
          />
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="lq-btn lq-btn-primary"
            style={{ minHeight: 46, borderRadius: 12, fontSize: 15 }}
          >
            <span>{saving ? 'Đang lưu...' : 'Bắt đầu'}</span>
            <ArrowRight size={17} />
          </button>
        </form>
      </motion.div>
    </div>
  );
};
