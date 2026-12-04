import { useEffect, useState } from 'react';
import { GlassShimmer } from '../loaders/MementoLoaders';
import './analytics.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function formatScore(gameType, score) {
  if (score === null || score === undefined) return '—';
  if (gameType === 'number_grid') return `${(score / 1000).toFixed(2)}s`;
  if (gameType === 'pair_match') return `${score} moves`;
  return `Span ${score}`;
}

function relativeTime(dateStr) {
  if (!dateStr) return '—';
  const diffMin = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

export function GameLeaderboard({
  gameType,
  mode,
  inputType = 'mouse',
  onInputTypeChange,
  limit = 10,
  page = 1,
  refreshKey = 0,
  isGuest = false,
  onPromptSignIn,
  onTotalChange,
  embedded = false,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const safeInput = inputType === 'touch' ? 'touch' : 'mouse';

  useEffect(() => {
    if (gameType === 'stroop_test') return undefined;
    let active = true;
    const params = new URLSearchParams({
      gameType,
      mode,
      inputType: safeInput,
      limit: String(limit),
      page: String(page),
    });
    fetch(`${API_BASE}/api/leaderboards?${params.toString()}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active) {
          setData(json);
          onTotalChange?.(json?.totalPlayers ?? 0);
        }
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
  }, [gameType, mode, safeInput, limit, page, refreshKey, onTotalChange]);

  if (gameType === 'stroop_test') {
    return (
      <div className="an-empty">
        Stroop is unranked — personal trends and community distribution remain active.
      </div>
    );
  }

  const entries = data?.entries || [];
  const myEntry = data?.myEntry;
  const guestPreview = data?.guestPreview;
  const myEntryOnPage = entries.some((e) => e.isMe);

  return (
    <div className={embedded ? 'an-card an-card--embedded' : 'an-card'}>
      <div className="an-header">
        <div>
          {!embedded && <h3 className="an-title">Leaderboard</h3>}
          <span className="an-caption">
            {data?.totalPlayers ?? 0} ranked · Input is self-reported
          </span>
        </div>

        <div className="an-pills" role="group" aria-label="Leaderboard input device">
          {['mouse', 'touch'].map((type) => (
            <button
              key={type}
              type="button"
              className={`an-pill ${safeInput === type ? 'is-active' : ''}`}
              onClick={() => onInputTypeChange?.(type)}
            >
              {type === 'mouse' ? 'Mouse' : 'Touch'}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <GlassShimmer variant="table" rows={5} />
      ) : entries.length === 0 ? (
        <div className="an-empty">No ranked runs yet for this board.</div>
      ) : (
        <div className="lab-table-wrap">
          <table className="lb-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Best</th>
                <th>Runs</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row) => (
                <tr key={`${row.rank}-${row.handle}`} className={row.isMe ? 'lb-row-me' : ''}>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{row.rank}</td>
                  <td>
                    <span className="lb-player">
                      {row.avatar ? (
                        <img src={row.avatar} alt="" className="lb-avatar" />
                      ) : (
                        <span className="lb-avatar">{(row.handle || 'P').charAt(0).toUpperCase()}</span>
                      )}
                      <span>{row.handle}</span>
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{formatScore(gameType, row.bestScore)}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{row.runs}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{relativeTime(row.achievedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {myEntry && !myEntryOnPage && (
        <div className="lb-footer-note">
          <span>Your rank: <strong>#{myEntry.rank}</strong> ({myEntry.handle})</span>
          <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
            {formatScore(gameType, myEntry.bestScore)}
          </strong>
        </div>
      )}

      {isGuest && guestPreview && (
        <div className="lb-footer-note">
          <span>Your run would rank <strong>#{guestPreview.projectedRank}</strong> — sign in to claim it.</span>
          {onPromptSignIn && (
            <button type="button" className="an-pill is-active" onClick={onPromptSignIn}>
              Sign in
            </button>
          )}
        </div>
      )}
    </div>
  );
}

