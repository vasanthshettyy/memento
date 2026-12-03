import { useEffect, useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ResponsiveContainer,
} from 'recharts';
import { getDeviceContext } from '../utils/deviceTelemetry';
import { API_BASE } from '../utils/api';
import './LabLog.css';

const MODES_BY_GAME = {
  number_grid: ['schulte_15', 'schulte_25', 'schulte_40', 'schulte_50', 'recall_15', 'recall_25', 'recall_40', 'recall_50'],
  glow_fish: ['corsi_forward', 'corsi_reverse'],
  pair_match: [
    'shapes_4x3', 'shapes_4x4', 'shapes_6x4',
    'numbers_4x3', 'numbers_4x4', 'numbers_6x4',
    'letters_4x3', 'letters_4x4', 'letters_6x4',
  ],
  stroop_test: ['classic_15', 'classic_25', 'classic_40', 'incongruent_15', 'incongruent_25', 'incongruent_40'],
};

export function LabLog() {
  const defaultInput = getDeviceContext().inputType === 'touch' ? 'touch' : 'mouse';
  const [gameType, setGameType] = useState('number_grid');
  const [mode, setMode] = useState('schulte_25');
  const [inputType, setInputType] = useState(defaultInput);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleGameChange = (nextGame) => {
    setLoading(true);
    setGameType(nextGame);
    setMode(MODES_BY_GAME[nextGame][0]);
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ gameType, mode, inputType });
    fetch(`${API_BASE}/api/sessions/history?${params.toString()}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then((data) => {
        if (active) setSessions(data.sessions || []);
      })
      .catch(() => {
        if (active) setSessions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameType, mode, inputType]);

  const { chartData, bandLow, bandHigh } = useMemo(() => {
    const valid = sessions
      .filter((s) => s.status === 'completed')
      .slice()
      .reverse();

    const points = valid.map((s, idx) => {
      const score =
        gameType === 'glow_fish'
          ? s.metrics?.maxReliableSpan || 0
          : Number(((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2));
      return {
        run: `#${idx + 1}`,
        score,
        date: new Date(s.createdAt).toLocaleDateString(),
      };
    });

    if (points.length < 2) {
      return { chartData: points, bandLow: null, bandHigh: null };
    }

    const vals = points.map((p) => p.score);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    const std = Math.sqrt(variance);
    return {
      chartData: points,
      bandLow: Math.max(0, Number((mean - std).toFixed(2))),
      bandHigh: Number((mean + std).toFixed(2)),
    };
  }, [sessions, gameType]);

  return (
    <section className="liquid-glass lab-log" style={{ padding: '24px' }}>
      <div>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.15rem' }}>Lab Log</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          Touch and mouse runs stay separate so hardware differences do not skew your trend.
        </p>
      </div>

      <div className="lab-filters">
        <select
          className="lab-select"
          value={gameType}
          onChange={(e) => handleGameChange(e.target.value)}
          aria-label="Filter by game"
        >
          <option value="number_grid">Number Grid</option>
          <option value="glow_fish">Glow Fish</option>
          <option value="pair_match">Pair Match</option>
          <option value="stroop_test">Stroop Test</option>
        </select>

        <select
          className="lab-select"
          value={mode}
          onChange={(e) => {
            setLoading(true);
            setMode(e.target.value);
          }}
          aria-label="Filter by mode"
        >
          {MODES_BY_GAME[gameType].map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          className="lab-select"
          value={inputType}
          onChange={(e) => {
            setLoading(true);
            setInputType(e.target.value);
          }}
          aria-label="Filter by input device"
        >
          <option value="mouse">Mouse</option>
          <option value="touch">Touch</option>
        </select>
      </div>

      <div className="lab-chart-box">
        {loading ? (
          <p style={{ margin: '100px 0 0 24px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Loading runs...
          </p>
        ) : chartData.length === 0 ? (
          <p style={{ margin: '100px 0 0 24px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No completed {inputType} runs for {mode} yet.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <XAxis dataKey="run" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} width={44} />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                }}
              />
              {bandLow !== null && bandHigh !== null && (
                <ReferenceArea
                  y1={bandLow}
                  y2={bandHigh}
                  fill="#56b4e9"
                  fillOpacity={0.14}
                  ifOverflow="extendDomain"
                />
              )}
              <Line
                type="monotone"
                dataKey="score"
                name={gameType === 'glow_fish' ? 'Max Span' : 'Time (s)'}
                stroke="#56b4e9"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#56b4e9' }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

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
            {sessions.slice(0, 15).map((s) => {
              const isValid = s.status === 'completed';
              const resultText =
                s.gameType === 'glow_fish'
                  ? `Span ${s.metrics?.maxReliableSpan ?? 0}`
                  : `${((s.metrics?.totalTimeMs || 0) / 1000).toFixed(2)}s`;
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
            {sessions.length === 0 && !loading && (
              <tr>
                <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                  No sessions recorded for this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
