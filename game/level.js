export const xp = g => g.progression?.xp ?? 0;
export const level = g => 1 + Math.floor(xp(g) / 100);
export const points = g => g.progression?.points ?? 0;
