import { useRef } from 'react';
import './GameShell.css';

export function GameShell({
  mode = 'shell',
  title,
  subtitle,
  controls,
  onEndRunEarly,
  children,
}) {
  const cardRef = useRef(null);
  const isTrial = mode === 'trial';

  const handlePointerMove = (e) => {
    if (isTrial || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
    cardRef.current.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div className={`game-viewport ${isTrial ? 'is-trial-chamber' : ''}`}>
      <div className="game-ambient-glow" aria-hidden="true" />
      <section
        ref={cardRef}
        onPointerMove={handlePointerMove}
        className="liquid-glass game-shell-card"
      >
        {(title || controls) && (
          <header className="game-shell-header">
            <div>
              {title && <h1 className="game-shell-title">{title}</h1>}
              {subtitle && <p className="game-shell-subtitle">{subtitle}</p>}
            </div>
            {controls && (
              <div
                className={`game-shell-controls ${isTrial ? 'is-locked' : ''}`}
                aria-disabled={isTrial}
              >
                {controls}
              </div>
            )}
          </header>
        )}

        <div className="game-shell-body">{children}</div>

        {isTrial && onEndRunEarly && (
          <footer className="game-shell-footer">
            <button
              type="button"
              className="end-run-btn"
              onPointerDown={onEndRunEarly}
            >
              End run early
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}

