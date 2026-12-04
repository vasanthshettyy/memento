import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { formatModeLabel } from '../../games/gameConfig';
import { GlassShimmer } from '../loaders/MementoLoaders';
import './analytics.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function formatMetric(val, unit) {
  if (val === null || val === undefined) return '—';
  if (unit === 'ms') return `${(val / 1000).toFixed(1)}s`;
  if (unit === 'moves') return `${Math.round(val)} moves`;
  return `Span ${val}`;
}

function findNearestLabel(bins, target) {
  if (!bins?.length || target === null || target === undefined) return null;
  let best = bins[0];
  let bestDiff = Math.abs(bins[0].midpoint - target);
  for (const b of bins) {
    const diff = Math.abs(b.midpoint - target);
    if (diff < bestDiff) {
      best = b;
      bestDiff = diff;
    }
  }
  return best.label;
}

function positionPct(val, fastest, slowest, direction) {
  if (val === null || val === undefined || fastest === null || slowest === null) return null;
  if (fastest === slowest) return 50;
  const span = Math.abs(slowest - fastest);
  const offset = direction === 'desc' ? fastest - val : val - fastest;
  return Math.min(96, Math.max(4, Math.round((offset / span) * 100)));
}

export function CommunityDistributionChart({
  gameType,
  mode,
  inputType = 'mouse',
  refreshKey = 0,
  embedded = false,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showHistogram, setShowHistogram] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      gameType,
      mode,
      inputType: inputType === 'touch' ? 'touch' : 'mouse',
    });
    fetch(`${API_BASE}/api/benchmarks/distribution?${params.toString()}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameType, mode, inputType, refreshKey]);

  const scopeLabel = `${formatModeLabel(mode)}, ${inputType === 'touch' ? 'touch' : 'mouse'}`;

  if (loading && !data) {
    return <GlassShimmer variant="chart" />;
  }

  if (!data || !data.readyForCurve) {
    return (
      <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
        <div className="an-header">
          {!embedded && <h3 className="an-title">How you compare</h3>}
          <span className="an-caption">{scopeLabel} · {data?.n ?? 0} runs</span>
        </div>
        <div className="an-empty">
          Play 5 runs to unlock how you compare ({data?.n ?? 0}/5 so far).
        </div>
      </div>
    );
  }

  const {
    unit,
    direction,
    n,
    playerCount = n,
    communityMedian,
    communityMean,
    fastest,
    slowest,
    bins,
    userStats,
    unverified,
  } = data;

  const typicalVal = communityMedian ?? communityMean;
  const typicalLabel = findNearestLabel(bins, typicalVal);
  const userBestLabel = userStats ? findNearestLabel(bins, userStats.best) : null;
  const typicalPct = positionPct(typicalVal, fastest, slowest, direction);
  const userPct = userStats ? positionPct(userStats.best, fastest, slowest, direction) : null;

  const directionNote =
    unit === 'ms'
      ? 'Lower time is faster.'
      : unit === 'moves'
        ? 'Fewer moves is better.'
        : 'Higher span is better.';

  const rankPhrase =
    userStats?.percentile !== null && userStats?.percentile !== undefined
      ? direction === 'desc'
        ? `Higher than ${userStats.percentile}% of ${playerCount} players.`
        : `Faster than ${userStats.percentile}% of ${playerCount} players.`
      : '';

  const summarySentence = userStats
    ? `Your best is ${formatMetric(userStats.best, unit)}. Your usual is ${formatMetric(userStats.median ?? userStats.mean, unit)}. A typical run is ${formatMetric(typicalVal, unit)}. ${rankPhrase}`
    : `A typical run is ${formatMetric(typicalVal, unit)} across ${playerCount} players (${n} runs).`;

  return (
    <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
      <div className="an-header">
        {!embedded && <h3 className="an-title">How you compare</h3>}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="an-caption">{scopeLabel}</span>
          {unverified && <span className="an-badge">Unverified</span>}
          {userStats?.percentile !== null && userStats?.percentile !== undefined && (
            <span className="an-badge an-badge--green">
              {direction === 'desc' ? 'Higher' : 'Faster'} than {userStats.percentile}% of {playerCount} players
            </span>
          )}
        </div>
      </div>

      <p className="an-summary-line">{summarySentence}</p>

      <div className="an-strip-wrap">
        <div className="an-strip-ends">
          <span>Fastest ({formatMetric(fastest, unit)})</span>
          <span>Slowest ({formatMetric(slowest, unit)})</span>
        </div>
        <div className="an-strip-track" aria-label="Range from fastest to slowest">
          {typicalPct !== null && (
            <div className="an-strip-marker is-typical" style={{ left: `${typicalPct}%` }}>
              <span className="an-strip-tag">Typical · {formatMetric(typicalVal, unit)}</span>
              <span className="an-strip-tick" />
            </div>
          )}
          {userPct !== null && (
            <div className="an-strip-marker is-you" style={{ left: `${userPct}%` }}>
              <span className="an-strip-tick" />
              <span className="an-strip-tag">You · {formatMetric(userStats.best, unit)}</span>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span className="an-caption">{directionNote}</span>
        <button
          type="button"
          className="an-pill"
          onClick={() => setShowHistogram((v) => !v)}
        >
          {showHistogram ? 'Hide runs' : `See all runs (${n})`}
        </button>
      </div>

      {showHistogram && (
        <div className="an-chart-wrap">
          <ResponsiveContainer width="100%" height={embedded ? 175 : 200}>
            <BarChart data={bins}>
              <XAxis dataKey="label" stroke="#8e929b" fontSize={11} />
              <YAxis
                stroke="#8e929b"
                fontSize={11}
                width={38}
                allowDecimals={false}
                label={{ value: 'runs', angle: -90, position: 'insideLeft', fill: '#8e929b', fontSize: 10 }}
              />
              <Tooltip
                formatter={(value) => [`${value} runs`, 'Count']}
                contentStyle={{
                  background: 'rgba(17,19,24,0.95)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                }}
              />
              <Bar dataKey="count" fill="#56b4e9" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
              {typicalLabel && (
                <ReferenceLine
                  x={typicalLabel}
                  stroke="#e69f00"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{ value: 'Typical', position: 'top', fill: '#e69f00', fontSize: 10 }}
                />
              )}
              {userBestLabel && (
                <ReferenceLine
                  x={userBestLabel}
                  stroke="#009e73"
                  strokeWidth={2}
                  label={{ value: 'You', position: 'top', fill: '#34d399', fontSize: 10 }}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
