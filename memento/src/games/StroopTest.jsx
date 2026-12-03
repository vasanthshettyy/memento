import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TactileButton } from '../components/TactileButton';
import { soundEngine } from '../audio/soundEngine';
import { mulberry32 } from '../utils/seededRandom';
import './StroopTest.css';

const COLORS = [
  { id: 'red', label: 'Red', hex: '#ef4444', key: '1' },
  { id: 'blue', label: 'Blue', hex: '#38bdf8', key: '2' },
  { id: 'green', label: 'Green', hex: '#22c55e', key: '3' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b', key: '4' },
];

function buildTrials(count, mode, seed) {
  const rand = mulberry32(seed);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const congruent = mode === 'classic' && rand() < 0.45;
    let inkIdx = Math.floor(rand() * COLORS.length);
    let wordIdx = congruent
      ? inkIdx
      : (inkIdx + 1 + Math.floor(rand() * (COLORS.length - 1))) % COLORS.length;

    if (i > 0 && COLORS[inkIdx].id === list[i - 1].inkId && COLORS[wordIdx].id === list[i - 1].wordId) {
      inkIdx = (inkIdx + 1) % COLORS.length;
      wordIdx = congruent ? inkIdx : (inkIdx + 1) % COLORS.length;
    }

    list.push({
      index: i,
      word: COLORS[wordIdx].label.toUpperCase(),
      wordId: COLORS[wordIdx].id,
      inkId: COLORS[inkIdx].id,
      inkHex: COLORS[inkIdx].hex,
      congruent: wordIdx === inkIdx,
    });
  }
  return list;
}

export function StroopTest({ mode = 'classic', size = 25, onComplete }) {
  const [seed] = useState(() => Math.floor(Math.random() * 2147483647));
  const trials = useMemo(() => buildTrials(size, mode, seed), [size, mode, seed]);

  const [idx, setIdx] = useState(0);
  const [errors, setErrors] = useState(0);
  const [feedback, setFeedback] = useState(null); // 'correct' | 'error' | null

  const runStartRef = useRef(null);
  const stimulusStartRef = useRef(null);
  const logsRef = useRef([]);
  const errorsRef = useRef(0);
  const lockedRef = useRef(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    const now = performance.now();
    if (runStartRef.current === null) runStartRef.current = now;
    stimulusStartRef.current = now;
  }, [idx]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && !finishedRef.current) {
        finishedRef.current = true;
        onComplete?.({
          gameType: 'stroop_test',
          mode: `${mode}_${size}`,
          protocolVersion: 'st-v1.0',
          seed,
          status: 'invalid_tab_blur',
          metrics: {
            totalTimeMs: Math.round(performance.now() - (runStartRef.current || performance.now())),
            meanIntervalMs: 0,
            errors: errorsRef.current,
            accuracy: 0,
            noiseFlag: 'Tab Blur',
          },
          trials: logsRef.current,
        });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [mode, size, seed, onComplete]);

  const handleChoice = useCallback(
    (colorId, timestamp = performance.now()) => {
      if (lockedRef.current || finishedRef.current) return;
      const current = trials[idx];
      if (!current) return;

      lockedRef.current = true;
      const reactionTimeMs = Math.max(0, Math.round(timestamp - (stimulusStartRef.current || timestamp)));
      const isCorrect = colorId === current.inkId;

      logsRef.current.push({
        trial: idx + 1,
        wordId: current.wordId,
        inkId: current.inkId,
        chosenId: colorId,
        congruent: current.congruent,
        correct: isCorrect,
        reactionTimeMs,
      });

      if (isCorrect) {
        soundEngine.playNote(COLORS.findIndex((c) => c.id === colorId));
        setFeedback('correct');
      } else {
        errorsRef.current += 1;
        setErrors(errorsRef.current);
        soundEngine.playError();
        setFeedback('error');
      }

      setTimeout(() => {
        setFeedback(null);
        if (idx + 1 >= trials.length) {
          finishedRef.current = true;
          soundEngine.playChord();
          const totalTimeMs = Math.round(timestamp - (runStartRef.current || timestamp));
          const correctLogs = logsRef.current.filter((l) => l.correct);
          const meanIntervalMs = correctLogs.length
            ? Math.round(correctLogs.reduce((a, b) => a + b.reactionTimeMs, 0) / correctLogs.length)
            : 0;

          const cong = correctLogs.filter((l) => l.congruent);
          const incong = correctLogs.filter((l) => !l.congruent);
          const congMean = cong.length
            ? cong.reduce((a, b) => a + b.reactionTimeMs, 0) / cong.length
            : 0;
          const incongMean = incong.length
            ? incong.reduce((a, b) => a + b.reactionTimeMs, 0) / incong.length
            : 0;
          const interferenceMs = cong.length && incong.length ? Math.round(incongMean - congMean) : 0;

          const accuracy = Math.round(((trials.length - errorsRef.current) / trials.length) * 100);
          const noiseFlag =
            errorsRef.current === 0 ? 'Clean' : errorsRef.current <= 2 ? 'Moderate' : 'High';

          onComplete?.({
            gameType: 'stroop_test',
            mode: `${mode}_${size}`,
            protocolVersion: 'st-v1.0',
            seed,
            status: 'completed',
            metrics: {
              totalTimeMs,
              meanIntervalMs,
              interferenceMs,
              accuracy,
              errors: errorsRef.current,
              noiseFlag,
            },
            trials: logsRef.current,
          });
        } else {
          lockedRef.current = false;
          setIdx((i) => i + 1);
        }
      }, 150);
    },
    [idx, trials, mode, size, seed, onComplete]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat) return;
      const match = COLORS.find((c) => c.key === e.key);
      if (match) {
        e.preventDefault();
        soundEngine.playTap();
        handleChoice(match.id, performance.now());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleChoice]);

  const current = trials[idx];
  const progressPct = Math.round(((idx + 1) / trials.length) * 100);
  const accuracyPct = idx > 0 ? Math.max(0, Math.round(((idx - errors) / idx) * 100)) : 100;

  return (
    <div className="st-wrap">
      <div className="st-hud">
        <span>
          Trial: <strong>{idx + 1}</strong> / {trials.length}
        </span>
        <span>
          Accuracy: <strong>{accuracyPct}%</strong> · Errors: {errors}
        </span>
      </div>

      <div className="st-progress-track">
        <div className="st-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div
        className={`st-stage ${
          feedback === 'correct' ? 'is-correct' : feedback === 'error' ? 'is-error' : ''
        }`}
      >
        <span className="st-prompt">Tap the ink color</span>
        {current && (
          <div key={current.index} className="st-word" style={{ color: current.inkHex }}>
            {current.word}
          </div>
        )}
      </div>

      <div className="st-options">
        {COLORS.map((c) => (
          <TactileButton
            key={c.id}
            variant="secondary"
            onPress={({ timestamp }) => handleChoice(c.id, timestamp)}
            className="st-color-btn"
          >
            <span className="st-color-left">
              <span className="st-swatch" style={{ backgroundColor: c.hex }} />
              <span>{c.label}</span>
            </span>
            <span className="st-key-hint">[{c.key}]</span>
          </TactileButton>
        ))}
      </div>
    </div>
  );
}

