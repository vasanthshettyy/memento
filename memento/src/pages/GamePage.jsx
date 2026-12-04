import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Square, Trophy } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { NumberGrid } from '../games/NumberGrid';
import { GlowFish } from '../games/GlowFish';
import { PairMatch } from '../games/PairMatch';
import { StroopTest } from '../games/StroopTest';
import { GameLeaderboard } from '../components/analytics/GameLeaderboard';
import { GlassShimmer, GridPulseLoader } from '../components/loaders/MementoLoaders';
import { GuestSyncBanner } from './AuthGate';
import { getDeviceContext, subscribeDeviceContext } from '../utils/deviceTelemetry';
import { API_BASE } from '../utils/api';
import {
  FISH_MODE_OPTIONS,
  FISH_START_LENGTH_OPTIONS,
  getGridSizeOptions,
  GRID_MODE_OPTIONS,
  PAIR_BOARD_OPTIONS,
  PAIR_THEME_OPTIONS,
} from '../games/gameConfig';
import './GamePage.css';

const GameTrendChart = lazy(() =>
  import('../components/analytics/GameTrendChart').then((m) => ({ default: m.GameTrendChart }))
);
const CommunityDistributionChart = lazy(() =>
  import('../components/analytics/CommunityDistributionChart').then((m) => ({
    default: m.CommunityDistributionChart,
  }))
);

export function GamePage({ initialConfig, isGuest, summary, onBack, onSessionStart, onSessionSaved }) {
  const isGrid = initialConfig.gameType === 'number_grid';
  const isPair = initialConfig.gameType === 'pair_match';
  const isStroop = initialConfig.gameType === 'stroop_test';

  const [mode, setMode] = useState(
    initialConfig.mode || (isGrid ? 'schulte' : isStroop ? 'classic' : 'forward')
  );
  const [theme, setTheme] = useState(initialConfig.theme || 'shapes');
  const [board, setBoard] = useState(initialConfig.board || '4x4');
  const [size, setSize] = useState(initialConfig.size || 25);
  const [startLength, setStartLength] = useState(initialConfig.startLength || 3);

  const [hasStarted, setHasStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [savingSlow, setSavingSlow] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const [chartTab, setChartTab] = useState('trend'); // 'trend' | 'distribution'
  const [dockTab, setDockTab] = useState('history'); // 'history' | 'leaderboard'
  const [mobileDockTab, setMobileDockTab] = useState('history'); // 'history' | 'trend' | 'dist' | 'board'
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [boardInputType, setBoardInputType] = useState(() =>
    getDeviceContext().inputType === 'touch' ? 'touch' : 'mouse'
  );

  const [latestResult, setLatestResult] = useState(null);
  const [saveWarning, setSaveWarning] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const activeSessionIdRef = useRef(null);

  const [inputType, setInputType] = useState(() => getDeviceContext().inputType);
  const gridSizes = getGridSizeOptions(getDeviceContext().viewportWidth);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, []);

  useEffect(() => {
    return subscribeDeviceContext((ctx) => setInputType(ctx.inputType));
  }, []);

  const loadHistory = useCallback(() => {
    fetch(`${API_BASE}/api/sessions/history?gameType=${initialConfig.gameType}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then((data) => setHistory(data.sessions || []))
      .catch(() => setHistory([]))
      .finally(() => setLoadingHistory(false));
  }, [initialConfig.gameType]);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const currentModeStr = isGrid
    ? `${mode}_${size}`
    : isPair
      ? `${theme}_${board}`
      : isStroop
        ? `${mode}_${size}`
        : `corsi_${mode}`;

  const beginRun = useCallback(async () => {
    if (starting) return;
    setLatestResult(null);
    setSaveWarning('');
    if (!isStroop && onSessionStart) {
      setStarting(true);
      const startRes = await onSessionStart({
        gameType: initialConfig.gameType,
        mode: currentModeStr,
      });
      setStarting(false);
      if (!startRes?.ok) {
        setSaveWarning(startRes?.error || 'Could not start server session.');
        return;
      }
      activeSessionIdRef.current = startRes.sessionId;
    } else {
      activeSessionIdRef.current = null;
    }
    setHasStarted(true);
    setRunKey((k) => k + 1);
  }, [starting, isStroop, onSessionStart, initialConfig.gameType, currentModeStr]);

  const handleComplete = useCallback(
    async (result) => {
      setLatestResult(result);
      setSaveWarning('');
      const sessionId = activeSessionIdRef.current;
      activeSessionIdRef.current = null;
      const slowTimer = window.setTimeout(() => setSavingSlow(true), 250);
      const saveRes = await onSessionSaved?.(result, sessionId);
      window.clearTimeout(slowTimer);
      setSavingSlow(false);
      if (saveRes && !saveRes.ok) {
        setSaveWarning(saveRes.error || 'Could not save session to server.');
      } else if (saveRes?.data?.metrics) {
        setLatestResult((prev) => ({
          ...prev,
          status: saveRes.data.status,
          validity: saveRes.data.validity,
          metrics: saveRes.data.metrics,
        }));
      }
      loadHistory();
      setRefreshKey((k) => k + 1);
    },
    [onSessionSaved, loadHistory]
  );

  const resetRun = (autoStart = false) => {
    if (autoStart) {
      beginRun();
      return;
    }
    activeSessionIdRef.current = null;
    setLatestResult(null);
    setSaveWarning('');
    setHasStarted(false);
    setRunKey((k) => k + 1);
  };

  const gridBest = isGrid ? summary?.bests?.[`number_grid:${mode}_${size}:${inputType}`]?.bestTimeMs : null;
  const pairBest = isPair ? summary?.bests?.[`pair_match:${theme}_${board}:${inputType}`]?.bestTimeMs : null;
  const stroopBest = isStroop ? summary?.bests?.[`stroop_test:${mode}_${size}:${inputType}`]?.bestTimeMs : null;
  const fishBest = !isGrid && !isPair && !isStroop ? summary?.bests?.[`glow_fish:corsi_${mode}:${inputType}`]?.maxReliableSpan : null;

  const bestLabel = isGrid
    ? `Best: ${gridBest ? `${(gridBest / 1000).toFixed(1)}s` : '—'}`
    : isPair
      ? `Best: ${pairBest ? `${(pairBest / 1000).toFixed(1)}s` : '—'}`
      : isStroop
        ? `Best: ${stroopBest ? `${(stroopBest / 1000).toFixed(1)}s` : '—'}`
        : `Best: ${fishBest ? `Span ${fishBest}` : '—'}`;

  const isTrialActive = hasStarted && !latestResult;
  const modeHistory = history.filter((s) => s.mode === currentModeStr);
  const inputFilteredHistory = modeHistory.filter(
    (s) => s.deviceContext?.inputType === boardInputType
  );
  const trendSessions = inputFilteredHistory.length > 0 ? inputFilteredHistory : modeHistory;
  const visibleHistory = showAllHistory ? modeHistory.slice(0, 20) : modeHistory.slice(0, 4);

  return (
    <div className="game-page">
      {/* 1. Single-Row Top Command Bar */}
      <header className="game-cmd-bar">
        <button type="button" className="game-page-back" onClick={onBack}>
          <ArrowLeft size={15} />
          <span className="game-back-desktop">Back to Hub</span>
          <span className="game-back-mobile">Hub</span>
        </button>

        <div className="game-cmd-center">
          <h1 className="game-cmd-title">
            {isGrid ? 'Number Grid' : isPair ? 'Pair Match' : isStroop ? 'Stroop Test' : 'Glow Fish'}
          </h1>

          <div className={`game-cmd-pills ${isTrialActive ? 'is-locked' : ''}`}>
            <div className="game-cmd-group">
              <span className="game-page-section-label">{isPair ? 'Theme' : 'Mode'}</span>
              <div className="pill-group">
                {isGrid
                  ? GRID_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`game-cmd-pill ${mode === opt.id ? 'is-selected' : ''}`}
                        onClick={() => { setMode(opt.id); resetRun(); }}
                      >
                        {opt.label}
                      </button>
                    ))
                  : isPair
                    ? PAIR_THEME_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`game-cmd-pill ${theme === opt.id ? 'is-selected' : ''}`}
                          onClick={() => { setTheme(opt.id); resetRun(); }}
                        >
                          {opt.label}
                        </button>
                      ))
                    : isStroop
                      ? [
                          { id: 'classic', label: 'Classic Mix' },
                          { id: 'incongruent', label: 'All Incongruent' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`game-cmd-pill ${mode === opt.id ? 'is-selected' : ''}`}
                            onClick={() => { setMode(opt.id); resetRun(); }}
                          >
                            {opt.label}
                          </button>
                        ))
                      : FISH_MODE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`game-cmd-pill ${mode === opt.id ? 'is-selected' : ''}`}
                            onClick={() => { setMode(opt.id); resetRun(); }}
                          >
                            {opt.label}
                          </button>
                        ))}
              </div>
            </div>

            <div className="game-cmd-group">
              <span className="game-page-section-label">
                {isGrid ? 'Grid Size' : isPair ? 'Board' : isStroop ? 'Trials' : 'Starting Span'}
              </span>
              <div className="pill-group">
                {isGrid
                  ? gridSizes.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`game-cmd-pill ${size === s ? 'is-selected' : ''}`}
                        onClick={() => { setSize(s); resetRun(); }}
                      >
                        {s}
                      </button>
                    ))
                  : isPair
                    ? PAIR_BOARD_OPTIONS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className={`game-cmd-pill ${board === b.id ? 'is-selected' : ''}`}
                          onClick={() => { setBoard(b.id); resetRun(); }}
                        >
                          {b.label}
                        </button>
                      ))
                    : isStroop
                      ? [15, 25, 40].map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`game-cmd-pill ${size === c ? 'is-selected' : ''}`}
                            onClick={() => { setSize(c); resetRun(); }}
                          >
                            {c}
                          </button>
                        ))
                      : FISH_START_LENGTH_OPTIONS.map((len) => (
                          <button
                            key={len}
                            type="button"
                            className={`game-cmd-pill ${startLength === len ? 'is-selected' : ''}`}
                            onClick={() => { setStartLength(len); resetRun(); }}
                          >
                            {len}
                          </button>
                        ))}
              </div>
            </div>
          </div>
        </div>

        <div className="game-best-badge">
          <Trophy size={14} style={{ color: 'var(--accent-amber)' }} />
          <span>{bestLabel}</span>
        </div>
      </header>

      {/* 2. 66% / 34% Height-Matched Workspace */}
      <div className="game-page-layout">
        {/* Left Column: High-Concentration Game Stage (~66%) */}
        <section className="game-stage-card">
          <p className="game-stage-desc">
            {isGrid
              ? 'Tap ascending numbers from 1 to N.'
              : isPair
                ? 'Flip two cards at a time and clear the board.'
                : isStroop
                  ? 'Tap the ink color and ignore the written word.'
                  : 'Watch the lit fish sequence and repeat it from memory.'}
          </p>

          <div className="game-page-stage">
            {latestResult ? (
              <div className="game-page-result-banner">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>
                      {latestResult.status === 'invalid_tab_blur' ||
                      latestResult.validity?.reasons?.includes('tab_blur')
                        ? 'Unranked (Tab Switch)'
                        : latestResult.validity?.reasons?.includes('paused')
                          ? 'Unranked (Paused)'
                          : 'Latest Result'}
                    </strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {latestResult.mode}
                    </div>
                  </div>
                  <TactileButton
                    variant="primary"
                    disabled={starting}
                    onPress={() => resetRun(true)}
                    className="game-start-btn"
                    style={{ padding: '8px 16px', fontSize: '0.88rem' }}
                  >
                    {starting ? (
                      <GridPulseLoader size="sm" label="Starting" />
                    ) : (
                      <>
                        <RotateCcw size={15} />
                        Play Again
                      </>
                    )}
                  </TactileButton>
                </div>

                {savingSlow && <GridPulseLoader size="sm" label="Saving run" />}
                {isGuest && <GuestSyncBanner />}
                {saveWarning && (
                  <p style={{ margin: 0, color: 'var(--accent-vermilion)', fontSize: '0.84rem' }}>
                    {saveWarning}
                  </p>
                )}

                <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 0 }}>
                  {isGrid && (
                    <>
                      <div>
                        <span className="stat-label">Total Time</span>
                        <span className="stat-value">
                          {typeof latestResult.metrics?.totalTimeMs === 'number'
                            ? `${(latestResult.metrics.totalTimeMs / 1000).toFixed(2)}s`
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Mean Tap</span>
                        <span className="stat-value">
                          {latestResult.metrics?.meanIntervalMs ? `${latestResult.metrics.meanIntervalMs} ms` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Errors · Noise</span>
                        <span className="stat-value">
                          {latestResult.metrics?.errors ?? 0} · {latestResult.metrics?.noiseFlag || 'Clean'}
                        </span>
                      </div>
                    </>
                  )}

                  {isPair && (
                    <>
                      <div>
                        <span className="stat-label">Total Time</span>
                        <span className="stat-value">
                          {typeof latestResult.metrics?.totalTimeMs === 'number'
                            ? `${(latestResult.metrics.totalTimeMs / 1000).toFixed(2)}s`
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Moves</span>
                        <span className="stat-value">{latestResult.metrics?.moves ?? 0}</span>
                      </div>
                      <div>
                        <span className="stat-label">Errors · Noise</span>
                        <span className="stat-value">
                          {latestResult.metrics?.errors ?? 0} · {latestResult.metrics?.noiseFlag || 'Clean'}
                        </span>
                      </div>
                    </>
                  )}

                  {isStroop && (
                    <>
                      <div>
                        <span className="stat-label">Total Time</span>
                        <span className="stat-value">
                          {typeof latestResult.metrics?.totalTimeMs === 'number'
                            ? `${(latestResult.metrics.totalTimeMs / 1000).toFixed(2)}s`
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Mean RT · Interference</span>
                        <span className="stat-value">
                          {latestResult.metrics?.meanIntervalMs ? `${latestResult.metrics.meanIntervalMs} ms` : '—'}
                          {typeof latestResult.metrics?.interferenceMs === 'number' && latestResult.metrics.interferenceMs !== 0
                            ? ` (${latestResult.metrics.interferenceMs > 0 ? '+' : ''}${latestResult.metrics.interferenceMs} ms)`
                            : ''}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Accuracy · Errors</span>
                        <span className="stat-value">
                          {latestResult.metrics?.accuracy ?? 100}% · {latestResult.metrics?.errors ?? 0}
                        </span>
                      </div>
                    </>
                  )}

                  {!isGrid && !isPair && !isStroop && (
                    <>
                      <div>
                        <span className="stat-label">Max Span</span>
                        <span className="stat-value">{latestResult.metrics?.maxReliableSpan ?? 0}</span>
                      </div>
                      <div>
                        <span className="stat-label">Mean Inter-Tap</span>
                        <span className="stat-value">
                          {latestResult.metrics?.meanInterTapMs ? `${latestResult.metrics.meanInterTapMs} ms` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="stat-label">Miss Distance</span>
                        <span className="stat-value">{latestResult.metrics?.meanSpatialErrorPx ?? 0} px</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : !hasStarted ? (
              <div className="game-start-wrap">
                {isGrid && (
                  <div className="game-start-preview" aria-hidden="true">
                    {Array.from({ length: 25 }, (_, i) => (
                      <div key={i} className="game-start-preview-cell">
                        {i + 1}
                      </div>
                    ))}
                  </div>
                )}

                {isPair && (
                  <div className="game-start-preview game-start-preview--pair" aria-hidden="true">
                    {Array.from({ length: 16 }, (_, i) => (
                      <div key={i} className="game-start-preview-cell">
                        ?
                      </div>
                    ))}
                  </div>
                )}

                {isStroop && (
                  <div className="game-start-preview game-start-preview--stroop" aria-hidden="true">
                    <div style={{ fontSize: '2.6rem', fontWeight: 800, letterSpacing: '0.08em', color: '#38bdf8' }}>
                      RED
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 120px)', gap: '10px' }}>
                      {['#ef4444', '#38bdf8', '#22c55e', '#f59e0b'].map((hex) => (
                        <div
                          key={hex}
                          className="game-start-preview-cell"
                          style={{ height: '42px', borderColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {!isGrid && !isPair && !isStroop && (
                  <div className="game-start-preview game-start-preview--fish" aria-hidden="true">
                    <svg viewBox="0 0 480 320" width="100%" height="100%">
                      {[
                        { cx: 110, cy: 90, c: '#56b4e9' },
                        { cx: 240, cy: 150, c: '#009e73' },
                        { cx: 360, cy: 95, c: '#e69f00' },
                        { cx: 140, cy: 230, c: '#cc79a7' },
                        { cx: 340, cy: 235, c: '#38bdf8' },
                      ].map((f, idx) => (
                        <g key={idx} transform={`translate(${f.cx}, ${f.cy})`}>
                          <circle r="24" fill={f.c} fillOpacity="0.2" />
                          <ellipse rx="14" ry="8" fill={f.c} />
                          <polygon points="-13,0 -22,-7 -22,7" fill={f.c} />
                        </g>
                      ))}
                    </svg>
                  </div>
                )}

                <div className="game-start-overlay">
                  {starting ? (
                    <GridPulseLoader label="Initializing session" />
                  ) : (
                    <TactileButton
                      variant="primary"
                      disabled={starting}
                      onPress={beginRun}
                      className="game-start-btn"
                    >
                      <Play size={16} />
                      Start Game
                    </TactileButton>
                  )}
                  {saveWarning && (
                    <p style={{ margin: 0, color: 'var(--accent-vermilion)', fontSize: '0.84rem' }}>
                      {saveWarning}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '16px' }}>
                {isGrid ? (
                  <NumberGrid
                    key={`ng-${mode}-${size}-${runKey}`}
                    mode={mode}
                    size={size}
                    onComplete={handleComplete}
                  />
                ) : isPair ? (
                  <PairMatch
                    key={`pm-${theme}-${board}-${runKey}`}
                    theme={theme}
                    board={board}
                    bestTimeMs={pairBest}
                    onComplete={handleComplete}
                  />
                ) : isStroop ? (
                  <StroopTest
                    key={`st-${mode}-${size}-${runKey}`}
                    mode={mode}
                    size={size}
                    onComplete={handleComplete}
                  />
                ) : (
                  <GlowFish
                    key={`gf-${mode}-${startLength}-${runKey}`}
                    mode={mode}
                    startLength={startLength}
                    onComplete={handleComplete}
                  />
                )}

                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <TactileButton
                    variant="glass"
                    onPress={() => resetRun(false)}
                    style={{ minHeight: '44px', padding: '10px 20px', fontSize: '0.88rem' }}
                  >
                    <Square size={14} />
                    Stop Playing
                  </TactileButton>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: 2-Card Telemetry Dock (~34%) */}
        <aside className={`game-page-analytics ${isTrialActive ? 'is-dimmed' : ''}`}>
          {/* Top Dock Card: Trend | Distribution */}
          <section className="liquid-glass game-dock-card">
            <div className="game-dock-header">
              <h2 className="game-dock-title">
                {chartTab === 'trend' ? 'My progress' : 'How you compare'}
              </h2>
              <div
                className="game-seg-toggle"
                role="tablist"
                aria-label="Charts"
                style={{ '--seg-idx': chartTab === 'trend' ? 0 : 1 }}
              >
                <span className="dock-seg-lens" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartTab === 'trend'}
                  className={`game-seg-btn ${chartTab === 'trend' ? 'is-active' : ''}`}
                  onClick={() => setChartTab('trend')}
                >
                  My progress
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartTab === 'distribution'}
                  className={`game-seg-btn ${chartTab === 'distribution' ? 'is-active' : ''}`}
                  onClick={() => setChartTab('distribution')}
                >
                  Vs everyone
                </button>
              </div>
            </div>

            {chartTab === 'trend' ? (
              <Suspense fallback={<GlassShimmer variant="chart" />}>
                <GameTrendChart
                  embedded
                  gameType={initialConfig.gameType}
                  sessions={trendSessions}
                  onSelectSession={(sid) => {
                    setSelectedSessionId(sid);
                    setShowAllHistory(true);
                    setDockTab('history');
                  }}
                />
              </Suspense>
            ) : (
              <Suspense fallback={<GlassShimmer variant="chart" />}>
                <CommunityDistributionChart
                  embedded
                  gameType={initialConfig.gameType}
                  mode={currentModeStr}
                  inputType={boardInputType}
                  refreshKey={refreshKey}
                />
              </Suspense>
            )}
          </section>

          {/* Bottom Dock Card: History | Leaderboard */}
          <section className="liquid-glass game-dock-card game-dock-card--bottom">
            <div className="game-dock-header">
              <h2 className="game-dock-title">
                {dockTab === 'history' ? 'Recent History' : 'Leaderboard'}
              </h2>
              <div
                className="game-seg-toggle"
                role="tablist"
                aria-label="Records"
                style={{ '--seg-idx': dockTab === 'history' ? 0 : 1 }}
              >
                <span className="dock-seg-lens" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={dockTab === 'history'}
                  className={`game-seg-btn ${dockTab === 'history' ? 'is-active' : ''}`}
                  onClick={() => setDockTab('history')}
                >
                  History
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dockTab === 'leaderboard'}
                  className={`game-seg-btn ${dockTab === 'leaderboard' ? 'is-active' : ''}`}
                  onClick={() => setDockTab('leaderboard')}
                >
                  Leaderboard
                </button>
              </div>
            </div>

            {dockTab === 'history' ? (
              loadingHistory && modeHistory.length === 0 ? (
                <GlassShimmer variant="table" rows={5} />
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  <div className="lab-table-wrap">
                    <table className="lab-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Input</th>
                          <th>Result</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleHistory.map((s) => {
                          const isValid = s.status === 'completed';
                          const resultText =
                            isGrid || isPair || isStroop
                              ? `${((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)}s`
                              : `Span ${s.metrics?.maxReliableSpan ?? 0}`;
                          return (
                            <tr
                              key={s._id}
                              className={selectedSessionId === s._id ? 'lab-row-selected' : ''}
                            >
                              <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                              <td>{s.deviceContext?.inputType || 'unknown'}</td>
                              <td style={{ fontFamily: 'var(--font-mono)' }}>{resultText}</td>
                              <td>
                                <span className={`status-badge ${isValid ? 'is-valid' : 'is-invalid'}`}>
                                  {isValid ? 'Completed' : 'Not completed'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {!loadingHistory && modeHistory.length === 0 && (
                          <tr>
                            <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                              No runs recorded for {currentModeStr} yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {modeHistory.length > 4 && (
                    <button
                      type="button"
                      className="an-pill"
                      style={{ width: 'fit-content' }}
                      onClick={() => setShowAllHistory((v) => !v)}
                    >
                      {showAllHistory ? 'Show less' : `Show all (${modeHistory.length})`}
                    </button>
                  )}
                </div>
              )
            ) : (
              <GameLeaderboard
                embedded
                gameType={initialConfig.gameType}
                mode={currentModeStr}
                inputType={boardInputType}
                onInputTypeChange={setBoardInputType}
                limit={10}
                refreshKey={refreshKey}
                isGuest={isGuest}
                onPromptSignIn={() => {
                  window.location.href = `${API_BASE}/api/auth/google`;
                }}
              />
            )}
          </section>
        </aside>

        {/* Mobile-only 4-way Analytics Dock */}
        <section className={`liquid-glass game-mobile-dock ${isTrialActive ? 'is-dimmed' : ''}`}>
          <div className="game-mobile-seg" role="tablist" aria-label="Mobile telemetry">
            {[
              { id: 'history', label: 'History' },
              { id: 'trend', label: 'Me' },
              { id: 'dist', label: 'Everyone' },
              { id: 'board', label: 'Board' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mobileDockTab === tab.id}
                className={`game-seg-btn ${mobileDockTab === tab.id ? 'is-active' : ''}`}
                onClick={() => setMobileDockTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mobileDockTab === 'history' ? (
            loadingHistory && modeHistory.length === 0 ? (
              <GlassShimmer variant="table" rows={5} />
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                <div className="lab-table-wrap">
                  <table className="lab-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Input</th>
                        <th>Result</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleHistory.map((s) => {
                        const isValid = s.status === 'completed';
                        const resultText =
                          isGrid || isPair || isStroop
                            ? `${((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)}s`
                            : `Span ${s.metrics?.maxReliableSpan ?? 0}`;
                        return (
                          <tr
                            key={s._id}
                            className={selectedSessionId === s._id ? 'lab-row-selected' : ''}
                          >
                            <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                            <td>{s.deviceContext?.inputType || 'unknown'}</td>
                            <td style={{ fontFamily: 'var(--font-mono)' }}>{resultText}</td>
                            <td>
                              <span className={`status-badge ${isValid ? 'is-valid' : 'is-invalid'}`}>
                                {isValid ? 'Completed' : 'Not completed'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {!loadingHistory && modeHistory.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                            No runs recorded for {currentModeStr} yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {modeHistory.length > 4 && (
                  <button
                    type="button"
                    className="an-pill"
                    style={{ width: 'fit-content' }}
                    onClick={() => setShowAllHistory((v) => !v)}
                  >
                    {showAllHistory ? 'Show less' : `Show all (${modeHistory.length})`}
                  </button>
                )}
              </div>
            )
          ) : mobileDockTab === 'trend' ? (
            <Suspense fallback={<GlassShimmer variant="chart" />}>
              <GameTrendChart
                embedded
                gameType={initialConfig.gameType}
                sessions={trendSessions}
                onSelectSession={(sid) => {
                  setSelectedSessionId(sid);
                  setShowAllHistory(true);
                  setMobileDockTab('history');
                }}
              />
            </Suspense>
          ) : mobileDockTab === 'dist' ? (
            <Suspense fallback={<GlassShimmer variant="chart" />}>
              <CommunityDistributionChart
                embedded
                gameType={initialConfig.gameType}
                mode={currentModeStr}
                inputType={boardInputType}
                refreshKey={refreshKey}
              />
            </Suspense>
          ) : (
            <GameLeaderboard
              embedded
              gameType={initialConfig.gameType}
              mode={currentModeStr}
              inputType={boardInputType}
              onInputTypeChange={setBoardInputType}
              limit={10}
              refreshKey={refreshKey}
              isGuest={isGuest}
              onPromptSignIn={() => {
                window.location.href = `${API_BASE}/api/auth/google`;
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}
