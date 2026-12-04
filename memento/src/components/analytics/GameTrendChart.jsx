import { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ResponsiveContainer,
} from 'recharts';
import './analytics.css';

const METRICS_BY_GAME = {
  number_grid: [
    { id: 'totalTimeSec', label: 'Time (s)', extract: (s) => Number(((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)) },
    { id: 'meanIntervalMs', label: 'Tap Pace (ms)', extract: (s) => s.metrics?.meanIntervalMs ?? 0 },
    { id: 'errors', label: 'Mistakes', extract: (s) => s.metrics?.errors ?? 0 },
  ],
  glow_fish: [
    { id: 'maxSpan', label: 'Best Span', extract: (s) => s.metrics?.maxReliableSpan ?? 0 },
    { id: 'tapSpeed', label: 'Tap Pace (ms)', extract: (s) => s.metrics?.meanInterTapMs ?? 0 },
    { id: 'spatialError', label: 'Miss Distance (px)', extract: (s) => s.metrics?.meanSpatialErrorPx ?? 0 },
  ],
  pair_match: [
    { id: 'moves', label: 'Moves', extract: (s) => s.metrics?.moves ?? 0 },
    { id: 'totalTimeSec', label: 'Time (s)', extract: (s) => Number(((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)) },
    { id: 'errors', label: 'Mistakes', extract: (s) => s.metrics?.errors ?? 0 },
  ],
  stroop_test: [
    { id: 'meanRt', label: 'Reaction Speed (ms)', extract: (s) => s.metrics?.meanIntervalMs ?? 0 },
    { id: 'interference', label: 'Slowdown (ms)', extract: (s) => s.metrics?.interferenceMs ?? 0 },
    { id: 'accuracy', label: 'Accuracy (%)', extract: (s) => s.metrics?.accuracy ?? 0 },
  ],
};

function TrendTooltip({ active, payload, metricLabel }) {
  if (!active || !payload?.length) return null;
  const pt = payload[0].payload;
  return (
    <div className="an-tooltip">
      <strong style={{ color: 'var(--text-primary)' }}>{pt.date}</strong>
      <span>{metricLabel}: <strong style={{ fontFamily: 'var(--font-mono)' }}>{pt.value}</strong></span>
      <span style={{ color: 'var(--text-muted)' }}>Mistakes: {pt.errors} · {pt.validLabel}</span>
    </div>
  );
}

export function GameTrendChart({ gameType, sessions = [], onSelectSession, embedded = false }) {
  const options = METRICS_BY_GAME[gameType] || METRICS_BY_GAME.number_grid;
  const [metricId, setMetricId] = useState(options[0].id);
  const activeMetric = options.find((o) => o.id === metricId) || options[0];

  const { points, bandLow, bandHigh } = useMemo(() => {
    const valid = sessions
      .filter((s) => s.status === 'completed')
      .slice()
      .reverse();

    const mapped = valid.map((s, idx) => ({
      id: s._id,
      run: `#${idx + 1}`,
      date: new Date(s.createdAt).toLocaleDateString(),
      value: activeMetric.extract(s),
      errors: s.metrics?.errors ?? 0,
      validLabel: s.validity?.valid ? 'Ranked' : 'Unranked',
    }));

    if (mapped.length < 3) {
      return { points: mapped, bandLow: null, bandHigh: null };
    }

    const vals = mapped.map((p) => p.value);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);

    return {
      points: mapped,
      bandLow: Math.max(0, Number((mean - std).toFixed(2))),
      bandHigh: Number((mean + std).toFixed(2)),
    };
  }, [sessions, activeMetric]);

  return (
    <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
      <div className="an-header">
        {!embedded && <h3 className="an-title">Attempt Trend</h3>}
        <span className="an-caption">{points.length} completed runs</span>
      </div>

      <div className="an-pills" role="group" aria-label="Trend metric">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`an-pill ${activeMetric.id === opt.id ? 'is-active' : ''}`}
            onClick={() => setMetricId(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {points.length === 0 ? (
        <div className="an-empty">Complete a run to plot your trend.</div>
      ) : (
        <div className="an-chart-wrap">
          <ResponsiveContainer width="100%" height={embedded ? 175 : 200}>
            <AreaChart
              data={points}
              onClick={(state) => {
                const sid = state?.activePayload?.[0]?.payload?.id;
                if (sid && onSelectSession) onSelectSession(sid);
              }}
            >
              <defs>
                <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#56b4e9" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#56b4e9" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="run" stroke="#8e929b" fontSize={11} />
              <YAxis stroke="#8e929b" fontSize={11} width={42} />
              <Tooltip content={<TrendTooltip metricLabel={activeMetric.label} />} />
              {bandLow !== null && bandHigh !== null && (
                <ReferenceArea
                  y1={bandLow}
                  y2={bandHigh}
                  fill="rgba(244,244,246,0.05)"
                  ifOverflow="extendDomain"
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke="#56b4e9"
                strokeWidth={2}
                fill="url(#trendGrad)"
                dot={{ r: 4, fill: '#56b4e9' }}
                activeDot={{ r: 5.5, fill: '#f4f4f6' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {bandLow !== null && (
        <span className="an-caption">
          Shaded band shows your usual range ({bandLow}–{bandHigh}) — normal day-to-day variation.
        </span>
      )}
    </div>
  );
}

