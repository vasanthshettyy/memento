const telemetry = {
  inputType: 'unknown',
  refreshRateHz: 60,
};

let initialized = false;

function snapRefreshRate(hz) {
  if (hz >= 105) return 120;
  if (hz >= 75) return 90;
  return 60;
}

export function initDeviceTelemetry() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType) {
        telemetry.inputType = e.pointerType;
      }
    },
    { once: true, passive: true }
  );

  let frames = 0;
  let start = 0;
  const sample = (now) => {
    if (!start) start = now;
    frames += 1;
    if (frames < 20) {
      requestAnimationFrame(sample);
      return;
    }
    const elapsed = now - start;
    if (elapsed > 0) {
      const rawHz = (frames - 1) / (elapsed / 1000);
      telemetry.refreshRateHz = snapRefreshRate(rawHz);
    }
  };
  requestAnimationFrame(sample);
}

export function recheckRefreshRate() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve({ refreshRateHz: 60, frameMs: 16.67 });
      return;
    }
    let frames = 0;
    let start = 0;
    const sample = (now) => {
      if (!start) start = now;
      frames += 1;
      if (frames < 24) {
        requestAnimationFrame(sample);
        return;
      }
      const elapsed = now - start;
      const rawHz = elapsed > 0 ? (frames - 1) / (elapsed / 1000) : 60;
      const snapped = snapRefreshRate(rawHz);
      telemetry.refreshRateHz = snapped;
      resolve({
        refreshRateHz: snapped,
        frameMs: elapsed > 0 ? Number((elapsed / (frames - 1)).toFixed(2)) : 16.67,
      });
    };
    requestAnimationFrame(sample);
  });
}

export function getDeviceContext() {
  return {
    inputType: telemetry.inputType,
    refreshRateHz: telemetry.refreshRateHz,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  };
}

