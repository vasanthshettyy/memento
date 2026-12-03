import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Trophy } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { NumberGrid } from '../games/NumberGrid';
import { GlowFish } from '../games/GlowFish';
import { PairMatch } from '../games/PairMatch';
import { GuestSyncBanner } from './AuthGate';
import { getDeviceContext } from '../utils/deviceTelemetry';
import './GamePage.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function GamePage({ initialConfig, isGuest, summary, onBack, onSessionSaved }) {
  const isGrid = initialConfig.gameType === 'number_grid';
  const isPair = initialConfig.gameType === 'pair_match';

  const [mode, setMode] = useState(initialConfig.mode || (isGrid ? 'schulte' : 'forward'));
  const [theme, setTheme] = useState(initialConfig.theme || 'shapes');
  const [board, setBoard] = useState(initialConfig.board || '4x4');
  const [size, setSize] = useState(initialConfig.size || 25);
  const [startLength, setStartLength] = useState(initialConfig.startLength || 3);

  const [hasStarted, setHasStarted] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [latestResult, setLatestResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const viewportWidth = getDeviceContext().viewportWidth;
  const gridSizes = viewportWidth > 0 && viewportWidth < 360 ? [15, 25, 40] : [15, 25, 40, 50];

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
      await onSessionSaved?.(result);
      loadHistory();
    },
    [onSessionSaved, loadHistory]
  );

  const resetRun = (autoStart = false) => {
    setLatestResult(null);
    setHasStarted(autoStart);
    setRunKey((k) => k + 1);
  };

  const inputType = getDeviceContext().inputType;
  const gridBestKey = isGrid ? `number_grid:${mode}_${size}:${inputType}` : null;
  const gridBest = gridBestKey ? summary?.bests?.[gridBestKey]?.bestTimeMs || null : null;
  const pairBestKey = isPair ? `pair_match:${theme}_${board}:${inputType}` : null;
  const pairBest = pairBestKey ? summary?.bests?.[pairBestKey]?.bestTimeMs || null : null;
  const bestLabel = isGrid
    ? gridBest
      ? `Best Time: ${(gridBest / 1000).toFixed(1)}s`
      : 'Best Time: —'
    : isPair
      ? pairBest
        ? `Best Time: ${(pairBest / 1000).toFixed(1)}s`
        : 'Best Time: —'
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
            {isGrid ? 'Number Grid' : isPair ? 'Pair Match' : 'Glow Fish'}
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            {isGrid
              ? 'Tap ascending numbers from 1 to N.'
              : isPair
                ? 'Flip two cards at a time and clear the board.'
                : 'Watch the lit fish sequence and repeat it from memory.'}
          </p>
        </div>

        <div className="game-page-controls-row">
          <div>
            <span className="game-page-section-label">{isPair ? 'Theme' : 'Mode'}</span>
            <div className="pill-group">
              {isGrid ? (
                <>
                  <button
                    type="button"
                    className={`mode-pill ${mode === 'schulte' ? 'is-selected' : ''}`}
                    onClick={() => {
                      setMode('schulte');
                      resetRun();
                    }}
                  >
                    Classic Search
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${mode === 'recall' ? 'is-selected' : ''}`}
                    onClick={() => {
                      setMode('recall');
                      resetRun();
                    }}
                  >
                    Memory Flip
                  </button>
                </>
              ) : isPair ? (
                ['shapes', 'numbers', 'letters'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`mode-pill ${theme === t ? 'is-selected' : ''}`}
                    onClick={() => {
                      setTheme(t);
                      resetRun();
                    }}
                  >
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))
              ) : (
                <>
                  <button
                    type="button"
                    className={`mode-pill ${mode === 'forward' ? 'is-selected' : ''}`}
                    onClick={() => {
                      setMode('forward');
                      resetRun();
                    }}
                  >
                    Forward Sequence
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${mode === 'reverse' ? 'is-selected' : ''}`}
                    onClick={() => {
                      setMode('reverse');
                      resetRun();
                    }}
                  >
                    Reverse Sequence
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <span className="game-page-section-label">
              {isGrid ? 'Grid Size' : isPair ? 'Board' : 'Starting Span'}
            </span>
            <div className="pill-group">
              {isGrid
                ? gridSizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`mode-pill ${size === s ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSize(s);
                        resetRun();
                      }}
                    >
                      {s} tiles
                    </button>
                  ))
                : isPair
                  ? [
                      { id: '4x3', label: '4×3' },
                      { id: '4x4', label: '4×4' },
                      { id: '6x4', label: '6×4' },
                    ].map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={`mode-pill ${board === b.id ? 'is-selected' : ''}`}
                        onClick={() => {
                          setBoard(b.id);
                          resetRun();
                        }}
                      >
                        {b.label}
                      </button>
                    ))
                  : [3, 4, 5].map((len) => (
                      <button
                        key={len}
                        type="button"
                        className={`mode-pill ${startLength === len ? 'is-selected' : ''}`}
                        onClick={() => {
                          setStartLength(len);
                          resetRun();
                        }}
                      >
                        {len} fish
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

                {!isGrid && !isPair && (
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
                      <span className="stat-label">Spatial Error</span>
                      <span className="stat-value">{latestResult.metrics?.meanSpatialErrorPx ?? 0} px</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : !hasStarted ? (
            <div className="game-start-wrap">
              <div className="game-start-preview" aria-hidden="true">
                {Array.from({ length: 25 }, (_, i) => (
                  <div key={i} className="game-start-preview-cell">
                    {isPair ? '?' : i + 1}
                  </div>
                ))}
              </div>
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
              initialTheme={theme}
              initialBoard={board}
              bestTimeMs={pairBest}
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
                  isGrid || isPair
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
