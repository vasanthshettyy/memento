import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { soundEngine } from '../audio/soundEngine';
import { shuffleWithSeed } from '../utils/seededRandom';
import './NumberGrid.css';

const STUDY_MS = {
  15: 4000,
  25: 6000,
  40: 8000,
  50: 10000,
};

export function NumberGrid({ mode = 'schulte', size = 25, onComplete }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2147483647));
  const tiles = useMemo(
    () => shuffleWithSeed(Array.from({ length: size }, (_, i) => i + 1), seed),
    [size, seed]
  );

  const isRecall = mode === 'recall';
  const studyDuration = STUDY_MS[size] || 6000;

  const [phase, setPhase] = useState(isRecall ? 'study' : 'play');
  const [restartCount, setRestartCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [studyLeftMs, setStudyLeftMs] = useState(studyDuration);
  const [nextTarget, setNextTarget] = useState(1);
  const [flash, setFlash] = useState({ num: null, type: null });

  const startRef = useRef(null);
  const pauseStartedRef = useRef(null);
  const pausedTotalRef = useRef(0);
  const lastTapRef = useRef(null);
  const trialsRef = useRef([]);
  const errorsRef = useRef(0);
  const finishedRef = useRef(false);

  const beginPlay = () => {
    const now = performance.now();
    startRef.current = now;
    lastTapRef.current = now;
    pausedTotalRef.current = 0;
    setPhase('play');
  };

  useEffect(() => {
    if (phase === 'play' && startRef.current === null) {
      const now = performance.now();
      startRef.current = now;
      lastTapRef.current = now;
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'play' || paused) return undefined;
    const id = setInterval(() => {
      if (startRef.current !== null) {
        setElapsedMs(Math.max(0, performance.now() - startRef.current - pausedTotalRef.current));
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, paused]);

  useEffect(() => {
    if (phase !== 'study' || paused) return undefined;
    const startedAt = performance.now();
    const initialLeft = studyDuration;
    const id = setInterval(() => {
      const left = Math.max(0, initialLeft - (performance.now() - startedAt));
      setStudyLeftMs(left);
      if (left <= 0) {
        clearInterval(id);
        beginPlay();
      }
    }, 60);
    return () => clearInterval(id);
  }, [phase, paused, restartCount, studyDuration]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && phase === 'play' && !paused && !finishedRef.current) {
        finishedRef.current = true;
        onComplete?.({
          gameType: 'number_grid',
          mode: `${mode}_${size}`,
          protocolVersion: 'ng-v1.0',
          seed,
          status: 'invalid_tab_blur',
          metrics: {
            totalTimeMs: Math.round(
              performance.now() - (startRef.current || performance.now()) - pausedTotalRef.current
            ),
            meanIntervalMs: 0,
            errors: errorsRef.current,
            noiseFlag: 'Tab Blur',
          },
          trials: trialsRef.current,
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [mode, size, seed, phase, paused, onComplete]);

  const handleRestart = () => {
    setSeed(Math.floor(Math.random() * 2147483647));
    setPhase(isRecall ? 'study' : 'play');
    setRestartCount((c) => c + 1);
    setPaused(false);
    setElapsedMs(0);
    setStudyLeftMs(studyDuration);
    setNextTarget(1);
    setFlash({ num: null, type: null });
    startRef.current = isRecall ? null : performance.now();
    lastTapRef.current = startRef.current;
    pauseStartedRef.current = null;
    pausedTotalRef.current = 0;
    trialsRef.current = [];
    errorsRef.current = 0;
    finishedRef.current = false;
  };

  const handleTogglePause = () => {
    if (paused) {
      if (pauseStartedRef.current !== null) {
        pausedTotalRef.current += performance.now() - pauseStartedRef.current;
        pauseStartedRef.current = null;
      }
      setPaused(false);
    } else {
      pauseStartedRef.current = performance.now();
      setPaused(true);
    }
  };

  const triggerFlash = (num, type) => {
    setFlash({ num, type });
    setTimeout(() => {
      setFlash((prev) => (prev.num === num ? { num: null, type: null } : prev));
    }, 180);
  };

  const handleTilePress = (num) => ({ timestamp }) => {
    if (phase !== 'play' || paused || finishedRef.current) return;

    const intervalMs = Math.round(timestamp - (lastTapRef.current || timestamp));
    const isCorrect = num === nextTarget;

    trialsRef.current.push({
      target: nextTarget,
      tapped: num,
      correct: isCorrect,
      timestamp: Math.round(timestamp),
      intervalMs,
    });

    if (isCorrect) {
      lastTapRef.current = timestamp;
      soundEngine.playTap(440 + Math.min(num, 30) * 10);
      triggerFlash(num, 'correct');

      if (nextTarget === size) {
        finishedRef.current = true;
        soundEngine.playChord();
        const totalTimeMs = Math.round(
          timestamp - (startRef.current || timestamp) - pausedTotalRef.current
        );
        const correctTrials = trialsRef.current.filter((t) => t.correct);
        const meanIntervalMs = correctTrials.length
          ? Math.round(correctTrials.reduce((acc, t) => acc + t.intervalMs, 0) / correctTrials.length)
          : 0;
        const noiseFlag = errorsRef.current === 0 ? 'Clean' : errorsRef.current <= 2 ? 'Moderate' : 'High';

        onComplete?.({
          gameType: 'number_grid',
          mode: `${mode}_${size}`,
          protocolVersion: 'ng-v1.0',
          seed,
          status: 'completed',
          metrics: {
            totalTimeMs,
            meanIntervalMs,
            errors: errorsRef.current,
            noiseFlag,
          },
          trials: trialsRef.current,
        });
      } else {
        setNextTarget((t) => t + 1);
      }
    } else {
      errorsRef.current += 1;
      soundEngine.playError();
      triggerFlash(num, 'error');
    }
  };

  const colsClass = size === 15 ? 'ng-grid--3' : 'ng-grid--5';
  const studyPct = Math.round((studyLeftMs / studyDuration) * 100);

  return (
    <div className="ng-wrap">
      <div className="ng-hud">
        <span className="ng-timer">
          <Clock size={15} />
          <span>{(elapsedMs / 1000).toFixed(1)}s</span>
        </span>
        <span>
          Find number: <strong className="ng-target">{nextTarget}</strong>
        </span>
      </div>

      {phase === 'study' && (
        <div className="ng-study-bar-wrap">
          <div className="ng-study-track">
            <div className="ng-study-fill" style={{ width: `${studyPct}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Memorize positions ({Math.ceil(studyLeftMs / 1000)}s)
            </span>
            <TactileButton
              variant="secondary"
              onPress={beginPlay}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              Ready early
            </TactileButton>
          </div>
        </div>
      )}

      <div className="ng-grid-shell">
        <div className={`ng-grid ${colsClass}`}>
          {tiles.map((num) => {
            const isRevealed = !paused && (!isRecall || phase === 'study' || num < nextTarget);
            const flashClass =
              flash.num === num
                ? flash.type === 'correct'
                  ? 'is-correct-flash'
                  : 'is-error-flash'
                : '';

            return (
              <TactileButton
                key={num}
                variant="tile"
                sound={false}
                onPress={handleTilePress(num)}
                className={`ng-tile ${!isRevealed ? 'is-hidden-face' : ''} ${flashClass}`.trim()}
                aria-label={isRevealed ? `Number ${num}` : 'Hidden tile'}
              >
                {isRevealed ? num : '•'}
              </TactileButton>
            );
          })}
        </div>

        {paused && (
          <div className="ng-paused-overlay">
            Paused
          </div>
        )}
      </div>

      <div className="ng-controls">
        <TactileButton variant="glass" onPress={handleRestart} className="ng-ctrl-btn">
          <RotateCcw size={14} />
          Restart
        </TactileButton>
        <TactileButton variant="glass" onPress={handleTogglePause} className="ng-ctrl-btn">
          {paused ? <Play size={14} /> : <Pause size={14} />}
          {paused ? 'Resume' : 'Pause'}
        </TactileButton>
      </div>
    </div>
  );
}
