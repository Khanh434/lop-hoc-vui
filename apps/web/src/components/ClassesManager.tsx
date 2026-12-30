import React, { useEffect, useMemo, useState } from 'react';
import { Socket } from 'socket.io-client';
import { Archive, ArrowLeft, Award, ImagePlus, Plus, QrCode, Trash2, Users } from 'lucide-react';
import { ClassRecord, StudentRecord } from '@lan-quiz/shared';
import { apiFetch } from '../lib/api';

interface ClassWithCount extends ClassRecord {
  student_count?: number;
}

interface StudentWithAch extends StudentRecord {
  achievements?: Array<{ badge: string; title: string }>;
}

interface EnrollQrInfo {
  joinUrl: string;
  qrDataUrl: string;
}

const PRESET_AVATARS = [
  'linear-gradient(135deg, #3d8bfd 0%, #1d4ed8 100%)',
  'linear-gradient(135deg, #10b981 0%, #047857 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
  'linear-gradient(135deg, #8b6cf6 0%, #6d28d9 100%)',
  'linear-gradient(135deg, #ff8f7a 0%, #e11d48 100%)',
  'linear-gradient(135deg, #06b6d4 0%, #0369a1 100%)',
];

export function renderClassAvatarBg(avatarUrl: string | null | undefined, index: number): React.CSSProperties {
  if (avatarUrl && avatarUrl.startsWith('data:image/')) {
    return {
      backgroundImage: `url(${avatarUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  if (avatarUrl && avatarUrl.startsWith('linear-gradient')) {
    return { background: avatarUrl };
  }
  return { background: PRESET_AVATARS[index % PRESET_AVATARS.length] };
}

export const ClassesManager: React.FC<{ socket: Socket | null }> = ({ socket }) => {
  const [classes, setClasses] = useState<ClassWithCount[]>([]);
  const [screen, setScreen] = useState<'grid' | 'detail'>('grid');
  const [detailMode, setDetailMode] = useState<'view' | 'edit'>('view');
  const [selectedClass, setSelectedClass] = useState<ClassWithCount | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const [editName, setEditName] = useState('');
  const [editYear, setEditYear] = useState('2026-2027');
  const [editSelfEnroll, setEditSelfEnroll] = useState(true);
  const [editAvatar, setEditAvatar] = useState<string>(PRESET_AVATARS[0]);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const [students, setStudents] = useState<StudentWithAch[]>([]);
  const [newStudentName, setNewStudentName] = useState('');
  const [enrollQr, setEnrollQr] = useState<EnrollQrInfo | null>(null);

  const loadClasses = async () => {
    const data = await apiFetch<ClassWithCount[]>('/api/classes');
    setClasses(data);
    if (selectedClass) {
      const updated = data.find((c) => c.id === selectedClass.id) || null;
      setSelectedClass(updated);
    }
  };

  const loadStudents = async (classId: string) => {
    const data = await apiFetch<StudentWithAch[]>(`/api/classes/${classId}/students`);
    setStudents(data);
  };

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onChanged = (payload?: { classId?: string }) => {
      loadClasses();
      if (selectedClass && (!payload?.classId || payload.classId === selectedClass.id)) {
        loadStudents(selectedClass.id);
      }
    };
    socket.on('data:classes_changed', onChanged);
    return () => {
      socket.off('data:classes_changed', onChanged);
    };
  }, [socket, selectedClass?.id]);

  useEffect(() => {
    setConfirmArchive(false);
    if (selectedClass && !isCreatingNew) {
      loadStudents(selectedClass.id);
      setEditName(selectedClass.name);
      setEditYear(selectedClass.school_year);
      setEditSelfEnroll(selectedClass.allow_self_enroll === 1);
      setEditAvatar(selectedClass.avatar_url || PRESET_AVATARS[0]);
    } else if (isCreatingNew) {
      setStudents([]);
    }
  }, [selectedClass?.id, isCreatingNew]);

  // Group classes by school_year, sorted newest to oldest
  const groupedByYear = useMemo(() => {
    const groups = new Map<string, ClassWithCount[]>();
    for (const c of classes) {
      const key = (c.school_year || '').trim() || 'Chưa phân niên khóa';
      const arr = groups.get(key) || [];
      arr.push(c);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [classes]);

  const openNewClass = () => {
    setSelectedClass(null);
    setIsCreatingNew(true);
    setEditName('');
    setEditYear('2026-2027');
    setEditSelfEnroll(true);
    setEditAvatar(PRESET_AVATARS[0]);
    setDetailMode('edit');
    setScreen('detail');
  };

  const openExistingClass = (cls: ClassWithCount) => {
    setIsCreatingNew(false);
    setSelectedClass(cls);
    setDetailMode('view');
    setScreen('detail');
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditAvatar(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    if (isCreatingNew) {
      const created = await apiFetch<ClassWithCount>('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          school_year: editYear.trim(),
          allow_self_enroll: editSelfEnroll,
          avatar_url: editAvatar,
        }),
      });
      setIsCreatingNew(false);
      setSelectedClass(created);
      await loadClasses();
    } else if (selectedClass) {
      await apiFetch(`/api/classes/${selectedClass.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          school_year: editYear.trim(),
          allow_self_enroll: editSelfEnroll,
          avatar_url: editAvatar,
        }),
      });
      await loadClasses();
    }
  };

  const handleArchiveClass = async () => {
    if (!selectedClass) return;
    await apiFetch(`/api/classes/${selectedClass.id}`, { method: 'DELETE' });
    setSelectedClass(null);
    setScreen('grid');
    await loadClasses();
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !newStudentName.trim()) return;
    await apiFetch(`/api/classes/${selectedClass.id}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: newStudentName.trim() }),
    });
    setNewStudentName('');
    await loadStudents(selectedClass.id);
    await loadClasses();
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!selectedClass) return;
    await apiFetch(`/api/students/${studentId}`, { method: 'DELETE' });
    await loadStudents(selectedClass.id);
    await loadClasses();
  };

  const handleOpenEnrollQr = async () => {
    if (!selectedClass) return;
    const info = await apiFetch<EnrollQrInfo>(
      `/api/network/info?path=${encodeURIComponent(`/enroll/${selectedClass.id}`)}`
    );
    setEnrollQr(info);
  };

  if (screen === 'grid') {
    return (
      <div className="page-shell">
        <div className="page-header">
          <h2 className="page-title">Lớp học</h2>
          <button className="lq-btn lq-btn-primary" style={{ borderRadius: 12 }} onClick={openNewClass}>
            <Plus size={16} />
            <span>Thêm lớp mới</span>
          </button>
        </div>

        {groupedByYear.length === 0 ? (
          <div className="surface-card empty-state">
            <Users size={40} opacity={0.45} />
            <h3 style={{ margin: 0, color: 'var(--vd-ink)' }}>Chưa có lớp học nào</h3>
            <button className="lq-btn lq-btn-primary" style={{ marginTop: 8 }} onClick={openNewClass}>
              <Plus size={16} />
              <span>Thêm lớp đầu tiên</span>
            </button>
          </div>
        ) : (
          groupedByYear.map(([year, list]) => (
            <div key={year}>
              <div className="year-divider">Niên khóa {year}</div>
              <div className="grid-uniform">
                {list.map((c, idx) => (
                  <div
                    key={c.id}
                    onClick={() => openExistingClass(c)}
                    className="surface-card"
                    style={{ cursor: 'pointer', padding: 0, overflow: 'hidden', transition: 'transform 0.15s ease' }}
                  >
                    <div
                      style={{
                        height: 116,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontSize: 30,
                        fontWeight: 800,
                        textShadow: '0 2px 10px rgba(0,0,0,0.35)',
                        ...renderClassAvatarBg(c.avatar_url, idx),
                      }}
                    >
                      {!c.avatar_url?.startsWith('data:image/') && c.name}
                    </div>
                    <div style={{ padding: 14 }}>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>Lớp {c.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--vd-mute)', marginTop: 4 }}>
                        {c.student_count ?? 0} học sinh
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <button className="lq-btn lq-btn-secondary" style={{ borderRadius: 12 }} onClick={() => setScreen('grid')}>
          <ArrowLeft size={16} />
          <span>Quay lại</span>
        </button>
        {!isCreatingNew && selectedClass && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`lq-btn ${detailMode === 'view' ? 'lq-btn-primary' : 'lq-btn-secondary'}`}
              style={{ borderRadius: 12 }}
              onClick={() => setDetailMode('view')}
            >
              Chế độ xem
            </button>
            <button
              className={`lq-btn ${detailMode === 'edit' ? 'lq-btn-primary' : 'lq-btn-secondary'}`}
              style={{ borderRadius: 12 }}
              onClick={() => setDetailMode('edit')}
            >
              Chế độ chỉnh sửa
            </button>
          </div>
        )}
      </div>

      {/* 2-Column Class Detail */}
      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 20, alignItems: 'start' }}>
        <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              height: 150,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: 34,
              fontWeight: 800,
              textShadow: '0 2px 10px rgba(0,0,0,0.35)',
              ...renderClassAvatarBg(editAvatar, 0),
            }}
          >
            {!editAvatar?.startsWith('data:image/') && (editName || 'Lớp mới')}
          </div>

          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--vd-mute)' }}>Tên lớp</div>
              <div style={{ fontSize: 19, fontWeight: 700 }}>{editName || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--vd-mute)' }}>Niên khóa</div>
              <div style={{ fontWeight: 600 }}>{editYear || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--vd-mute)' }}>Sĩ số</div>
              <div style={{ fontWeight: 600 }}>{students.length} học sinh</div>
            </div>

            {detailMode === 'edit' && (
              <div style={{ paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, color: 'var(--vd-mute)', marginBottom: 8 }}>Ảnh đại diện lớp</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {PRESET_AVATARS.map((grad, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setEditAvatar(grad)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: grad,
                        border: editAvatar === grad ? '2px solid var(--vd-ink)' : '2px solid transparent',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
                <label className="lq-btn lq-btn-secondary" style={{ width: '100%', minHeight: 34, fontSize: 13, cursor: 'pointer' }}>
                  <ImagePlus size={15} />
                  <span>Tải ảnh từ máy</span>
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }} />
                </label>
              </div>
            )}

            {!isCreatingNew && selectedClass && (
              <div style={{ marginTop: 6 }}>
                {!confirmArchive ? (
                  <button
                    className="lq-btn lq-btn-secondary"
                    style={{ width: '100%', color: 'var(--status-incident)' }}
                    onClick={() => setConfirmArchive(true)}
                  >
                    <Archive size={15} />
                    <span>Lưu trữ</span>
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="lq-btn lq-btn-danger" style={{ flex: 1, fontSize: 13 }} onClick={handleArchiveClass}>
                      Xác nhận lưu trữ
                    </button>
                    <button className="lq-btn lq-btn-secondary" style={{ fontSize: 13 }} onClick={() => setConfirmArchive(false)}>
                      Hủy
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="surface-card">
          {detailMode === 'edit' && (
            <form
              onSubmit={handleSaveClass}
              style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                paddingBottom: 16,
                marginBottom: 16,
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <label style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Tên lớp</div>
                <input
                  required
                  placeholder="Ví dụ: 10A1"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                />
              </label>
              <label style={{ width: 140 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Niên khóa</div>
                <input
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, paddingBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={editSelfEnroll}
                  onChange={(e) => setEditSelfEnroll(e.target.checked)}
                />
                Cho phép quét QR tự điền tên
              </label>
              <button type="submit" className="lq-btn lq-btn-primary" style={{ borderRadius: 10 }}>
                {isCreatingNew ? 'Tạo lớp' : 'Lưu thay đổi'}
              </button>
            </form>
          )}

          {!isCreatingNew && selectedClass && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>Danh sách học sinh ({students.length})</h3>
                {detailMode === 'edit' && (
                  <button
                    className="lq-btn lq-btn-primary"
                    style={{ borderRadius: 10 }}
                    onClick={handleOpenEnrollQr}
                    disabled={selectedClass.allow_self_enroll !== 1}
                  >
                    <QrCode size={16} />
                    <span>Mã QR điền tên</span>
                  </button>
                )}
              </div>

              {detailMode === 'edit' && (
                <form onSubmit={handleAddStudent} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  <input
                    placeholder="Nhập tên học sinh mới..."
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    style={{ flex: 1, padding: 9, borderRadius: 10, border: '1px solid #cbd5e1' }}
                  />
                  <button type="submit" className="lq-btn lq-btn-secondary" style={{ borderRadius: 10 }}>
                    + Thêm
                  </button>
                </form>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: 8 }}>#</th>
                    <th style={{ padding: 8 }}>Họ và tên</th>
                    <th style={{ padding: 8 }}>Tổng điểm</th>
                    <th style={{ padding: 8 }}>Thành tích</th>
                    {detailMode === 'edit' && <th style={{ padding: 8 }}>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, idx) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: 8 }}>{idx + 1}</td>
                      <td style={{ padding: 8, fontWeight: 600 }}>{s.full_name}</td>
                      <td style={{ padding: 8, color: 'var(--vd-blue)', fontWeight: 600 }}>{s.total_points}</td>
                      <td style={{ padding: 8 }}>
                        {(s.achievements || []).slice(0, 4).map((a, i) => (
                          <span key={i} title={a.title} style={{ marginRight: 4, display: 'inline-flex', alignItems: 'center' }}>
                            <Award size={15} color="var(--vd-gold)" />
                          </span>
                        ))}
                      </td>
                      {detailMode === 'edit' && (
                        <td style={{ padding: 8 }}>
                          <button
                            className="lq-btn lq-btn-danger"
                            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12, borderRadius: 8 }}
                            onClick={() => handleDeleteStudent(s.id)}
                          >
                            <Trash2 size={13} />
                            <span>Xóa</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={detailMode === 'edit' ? 5 : 4} style={{ padding: 24, textAlign: 'center', color: 'var(--vd-mute)' }}>
                        Chưa có học sinh trong lớp này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>

      {enrollQr && selectedClass && (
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
          onClick={() => setEnrollQr(null)}
        >
          <div className="surface-card" style={{ width: 380, textAlign: 'center', padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px' }}>Lớp {selectedClass.name}</h3>
            <img src={enrollQr.qrDataUrl} alt="Mã QR" style={{ width: 230, height: 230 }} />
            <div style={{ fontSize: 12, margin: '8px 0 16px', color: 'var(--vd-mute)', wordBreak: 'break-all' }}>
              {enrollQr.joinUrl}
            </div>
            <button className="lq-btn lq-btn-primary" style={{ borderRadius: 10 }} onClick={() => setEnrollQr(null)}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
