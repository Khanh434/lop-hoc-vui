import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ClassEnrollInfo {
  classId: string;
  className: string;
  schoolYear: string;
  allowSelfEnroll: boolean;
}

export const EnrollPage: React.FC<{ classId: string }> = ({ classId }) => {
  const [info, setInfo] = useState<ClassEnrollInfo | null>(null);
  const [fullName, setFullName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [doneName, setDoneName] = useState('');

  useEffect(() => {
    apiFetch<ClassEnrollInfo>(`/api/public/class-enroll-info/${classId}`)
      .then(setInfo)
      .catch((err) => setErrorMsg(err.message));
  }, [classId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        studentId: string;
        fullName: string;
        playerToken: string;
      }>(`/api/public/enroll-class/${classId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName }),
      });
      localStorage.setItem('lan_quiz_player_token', res.playerToken);
      localStorage.setItem('lan_quiz_student_id', res.studentId);
      localStorage.setItem('lan_quiz_player_name', res.fullName);
      setDoneName(res.fullName);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đăng ký');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: 16,
        background:
          'radial-gradient(52% 46% at 18% 24%, rgba(220, 236, 255, 0.85), transparent 72%), radial-gradient(46% 44% at 84% 72%, rgba(255, 230, 224, 0.82), transparent 72%), #ffffff',
      }}
    >
      <div className="surface-card" style={{ maxWidth: 440, margin: '32px auto' }}>
        <h2 style={{ marginTop: 0 }}>Đăng ký tên vào lớp</h2>
        {doneName ? (
          <div style={{ textAlign: 'center', padding: 12 }}>
            <CheckCircle2 size={44} color="var(--status-live)" style={{ marginBottom: 8 }} />
            <p style={{ fontSize: 19, fontWeight: 700, margin: '4px 0 12px' }}>{doneName}</p>
            <a href="/play" className="lq-btn lq-btn-primary lq-btn-touch" style={{ textDecoration: 'none', width: '100%', borderRadius: 12 }}>
              Đi tới phòng chờ
            </a>
          </div>
        ) : !info ? (
          <p>{errorMsg || 'Đang tải...'}</p>
        ) : !info.allowSelfEnroll ? (
          <div style={{ color: 'var(--status-incident)' }}>
            Giáo viên đã khóa tự đăng ký tên mới cho lớp {info.className}.
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ color: 'var(--vd-mute)' }}>
              Lớp <strong>{info.className}</strong>
            </div>
            {errorMsg && (
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--status-incident-bg)', color: 'var(--status-incident)', fontSize: 14 }}>
                {errorMsg}
              </div>
            )}
            <input
              placeholder="Nhập họ và tên..."
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={{ padding: 12, fontSize: 16, borderRadius: 12, border: '1px solid #cbd5e1' }}
            />
            <button type="submit" className="lq-btn lq-btn-primary lq-btn-touch" style={{ borderRadius: 12 }}>
              Xác nhận
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
