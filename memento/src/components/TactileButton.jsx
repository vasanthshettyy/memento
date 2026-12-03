import { soundEngine } from '../audio/soundEngine';
import './TactileButton.css';

export function TactileButton({
  children,
  variant = 'primary',
  onPress,
  pitch,
  disabled = false,
  sound = true,
  className = '',
  type = 'button',
  ...rest
}) {
  const triggerFeedback = (e) => {
    const timestamp = performance.now();
    if (sound) soundEngine.playTap(pitch);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
    if (onPress) {
      onPress({ event: e, timestamp });
    }
  };

  const handlePointerDown = (e) => {
    if (disabled || e.button !== 0) return;
    triggerFeedback(e);
  };

  // Support keyboard activation (Enter/Space) without double-firing pointer taps
  const handleClick = (e) => {
    if (disabled || e.detail !== 0) return;
    triggerFeedback(e);
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={`tactile-btn tactile-btn--${variant} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
