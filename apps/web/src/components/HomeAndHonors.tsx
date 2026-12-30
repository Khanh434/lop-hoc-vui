import React, { useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ArrowDown,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  Mic,
  Palette,
  PlayCircle,
  Rocket,
  Sparkles,
  Sprout,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClassRecord, MinigameManifest } from '@lan-quiz/shared';
import { apiFetch } from '../lib/api';

interface HonorsResponse {
  leaderboard: Array<{
    studentId: string;
    fullName: string;
    className: string;
    points: number;
    sessionsCount: number;
    achievementCount: number;
  }>;
  highlights: {
    topScorer: { fullName: string; points: number; className: string } | null;
    mostActive: { fullName: string; sessionsCount: number; className?: string } | null;
    mostBadges: { fullName: string; achievementCount: number; className?: string } | null;
    totalParticipants: number;
  };
  milestones: Array<{
    id: string;
    title: string;
    badge: string;
    created_at: string;
    game_id: string;
    studentName: string;
    className: string;
  }>;
}

const ORB_ICONS = [
  BookOpen,
  Rocket,
  Palette,
  Users,
  Brain,
  Trophy,
  Mic,
  Sprout,
];

function stripVietnamese(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function getTimeGreeting(teacherName: string): string {
  const hour = new Date().getHours();
  const display = teacherName.trim() || 'thầy/cô';
  if (hour >= 5 && hour < 11) return `Chào buổi sáng, ${display}!`;
  if (hour >= 11 && hour < 14) return `Chào buổi trưa, ${display}!`;
  if (hour >= 14 && hour < 18) return `Chào buổi chiều, ${display}!`;
  return `Chào buổi tối, ${display}!`;
}

export const HomeAndHonors: React.FC<{
  teacherName: string;
  reducedMotion: boolean;
  socket: Socket | null;
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  targetSection: 'home' | 'honors';
  scrollRequestKey: number;
  onVisibleSectionChange: (sec: 'home' | 'honors') => void;
  onNavigate: (tab: 'live' | 'classes' | 'miniapps' | 'history', openAiModal?: boolean) => void;
}> = ({
  teacherName,
  reducedMotion,
  socket,
  scrollContainerRef,
  targetSection,
  scrollRequestKey,
  onVisibleSectionChange,
  onNavigate,
}) => {
  const heroRef = useRef<HTMLElement | null>(null);
  const honorsRef = useRef<HTMLDivElement | null>(null);
  const threadSvgRef = useRef<SVGSVGElement | null>(null);
  const threadPathRef = useRef<SVGPathElement | null>(null);
  const partyFiredRef = useRef(false);

  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [miniapps, setMiniapps] = useState<MinigameManifest[]>([]);
  const [classId, setClassId] = useState('ALL');
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('all');
  const [gameId, setGameId] = useState('ALL');
  const [data, setData] = useState<HonorsResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (scrollRequestKey === 0) return;
    const el = targetSection === 'honors' ? honorsRef.current : heroRef.current;
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [targetSection, scrollRequestKey, reducedMotion]);

  const loadFilters = () => {
    Promise.all([
      apiFetch<ClassRecord[]>('/api/classes'),
      apiFetch<MinigameManifest[]>('/api/miniapps'),
    ])
      .then(([cls, mgs]) => {
        setClasses(cls);
        setMiniapps(mgs);
      })
      .catch(() => {});
  };

  const loadHonors = () => {
    const q = new URLSearchParams({ classId, period, gameId });
    apiFetch<HonorsResponse>(`/api/honors?${q.toString()}`)
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    loadFilters();
  }, []);

  useEffect(() => {
    loadHonors();
  }, [classId, period, gameId]);

  useEffect(() => {
    if (!socket) return;
    const onRefresh = () => {
      loadFilters();
      loadHonors();
    };
    socket.on('data:history_changed', onRefresh);
    socket.on('data:classes_changed', onRefresh);
    return () => {
      socket.off('data:history_changed', onRefresh);
      socket.off('data:classes_changed', onRefresh);
    };
  }, [socket, classId, period, gameId]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const drawThread = () => {
      const root = honorsRef.current;
      const svg = threadSvgRef.current;
      const pathEl = threadPathRef.current;
      if (!root || !svg || !pathEl) return;

      const w = root.clientWidth;
      const h = root.offsetHeight;
      const v = container.clientHeight || window.innerHeight;
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));

      let d = `M${w / 2} ${v * 0.75}`;
      for (let y = v * 0.75, i = 0; y < h - v; y += v, i++) {
        const x = i % 2 ? w * 0.08 : w * 0.92;
        d += `C${x} ${y + v * 0.3} ${x} ${y + v * 0.7} ${w / 2} ${y + v}`;
      }
      pathEl.setAttribute('d', d);
    };

    const tick = () => {
      if (honorsRef.current) {
        const honorsTop = honorsRef.current.offsetTop;
        const scrollMid = container.scrollTop + container.clientHeight * 0.38;
        onVisibleSectionChange(scrollMid >= honorsTop ? 'honors' : 'home');
      }

      const containerRect = container.getBoundingClientRect();
      const vh = container.clientHeight || window.innerHeight;
      const scenes = honorsRef.current?.querySelectorAll<HTMLElement>('.vd-scene') || [];

      scenes.forEach((s) => {
        const r = s.getBoundingClientRect();
        const relTop = r.top - containerRect.top;
        const denom = Math.max(1, r.height - vh);
        const p = reducedMotion ? 1 : Math.max(0, Math.min(1, -relTop / denom));
        s.style.setProperty('--p', String(p));

        const numEl = s.querySelector<HTMLElement>('[data-to]');
        if (numEl) {
          const target = Number(numEl.dataset.to || 0);
          numEl.textContent = String(Math.round(target * Math.min(1, p * 1.4)));
        }

        if (s.id === 'vd-top') {
          s.querySelectorAll<HTMLElement>('.vd-col').forEach((col) => {
            const at = Number(col.dataset.at || 0);
            col.classList.toggle('on', p >= at);
          });
          if (p > 0.56 && !partyFiredRef.current && !reducedMotion && r.bottom > containerRect.top) {
            partyFiredRef.current = true;
            confetti({ particleCount: 85, spread: 75, origin: { y: 0.65 } });
          }
          if (p < 0.38) {
            partyFiredRef.current = false;
          }
        }
      });

      const root = honorsRef.current;
      const pathEl = threadPathRef.current;
      if (root && pathEl) {
        const progress = Math.max(
          0,
          Math.min(1, (container.scrollTop - root.offsetTop + vh) / Math.max(1, root.offsetHeight))
        );
        pathEl.style.strokeDashoffset = String(1 - progress);
      }
    };

    drawThread();
    tick();

    let rafPending = false;
    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(() => {
          tick();
          rafPending = false;
        });
      }
    };

    const onResize = () => drawThread();
    container.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      container.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [scrollContainerRef, reducedMotion, data, onVisibleSectionChange]);

  useEffect(() => {
    const listItems = honorsRef.current?.querySelectorAll<HTMLLIElement>('.vd-list li') || [];
    if (listItems.length === 0) return;

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add('seen');
        });
      },
      { root: scrollContainerRef.current, threshold: 0.1 }
    );
    listItems.forEach((li) => obs.observe(li));
    return () => obs.disconnect();
  }, [data, scrollContainerRef]);

  const leaderboard = data?.leaderboard || [];
  const top1 = leaderboard[0];
  const top2 = leaderboard[1];
  const top3 = leaderboard[2];
  const maxPoints = Math.max(1, top1?.points || 100);

  const topScorer = data?.highlights.topScorer;
  const mostActive = data?.highlights.mostActive;
  const mostBadges = data?.highlights.mostBadges;
  const latestMilestone = data?.milestones[0];

  const r1Text = `${mostActive?.fullName || 'Lớp mình'} ✦ `.repeat(10);
  const r2Text = `hăng hái ✦ nhiệt tình ✦ `.repeat(8);

  const hasSearchMatch =
    !searchQuery.trim() ||
    leaderboard.some((r) => stripVietnamese(r.fullName).includes(stripVietnamese(searchQuery)));

  return (
    <div className="home-honors-unified">
      {/* REGION 1: HERO (TRANG CHỦ) */}
      <section ref={heroRef} className="hero-section">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}
        >
          <h1 className="hero-greeting">{getTimeGreeting(teacherName)}</h1>

          <div className="hero-actions-grid">
            <button className="hero-action-card" onClick={() => onNavigate('live')}>
              <PlayCircle size={28} color="var(--vd-blue)" />
              <strong style={{ fontSize: 17 }}>Vào Phòng Thi</strong>
              <span style={{ fontSize: 13, color: 'var(--vd-mute)' }}>
                Bắt đầu hoạt động trực tiếp
              </span>
            </button>

            <button className="hero-action-card" onClick={() => onNavigate('classes')}>
              <UserPlus size={28} color="var(--status-live)" />
              <strong style={{ fontSize: 17 }}>Thêm Lớp</strong>
              <span style={{ fontSize: 13, color: 'var(--vd-mute)' }}>
                Quản lý danh sách & QR
              </span>
            </button>

            <button className="hero-action-card" onClick={() => onNavigate('miniapps', true)}>
              <Sparkles size={28} color="var(--vd-gold)" />
              <strong style={{ fontSize: 17 }}>Tạo Trò Chơi Với AI</strong>
              <span style={{ fontSize: 13, color: 'var(--vd-mute)' }}>
                Mẫu gợi ý & tài liệu API
              </span>
            </button>

            <button className="hero-action-card" onClick={() => onNavigate('history')}>
              <BarChart3 size={28} color="var(--vd-vio)" />
              <strong style={{ fontSize: 17 }}>Lịch sử</strong>
              <span style={{ fontSize: 13, color: 'var(--vd-mute)' }}>
                Bảng điểm & nhật ký buổi học
              </span>
            </button>
          </div>

          <button
            className="lq-btn lq-btn-secondary"
            style={{ marginTop: 40, borderRadius: 999 }}
            onClick={() =>
              honorsRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
            }
          >
            <ArrowDown size={16} />
            <span>Vinh Danh lớp mình</span>
          </button>
        </motion.div>
      </section>

      {/* REGION 2: VINH DANH LỚP MÌNH (SCROLLYTELLING) */}
      <div ref={honorsRef} className="vd-root">
        <svg ref={threadSvgRef} className="vd-thread" aria-hidden="true">
          <defs>
            <linearGradient id="vd-lg" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#3d8bfd" />
              <stop offset=".5" stopColor="#8b6cf6" />
              <stop offset="1" stopColor="#ff8f7a" />
            </linearGradient>
          </defs>
          <path
            ref={threadPathRef}
            fill="none"
            stroke="url(#vd-lg)"
            strokeWidth="5"
            pathLength="1"
            strokeDasharray="1"
          />
        </svg>

        <header className="vd-header">
          <h1>
            Vinh Danh
            <br />
            <span className="vd-gt">lớp mình</span>
          </h1>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 24 }}>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              style={{ padding: '8px 14px', borderRadius: 999, border: '1px solid #cbd5e1', background: '#fff' }}
            >
              <option value="ALL">Tất cả lớp</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as 'week' | 'month' | 'all')}
              style={{ padding: '8px 14px', borderRadius: 999, border: '1px solid #cbd5e1', background: '#fff' }}
            >
              <option value="all">Toàn thời gian</option>
              <option value="week">7 ngày qua</option>
              <option value="month">30 ngày qua</option>
            </select>
            <select
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              style={{ padding: '8px 14px', borderRadius: 999, border: '1px solid #cbd5e1', background: '#fff' }}
            >
              <option value="ALL">Tất cả trò chơi</option>
              {miniapps.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        </header>

        {leaderboard.length === 0 ? (
          <div style={{ padding: '24px 24px 120px', maxWidth: 560, margin: '0 auto', position: 'relative', zIndex: 1 }}>
            <div className="surface-card empty-state">
              <Trophy size={40} opacity={0.45} />
              <h3 style={{ margin: 0, color: 'var(--vd-ink)' }}>Chưa có dữ liệu vinh danh</h3>
              <button className="lq-btn lq-btn-primary" style={{ marginTop: 8 }} onClick={() => onNavigate('live')}>
                Mở Phòng Thi ngay
              </button>
            </div>
          </div>
        ) : (
          <>
            <section className="vd-scene">
              <div className="vd-stage">
                <h2>Dẫn đầu điểm số</h2>
                <div className="vd-score" data-to={topScorer?.points ?? 0}>
                  0
                </div>
                <h3 className="vd-name">{topScorer?.fullName || '—'}</h3>
                {topScorer?.className && (
                  <p style={{ color: 'var(--vd-mute)' }}>Lớp {topScorer.className}</p>
                )}
              </div>
            </section>

            <section className="vd-scene">
              <div className="vd-stage">
                <div className="vd-rib vd-r1">{r1Text}</div>
                <h2>Tích cực nhất</h2>
                <h3 className="vd-name vd-gt">{mostActive?.fullName || '—'}</h3>
                <p style={{ color: 'var(--vd-mute)', fontSize: 18 }}>
                  {mostActive?.sessionsCount ?? 0} buổi tham gia
                </p>
                <div className="vd-rib vd-r2">{r2Text}</div>
              </div>
            </section>

            <section className="vd-scene">
              <div className="vd-stage">
                <h2>Bộ sưu tập huy hiệu</h2>
                <h3 className="vd-name">{mostBadges?.fullName || top1?.fullName || '—'}</h3>
                <p style={{ color: 'var(--vd-mute)', fontSize: 18 }}>
                  {mostBadges?.achievementCount ?? 0} thành tích
                </p>
                {ORB_ICONS.map((IconComp, i) => (
                  <span
                    key={i}
                    className="vd-orb"
                    style={{ '--i': i } as React.CSSProperties}
                  >
                    <IconComp size={26} />
                  </span>
                ))}
              </div>
            </section>

            <section className="vd-scene">
              <div className="vd-stage">
                <h2>Cột mốc nổi bật</h2>
                <h3 className="vd-name vd-gt">
                  {latestMilestone?.studentName || top1?.fullName || '—'}
                </h3>
                <svg className="vd-climb" viewBox="0 0 900 260" aria-hidden="true">
                  <path
                    pathLength="1"
                    d="M10 240C160 230 190 180 300 190S450 110 560 130S760 70 890 15"
                  />
                </svg>
                <p style={{ color: 'var(--vd-mute)', fontSize: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Award size={18} color="var(--vd-gold)" />
                  <span>
                    {latestMilestone
                      ? `${latestMilestone.title} (Lớp ${latestMilestone.className})`
                      : `${data?.highlights.totalParticipants ?? 0} học sinh đã ghi điểm`}
                  </span>
                </p>
              </div>
            </section>

            <section className="vd-scene vd-top" id="vd-top">
              <div className="vd-stage">
                <h2>Ba người dẫn đầu</h2>
                <div className="vd-podium">
                  <div className="vd-col" data-at=".3">
                    <h3>{top2?.fullName || '—'}</h3>
                    <p>{top2 ? `${top2.points} điểm` : '—'}</p>
                    <div
                      className="vd-pillar"
                      style={{ '--h': '30vh', '--c': '#8fb8ff' } as React.CSSProperties}
                    >
                      2
                    </div>
                  </div>
                  <div className="vd-col" data-at=".55">
                    <h3 className="vd-gt">{top1?.fullName || '—'}</h3>
                    <p>{top1 ? `${top1.points} điểm` : '—'}</p>
                    <div
                      className="vd-pillar"
                      style={{ '--h': '42vh', '--c': 'var(--vd-gold)' } as React.CSSProperties}
                    >
                      1
                    </div>
                  </div>
                  <div className="vd-col" data-at=".08">
                    <h3>{top3?.fullName || '—'}</h3>
                    <p>{top3 ? `${top3.points} điểm` : '—'}</p>
                    <div
                      className="vd-pillar"
                      style={{ '--h': '22vh', '--c': '#ffab99' } as React.CSSProperties}
                    >
                      3
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="vd-board">
              <h2>Cả lớp mình</h2>
              <input
                className="vd-search"
                type="search"
                placeholder="Gõ tên để tìm bạn"
                aria-label="Tìm tên"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {!hasSearchMatch ? (
                <div className="surface-card empty-state" style={{ padding: 28 }}>
                  <div>Không tìm thấy học sinh phù hợp.</div>
                  <button className="lq-btn lq-btn-secondary" onClick={() => setSearchQuery('')}>
                    Xóa tìm kiếm
                  </button>
                </div>
              ) : (
                <ol className="vd-list">
                  {leaderboard.map((row, idx) => {
                    const widthPct = Math.max(8, Math.round((row.points / maxPoints) * 100));
                    const isDim =
                      searchQuery.trim().length > 0 &&
                      !stripVietnamese(row.fullName).includes(stripVietnamese(searchQuery));
                    return (
                      <li
                        key={row.studentId}
                        className={isDim ? 'dim' : ''}
                        style={{ '--w': `${widthPct}%` } as React.CSSProperties}
                      >
                        <b>{idx + 1}</b>
                        <span>
                          {row.fullName}{' '}
                          <small style={{ color: 'var(--vd-mute)', fontSize: 13 }}>
                            ({row.className})
                          </small>
                        </span>
                        <span style={{ fontWeight: 700 }}>{row.points}</span>
                        <i />
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
