import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { mulberry32 } from '../utils/seededRandom';
import './GlowFish.css';

const FISH_COLORS = [
  '#56b4e9', '#009e73', '#e69f00',
  '#cc79a7', '#0072b2', '#56b4e9',
  '#009e73', '#e69f00', '#cc79a7',
];

function generateFishLayout(seed) {
  const rand = mulberry32(seed);
  const fish = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const id = row * 3 + col;
      const cx = 60 + col * 120 + (rand() - 0.5) * 44;
      const cy = 52 + row * 88 + (rand() - 0.5) * 32;
      fish.push({ id, cx, cy, color: FISH_COLORS[id] });
    }
  }
  return fish;
}

function generateSequence(length, seed) {
  const rand = mulberry32(seed);
  const seq = [];
  for (let i = 0; i < length; i += 1) {
    let next = Math.floor(rand() * 9);
    if (i > 0 && next === seq[i - 1]) {
      next = (next + 1 + Math.floor(rand() * 8)) % 9;
    }
    seq.push(next);
  }
  return seq;
}

export function GlowFish({ mode = 'forward', onComplete }) {
  const [baseSeed] = useState(() => Math.floor(Math.random() * 2147483647));
  const [roundIdx, setRoundIdx] = useState(0);
  const [length, setLength] = useState(3);
  const [strikes, setStrikes] = useState(0);
  const [phase, setPhase] = useState('show'); // 'show' | 'input' | 'between'
  const [litFish, setLitFish] = useState(null);
  const [tapFeedback, setTapFeedback] = useState({ id: null, type: null });

  const fishLayout = useMemo(() => generateFishLayout(baseSeed + roundIdx * 31), [baseSeed, roundIdx]);
  const sequence = useMemo(() => generateSequence(length, baseSeed + roundIdx * 97 + 13), [length, baseSeed, roundIdx]);
  const expectedOrder = useMemo(
    () => (mode === 'reverse' ? [...sequence].reverse() : sequence),
    [mode, sequence]
  );

  const inputIndexRef = useRef(0);
  const lastTapTimeRef = useRef(null);
  const maxSpanRef = useRef(0);
  const trialsRef = useRef([]);
  const finishedRef = useRef(false);

  const finishRun = useCallback(
    (status = 'completed') => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      const allTaps = trialsRef.current.flatMap((r) => r.taps);
      const validLatencies = allTaps.map((t) => t.reactionTimeMs).filter((ms) => ms > 0);
      const meanInterTapMs = validLatencies.length
        ? Math.round(validLatencies.reduce((a, b) => a + b, 0) / validLatencies.length)
        : 0;

      const errorDists = allTaps.filter((t) => !t.isCorrect).map((t) => t.spatialErrorPx);
      const meanSpatialErrorPx = errorDists.length
        ? Math.round(errorDists.reduce((a, b) => a + b, 0) / errorDists.length)
        : 0;

      const noiseFlag =
        status === 'invalid_tab_blur'
          ? 'Tab Blur'
          : errorDists.length <= 1
            ? 'Clean'
            : errorDists.length <= 3
              ? 'Moderate'
              : 'High';

      onComplete?.({
        gameType: 'glow_fish',
        mode: `corsi_${mode}`,
        protocolVersion: 'gf-v1.0',
        seed: baseSeed,
        status,
        metrics: {
          maxReliableSpan: maxSpanRef.current,
          meanInterTapMs,
          meanSpatialErrorPx,
          noiseFlag,
        },
        trials: trialsRef.current,
      });
    },
    [baseSeed, mode, onComplete]
  );

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && !finishedRef.current) {
        finishRun('invalid_tab_blur');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [finishRun]);

  useEffect(() => {
    if (phase !== 'show') return undefined;
    let cancelled = false;
    const timers = [];

    sequence.forEach((fishId, idx) => {
      const startAt = idx * 900 + 300;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          setLitFish(fishId);
          soundEngine.playNote(fishId);
        }, startAt)
      );
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          setLitFish(null);
        }, startAt + 650)
      );
    });

    const endAt = sequence.length * 900 + 350;
    timers.push(
      setTimeout(() => {
        if (cancelled) return;
        inputIndexRef.current = 0;
        lastTapTimeRef.current = performance.now();
        trialsRef.current.push({
          round: roundIdx + 1,
          length,
          sequence,
          expectedOrder,
          taps: [],
          passed: false,
        });
        setPhase('input');
      }, endAt)
    );

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [phase, sequence, expectedOrder, length, roundIdx]);

  const handleFishTap = (fishId) => (e) => {
    e.preventDefault();
    if (phase !== 'input' || finishedRef.current) return;

    const now = performance.now();
    const reactionTimeMs = Math.round(now - (lastTapTimeRef.current || now));
    lastTapTimeRef.current = now;

    const idx = inputIndexRef.current;
    const expectedFishId = expectedOrder[idx];
    const isCorrect = fishId === expectedFishId;

    const tappedFish = fishLayout.find((f) => f.id === fishId);
    const expectedFish = fishLayout.find((f) => f.id === expectedFishId);
    const spatialErrorPx =
      tappedFish && expectedFish
        ? Math.round(Math.hypot(tappedFish.cx - expectedFish.cx, tappedFish.cy - expectedFish.cy))
        : 0;

    const currentRound = trialsRef.current[trialsRef.current.length - 1];
    currentRound.taps.push({
      expectedFishId,
      tappedFishId: fishId,
      reactionTimeMs,
      isCorrect,
      spatialErrorPx,
    });

    if (isCorrect) {
      soundEngine.playNote(fishId);
      setTapFeedback({ id: fishId, type: 'correct' });
      setTimeout(() => setTapFeedback({ id: null, type: null }), 180);

      if (idx + 1 === expectedOrder.length) {
        currentRound.passed = true;
        maxSpanRef.current = Math.max(maxSpanRef.current, length);
        soundEngine.playChord();

        if (length >= 9) {
          finishRun('completed');
          return;
        }

        setPhase('between');
        setTimeout(() => {
          setLength((l) => l + 1);
          setStrikes(0);
          setRoundIdx((r) => r + 1);
          setPhase('show');
        }, 700);
      } else {
        inputIndexRef.current += 1;
      }
    } else {
      soundEngine.playError();
      setTapFeedback({ id: fishId, type: 'error' });
      setTimeout(() => setTapFeedback({ id: null, type: null }), 220);

      const nextStrikes = strikes + 1;
      if (nextStrikes >= 2) {
        finishRun('completed');
      } else {
        setStrikes(nextStrikes);
        setPhase('between');
        setTimeout(() => {
          setRoundIdx((r) => r + 1);
          setPhase('show');
        }, 700);
      }
    }
  };

  const isIsolated = phase === 'show' || phase === 'input';

  return (
    <div className="gf-wrap">
      <div className="gf-hud">
        <span>
          Length: <strong>{length}</strong> · {mode === 'reverse' ? 'Reverse' : 'Forward'}
        </span>
        <span>
          {phase === 'show' ? 'Watch sequence…' : phase === 'input' ? 'Your turn' : 'Next round…'} · Strikes: {strikes}/2
        </span>
      </div>

      <div className={`gf-stage ${isIsolated ? 'is-isolated' : ''}`}>
        <svg viewBox="0 0 360 280" className="gf-svg" role="img" aria-label="Glow Fish underwater stage">
          <circle cx="90" cy="80" r="36" stroke="rgba(86,180,233,0.12)" strokeWidth="1" fill="none" className="gf-ambient-ripple" />
          <circle cx="260" cy="190" r="44" stroke="rgba(0,158,115,0.12)" strokeWidth="1" fill="none" className="gf-ambient-ripple" />

          {fishLayout.map((fish) => {
            const isLit = litFish === fish.id;
            const fbClass =
              tapFeedback.id === fish.id
                ? tapFeedback.type === 'correct'
                  ? 'is-correct'
                  : 'is-error'
                : '';

            return (
              <g
                key={fish.id}
                className={`gf-fish-group ${isLit ? 'is-lit' : ''} ${fbClass}`.trim()}
                onPointerDown={handleFishTap(fish.id)}
              >
                <circle
                  cx={fish.cx}
                  cy={fish.cy}
                  r={isLit ? 26 : 22}
                  fill={isLit ? fish.color : 'rgba(255,255,255,0.03)'}
                  fillOpacity={isLit ? 0.25 : 1}
                  stroke={isLit ? '#ffffff' : 'rgba(255,255,255,0.08)'}
                  strokeWidth={isLit ? 1.5 : 1}
                />
                <ellipse
                  cx={fish.cx}
                  cy={fish.cy}
                  rx="13"
                  ry="7.5"
                  fill={fish.color}
                  fillOpacity={isLit ? 1 : 0.72}
                />
                <polygon
                  points={`${fish.cx - 12},${fish.cy} ${fish.cx - 20},${fish.cy - 6} ${fish.cx - 20},${fish.cy + 6}`}
                  fill={fish.color}
                  fillOpacity={isLit ? 0.95 : 0.6}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

