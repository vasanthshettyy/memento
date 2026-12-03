import { useEffect, useState } from 'react';
import { API_BASE } from '../utils/api';

export function MethodsPage() {
  const [benchmarks, setBenchmarks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/benchmarks`)
      .then((r) => (r.ok ? r.json() : { benchmarks: [] }))
      .then((data) => {
        if (active) setBenchmarks(data.benchmarks || []);
      })
      .catch(() => {
        if (active) setBenchmarks([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="liquid-glass" style={{ padding: '24px', display: 'grid', gap: '20px' }}>
      <div>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.15rem' }}>Methods &amp; Benchmarks</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Four focused tasks. Every run logs pointer-down timestamps and screen refresh rates.
        </p>
      </div>

      <div style={{ display: 'grid', gap: '12px', fontSize: '0.9rem' }}>
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Number Grid (Visual Search &amp; Recall)</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Measures how fast you scan and tap ascending numbers. Classic Search keeps tiles visible; Memory Flip hides tiles after a short study window.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Glow Fish (Spatial Working Memory)</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Measures how many spatial steps you can hold and repeat forward or backward. Length increases by 1 after each pass and stops after two misses at the same length.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Pair Match (Visual Pattern Memory)</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Measures short-term visual recall and move efficiency as you clear matching pairs across 4×3, 4×4, or 6×4 boards.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Stroop Test (Cognitive Interference)</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Measures selective attention and response inhibition when word meaning conflicts with ink color.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Why Tab-Blur Runs Are Excluded</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Switching tabs pauses your attention and breaks timing continuity. Those runs are saved as invalid_tab_blur and excluded from averages and benchmarks.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Server Validation &amp; Integrity</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Ranked runs start and finish on the server, which checks monotonic tap timestamps and wall-clock bounds before computing your score. Paused runs and tab-switched runs stay in your personal history as unranked. Input type (Mouse or Touch) is self-reported by your browser, and browser scoring raises the bar against tampering without claiming to prove human input.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Why Stroop Is Unranked</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Color perception varies across displays, lighting, and color-vision profiles, so Stroop tracks your personal trends and community distribution without a competitive leaderboard.
          </p>
        </div>

        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Limits</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            These tasks track your personal baseline over time. They do not measure IQ, diagnose conditions, or replace clinical testing.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '1rem' }}>Community Percentiles</h3>
        {loading ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading benchmarks...</p>
        ) : benchmarks.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Collecting baseline data (n &lt; 30).
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '8px' }}>
            {benchmarks.map((b) => (
              <div
                key={`${b.gameType}:${b.mode}:${b.inputType}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.85rem',
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)' }}>
                  {b.gameType} · {b.mode} · {b.inputType || 'unknown'} (n = {b.n})
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {b.ready && b.percentiles
                    ? b.gameType === 'glow_fish'
                      ? `P25 ${b.percentiles.p25} · P50 ${b.percentiles.p50} · P75 ${b.percentiles.p75}`
                      : `P25 ${(b.percentiles.p25 / 1000).toFixed(2)}s · P50 ${(b.percentiles.p50 / 1000).toFixed(2)}s · P75 ${(b.percentiles.p75 / 1000).toFixed(2)}s`
                    : 'Collecting baseline data (n < 30)'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

