import { GameShell } from '../components/GameShell';
import { TactileButton } from '../components/TactileButton';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function AuthGate({ onGuestStart, loading = false, error = '' }) {
  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE}/api/auth/google`;
  };

  return (
    <GameShell
      mode="shell"
      title="Memento"
      subtitle="Short attention and working-memory tasks."
    >
      <div style={{ display: 'grid', gap: '18px' }}>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Each run logs your tap timing and screen refresh rate so scores stay comparable across devices.
          Try one guest round now, or sign in to save your baseline.
        </p>

        {error && (
          <p style={{ margin: 0, color: 'var(--accent-vermilion)', fontSize: '0.875rem' }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <TactileButton
            variant="primary"
            disabled={loading}
            onPress={handleGoogleLogin}
          >
            Continue with Google
          </TactileButton>

          <TactileButton
            variant="secondary"
            disabled={loading}
            onPress={onGuestStart}
          >
            Try as Guest
          </TactileButton>
        </div>
      </div>
    </GameShell>
  );
}

export function GuestSyncBanner() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 16px',
        borderRadius: '12px',
        background: 'rgba(0, 114, 178, 0.14)',
        border: '1px solid rgba(86, 180, 233, 0.3)',
        fontSize: '0.875rem',
      }}
    >
      <span>Sign in with Google to save &amp; sync progress.</span>
      <TactileButton
        variant="primary"
        onPress={() => {
          window.location.href = `${API_BASE}/api/auth/google`;
        }}
        style={{ padding: '8px 14px', fontSize: '0.85rem' }}
      >
        Sign in
      </TactileButton>
    </div>
  );
}

