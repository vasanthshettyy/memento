import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Diamond,
  Flame,
  Heart,
  Hexagon,
  Moon,
  RotateCcw,
  Share2,
  Square,
  Star,
  Sun,
  Triangle,
  Zap,
  Anchor,
} from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { soundEngine } from '../audio/soundEngine';
import { shuffleWithSeed } from '../utils/seededRandom';
import './PairMatch.css';

const SHAPE_ICONS = [
  Circle,
  Square,
  Triangle,
  Diamond,
  Star,
  Hexagon,
  Heart,
  Moon,
  Sun,
  Zap,
  Flame,
  Anchor,
];

const BOARD_CONFIG = {
  '4x3': { cols: 4, pairs: 6, label: '4×3' },
  '4x4': { cols: 4, pairs: 8, label: '4×4' },
  '6x4': { cols: 6, pairs: 12, label: '6×4' },
};

export function PairMatch({
  theme = 'shapes',
  board = '4x4',
  bestTimeMs = null,
  onComplete,
}) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2147483647));

  const config = BOARD_CONFIG[board] || BOARD_CONFIG['4x4'];

  const cards = useMemo(() => {
    const pairs = Array.from({ length: config.pairs }, (_, i) => i);
    return shuffleWithSeed([...pairs, ...pairs], seed).map((pairId, index) => ({
      index,
      pairId,
    }));
  }, [config.pairs, seed]);

  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [moves, setMoves] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [copied, setCopied] = useState(false);

  const startRef = useRef(null);
  const flippedRef = useRef([]);
  const lockRef = useRef(false);
  const errorsRef = useRef(0);
  const eventsRef = useRef([]);
  const finishedRef = useRef(false);

  useEffect(() => {
    const now = performance.now();
    startRef.current = now;
    eventsRef.current = [{ type: 'run_start', t: Math.round(now) }];
  }, [seed]);

  useEffect(() => {
    if (finishedRef.current) return undefined;
    const id = setInterval(() => {
      if (startRef.current !== null) {
        setElapsedMs(performance.now() - startRef.current);
      }
    }, 100);
    return () => clearInterval(id);
  }, [seed]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && startRef.current !== null && !finishedRef.current) {
        finishedRef.current = true;
        onComplete?.({
          gameType: 'pair_match',
          mode: `${theme}_${board}`,
          protocolVersion: 'pm-v1.0',
          seed,
          status: 'invalid_tab_blur',
          paused: false,
          tabBlurred: true,
          events: eventsRef.current,
          metrics: {
            totalTimeMs: Math.round(performance.now() - startRef.current),
            moves,
            errors: errorsRef.current,
            noiseFlag: 'Tab Blur',
          },
        });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [theme, board, seed, moves, onComplete]);

  const resetBoard = () => {
    setSeed(Math.floor(Math.random() * 2147483647));
    flippedRef.current = [];
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setElapsedMs(0);
    startRef.current = null;
    lockRef.current = false;
    errorsRef.current = 0;
    eventsRef.current = [];
    finishedRef.current = false;
  };

  const handleCardPress = (card) => ({ timestamp }) => {
    if (lockRef.current || finishedRef.current) return;
    if (flippedRef.current.includes(card.index) || matched.includes(card.pairId)) return;

    if (startRef.current === null) {
      startRef.current = timestamp;
      eventsRef.current.push({ type: 'run_start', t: Math.round(timestamp) });
    }

    const nextFlipped = [...flippedRef.current, card.index];
    flippedRef.current = nextFlipped;
    setFlipped(nextFlipped);

    if (nextFlipped.length < 2) {
      soundEngine.playTap();
      return;
    }

    const nextMoves = moves + 1;
    setMoves(nextMoves);
    lockRef.current = true;

    const firstCard = cards[nextFlipped[0]];
    const isMatch = firstCard.pairId === card.pairId;

    eventsRef.current.push({
      type: 'move',
      t: Math.round(timestamp),
      firstPairId: firstCard.pairId,
      secondPairId: card.pairId,
      isMatch,
    });

    if (isMatch) {
      const nextMatched = [...matched, card.pairId];
      flippedRef.current = [];
      setMatched(nextMatched);
      setFlipped([]);
      lockRef.current = false;
      soundEngine.playNote(card.pairId);

      if (nextMatched.length === config.pairs) {
        finishedRef.current = true;
        soundEngine.playChord();
        const totalTimeMs = Math.round(timestamp - startRef.current);
        const noiseFlag =
          errorsRef.current <= 2 ? 'Clean' : errorsRef.current <= 6 ? 'Moderate' : 'High';

        onComplete?.({
          gameType: 'pair_match',
          mode: `${theme}_${board}`,
          protocolVersion: 'pm-v1.0',
          seed,
          status: 'completed',
          paused: false,
          tabBlurred: false,
          events: eventsRef.current,
          metrics: {
            totalTimeMs,
            moves: nextMoves,
            pairs: config.pairs,
            errors: errorsRef.current,
            noiseFlag,
          },
        });
      }
    } else {
      errorsRef.current += 1;
      soundEngine.playError();
      setTimeout(() => {
        flippedRef.current = [];
        setFlipped([]);
        lockRef.current = false;
      }, 650);
    }
  };

  const handleShare = () => {
    const text = `Memento Pair Match (${config.label} · ${theme}) — ${matched.length}/${config.pairs} pairs in ${moves} moves (${(elapsedMs / 1000).toFixed(1)}s)`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const renderFace = (pairId) => {
    if (theme === 'numbers') return pairId + 1;
    if (theme === 'letters') return String.fromCharCode(65 + pairId);
    const Icon = SHAPE_ICONS[pairId % SHAPE_ICONS.length];
    return <Icon size={22} />;
  };

  return (
    <div className="pm-wrap">
      <div className="pm-topbar">
        <p className="pm-subtitle">
          Flip two cards at a time and clear the board as efficiently as you can.
        </p>

        <div className="pm-actions">
          <TactileButton
            variant="glass"
            onPress={resetBoard}
            className="pm-action-btn"
          >
            <RotateCcw size={14} />
            Reset
          </TactileButton>
          <TactileButton
            variant="glass"
            onPress={handleShare}
            className="pm-action-btn"
          >
            <Share2 size={14} />
            {copied ? 'Copied' : 'Share Result'}
          </TactileButton>
        </div>
      </div>

      <div className="pm-chips">
        <span className="pm-chip">
          MOVES <strong>{moves}</strong>
        </span>
        <span className="pm-chip">
          BEST <strong>{bestTimeMs ? `${(bestTimeMs / 1000).toFixed(1)}s` : '—'}</strong>
        </span>
        <span className="pm-chip">
          PAIRS <strong>{matched.length}/{config.pairs}</strong>
        </span>
        <span className="pm-chip">
          TIME <strong>{(elapsedMs / 1000).toFixed(1)}s</strong>
        </span>
      </div>

      <div className="pm-chips">
        <span className="pm-chip">
          Theme: {theme.charAt(0).toUpperCase() + theme.slice(1)}
        </span>
        <span className="pm-chip">
          Board: {config.label}
        </span>
      </div>

      <div className={`pm-grid pm-grid--${config.cols}`}>
        {cards.map((card) => {
          const isMatched = matched.includes(card.pairId);
          const isFlipped = isMatched || flipped.includes(card.index);
          return (
            <div key={card.index} className="pm-card-outer">
              <TactileButton
                variant="tile"
                sound={false}
                onPress={handleCardPress(card)}
                className={`pm-card-btn ${isMatched ? 'is-matched' : isFlipped ? 'is-flipped' : ''}`.trim()}
                aria-label={isFlipped ? `Card ${card.pairId + 1}` : 'Face-down card'}
              >
                {isFlipped ? renderFace(card.pairId) : '?'}
              </TactileButton>
            </div>
          );
        })}
      </div>
    </div>
  );
}
