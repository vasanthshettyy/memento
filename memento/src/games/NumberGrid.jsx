import { useEffect, useMemo, useRef, useState } from 'react';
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
  const [seed] = useState(() => Math.floor(Math.random() * 2147483647));
  const tiles = useMemo(
    () => shuffleWithSeed(Array.from({ length: size }, (_, i) => i + 1), seed),
    [size, seed]
  );

  const isRecall = mode === 'recall';
  const studyDuration = STUDY_MS[size] || 6000;

  const [phase, setPhase] = useState(isRecall ? 'study' : 'play');
  const [studyLeftMs, setStudyLeftMs] = useState(studyDuration);
  const [nextTarget, setNextTarget] = useState(1);
  const [errors, setErrors] = useState(0);
  const [flash, setFlash] = useState({ num: null, type: null });

  const startRef = useRef(null);
  const lastTapRef = useRef(null);
  const trialsRef = useRef([]);
  const errorsRef = useRef(0);
  const finishedRef = useRef(false);

  const beginPlay = () => {
    const now = performance.now();
    startRef.current = now;
    lastTapRef.current = now;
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
    if (phase !== 'study') return undefined;
    const startedAt = performance.now();
    const id = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const left = Math.max(0, studyDuration - elapsed);
      setStudyLeftMs(left);
      if (left <= 0) {
        clearInterval(id);
        beginPlay();
      }
    }, 60);
    return () => clearInterval(id);
  }, [phase, studyDuration]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && phase === 'play' && !finishedRef.current) {
        finishedRef.current = true;
        onComplete?.({
          gameType: 'number_grid',
          mode: `${mode}_${size}`,
          protocolVersion: 'ng-v1.0',
          seed,
          status: 'invalid_tab_blur',
          metrics: {
            totalTimeMs: Math.round(performance.now() - (startRef.current || performance.now())),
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
  }, [mode, size, seed, phase, onComplete]);

  const triggerFlash = (num, type) => {
    setFlash({ num, type });
    setTimeout(() => {
      setFlash((prev) => (prev.num === num ? { num: null, type: null } : prev));
    }, 180);
  };

  const handleTilePress = (num) => ({ timestamp }) => {
    if (phase !== 'play' || finishedRef.current) return;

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
        const totalTimeMs = Math.round(timestamp - (startRef.current || timestamp));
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
      setErrors(errorsRef.current);
      soundEngine.playError();
      triggerFlash(num, 'error');
    }
  };

  const colsClass = size === 15 ? 'ng-grid--3' : 'ng-grid--5';
  const studyPct = Math.round((studyLeftMs / studyDuration) * 100);

  return (
    <div className="ng-wrap">
      <div className="ng-hud">
        <span>
          Next: <strong className="ng-target">{nextTarget}</strong> / {size}
        </span>
        <span>Errors: {errors}</span>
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

      <div className={`ng-grid ${colsClass}`}>
        {tiles.map((num) => {
          const isRevealed = !isRecall || phase === 'study' || num < nextTarget;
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
              onPress={handleTilePress(num)}
              className={`ng-tile ${!isRevealed ? 'is-hidden-face' : ''} ${flashClass}`.trim()}
              aria-label={isRevealed ? `Number ${num}` : 'Hidden tile'}
            >
              {isRevealed ? num : '•'}
            </TactileButton>
          );
        })}
      </div>
    </div>
  );
}
