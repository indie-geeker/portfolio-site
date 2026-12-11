/**
 * Frame-rate independent exponential smoothing.
 *
 * Moves `current` toward `target` so the remaining gap shrinks by a factor of
 * e^(-k) every second, whatever the frame rate. To convert a per-frame lerp `f`
 * tuned at 60 fps: k = -60 * Math.log(1 - f)  (0.075/frame -> k ~ 4.7).
 */
export function damp(current: number, target: number, k: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-k * dt));
}

/** Converts a per-frame lerp factor tuned at 60 fps into a damping rate k (1/s). */
export function lerpToRate(lerpPerFrame: number): number {
  return -60 * Math.log(1 - lerpPerFrame);
}

/** Clamps a ticker delta (ms) to seconds, guarding against tab-switch spikes. */
export function tickerDt(deltaMs: number | undefined): number {
  return Math.min(0.05, Math.max(0.001, (deltaMs || 16.67) / 1000));
}
