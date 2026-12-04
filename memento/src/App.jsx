import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AuthGate } from './pages/AuthGate';
import { HomeHub } from './pages/HomeHub';
import { GamePage } from './pages/GamePage';
import { OrbitalLoader } from './components/loaders/MementoLoaders';
import { getDeviceContext, initDeviceTelemetry } from './utils/deviceTelemetry';
import { API_BASE } from './utils/api';

export default function App() {
  const [auth, setAuth] = useState({ user: null, guestId: null, ready: false });
  const [summary, setSummary] = useState({ bests: {}, recent: [] });
  const [loading, setLoading] = useState(false);
  const [slowBoot, setSlowBoot] = useState(false);
  const [slowSummary, setSlowSummary] = useState(false);
  const [error, setError] = useState(() => {
    const authErr = new URLSearchParams(window.location.search).get('auth_error');
    return authErr ? `Google sign-in failed (${authErr}). Try again or use email.` : '';
  });
  const [selectedGame, setSelectedGame] = useState(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, [selectedGame]);

  useEffect(() => {
    const onPopState = () => {
      setSelectedGame(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadSummary = useCallback(() => {
    const timer = window.setTimeout(() => setSlowSummary(true), 180);
    fetch(`${API_BASE}/api/sessions/summary`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { bests: {}, recent: [] }))
      .then((data) => setSummary(data))
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(timer);
        setSlowSummary(false);
      });
  }, []);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, [selectedGame]);

  useEffect(() => {
    if (auth.ready) return;
    const timer = window.setTimeout(() => setSlowBoot(true), 3500);
    return () => window.clearTimeout(timer);
  }, [auth.ready]);

  const mergeGuestIfPresent = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/merge-guest`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        setAuth((prev) => ({ ...prev, guestId: null }));
      }
    } catch {
      // Ignore merge error; will retry on next load
    }
  }, []);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
  }, [selectedGame]);

  useEffect(() => {
    initDeviceTelemetry();

    const params = new URLSearchParams(window.location.search);
    if (params.has('auth_error')) {
      params.delete('auth_error');
      const clean = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`);
    }

    fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' })
      .then((r) => r.json())
      .then(async (data) => {
        if (data.user && data.guestId) {
          await mergeGuestIfPresent();
          setAuth({ user: data.user, guestId: null, ready: true });
          loadSummary();
        } else {
          setAuth({ user: data.user || null, guestId: data.guestId || null, ready: true });
          if (data.user || data.guestId) {
            loadSummary();
          }
        }
      })
      .catch(() => {
        setAuth({ user: null, guestId: null, ready: true });
      });
  }, [loadSummary, mergeGuestIfPresent]);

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
      if (!res.ok) {
        setError(data.error || 'Could not start guest session.');
        return;
      }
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
      if (auth.guestId) {
        await mergeGuestIfPresent();
      }
      setAuth((prev) => ({ ...prev, user: data.user, guestId: null }));
      loadSummary();
    } catch {
      setError('Could not reach server. Check that it is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) return;
      setAuth((prev) => ({ ...prev, user: null }));
      setSummary({ bests: {} });
    } catch {
      // Keep current user state if logout request fails
    }
  };

  const handleSessionStart = useCallback(async ({ gameType, mode }) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/start`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameType,
          mode,
          deviceContext: getDeviceContext(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not start session.' };
      }
      return { ok: true, sessionId: data.sessionId };
    } catch {
      return { ok: false, error: 'Network error while starting session.' };
    }
  }, []);

  const handleSessionSaved = useCallback(
    async (result, activeSessionId = null) => {
      try {
        const isRanked = result.gameType !== 'stroop_test';
        if (isRanked && activeSessionId) {
          const res = await fetch(`${API_BASE}/api/sessions/${activeSessionId}/finish`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              paused: Boolean(result.paused),
              tabBlurred: Boolean(result.tabBlurred),
              events: result.events || [],
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            return { ok: false, error: data.error || 'Could not save session to server.' };
          }
          loadSummary();
          return { ok: true, data };
        }

        const res = await fetch(`${API_BASE}/api/sessions`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...result,
            deviceContext: getDeviceContext(),
          }),
        });
        if (!res.ok) {
          return { ok: false, error: 'Could not save session to server.' };
        }
        loadSummary();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while saving session.' };
      }
    },
    [loadSummary]
  );

  if (!auth.ready) {
    return (
      <OrbitalLoader
        fullscreen
        label="Calibrating workspace"
        sublabel={slowBoot ? 'Waking up server — a few seconds on first visit' : ''}
      />
    );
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

  if (!selectedGame && slowSummary) {
    return <OrbitalLoader fullscreen label="Syncing workspace" />;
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
        onSessionStart={handleSessionStart}
        onSessionSaved={handleSessionSaved}
      />
    );
  }

  return (
    <HomeHub
      user={auth.user}
      summary={summary}
      onLogout={handleLogout}
      onUserUpdated={(updatedUser) => setAuth((prev) => ({ ...prev, user: updatedUser }))}
      onLaunchGame={(config) => {
        setSelectedGame(config);
        window.history.pushState({ mementoPage: 'game', gameType: config.gameType }, '');
      }}
    />
  );
}
