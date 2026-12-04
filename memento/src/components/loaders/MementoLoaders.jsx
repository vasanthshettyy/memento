import './MementoLoaders.css';

export function OrbitalLoader({ label = 'Syncing Memento', sublabel = '', fullscreen = false }) {
  return (
    <div
      className={`ml-orbital-wrap ${fullscreen ? 'is-fullscreen' : ''}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <svg className="ml-orbital-svg" viewBox="0 0 64 64" aria-hidden="true">
        <circle className="ml-ring" cx="32" cy="32" r="27" />
        <circle className="ml-ring" cx="32" cy="32" r="19" />
        <circle className="ml-ring" cx="32" cy="32" r="11" />

        <g className="ml-orbit-cw">
          <circle cx="32" cy="5" r="2.4" fill="#f4efe6" />
          <circle cx="51" cy="32" r="1.8" fill="#56b4e9" opacity="0.85" />
        </g>

        <g className="ml-orbit-ccw">
          <circle cx="32" cy="51" r="2.2" fill="#56b4e9" />
          <circle cx="21" cy="32" r="1.5" fill="#f4efe6" opacity="0.7" />
        </g>

        <circle className="ml-core" cx="32" cy="32" r="4" fill="#f4efe6" />
      </svg>
      {label && <p className="ml-label">{label}</p>}
      {sublabel && <p className="ml-sublabel">{sublabel}</p>}
    </div>
  );
}

const GRID_TILES = Array.from({ length: 9 }, (_, i) => {
  const row = Math.floor(i / 3);
  const col = i % 3;
  return { id: i, delayMs: (row + col) * 90, isSky: i % 2 === 1 };
});

export function GridPulseLoader({ label = 'Preparing board', size = 'md' }) {
  return (
    <div className={`ml-grid-wrap is-${size}`} role="status" aria-live="polite" aria-busy="true">
      <div className="ml-grid" aria-hidden="true">
        {GRID_TILES.map((tile) => (
          <span
            key={tile.id}
            className={`ml-grid-tile ${tile.isSky ? 'is-sky' : ''}`}
            style={{ '--ml-delay': `${tile.delayMs}ms` }}
          />
        ))}
      </div>
      {label && <span className="ml-label">{label}</span>}
    </div>
  );
}

export function GlassShimmer({ variant = 'chart', rows = 4 }) {
  if (variant === 'table') {
    return (
      <div className="ml-shimmer-table" role="status" aria-live="polite" aria-label="Loading records">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="ml-shimmer-row ml-shimmer-sweep" />
        ))}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        className="ml-shimmer-card ml-shimmer-sweep"
        role="status"
        aria-live="polite"
        aria-label="Loading summary"
      />
    );
  }

  return (
    <div
      className="ml-shimmer-chart ml-shimmer-sweep"
      role="status"
      aria-live="polite"
      aria-label="Loading chart"
    />
  );
}

