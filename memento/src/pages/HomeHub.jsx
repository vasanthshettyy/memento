import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Flame,
  Volume2,
  VolumeX,
  Cpu,
  Play,
  Info,
  ArrowLeft,
  LogOut,
  LayoutGrid,
  Trophy,
  BookOpen,
  User,
} from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { ProfileModal } from '../components/ProfileModal';
import { OrbitalLoader } from '../components/loaders/MementoLoaders';
import { MethodsPage } from './MethodsPage';
import { soundEngine } from '../audio/soundEngine';
import {
  getDeviceContext,
  recheckRefreshRate,
  subscribeDeviceContext,
} from '../utils/deviceTelemetry';
import { API_BASE } from '../utils/api';
import './HomeHub.css';

const LeaderboardsPage = lazy(() =>
  import('./LeaderboardsPage').then((m) => ({ default: m.LeaderboardsPage }))
);

function formatInputLabel(str) {
  if (!str || str === 'unknown') return 'Pointer';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

const GAME_CARDS = [
  {
    id: 'number_grid',
    title: 'Number Grid',
    desc: 'Tap ascending numbers under time pressure.',
    defaultConfig: { gameType: 'number_grid', mode: 'schulte', size: 25 },
    summaryKey: (input) => `number_grid:schulte_25:${input}`,
    stat1Label: 'Personal Best (5×5)',
    stat2Label: 'Consistency',
    formatStat1: (s) => (s ? `${(s.bestTimeMs / 1000).toFixed(2)}s` : '—'),
    formatStat2: (s) => (s ? (s.noiseFlag === 'Clean' || !s.noiseFlag ? 'Steady' : s.noiseFlag) : 'No runs'),
    details: {
      measures: 'Visual search speed and short-term spatial recall.',
      options: 'Classic Search & Memory Flip · 15, 25, 40, or 50 tiles.',
      scoring: 'Ranked by total completion time (lower is better). Pausing or switching tabs marks the run unranked.',
    },
  },
  {
    id: 'glow_fish',
    title: 'Glow Fish',
    desc: 'Repeat the lit fish sequence from memory.',
    defaultConfig: { gameType: 'glow_fish', mode: 'forward', startLength: 3 },
    summaryKey: (input) => `glow_fish:corsi_forward:${input}`,
    stat1Label: 'Max Span',
    stat2Label: 'Consistency',
    formatStat1: (s) => (s ? String(s.maxReliableSpan) : '—'),
    formatStat2: (s) => (s ? s.noiseFlag || 'Clean' : 'No runs'),
    details: {
      measures: 'Spatial working memory capacity forward and backward.',
      options: 'Forward & Reverse Sequence · 3 rounds per span (3–9 fish).',
      scoring: 'Ranked by highest reliable span passed before 3 strikes at a level.',
    },
  },
  {
    id: 'pair_match',
    title: 'Pair Match',
    desc: 'Flip two cards at a time and clear the board.',
    defaultConfig: { gameType: 'pair_match', theme: 'shapes', board: '4x4' },
    summaryKey: (input) => `pair_match:shapes_4x4:${input}`,
    stat1Label: 'Personal Best (4×4)',
    stat2Label: 'Consistency',
    formatStat1: (s) => (s ? `${(s.bestTimeMs / 1000).toFixed(2)}s` : '—'),
    formatStat2: (s) => (s ? (s.noiseFlag === 'Clean' || !s.noiseFlag ? 'Steady' : s.noiseFlag) : 'No runs'),
    details: {
      measures: 'Visual pattern memory and move efficiency.',
      options: 'Shapes, Numbers, or Letters · 4×3, 4×4, or 6×4 boards.',
      scoring: 'Ranked by total moves taken to clear all pairs (fewer is better).',
    },
  },
  {
    id: 'stroop_test',
    title: 'Stroop Test',
    desc: 'Tap the ink color, not the written word.',
    defaultConfig: { gameType: 'stroop_test', mode: 'classic', size: 25 },
    summaryKey: (input) => `stroop_test:classic_25:${input}`,
    stat1Label: 'Personal Best (25)',
    stat2Label: 'Consistency',
    formatStat1: (s) => (s ? `${(s.bestTimeMs / 1000).toFixed(2)}s` : '—'),
    formatStat2: (s) => (s ? (s.noiseFlag === 'Clean' || !s.noiseFlag ? 'Steady' : s.noiseFlag) : 'No runs'),
    details: {
      measures: 'Selective attention and cognitive interference control.',
      options: 'Classic Mix or All Incongruent · 15, 25, or 40 trials.',
      scoring: 'Unranked personal stats only (tracks reaction time, interference ms, and accuracy).',
    },
  },
];

const CARD_ACCENTS = {
  number_grid: '#56b4e9',
  glow_fish: '#009e73',
  pair_match: '#e69f00',
  stroop_test: '#cc79a7',
};

const SHORT_LABELS = {
  number_grid: 'Grid',
  glow_fish: 'Fish',
  pair_match: 'Pairs',
  stroop_test: 'Stroop',
};

function CardPreview({ id }) {
  if (id === 'number_grid') {
    return (
      <div className="mini-grid">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => (
          <div key={n} className="mini-cell" style={{ '--i': i }}>
            {n}
          </div>
        ))}
      </div>
    );
  }
  if (id === 'glow_fish') {
    return (
      <svg width="220" height="88" viewBox="0 0 220 88" fill="none">
        <circle cx="52" cy="44" r="18" stroke="rgba(86,180,233,0.18)" strokeWidth="1" />
        <circle cx="114" cy="30" r="14" stroke="rgba(0,158,115,0.18)" strokeWidth="1" />
        <circle cx="166" cy="54" r="16" stroke="rgba(230,159,0,0.16)" strokeWidth="1" />
        <g className="fish-drift-1">
          <ellipse cx="52" cy="44" rx="11" ry="6" fill="#56b4e9" fillOpacity="0.85" />
          <polygon points="40,44 33,39 33,49" fill="#56b4e9" fillOpacity="0.7" />
        </g>
        <g className="fish-drift-2">
          <ellipse cx="114" cy="30" rx="10" ry="5.5" fill="#009e73" fillOpacity="0.85" />
          <polygon points="103,30 96,25 96,35" fill="#009e73" fillOpacity="0.7" />
        </g>
        <g className="fish-drift-3">
          <ellipse cx="166" cy="54" rx="10" ry="5.5" fill="#e69f00" fillOpacity="0.85" />
          <polygon points="155,54 148,49 148,59" fill="#e69f00" fillOpacity="0.7" />
        </g>
      </svg>
    );
  }
  if (id === 'pair_match') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 28px)', gap: '6px' }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mini-cell" style={{ '--i': i, width: '28px', height: '28px' }}>
            ?
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: '6px' }}>
      <span style={{ fontSize: '1.35rem', fontWeight: 800, letterSpacing: '0.08em', color: '#38bdf8' }}>
        RED
      </span>
      <div style={{ display: 'flex', gap: '8px' }}>
        {['#ef4444', '#38bdf8', '#22c55e', '#f59e0b'].map((hex) => (
          <span
            key={hex}
            style={{ width: '10px', height: '10px', borderRadius: '50%', background: hex, opacity: 0.85 }}
          />
        ))}
      </div>
    </div>
  );
}

export function HomeHub({ user, summary, onLogout, onUserUpdated, onLaunchGame }) {
  const [activeTab, setActiveTab] = useState('hub');
  const [flippedCard, setFlippedCard] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [hwOpen, setHwOpen] = useState(false);
  const navTabRefs = useRef({});
  const [navLens, setNavLens] = useState({ x: 0, w: 0 });
  const [hwInfo, setHwInfo] = useState(() => {
    const ctx = getDeviceContext();
    return {
      hz: ctx.refreshRateHz,
      input: ctx.inputType,
      frameMs: Number((1000 / ctx.refreshRateHz).toFixed(2)),
    };
  });

  useEffect(() => {
    return subscribeDeviceContext((ctx) => {
      setHwInfo({
        hz: ctx.refreshRateHz,
        input: ctx.inputType,
        frameMs: Number((1000 / ctx.refreshRateHz).toFixed(2)),
      });
    });
  }, []);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, [activeTab]);

  useLayoutEffect(() => {
    const measure = () => {
      const btn = navTabRefs.current[activeTab];
      if (!btn) return;
      const x = btn.offsetLeft;
      const w = btn.offsetWidth;
      setNavLens((prev) => (prev.x === x && prev.w === w ? prev : { x, w }));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeTab]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleRecheckTiming = async () => {
    const res = await recheckRefreshRate();
    setHwInfo((prev) => ({ ...prev, hz: res.refreshRateHz, frameMs: res.frameMs }));
  };

  const handleCardPointerMove = (e) => {
    if (window.innerWidth < 768) return;
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x}px`);
    card.style.setProperty('--mouse-y', `${y}px`);
    const rx = ((y / rect.height) - 0.5) * -4;
    const ry = ((x / rect.width) - 0.5) * 4;
    card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  };

  const handleCardPointerLeave = (e) => {
    e.currentTarget.style.transform = '';
  };

  const mobileTabs = [
    { id: 'hub', label: 'Hub', Icon: LayoutGrid },
    { id: 'leaderboards', label: 'Boards', Icon: Trophy },
    { id: 'methods', label: 'Methods', Icon: BookOpen },
  ];
  const activeMobileIdx = Math.max(0, mobileTabs.findIndex((t) => t.id === activeTab));

  return (
    <div className="hub-page">
      <header className="hub-topbar hub-header">
        <div className="hub-topbar-left">
          <div className="hub-brand">
            <svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="16" fill="#16181f" />
              <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="2" />
              <path d="M16 44V20L32 34L48 20V44" stroke="#F4EFE6" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="32" cy="18" r="3" fill="#56B4E9" />
            </svg>
            <span>Memento</span>
          </div>
          <nav className="hub-nav" aria-label="Primary">
            <span
              className="desktop-nav-lens"
              aria-hidden="true"
              style={
                navLens.w > 0
                  ? { transform: `translate3d(${navLens.x}px, 0, 0)`, width: `${navLens.w}px` }
                  : undefined
              }
            />
            {[
              { id: 'hub', label: 'Hub' },
              { id: 'leaderboards', label: 'Leaderboards' },
              { id: 'methods', label: 'How It Works' },
            ].map((tab) => (
              <button
                key={tab.id}
                ref={(el) => {
                  navTabRefs.current[tab.id] = el;
                }}
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setActiveTab(tab.id);
                }}
                className={`hub-nav-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="hub-topbar-right">
          <div className="hw-pill-wrap">
            <button
              type="button"
              className="hw-pill"
              onClick={() => setHwOpen((o) => !o)}
              aria-expanded={hwOpen}
            >
              <Cpu size={14} />
              <span>{hwInfo.hz}Hz · {formatInputLabel(hwInfo.input)}</span>
            </button>

            {hwOpen && (
              <div className="liquid-glass hw-popover">
                <div style={{ color: 'var(--text-muted)' }}>
                  Frame time: <strong style={{ color: 'var(--text-primary)' }}>{hwInfo.frameMs} ms</strong>
                </div>
                <TactileButton
                  variant="secondary"
                  onPress={handleRecheckTiming}
                  style={{ padding: '8px 12px', fontSize: '0.8rem' }}
                >
                  Recheck Timing
                </TactileButton>
              </div>
            )}
          </div>

          <div className="streak-pill" title="Daily streak">
            <Flame size={14} />
            <span>{user?.streak?.current ?? 0}d</span>
          </div>

          {user ? (
            <button type="button" className="user-avatar-btn" onClick={() => setProfileOpen(true)} title="Edit profile" aria-label="Open profile">
              {user.avatar && <img src={user.avatar} alt="" className="user-avatar-img" />}
              <span>{user.name?.split(' ')[0] || 'Account'}</span>
            </button>
          ) : (
            <TactileButton
              variant="glass"
              className="desktop-link-google"
              onPress={() => {
                window.location.href = `${API_BASE}/api/auth/google`;
              }}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              Link Google
            </TactileButton>
          )}

          <TactileButton
            variant="glass"
            className="hub-mute-btn"
            onPress={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            style={{ padding: '7px 10px' }}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </TactileButton>

          <div className="mobile-account-wrap">
            <button
              type="button"
              className="mobile-account-btn"
              onClick={() => {
                if (user) {
                  setMobileMenuOpen(false);
                  setProfileOpen(true);
                } else {
                  setMobileMenuOpen((o) => !o);
                }
              }}
              aria-expanded={user ? profileOpen : mobileMenuOpen}
              aria-label={user ? 'Open profile' : 'Device and account menu'}
            >
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="user-avatar-img" />
              ) : (
                <User size={15} />
              )}
              <span>{user ? (user.name?.split(' ')[0] || 'Account') : 'Guest'}</span>
            </button>

            {mobileMenuOpen && (
              <div className="liquid-glass mobile-account-popover">
                <div className="mobile-popover-hw">
                  <div className="mobile-popover-hw-row">
                    <Cpu size={14} />
                    <span>{hwInfo.hz}Hz · {formatInputLabel(hwInfo.input)}</span>
                  </div>
                  <span className="mobile-popover-meta">Frame {hwInfo.frameMs} ms</span>
                </div>
                <TactileButton
                  variant="secondary"
                  onPress={handleRecheckTiming}
                  style={{ padding: '8px 12px', fontSize: '0.8rem', width: '100%' }}
                >
                  Recheck Timing
                </TactileButton>

                {user ? (
                  <>
                    <div className="mobile-popover-user">
                      <span className="mobile-popover-handle">@{user.handle || 'player'}</span>
                      <button
                        type="button"
                        className="mobile-popover-edit"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setProfileOpen(true);
                        }}
                      >
                        Edit profile
                      </button>
                    </div>
                    <TactileButton
                      variant="glass"
                      onPress={() => {
                        setMobileMenuOpen(false);
                        onLogout?.();
                      }}
                      style={{ padding: '8px 12px', fontSize: '0.82rem', width: '100%' }}
                    >
                      <LogOut size={14} />
                      Logout
                    </TactileButton>
                  </>
                ) : (
                  <TactileButton
                    variant="primary"
                    onPress={() => {
                      window.location.href = `${API_BASE}/api/auth/google`;
                    }}
                    style={{ padding: '8px 12px', fontSize: '0.82rem', width: '100%' }}
                  >
                    Link Google
                  </TactileButton>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {activeTab === 'leaderboards' ? (
        <Suspense fallback={<OrbitalLoader label="Loading boards" />}>
          <LeaderboardsPage isGuest={!user} />
        </Suspense>
      ) : activeTab === 'methods' ? (
        <MethodsPage />
      ) : (
        <main className="hub-main">
          <section className="desktop-hub-hero" aria-label="Session overview">
            <div className="desktop-hero-copy">
              <span className="desktop-hero-eyebrow">
                <span className="desktop-hero-dot" aria-hidden="true" />
                COGNITIVE BASELINE LAB · SESSION READY
              </span>
              <h1 className="desktop-hero-title">
                Measure attention, span, and interference.
              </h1>
              <p className="desktop-hero-meta">
                Calibrated for <strong>{hwInfo.hz}Hz</strong> · {formatInputLabel(hwInfo.input)} ({hwInfo.frameMs} ms frame)
              </p>
            </div>

            <div className="desktop-matrix" role="list" aria-label="Domain readiness">
              {GAME_CARDS.map((card, idx) => {
                const saved = summary?.bests?.[card.summaryKey(hwInfo.input)];
                const accent = CARD_ACCENTS[card.id] || '#56b4e9';
                return (
                  <button
                    key={card.id}
                    type="button"
                    role="listitem"
                    className="desktop-matrix-cell"
                    style={{ '--cell-accent': accent }}
                    onClick={() => onLaunchGame?.(card.defaultConfig)}
                  >
                    <span className="desktop-matrix-top">
                      <span className="desktop-matrix-idx">0{idx + 1}</span>
                      <span className={`desktop-matrix-status ${saved ? 'is-ready' : ''}`} />
                    </span>
                    <span className="desktop-matrix-name">{SHORT_LABELS[card.id]}</span>
                    <span className="desktop-matrix-val">{card.formatStat1(saved)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="hub-grid">
            {GAME_CARDS.map((card, idx) => {
              const isFlipped = flippedCard === card.id;
              const saved = summary?.bests?.[card.summaryKey(hwInfo.input)];
              const accent = CARD_ACCENTS[card.id] || '#56b4e9';

              return (
                <article
                  key={card.id}
                  className="liquid-glass game-card"
                  style={{ '--card-accent': accent }}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={handleCardPointerLeave}
                >
                {isFlipped ? (
                  <div className="card-details-body">
                    <div>
                      <h2 className="card-title">{card.title}</h2>
                      <p className="card-desc">{card.desc}</p>
                    </div>

                    <div className="card-detail-block">
                      <span className="card-detail-label">Measures</span>
                      <span style={{ color: 'var(--text-primary)' }}>{card.details.measures}</span>
                    </div>

                    <div className="card-detail-block">
                      <span className="card-detail-label">Modes &amp; Levels</span>
                      <span style={{ color: 'var(--text-primary)' }}>{card.details.options}</span>
                    </div>

                    <div className="card-detail-block">
                      <span className="card-detail-label">Scoring</span>
                      <span style={{ color: 'var(--text-muted)' }}>{card.details.scoring}</span>
                    </div>

                    <div className="card-actions" style={{ marginTop: 'auto' }}>
                      <TactileButton
                        variant="primary"
                        onPress={() => onLaunchGame?.(card.defaultConfig)}
                      >
                        <Play size={16} />
                        Launch
                      </TactileButton>
                      <TactileButton
                        variant="glass"
                        onPress={() => setFlippedCard(null)}
                      >
                        <ArrowLeft size={15} />
                        Back
                      </TactileButton>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="card-preview" aria-hidden="true">
                      <span className="desktop-card-index">0{idx + 1}</span>
                      <CardPreview id={card.id} />
                    </div>

                    <div>
                      <h2 className="card-title">{card.title}</h2>
                      <p className="card-desc">{card.desc}</p>
                    </div>

                    <div className="stats-row">
                      <div>
                        <span className="stat-label">{card.stat1Label}</span>
                        <span className="stat-value">{card.formatStat1(saved)}</span>
                      </div>
                      <div>
                        <span className="stat-label">{card.stat2Label}</span>
                        <span className="stat-value">{card.formatStat2(saved)}</span>
                      </div>
                    </div>

                    <div className="card-actions">
                      <TactileButton
                        variant="primary"
                        onPress={() => onLaunchGame?.(card.defaultConfig)}
                      >
                        <Play size={16} />
                        Launch
                      </TactileButton>
                      <TactileButton
                        variant="glass"
                        onPress={() => setFlippedCard(card.id)}
                        aria-label={`${card.title} details`}
                      >
                        <Info size={15} />
                        Details
                      </TactileButton>
                    </div>
                  </>
                )}
              </article>
            );
          })}
          </div>
        </main>
      )}

      {profileOpen && user && (
        <ProfileModal
          user={user}
          hwInfo={hwInfo}
          inputLabel={formatInputLabel(hwInfo.input)}
          onRecheckTiming={handleRecheckTiming}
          onClose={() => setProfileOpen(false)}
          onUserUpdated={onUserUpdated}
          onLogout={() => {
            setProfileOpen(false);
            onLogout?.();
          }}
        />
      )}

      <nav
        className="mobile-bottom-dock"
        role="tablist"
        aria-label="Mobile navigation"
        style={{ '--active-idx': activeMobileIdx }}
      >
        <span className="mobile-dock-lens" aria-hidden="true" />
        {mobileTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => {
              soundEngine.playTap();
              setMobileMenuOpen(false);
              setActiveTab(id);
            }}
            className={`mobile-dock-tab ${activeTab === id ? 'is-active' : ''}`}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
