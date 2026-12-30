// Repeated STEP subtraction leaves a tiny positive remainder even at
// integral deadlines. Keep ready timers exactly zero, also on an overshoot.
export function countdown(remaining, dt) {
  const next = remaining - dt;
  return next < 1e-8 ? 0 : next;
}

// Display partial seconds until expiry, ignoring only subtraction noise.
export function remainingSeconds(time) {
  return time > 0 ? Math.max(1, Math.ceil(time - 1e-8)) : 0;
}
