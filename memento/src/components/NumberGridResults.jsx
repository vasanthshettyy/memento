import { GameShell } from './GameShell';
import { TactileButton } from './TactileButton';
import { GuestSyncBanner } from '../pages/AuthGate';

export function NumberGridResults({ result, isGuest, onPlayAgain, onBackToHub }) {
  const { status, metrics = {} } = result;
  const isInvalid = status === 'invalid_tab_blur';
  const totalSec = typeof metrics.totalTimeMs === 'number'
    ? `${(metrics.totalTimeMs / 1000).toFixed(2)}s`
    : '—';

  return (
    <GameShell
      mode="shell"
      title={isInvalid ? 'Run Invalidated' : 'Run Complete'}
      subtitle={isInvalid ? 'Tab switched during active trial.' : `Mode: ${result.mode}`}
    >
      <div style={{ display: 'grid', gap: '18px' }}>
        {isGuest && <GuestSyncBanner />}

        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div>
            <span className="stat-label">Total Time</span>
            <span className="stat-value">{totalSec}</span>
          </div>
          <div>
            <span className="stat-label">Mean Tap</span>
            <span className="stat-value">
              {metrics.meanIntervalMs ? `${metrics.meanIntervalMs} ms` : '—'}
            </span>
          </div>
          <div>
            <span className="stat-label">Errors · Noise</span>
            <span className="stat-value">
              {metrics.errors ?? 0} · {metrics.noiseFlag || 'Clean'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <TactileButton variant="primary" onPress={onPlayAgain}>
            Play Again
          </TactileButton>
          <TactileButton variant="secondary" onPress={onBackToHub}>
            Back to Hub
          </TactileButton>
        </div>
      </div>
    </GameShell>
  );
}

