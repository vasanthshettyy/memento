import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './pages/AuthGate';
import { HomeHub } from './pages/HomeHub';
import { GameShell } from './components/GameShell';
import { NumberGrid } from './games/NumberGrid';
import { GlowFish } from './games/GlowFish';
import { NumberGridResults } from './components/NumberGridResults';
import { GlowFishResults } from './components/GlowFishResults';
import { getDeviceContext, initDeviceTelemetry } from './utils/deviceTelemetry';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function App() {
  const [auth, setAuth] = useState({ user: null, guestId: null, ready: false });
  const [summary, setSummary] = useState({ bests: {}, recent: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeRun, setActiveRun] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const loadSummary = useCallback(() => {
    fetch(`${API_BASE}/api/sessions/summary`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { bests: {}, recent: [] }))
      .then((data) => setSummary(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    initDeviceTelemetry();
    fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setAuth({ user: data.user || null, guestId: data.guestId || null, ready: true });
        if (data.user || data.guestId) {
          loadSummary();
        }
      })
      .catch(() => {
        setAuth({ user: null, guestId: null, ready: true });
      });
  }, [loadSummary]);

  const handleGuestStart = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/guest`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      setAuth((prev) => ({ ...prev, guestId: data.guestId }));
      loadSummary();
    } catch {
      setError('Could not start guest session. Check that the server is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setAuth((prev) => ({ ...prev, user: null }));
    setSummary({ bests: {}, recent: [] });
  };

  const handleRunComplete = async (result) => {
    setActiveRun(null);
    setLastResult(result);

    try {
      await fetch(`${API_BASE}/api/sessions`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...result,
          guestId: auth.guestId,
          deviceContext: getDeviceContext(),
        }),
      });
      loadSummary();
    } catch {
      // Keep local results visible even if network save fails
    }
  };

  if (!auth.ready) {
    return null;
  }

  if (!auth.user && !auth.guestId) {
    return <AuthGate onGuestStart={handleGuestStart} loading={loading} error={error} />;
  }

  if (activeRun) {
    const isGrid = activeRun.gameType === 'number_grid';
    return (
      <GameShell
        mode="trial"
        title={isGrid ? 'Number Grid' : 'Glow Fish'}
        subtitle={`Mode: ${activeRun.mode}${activeRun.size ? ` · ${activeRun.size} tiles` : ''}`}
        onEndRunEarly={() => setActiveRun(null)}
      >
        {isGrid ? (
          <NumberGrid
            mode={activeRun.mode}
            size={activeRun.size}
            onComplete={handleRunComplete}
          />
        ) : (
          <GlowFish
            mode={activeRun.mode}
            onComplete={handleRunComplete}
          />
        )}
      </GameShell>
    );
  }

  if (lastResult) {
    if (lastResult.gameType === 'glow_fish') {
      return (
        <GlowFishResults
          result={lastResult}
          isGuest={!auth.user}
          onPlayAgain={() => {
            const mode = lastResult.mode.replace('corsi_', '');
            setLastResult(null);
            setActiveRun({ gameType: 'glow_fish', mode });
          }}
          onBackToHub={() => setLastResult(null)}
        />
      );
    }

    return (
      <NumberGridResults
        result={lastResult}
        isGuest={!auth.user}
        onPlayAgain={() => {
          const [mode, sizeStr] = lastResult.mode.split('_');
          setLastResult(null);
          setActiveRun({
            gameType: 'number_grid',
            mode,
            size: Number(sizeStr) || 25,
          });
        }}
        onBackToHub={() => setLastResult(null)}
      />
    );
  }

  return (
    <HomeHub
      user={auth.user}
      summary={summary}
      onLogout={handleLogout}
      onLaunchGame={(config) => {
        setLastResult(null);
        setActiveRun(config);
      }}
    />
  );
}
