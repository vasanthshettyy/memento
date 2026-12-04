import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Cpu } from 'lucide-react';
import { TactileButton } from '../components/TactileButton';
import { getDeviceContext } from '../utils/deviceTelemetry';
import { API_BASE } from '../utils/api';
import './AuthGate.css';

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#ffffff"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
      />
    </svg>
  );
}

export function AuthGate({ onGuestStart, onEmailAuth, loading = false, error = '' }) {
  const [intent, setIntent] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const cardRef = useRef(null);
  const canvasRef = useRef(null);
  const device = getDeviceContext();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const colors = ['rgba(86,180,233,', 'rgba(0,158,115,', 'rgba(230,159,0,'];
    const count = Math.min(42, Math.max(18, Math.floor((width * height) / 36000)));
    const nodes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1.5 + (i % 3) * 0.7,
      color: colors[i % colors.length],
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        if (!prefersReduced) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > width) a.vx *= -1;
          if (a.y < 0 || a.y > height) a.vy *= -1;
        }

        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 145) {
            ctx.strokeStyle = `rgba(86, 180, 233, ${(1 - dist / 145) * 0.16})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        ctx.fillStyle = `${a.color}0.55)`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const handlePointerMove = (e) => {
    if (!cardRef.current || window.innerWidth < 768) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
    cardRef.current.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
  };

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE}/api/auth/google`;
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    onEmailAuth?.({ intent, name, email, password });
  };

  return (
    <div className="auth-viewport">
      <canvas ref={canvasRef} className="auth-canvas-bg" aria-hidden="true" />
      <svg
        className="auth-svg-backdrop"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="authWaveSky" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#56b4e9" stopOpacity="0" />
            <stop offset="50%" stopColor="#56b4e9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#56b4e9" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="authWaveTeal" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#009e73" stopOpacity="0" />
            <stop offset="50%" stopColor="#009e73" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#009e73" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="authWaveAmber" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#e69f00" stopOpacity="0" />
            <stop offset="50%" stopColor="#e69f00" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#e69f00" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g className="auth-wave-drift-1">
          <path
            d="M -200 220 C 120 140, 380 300, 700 210 C 980 130, 1200 280, 1500 200"
            fill="none"
            stroke="url(#authWaveSky)"
            strokeWidth="1.5"
          />
        </g>
        <g className="auth-wave-drift-2">
          <path
            d="M -200 440 C 160 520, 440 360, 760 450 C 1040 530, 1260 390, 1520 460"
            fill="none"
            stroke="url(#authWaveTeal)"
            strokeWidth="1.4"
          />
        </g>
        <g className="auth-wave-drift-3">
          <path
            d="M -180 630 C 180 570, 480 690, 800 610 C 1060 545, 1280 670, 1540 600"
            fill="none"
            stroke="url(#authWaveAmber)"
            strokeWidth="1.2"
          />
        </g>
        <path
          d="M 60 190 Q 380 120 680 200 T 1140 150"
          fill="none"
          stroke="rgba(0, 158, 115, 0.08)"
          strokeWidth="1.2"
        />
      </svg>
      <div className="auth-grid-bg" aria-hidden="true" />
      <div className="auth-orb auth-orb--blue" aria-hidden="true" />
      <div className="auth-orb auth-orb--green" aria-hidden="true" />
      <div className="auth-orb auth-orb--sky" aria-hidden="true" />

      <section
        ref={cardRef}
        onPointerMove={handlePointerMove}
        className="liquid-glass auth-card"
      >
        <div className="auth-main">
          <div>
            <div className="auth-badge auth-stagger" style={{ '--d': '40ms' }}>
              <span className="auth-pulse-dot" />
              <span>Memento · Cognitive Baseline Lab</span>
            </div>

            <h1 className="auth-title auth-stagger" style={{ '--d': '100ms' }}>
              {intent === 'signin' ? 'Track your focus baseline' : 'Create your baseline'}
            </h1>

            <p className="auth-subtitle auth-stagger" style={{ '--d': '160ms' }}>
              Short attention and spatial-memory runs. Every session logs tap timing and refresh rate so scores stay comparable across devices.
            </p>
          </div>

          <div className="auth-tabs auth-stagger" style={{ '--d': '210ms' }} role="tablist" aria-label="Account mode">
            <button
              type="button"
              role="tab"
              aria-selected={intent === 'signin'}
              className={`auth-tab ${intent === 'signin' ? 'is-active' : ''}`}
              onClick={() => setIntent('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={intent === 'signup'}
              className={`auth-tab ${intent === 'signup' ? 'is-active' : ''}`}
              onClick={() => setIntent('signup')}
            >
              New account
            </button>
          </div>

          {error && (
            <p
              role="alert"
              style={{ margin: 0, color: 'var(--accent-vermilion)', fontSize: '0.875rem' }}
            >
              {error}
            </p>
          )}

          <form className="auth-form auth-stagger" style={{ '--d': '240ms' }} onSubmit={handleFormSubmit}>
            {intent === 'signup' && (
              <div className="auth-field">
                <label className="auth-label" htmlFor="auth-name">Name</label>
                <input
                  id="auth-name"
                  type="text"
                  className="auth-input"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </div>
            )}

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                required
                className="auth-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                className="auth-input"
                placeholder={intent === 'signup' ? 'At least 8 characters' : 'Your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={intent === 'signup' ? 'new-password' : 'current-password'}
              />
            </div>

            <TactileButton
              type="submit"
              variant="primary"
              disabled={loading}
              className="auth-btn-google"
            >
              {intent === 'signin' ? 'Sign in' : 'Create account'}
            </TactileButton>
          </form>

          <div className="auth-divider">or</div>

          <div className="auth-actions auth-stagger" style={{ '--d': '280ms' }}>
            <TactileButton
              variant="glass"
              disabled={loading}
              onPress={handleGoogleLogin}
              className="auth-btn-google"
            >
              <GoogleMark />
              {intent === 'signin' ? 'Continue with Google' : 'Sign up with Google'}
            </TactileButton>

            <TactileButton
              variant="secondary"
              disabled={loading}
              onPress={onGuestStart}
              className="auth-btn-guest"
            >
              <span>Try one round as Guest</span>
              <ArrowRight size={15} className="auth-arrow" />
            </TactileButton>
          </div>

          <div className="auth-telemetry-note auth-stagger" style={{ '--d': '320ms' }}>
            <Cpu size={13} />
            <span>
              Detected {device.refreshRateHz}Hz · {device.inputType === 'unknown' ? 'Pointer' : device.inputType} · Guest runs sync if you sign in later
            </span>
          </div>
        </div>

        <aside className="auth-preview-panel auth-stagger" style={{ '--d': '180ms' }} aria-hidden="true">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Included tasks
          </div>

          <div className="auth-preview-card">
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Number Grid
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Visual search &amp; recall
              </div>
            </div>
            <div className="auth-mini-grid">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="auth-mini-cell" style={{ '--i': i }} />
              ))}
            </div>
          </div>

          <div className="auth-preview-card">
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Glow Fish
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Spatial span staircase
              </div>
            </div>
            <svg width="64" height="36" viewBox="0 0 64 36" fill="none">
              <g className="auth-fish-swim">
                <ellipse cx="32" cy="18" rx="11" ry="6" fill="#56b4e9" fillOpacity="0.85" />
                <polygon points="20,18 13,13 13,23" fill="#56b4e9" fillOpacity="0.7" />
              </g>
            </svg>
          </div>

          <div className="auth-preview-card">
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Pair Match
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Pattern memory flip
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 18px)', gap: '4px' }}>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="auth-mini-cell"
                  style={{ '--i': i, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#8e929b' }}
                >
                  ?
                </div>
              ))}
            </div>
          </div>

          <div className="auth-preview-card">
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Stroop Test
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Color-word interference
              </div>
            </div>
            <span style={{ fontSize: '0.88rem', fontWeight: 800, letterSpacing: '0.06em', color: '#38bdf8' }}>
              RED
            </span>
          </div>

          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            No ads. No IQ claims. Separate trends for touch and mouse.
          </div>
        </aside>
      </section>
    </div>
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
