import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Trophy } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { NumberGrid } from '../games/NumberGrid';
import { GlowFish } from '../games/GlowFish';
import { PairMatch } from '../games/PairMatch';
import { StroopTest } from '../games/StroopTest';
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

export function GamePage({ initialConfig, isGuest, summary, onBack, onSessionSaved }) {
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
  const [runKey, setRunKey] = useState(0);
  const [latestResult, setLatestResult] = useState(null);
  const [saveWarning, setSaveWarning] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [inputType, setInputType] = useState(() => getDeviceContext().inputType);
  const viewportWidth = getDeviceContext().viewportWidth;
  const gridSizes = getGridSizeOptions(viewportWidth);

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

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleComplete = useCallback(
    async (result) => {
      setLatestResult(result);
      setSaveWarning('');
      const saveRes = await onSessionSaved?.(result);
      if (saveRes && !saveRes.ok) {
        setSaveWarning(saveRes.error || 'Could not save session to server.');
      }
      loadHistory();
    },
    [onSessionSaved, loadHistory]
  );

  const resetRun = (autoStart = false) => {
    setLatestResult(null);
    setSaveWarning('');
    setHasStarted(autoStart);
    setRunKey((k) => k + 1);
  };

  const gridBestKey = isGrid ? `number_grid:${mode}_${size}:${inputType}` : null;
  const gridBest = gridBestKey ? summary?.bests?.[gridBestKey]?.bestTimeMs || null : null;
  const pairBestKey = isPair ? `pair_match:${theme}_${board}:${inputType}` : null;
  const pairBest = pairBestKey ? summary?.bests?.[pairBestKey]?.bestTimeMs || null : null;
  const stroopBestKey = isStroop ? `stroop_test:${mode}_${size}:${inputType}` : null;
  const stroopBest = stroopBestKey ? summary?.bests?.[stroopBestKey]?.bestTimeMs || null : null;
  const fishBestKey = !isGrid && !isPair && !isStroop ? `glow_fish:corsi_${mode}:${inputType}` : null;
  const fishBest = fishBestKey ? summary?.bests?.[fishBestKey]?.maxReliableSpan || null : null;
  const bestLabel = isGrid
    ? gridBest
      ? `Best Time: ${(gridBest / 1000).toFixed(1)}s`
      : 'Best Time: —'
    : isPair
      ? pairBest
        ? `Best Time: ${(pairBest / 1000).toFixed(1)}s`
        : 'Best Time: —'
      : isStroop
        ? stroopBest
          ? `Best Time: ${(stroopBest / 1000).toFixed(1)}s`
          : 'Best Time: —'
        : fishBest
          ? `Best Span: ${fishBest}`
          : 'Best Span: —';

  return (
    <div className="game-page">
      <div className="game-page-topbar">
        <button type="button" className="game-page-back" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Back to Hub</span>
        </button>
      </div>

      <section className="liquid-glass game-page-card">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.35rem', fontWeight: 700 }}>
            {isGrid ? 'Number Grid' : isPair ? 'Pair Match' : isStroop ? 'Stroop Test' : 'Glow Fish'}
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            {isGrid
              ? 'Tap ascending numbers from 1 to N.'
              : isPair
                ? 'Flip two cards at a time and clear the board.'
                : isStroop
                  ? 'Tap the ink color and ignore the written word.'
                  : 'Watch the lit fish sequence and repeat it from memory.'}
          </p>
        </div>

        <div className="game-page-controls-row">
          <div>
            <span className="game-page-section-label">{isPair ? 'Theme' : 'Mode'}</span>
            <div className="pill-group">
              {isGrid
                ? GRID_MODE_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`mode-pill ${mode === option.id ? 'is-selected' : ''}`}
                      aria-pressed={mode === option.id}
                      onClick={() => {
                        setMode(option.id);
                        resetRun();
                      }}
                    >
                      {option.label}
                    </button>
                  ))
                : isPair
                  ? PAIR_THEME_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className={`mode-pill ${theme === option.id ? 'is-selected' : ''}`}
                        aria-pressed={theme === option.id}
                        onClick={() => {
                          setTheme(option.id);
                          resetRun();
                        }}
                      >
                        {option.label}
                      </button>
                    ))
                  : isStroop
                    ? [
                        { id: 'classic', label: 'Classic Mix' },
                        { id: 'incongruent', label: 'All Incongruent' },
                      ].map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          className={`mode-pill ${mode === option.id ? 'is-selected' : ''}`}
                          aria-pressed={mode === option.id}
                          onClick={() => {
                            setMode(option.id);
                            resetRun();
                          }}
                        >
                          {option.label}
                        </button>
                      ))
                    : FISH_MODE_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className={`mode-pill ${mode === option.id ? 'is-selected' : ''}`}
                        aria-pressed={mode === option.id}
                        onClick={() => {
                          setMode(option.id);
                          resetRun();
                        }}
                      >
                        {option.label}
                      </button>
                    ))}
            </div>
          </div>

          <div>
            <span className="game-page-section-label">
              {isGrid ? 'Grid Size' : isPair ? 'Board' : isStroop ? 'Trials' : 'Starting Span'}
            </span>
            <div className="pill-group">
              {isGrid
                ? gridSizes.map((gridSize) => (
                    <button
                      key={gridSize}
                      type="button"
                      className={`mode-pill ${size === gridSize ? 'is-selected' : ''}`}
                      aria-pressed={size === gridSize}
                      onClick={() => {
                        setSize(gridSize);
                        resetRun();
                      }}
                    >
                      {gridSize} tiles
                    </button>
                  ))
                : isPair
                  ? PAIR_BOARD_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className={`mode-pill ${board === option.id ? 'is-selected' : ''}`}
                        aria-pressed={board === option.id}
                        onClick={() => {
                          setBoard(option.id);
                          resetRun();
                        }}
                      >
                        {option.label}
                      </button>
                    ))
                  : isStroop
                    ? [15, 25, 40].map((count) => (
                        <button
                          key={count}
                          type="button"
                          className={`mode-pill ${size === count ? 'is-selected' : ''}`}
                          aria-pressed={size === count}
                          onClick={() => {
                            setSize(count);
                            resetRun();
                          }}
                        >
                          {count} trials
                        </button>
                      ))
                    : FISH_START_LENGTH_OPTIONS.map((length) => (
                      <button
                        key={length}
                        type="button"
                        className={`mode-pill ${startLength === length ? 'is-selected' : ''}`}
                        aria-pressed={startLength === length}
                        onClick={() => {
                          setStartLength(length);
                          resetRun();
                        }}
                      >
                        {length} fish
                      </button>
                    ))}
            </div>
          </div>
        </div>

        <div className="game-page-stage">
          {latestResult ? (
            <div className="game-page-result-banner">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <strong style={{ fontSize: '1.05rem' }}>
                    {latestResult.status === 'invalid_tab_blur' ? 'Run Not Completed (Tab Blur)' : 'Latest Result'}
                  </strong>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {latestResult.mode}
                  </div>
                </div>
                <TactileButton variant="primary" onPress={() => resetRun(true)} style={{ padding: '8px 16px', fontSize: '0.88rem' }}>
                  <RotateCcw size={15} />
                  Play Again
                </TactileButton>
              </div>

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
                <div className="game-best-line">
                  <Trophy size={16} />
                  <span>{bestLabel}</span>
                </div>
                <TactileButton
                  variant="primary"
                  onPress={() => setHasStarted(true)}
                  className="game-start-btn"
                >
                  <Play size={16} />
                  Start Game
                </TactileButton>
              </div>
            </div>
          ) : isGrid ? (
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
        </div>
      </section>

      <section className="liquid-glass game-page-card">
        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Recent History</h2>
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Mode</th>
                <th>Input</th>
                <th>Result</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 10).map((s) => {
                const isValid = s.status === 'completed';
                const resultText =
                  isGrid || isPair || isStroop
                    ? `${((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)}s`
                    : `Span ${s.metrics?.maxReliableSpan ?? 0}`;
                return (
                  <tr key={s._id}>
                    <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{s.mode}</td>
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
              {!loadingHistory && history.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                    No runs recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
