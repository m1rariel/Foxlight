import { countdown } from './countdown.js';

// Rage mechanic for Wolf's "Охотничий азарт" ability
// State: valor, last hit timestamp, series size
// Companion data for "Alpha" companion

export const RAGE_MAX = 10;
export const SERIES_WINDOW = 3; // seconds
export const MAX_SPEEDUP = 1.5;
export const DECAY_SPEED = 1; // per second outside series
export const DAMAGE_TO_RAGE_COEFF = 0.5; // proportional coefficient

// Companion level thresholds (same pattern as professions: LEVEL_THRESHOLDS)
export const COMPANION_LEVEL_THRESHOLDS = Object.freeze([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
export const COMPANION_MAX_LEVEL = 10;
export const COMPANION_MAX_XP = COMPANION_LEVEL_THRESHOLDS[COMPANION_MAX_LEVEL - 1];

/** Create a new rage state */
export function createRage() {
  return { value: 0, series: 0, lastHit: 0, seriesRemaining: 0 };
}

/** Register a hit on an enemy — builds series and adds base rage */
export function noteHit(rage, now, window = SERIES_WINDOW) {
  if (!Number.isFinite(now) || now < 0) return;
  if (rage.series > 0 && now - rage.lastHit > window) {
    // Series window expired, start a fresh series
    rage.series = 1;
  } else if (rage.series === 0) {
    // No active series, start a new one
    rage.series = 1;
  } else {
    // Continuing the current series
    rage.series += 1;
  }
  rage.lastHit = now;
  rage.seriesRemaining = window;
  // Add base rage for this hit
  rage.value = Math.min(RAGE_MAX, rage.value + 1);
}

/** Register damage taken during a series — enhances the effect */
export function noteDamage(rage, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  if (rage.series > 0) {
    // Damage during series enhances the effect proportionally
    rage.value = Math.min(RAGE_MAX, rage.value + amount * DAMAGE_TO_RAGE_COEFF);
  }
}

/** Tick rage state by dt seconds */
export function tickRage(rage, dt, freezeDecay = false) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  let decayTime = dt;
  if (rage.series > 0) {
    const remaining = Number.isFinite(rage.seriesRemaining) ? rage.seriesRemaining : SERIES_WINDOW;
    const protectedTime = Math.min(dt, Math.max(0, remaining));
    rage.seriesRemaining = countdown(remaining, dt);
    decayTime -= protectedTime;
    if (rage.seriesRemaining === 0) rage.series = 0;
  }
  if (!freezeDecay) rage.value = Math.max(0, rage.value - DECAY_SPEED * decayTime);
}

/** Attack speed multiplier from current rage (monotonic, bounded) */
export function attackSpeedFactor(rage) {
  const ratio = rage.value / RAGE_MAX;
  return 1.0 + ratio * (MAX_SPEEDUP - 1.0);
}

/** Create a new companion state */
export function createCompanion() {
  return { level: 1, xp: 0 };
}

/** Gain experience from battle participation */
export function noteCompanionPractice(comp) {
  // Add 1 XP per practice session, cap at max
  const gained = 1;
  comp.xp = Math.min(COMPANION_MAX_XP, comp.xp + gained);
  companionLevelUp(comp);
}

/** Recalculate and update companion level from XP */
export function companionLevelUp(comp) {
  let level = 1;
  for (let i = 1; i < COMPANION_LEVEL_THRESHOLDS.length; i++) {
    if (comp.xp >= COMPANION_LEVEL_THRESHOLDS[i]) {
      level = i + 1;
    }
  }
  comp.level = Math.min(level, COMPANION_MAX_LEVEL);
}

/** Get companion level */
export function getCompanionLevel(comp) {
  return comp.level;
}

/** Calculated companion level (alias for getCompanionLevel) */
export const companionLevel = getCompanionLevel;

/** Serialize rage + companion state */
export function serialize(state, window = SERIES_WINDOW) {
  return { version: 1, ...restore(state, window) };
}

/** Restore rage + companion state from serialized data */
export function restore(data, window = SERIES_WINDOW) {
  const defaultState = {
    rage: createRage(),
    companion: createCompanion(),
  };

  if (!data || typeof data !== 'object' || (data.version !== undefined && data.version !== 1)) return defaultState;

  const rageData = data.rage;
  const companionData = data.companion;

  const rage = createRage();
  if (rageData && typeof rageData === 'object') {
    rage.value = Number.isFinite(rageData.value) ? Math.max(0, Math.min(RAGE_MAX, rageData.value)) : 0;
    rage.series = Number.isInteger(rageData.series) ? Math.max(0, rageData.series) : 0;
    rage.lastHit = Number.isFinite(rageData.lastHit) ? Math.max(0, rageData.lastHit) : 0;
    rage.seriesRemaining = rage.series > 0
      ? (Number.isFinite(rageData.seriesRemaining) ? countdown(Math.min(window, rageData.seriesRemaining), 0) : window)
      : 0;
    if (rage.seriesRemaining === 0) rage.series = 0;
  }

  const companion = createCompanion();
  if (companionData && typeof companionData === 'object') {
    companion.level = Number.isInteger(companionData.level) ? companionData.level : 1;
    companion.xp = Number.isFinite(companionData.xp) ? Math.max(0, Math.min(COMPANION_MAX_XP, companionData.xp)) : 0;
    // Clamp level to valid range [1, COMPANION_MAX_LEVEL]
    companion.level = Math.max(1, Math.min(companion.level, COMPANION_MAX_LEVEL));
    // Recalculate level from XP to ensure consistency after restore
    companionLevelUp(companion);
  }

  return { rage, companion };
}
