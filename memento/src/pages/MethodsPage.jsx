export function MethodsPage() {
  return (
    <section className="liquid-glass methods-page" style={{ padding: '24px', display: 'grid', gap: '20px' }}>
      <div>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>How Memento Works</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Four short attention and memory tasks. Mouse and touch runs are tracked separately so your scores stay comparable across devices.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
        <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>1. Number Grid</strong>
          <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Tap numbers 1 to N in ascending order as fast as you can. Choose <strong>Classic Search</strong> (tiles stay visible) or <strong>Memory Flip</strong> (memorize positions, then tap from memory). Ranked by total time.
          </p>
        </div>

        <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>2. Glow Fish</strong>
          <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Watch the bioluminescent fish light up and repeat the sequence in <strong>Forward</strong> or <strong>Reverse</strong> order. Each span plays 3 rounds before advancing; 3 strikes ends the run. Ranked by max span.
          </p>
        </div>

        <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>3. Pair Match</strong>
          <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Flip two cards at a time to clear all matching pairs across <strong>Shapes</strong>, <strong>Numbers</strong>, or <strong>Letters</strong> on 4×3, 4×4, or 6×4 boards. Ranked by fewest moves.
          </p>
        </div>

        <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>4. Stroop Test</strong>
          <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Tap the <strong>ink color</strong> and ignore the written word (e.g., &ldquo;RED&rdquo; in blue ink). Tracks reaction time, accuracy, and interference cost. Unranked personal stats only.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '10px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Fair Play &amp; Timing</strong>
          <p style={{ margin: '4px 0 0' }}>
            Ranked runs start and finish on the server, which checks tap order and elapsed time. Pausing or switching tabs mid-run keeps the result in your personal history as unranked.
          </p>
        </div>
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Limits</strong>
          <p style={{ margin: '4px 0 0' }}>
            Memento tracks your personal baseline over time. It does not measure IQ, diagnose conditions, or replace clinical testing.
          </p>
        </div>
      </div>
    </section>
  );
}
