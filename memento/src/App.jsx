import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './pages/AuthGate';
import { HomeHub } from './pages/HomeHub';
import { GamePage } from './pages/GamePage';
import { getDeviceContext, initDeviceTelemetry } from './utils/deviceTelemetry';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function App() {
  const [auth, setAuth] = useState({ user: null, guestId: null, ready: false });
  const [summary, setSummary] = useState({ bests: {}, recent: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedGame, setSelectedGame] = useState(null);

  useEffect(() => {
    const onPopState = () => {
      setSelectedGame(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  const handleEmailAuth = async ({ intent, name, email, password }) => {
    setLoading(true);
    setError('');
    try {
      const endpoint = intent === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      setAuth((prev) => ({ ...prev, user: data.user }));
      loadSummary();
    } catch {
      setError('Could not reach server. Check that it is running.');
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

  const handleSessionSaved = useCallback(
    async (result) => {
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
        // Keep local result visible even if network save fails
      }
    },
    [auth.guestId, loadSummary]
  );

  if (!auth.ready) {
    return null;
  }

  if (!auth.user && !auth.guestId) {
    return (
      <AuthGate
        onGuestStart={handleGuestStart}
        onEmailAuth={handleEmailAuth}
        loading={loading}
        error={error}
      />
    );
  }

  if (selectedGame) {
    return (
      <GamePage
        initialConfig={selectedGame}
        isGuest={!auth.user}
        summary={summary}
        onBack={() => {
          setSelectedGame(null);
          if (window.history.state?.mementoPage === 'game') {
            window.history.back();
          }
        }}
        onSessionSaved={handleSessionSaved}
      />
    );
  }

  return (
    <HomeHub
      user={auth.user}
      summary={summary}
      onLogout={handleLogout}
      onLaunchGame={(config) => {
        setSelectedGame(config);
        window.history.pushState({ mementoPage: 'game', gameType: config.gameType }, '');
      }}
    />
  );
}
