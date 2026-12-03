import { GameShell } from './GameShell';
import { TactileButton } from './TactileButton';
import { GuestSyncBanner } from '../pages/AuthGate';

export function GlowFishResults({ result, isGuest, onPlayAgain, onBackToHub }) {
  const { status, metrics = {} } = result;
  const isInvalid = status === 'invalid_tab_blur';

  return (
    <GameShell
      mode="shell"
      title={isInvalid ? 'Run Invalidated' : 'Run Complete'}
      subtitle={isInvalid ? 'Tab switched during active trial.' : `Mode: ${result.mode}`}
    >
      <div style={{ display: 'grid', gap: '18px' }}>
        {isGuest && <GuestSyncBanner />}

        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          <div>
            <span className="stat-label">Max Reliable Span</span>
            <span className="stat-value">{metrics.maxReliableSpan ?? 0}</span>
          </div>
          <div>
            <span className="stat-label">Mean Inter-Tap</span>
            <span className="stat-value">
              {metrics.meanInterTapMs ? `${metrics.meanInterTapMs} ms` : '—'}
            </span>
          </div>
          <div>
            <span className="stat-label">Spatial Error</span>
            <span className="stat-value">
              {metrics.meanSpatialErrorPx ? `${metrics.meanSpatialErrorPx} px` : '0 px'}
            </span>
          </div>
          <div>
            <span className="stat-label">Noise Band</span>
            <span className="stat-value">{metrics.noiseFlag || 'Clean'}</span>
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

