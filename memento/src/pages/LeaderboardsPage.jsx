import { useState } from 'react';
import { GameLeaderboard } from '../components/analytics/GameLeaderboard';
import { CommunityDistributionChart } from '../components/analytics/CommunityDistributionChart';
import { TactileButton } from '../components/TactileButton';
import { getDeviceContext } from '../utils/deviceTelemetry';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const GAME_OPTIONS = [
  { id: 'number_grid', label: 'Number Grid' },
  { id: 'glow_fish', label: 'Glow Fish' },
  { id: 'pair_match', label: 'Pair Match' },
];

const MODES_BY_GAME = {
  number_grid: ['schulte_15', 'schulte_25', 'schulte_40', 'schulte_50', 'recall_15', 'recall_25', 'recall_40', 'recall_50'],
  glow_fish: ['corsi_forward', 'corsi_reverse'],
  pair_match: ['shapes_4x3', 'shapes_4x4', 'shapes_6x4', 'numbers_4x4', 'letters_4x4'],
};

export function LeaderboardsPage({ isGuest = false }) {
  const defaultInput = getDeviceContext().inputType === 'touch' ? 'touch' : 'mouse';
  const [gameType, setGameType] = useState('number_grid');
  const [mode, setMode] = useState('schulte_25');
  const [inputType, setInputType] = useState(defaultInput);
  const [page, setPage] = useState(1);
  const [totalPlayers, setTotalPlayers] = useState(0);

  const handleGameChange = (next) => {
    setGameType(next);
    setMode(MODES_BY_GAME[next][0]);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(totalPlayers / 25));

  return (
    <section className="liquid-glass" style={{ padding: '24px', display: 'grid', gap: '20px' }}>
      <div>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.15rem' }}>Leaderboards</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          Ranked by server-verified runs. Mouse and touch boards stay separate.
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div className="pill-group" role="group" aria-label="Game">
          {GAME_OPTIONS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`mode-pill ${gameType === g.id ? 'is-selected' : ''}`}
              onClick={() => handleGameChange(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>

        <select
          className="lab-select"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setPage(1);
          }}
          aria-label="Mode"
        >
          {MODES_BY_GAME[gameType].map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '20px', alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: '12px' }}>
          <GameLeaderboard
            gameType={gameType}
            mode={mode}
            inputType={inputType}
            onInputTypeChange={(next) => {
              setInputType(next);
              setPage(1);
            }}
            limit={25}
            page={page}
            isGuest={isGuest}
            onTotalChange={setTotalPlayers}
            onPromptSignIn={() => {
              window.location.href = `${API_BASE}/api/auth/google`;
            }}
          />

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <span>Page {page} of {totalPages}</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <TactileButton
                  variant="glass"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  Prev
                </TactileButton>
                <TactileButton
                  variant="glass"
                  disabled={page >= totalPages}
                  onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  Next
                </TactileButton>
              </div>
            </div>
          )}
        </div>

        <CommunityDistributionChart
          gameType={gameType}
          mode={mode}
          inputType={inputType}
        />
      </div>
    </section>
  );
}

