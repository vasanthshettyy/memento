import { useEffect, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { GlassShimmer } from '../loaders/MementoLoaders';
import './analytics.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function formatMetric(val, unit) {
  if (val === null || val === undefined) return '—';
  if (unit === 'ms') return `${(val / 1000).toFixed(2)}s`;
  if (unit === 'moves') return `${Math.round(val)} moves`;
  return `${val} span`;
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

export function CommunityDistributionChart({ gameType, mode, inputType = 'mouse', refreshKey = 0, embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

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

  if (loading && !data) {
    return <GlassShimmer variant="chart" />;
  }

  if (!data || !data.readyForCurve) {
    return (
      <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
        <div className="an-header">
          {!embedded && <h3 className="an-title">Score Distribution</h3>}
          <span className="an-caption">{data?.n ?? 0} runs</span>
        </div>
        <div className="an-empty">
          Play 5 runs to unlock the community comparison ({data?.n ?? 0}/5 so far).
        </div>
      </div>
    );
  }

  const { unit, n, readyForPercentile, communityMean, bins, userStats } = data;
  const commLabel = findNearestLabel(bins, communityMean);
  const userMeanLabel = userStats ? findNearestLabel(bins, userStats.mean) : null;
  const userBestLabel = userStats ? findNearestLabel(bins, userStats.best) : null;
  const isDiscrete = gameType === 'glow_fish';

  return (
    <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
      <div className="an-header">
        {!embedded && <h3 className="an-title">Score Distribution</h3>}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span className="an-caption">{n} runs</span>
          {!readyForPercentile && <span className="an-badge">Warming up (&lt;30 runs)</span>}
          {readyForPercentile && userStats?.percentile !== null && userStats?.percentile !== undefined && (
            <span className="an-badge an-badge--green">
              Better than {userStats.percentile}% of players
            </span>
          )}
        </div>
      </div>

      <div className="an-chart-wrap">
        <ResponsiveContainer width="100%" height={embedded ? 175 : 200}>
          {isDiscrete ? (
            <BarChart data={bins}>
              <XAxis dataKey="label" stroke="#8e929b" fontSize={11} />
              <YAxis stroke="#8e929b" fontSize={11} width={36} />
              <Tooltip
                contentStyle={{
                  background: 'rgba(17,19,24,0.95)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                }}
              />
              <Bar dataKey="count" fill="#56b4e9" fillOpacity={0.45} radius={[4, 4, 0, 0]} />
              {commLabel && <ReferenceLine x={commLabel} stroke="#d55e00" strokeDasharray="4 4" strokeWidth={1.5} />}
              {userMeanLabel && <ReferenceLine x={userMeanLabel} stroke="#cc79a7" strokeDasharray="4 4" strokeWidth={1.5} />}
              {userBestLabel && <ReferenceLine x={userBestLabel} stroke="#009e73" strokeDasharray="4 4" strokeWidth={1.5} />}
            </BarChart>
          ) : (
            <AreaChart data={bins}>
              <defs>
                <linearGradient id="distGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#56b4e9" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#56b4e9" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" stroke="#8e929b" fontSize={11} />
              <YAxis stroke="#8e929b" fontSize={11} width={36} />
              <Tooltip
                contentStyle={{
                  background: 'rgba(17,19,24,0.95)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                }}
              />
              <Area type="monotone" dataKey="count" stroke="#56b4e9" strokeWidth={2} fill="url(#distGrad)" />
              {commLabel && <ReferenceLine x={commLabel} stroke="#d55e00" strokeDasharray="4 4" strokeWidth={1.5} />}
              {userMeanLabel && <ReferenceLine x={userMeanLabel} stroke="#cc79a7" strokeDasharray="4 4" strokeWidth={1.5} />}
              {userBestLabel && <ReferenceLine x={userBestLabel} stroke="#009e73" strokeDasharray="4 4" strokeWidth={1.5} />}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="an-legend">
        <span className="an-legend-item">
          <span className="an-dot" style={{ background: '#d55e00' }} />
          Everyone&apos;s avg: {formatMetric(communityMean, unit)}
        </span>
        {userStats && (
          <>
            <span className="an-legend-item">
              <span className="an-dot" style={{ background: '#cc79a7' }} />
              Your avg: {formatMetric(userStats.mean, unit)}
            </span>
            <span className="an-legend-item">
              <span className="an-dot" style={{ background: '#009e73' }} />
              Your best: {formatMetric(userStats.best, unit)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

