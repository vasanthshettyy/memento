import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { mulberry32 } from '../utils/seededRandom';
import './GlowFish.css';

const FISH_COLORS = [
  '#56b4e9', '#009e73', '#e69f00',
  '#cc79a7', '#38bdf8', '#2dd4bf',
  '#fbbf24', '#f472b6', '#60a5fa',
];

function generateFishLayout(seed) {
  const rand = mulberry32(seed);
  const fish = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const id = row * 3 + col;
      const cx = 85 + col * 155 + (rand() - 0.5) * 52;
      const cy = 68 + row * 102 + (rand() - 0.5) * 34;
      const facing = col === 2 || rand() > 0.5 ? 1 : -1;
      const dx = `${((rand() - 0.5) * 18).toFixed(1)}px`;
      const dy = `${((rand() - 0.5) * 14).toFixed(1)}px`;
      const dur = `${(5.5 + rand() * 4).toFixed(1)}s`;
      const delay = `${(-rand() * 4).toFixed(1)}s`;
      fish.push({ id, cx, cy, facing, dx, dy, dur, delay, color: FISH_COLORS[id] });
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

export function GlowFish({ mode = 'forward', startLength = 3, onComplete }) {
  const [baseSeed] = useState(() => Math.floor(Math.random() * 2147483647));
  const [roundIdx, setRoundIdx] = useState(0);
  const [length, setLength] = useState(startLength);
  const [trialInLevel, setTrialInLevel] = useState(1);
  const [strikes, setStrikes] = useState(0);
  const [phase, setPhase] = useState('show'); // 'show' | 'input' | 'between'
  const [litFish, setLitFish] = useState(null);
  const [tappedCount, setTappedCount] = useState(0);
  const [betweenMsg, setBetweenMsg] = useState('Nice — next round');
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
  const eventsRef = useRef([]);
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
        protocolVersion: 'gf-v1.1',
        seed: baseSeed,
        status,
        paused: false,
        tabBlurred: status === 'invalid_tab_blur',
        events: eventsRef.current,
        metrics: {
          maxReliableSpan: maxSpanRef.current,
          meanInterTapMs,
          meanSpatialErrorPx,
          noiseFlag,
        },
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
      const startAt = idx * 900 + 350;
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

    const endAt = sequence.length * 900 + 400;
    timers.push(
      setTimeout(() => {
        if (cancelled) return;
        inputIndexRef.current = 0;
        setTappedCount(0);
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
    eventsRef.current.push({
      type: 'tap',
      t: Math.round(now),
      round: currentRound.round,
      length,
      expectedFishId,
      tappedFishId: fishId,
      isCorrect,
      spatialErrorPx,
    });

    if (isCorrect) {
      soundEngine.playNote(fishId);
      setTapFeedback({ id: fishId, type: 'correct' });
      setTimeout(() => setTapFeedback({ id: null, type: null }), 180);

      if (idx + 1 === expectedOrder.length) {
        currentRound.passed = true;
        eventsRef.current.push({
          type: 'round_end',
          t: Math.round(now),
          round: currentRound.round,
          length,
          passed: true,
        });
        maxSpanRef.current = Math.max(maxSpanRef.current, length);
        soundEngine.playChord();
        setTappedCount(length);

        if (trialInLevel >= 3) {
          if (length >= 9) {
            finishRun('completed');
            return;
          }
          setBetweenMsg(`Level cleared — moving to ${length + 1} fish`);
          setPhase('between');
          setTimeout(() => {
            setLength((l) => l + 1);
            setTrialInLevel(1);
            setStrikes(0);
            setRoundIdx((r) => r + 1);
            setPhase('show');
          }, 750);
        } else {
          setBetweenMsg(`Nice — round ${trialInLevel + 1}/3 at ${length} fish`);
          setPhase('between');
          setTimeout(() => {
            setTrialInLevel((t) => t + 1);
            setRoundIdx((r) => r + 1);
            setPhase('show');
          }, 700);
        }
      } else {
        inputIndexRef.current += 1;
        setTappedCount(idx + 1);
      }
    } else {
      soundEngine.playError();
      setTapFeedback({ id: fishId, type: 'error' });
      setTimeout(() => setTapFeedback({ id: null, type: null }), 220);

      eventsRef.current.push({
        type: 'round_end',
        t: Math.round(now),
        round: currentRound.round,
        length,
        passed: false,
      });

      const nextStrikes = strikes + 1;
      if (nextStrikes >= 3) {
        finishRun(maxSpanRef.current > 0 ? 'completed' : 'aborted');
      } else {
        const left = 3 - nextStrikes;
        setBetweenMsg(`Try again — ${left} ${left === 1 ? 'chance' : 'chances'} left at span ${length}`);
        setStrikes(nextStrikes);
        setPhase('between');
        setTimeout(() => {
          setRoundIdx((r) => r + 1);
          setPhase('show');
        }, 850);
      }
    }
  };

  const isIsolated = phase === 'show' || phase === 'input';

  return (
    <div className="gf-wrap">
      <div className="gf-hud">
        <span>
          Span: <strong>{length}</strong> · Round <strong>{trialInLevel}/3</strong> · {mode === 'reverse' ? 'Reverse' : 'Forward'}
        </span>
        <span>Strikes: <strong>{strikes}/3</strong></span>
      </div>

      <div
        className={`gf-turn-banner ${
          phase === 'show' ? 'is-show' : phase === 'input' ? 'is-input' : 'is-between'
        }`}
        role="status"
        aria-live="polite"
      >
        {phase === 'show'
          ? 'Watch the sequence'
          : phase === 'input'
            ? `Your turn — ${tappedCount}/${length}`
            : betweenMsg}
      </div>

      <div className={`gf-stage ${isIsolated ? 'is-isolated' : ''}`}>
        <div className="gf-backdrop" aria-hidden="true">
          <div className="gf-ray gf-ray--1" />
          <div className="gf-ray gf-ray--2" />
          <div className="gf-ray gf-ray--3" />
          {[
            { left: '14%', size: 4, dur: '9s', delay: '-2s' },
            { left: '28%', size: 3, dur: '11s', delay: '-6s' },
            { left: '43%', size: 5, dur: '8.5s', delay: '-1s' },
            { left: '58%', size: 4, dur: '10.5s', delay: '-4s' },
            { left: '72%', size: 6, dur: '9.5s', delay: '-7s' },
            { left: '86%', size: 3, dur: '12s', delay: '-3s' },
          ].map((b, i) => (
            <span
              key={i}
              className="gf-bubble"
              style={{
                left: b.left,
                width: `${b.size}px`,
                height: `${b.size}px`,
                '--bdur': b.dur,
                '--bdelay': b.delay,
              }}
            />
          ))}
        </div>

        <svg viewBox="0 0 480 340" className="gf-svg" role="group" aria-label="Glow Fish underwater stage">
          <defs>
            <radialGradient id="gfGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Minimal seafloor & kelp silhouettes (bottom 14%) */}
          <path
            d="M0 318 Q120 302 240 314 T480 310 L480 340 L0 340 Z"
            fill="#040a11"
          />
          <g className="gf-ambient">
            <path d="M26 338 Q18 296 30 264 Q38 298 34 338" fill="rgba(14, 42, 56, 0.45)" className="gf-kelp" />
            <path d="M62 338 Q56 308 66 282 Q72 308 68 338" fill="rgba(14, 42, 56, 0.35)" className="gf-kelp" />
            <path d="M418 338 Q424 304 414 278 Q408 306 412 338" fill="rgba(14, 42, 56, 0.35)" className="gf-kelp" />
            <path d="M448 338 Q456 292 444 258 Q436 294 440 338" fill="rgba(14, 42, 56, 0.45)" className="gf-kelp" />
          </g>

          {fishLayout.map((fish) => {
            const isLit = litFish === fish.id;
            const isCorrectFb = tapFeedback.id === fish.id && tapFeedback.type === 'correct';
            const isErrorFb = tapFeedback.id === fish.id && tapFeedback.type === 'error';
            const fbClass = isCorrectFb ? 'is-correct' : isErrorFb ? 'is-error' : '';
            const ringStroke = isCorrectFb
              ? '#22c55e'
              : isErrorFb
                ? '#ef4444'
                : isLit
                  ? '#ffffff'
                  : 'rgba(255,255,255,0.08)';
            const ringFill = isCorrectFb
              ? 'rgba(34, 197, 94, 0.28)'
              : isErrorFb
                ? 'rgba(239, 68, 68, 0.28)'
                : isLit
                  ? fish.color
                  : 'rgba(255,255,255,0.025)';

            return (
              <g
                key={fish.id}
                role="button"
                tabIndex={0}
                aria-label={`Fish ${fish.id + 1}`}
                style={{
                  '--dx': fish.dx,
                  '--dy': fish.dy,
                  '--dur': fish.dur,
                  '--delay': fish.delay,
                }}
                className={`gf-fish-group ${isLit ? 'is-lit' : ''} ${fbClass}`.trim()}
                onPointerDown={handleFishTap(fish.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleFishTap(fish.id)(e);
                  }
                }}
              >
                <circle cx={fish.cx} cy={fish.cy} r={34} fill="transparent" />
                <circle
                  cx={fish.cx}
                  cy={fish.cy}
                  r={isLit || isCorrectFb || isErrorFb ? 32 : 24}
                  fill={ringFill}
                  fillOpacity={isLit && !isCorrectFb && !isErrorFb ? 0.24 : 1}
                  stroke={ringStroke}
                  strokeWidth={isLit || isCorrectFb || isErrorFb ? 2 : 1}
                />
                {(isLit || isCorrectFb || isErrorFb) && (
                  <circle
                    cx={fish.cx}
                    cy={fish.cy}
                    r="38"
                    fill="none"
                    stroke={isCorrectFb ? '#22c55e' : isErrorFb ? '#ef4444' : fish.color}
                    strokeOpacity="0.6"
                    strokeWidth="1.5"
                  />
                )}
                <g transform={`translate(${fish.cx}, ${fish.cy}) scale(${fish.facing}, 1)`}>
                  {/* Dorsal fin */}
                  <path
                    d="M-4,-8 Q0,-15 5,-7 Z"
                    fill={fish.color}
                    fillOpacity={isLit ? 0.95 : 0.65}
                  />
                  {/* Tail fin */}
                  <polygon
                    points="-12,0 -22,-8 -19,0 -22,8"
                    fill={fish.color}
                    fillOpacity={isLit ? 0.95 : 0.68}
                  />
                  {/* Body */}
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="14"
                    ry="8.5"
                    fill={fish.color}
                    fillOpacity={isLit ? 1 : 0.78}
                  />
                  {/* Eye */}
                  <circle cx="7" cy="-2" r="2" fill="#040812" />
                  <circle cx="7.6" cy="-2.5" r="0.7" fill="#ffffff" />
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
