import { useState } from 'react';
import { Flame, Volume2, VolumeX, Cpu, Play, LogOut } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { LabLog } from './LabLog';
import { MethodsPage } from './MethodsPage';
import { soundEngine } from '../audio/soundEngine';
import { getDeviceContext, recheckRefreshRate } from '../utils/deviceTelemetry';
import './HomeHub.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const GRID_STATS = {
  schulte: {
    15: { best: '11.4s', noise: 'Clean' },
    25: { best: '24.8s', noise: 'Clean' },
    40: { best: '43.1s', noise: 'Moderate' },
    50: { best: '—', noise: 'No runs' },
  },
  recall: {
    15: { best: '14.2s', noise: 'Clean' },
    25: { best: '31.5s', noise: 'Clean' },
    40: { best: '—', noise: 'No runs' },
    50: { best: '—', noise: 'No runs' },
  },
};

const FISH_STATS = {
  forward: { maxSpan: '7', consistency: '88%' },
  reverse: { maxSpan: '5', consistency: '82%' },
};

function capitalize(str) {
  if (!str || str === 'unknown') return 'Mouse';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function HomeHub({ user, summary, onLogout, onLaunchGame }) {
  const [activeTab, setActiveTab] = useState('hub');
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [hwOpen, setHwOpen] = useState(false);
  const [hwInfo, setHwInfo] = useState(() => {
    const ctx = getDeviceContext();
    return {
      hz: ctx.refreshRateHz,
      input: ctx.inputType,
      frameMs: Number((1000 / ctx.refreshRateHz).toFixed(2)),
      viewportWidth: ctx.viewportWidth,
    };
  });

  const [gridMode, setGridMode] = useState('schulte');
  const [gridSize, setGridSize] = useState(25);
  const [fishMode, setFishMode] = useState('forward');
  const [fishStartLength, setFishStartLength] = useState(3);
  const [pairTheme, setPairTheme] = useState('shapes');
  const [pairBoard, setPairBoard] = useState('4x4');

  const isNarrow = hwInfo.viewportWidth > 0 && hwInfo.viewportWidth < 360;
  const gridSizes = isNarrow ? [15, 25, 40] : [15, 25, 40, 50];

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

  const summaryKey = `number_grid:${gridMode}_${gridSize}:${hwInfo.input}`;
  const savedGrid = summary?.bests?.[summaryKey];
  const currentGridStat = savedGrid
    ? {
        best: `${(savedGrid.bestTimeMs / 1000).toFixed(2)}s`,
        noise: savedGrid.noiseFlag || 'Clean',
      }
    : GRID_STATS[gridMode][gridSize] || { best: '—', noise: 'No runs' };
  const currentFishStat = FISH_STATS[fishMode];
  const pairSummaryKey = `pair_match:${pairTheme}_${pairBoard}:${hwInfo.input}`;
  const savedPair = summary?.bests?.[pairSummaryKey];
  const currentPairStat = savedPair
    ? {
        best: `${(savedPair.bestTimeMs / 1000).toFixed(2)}s`,
        noise: savedPair.noiseFlag || 'Clean',
      }
    : { best: '—', noise: 'No runs' };

  return (
    <div className="hub-page">
      <header className="hub-topbar">
        <div className="hub-topbar-left">
          <div className="hub-brand">Memento</div>
          <nav className="hub-nav" aria-label="Primary">
            {[
              { id: 'hub', label: 'Hub' },
              { id: 'log', label: 'Lab Log' },
              { id: 'methods', label: 'Methods' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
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
              <span>{hwInfo.hz}Hz · {capitalize(hwInfo.input)}</span>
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
            <button type="button" className="user-avatar-btn" onClick={onLogout} title="Sign out">
              {user.avatar && <img src={user.avatar} alt="" className="user-avatar-img" />}
              <span>{user.name?.split(' ')[0] || 'Account'}</span>
              <LogOut size={13} style={{ color: 'var(--text-muted)' }} />
            </button>
          ) : (
            <TactileButton
              variant="glass"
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
            onPress={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            style={{ padding: '7px 10px' }}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </TactileButton>
        </div>
      </header>

      {activeTab === 'log' ? (
        <LabLog />
      ) : activeTab === 'methods' ? (
        <MethodsPage />
      ) : (
        <main className="hub-grid">
          {/* Card 1: Number Grid */}
          <article
            className="liquid-glass game-card"
            onPointerMove={handleCardPointerMove}
            onPointerLeave={handleCardPointerLeave}
          >
            <div className="card-preview" aria-hidden="true">
              <div className="mini-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => (
                  <div key={n} className="mini-cell" style={{ '--i': i }}>
                    {n}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="card-title">Number Grid</h2>
              <p className="card-desc">Tap ascending numbers under time pressure.</p>
            </div>

            <div className="pill-group" role="group" aria-label="Number Grid mode">
              <button
                type="button"
                className={`mode-pill ${gridMode === 'schulte' ? 'is-selected' : ''}`}
                onClick={() => setGridMode('schulte')}
              >
                Classic Search
              </button>
              <button
                type="button"
                className={`mode-pill ${gridMode === 'recall' ? 'is-selected' : ''}`}
                onClick={() => setGridMode('recall')}
              >
                Memory Flip
              </button>
            </div>

            <div className="pill-group" role="group" aria-label="Grid size">
              {gridSizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`mode-pill ${gridSize === size ? 'is-selected' : ''}`}
                  onClick={() => setGridSize(size)}
                >
                  {size} tiles
                </button>
              ))}
            </div>

            <div className="stats-row">
              <div>
                <span className="stat-label">Personal Best</span>
                <span className="stat-value">{currentGridStat.best}</span>
              </div>
              <div>
                <span className="stat-label">Noise Band</span>
                <span className="stat-value">{currentGridStat.noise}</span>
              </div>
            </div>

            <TactileButton
              variant="primary"
              onPress={() => onLaunchGame?.({ gameType: 'number_grid', mode: gridMode, size: gridSize })}
            >
              <Play size={16} />
              Launch
            </TactileButton>
          </article>

          {/* Card 2: Glow Fish */}
          <article
            className="liquid-glass game-card"
            onPointerMove={handleCardPointerMove}
            onPointerLeave={handleCardPointerLeave}
          >
            <div className="card-preview" aria-hidden="true">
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
            </div>

            <div>
              <h2 className="card-title">Glow Fish</h2>
              <p className="card-desc">Repeat the lit fish sequence from memory.</p>
            </div>

            <div className="pill-group" role="group" aria-label="Glow Fish mode">
              <button
                type="button"
                className={`mode-pill ${fishMode === 'forward' ? 'is-selected' : ''}`}
                onClick={() => setFishMode('forward')}
              >
                Forward Sequence
              </button>
              <button
                type="button"
                className={`mode-pill ${fishMode === 'reverse' ? 'is-selected' : ''}`}
                onClick={() => setFishMode('reverse')}
              >
                Reverse Sequence
              </button>
            </div>

            <div className="pill-group" role="group" aria-label="Starting fish span">
              {[3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`mode-pill ${fishStartLength === count ? 'is-selected' : ''}`}
                  onClick={() => setFishStartLength(count)}
                >
                  {count} fish
                </button>
              ))}
            </div>

            <div className="stats-row">
              <div>
                <span className="stat-label">Max Span</span>
                <span className="stat-value">{currentFishStat.maxSpan}</span>
              </div>
              <div>
                <span className="stat-label">Consistency</span>
                <span className="stat-value">{currentFishStat.consistency}</span>
              </div>
            </div>

            <TactileButton
              variant="primary"
              onPress={() => onLaunchGame?.({ gameType: 'glow_fish', mode: fishMode, startLength: fishStartLength })}
            >
              <Play size={16} />
              Launch
            </TactileButton>
          </article>

          {/* Card 3: Pair Match */}
          <article
            className="liquid-glass game-card"
            onPointerMove={handleCardPointerMove}
            onPointerLeave={handleCardPointerLeave}
          >
            <div className="card-preview" aria-hidden="true">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 28px)', gap: '6px' }}>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="mini-cell" style={{ '--i': i, width: '28px', height: '28px' }}>
                    ?
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="card-title">Pair Match</h2>
              <p className="card-desc">Flip two cards at a time and clear the board.</p>
            </div>

            <div className="pill-group" role="group" aria-label="Pair Match theme">
              {['shapes', 'numbers', 'letters'].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`mode-pill ${pairTheme === t ? 'is-selected' : ''}`}
                  onClick={() => setPairTheme(t)}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            <div className="pill-group" role="group" aria-label="Pair Match board">
              {[
                { id: '4x3', label: '4×3' },
                { id: '4x4', label: '4×4' },
                { id: '6x4', label: '6×4' },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`mode-pill ${pairBoard === b.id ? 'is-selected' : ''}`}
                  onClick={() => setPairBoard(b.id)}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="stats-row">
              <div>
                <span className="stat-label">Personal Best</span>
                <span className="stat-value">{currentPairStat.best}</span>
              </div>
              <div>
                <span className="stat-label">Noise Band</span>
                <span className="stat-value">{currentPairStat.noise}</span>
              </div>
            </div>

            <TactileButton
              variant="primary"
              onPress={() => onLaunchGame?.({ gameType: 'pair_match', theme: pairTheme, board: pairBoard })}
            >
              <Play size={16} />
              Launch
            </TactileButton>
          </article>
        </main>
      )}
    </div>
  );
}

