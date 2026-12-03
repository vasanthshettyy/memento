import { soundEngine } from '../audio/soundEngine';
import './TactileButton.css';

export function TactileButton({
  children,
  variant = 'primary',
  onPress,
  pitch,
  disabled = false,
  className = '',
  type = 'button',
  ...rest
}) {
  const handlePointerDown = (e) => {
    if (disabled) return;
    const timestamp = performance.now();
    soundEngine.playTap(pitch);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
    if (onPress) {
      onPress({ event: e, timestamp });
    }
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      className={`tactile-btn tactile-btn--${variant} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

