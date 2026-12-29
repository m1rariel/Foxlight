import { arenaTracks, arenaScore } from './boss-score.js';
// The same small synthesizer scores both live play and the captured walkthrough.
const rate = 44100,
  pi = Math.PI * 2;
const clips = new Map();
export function sample(name) {
  if (clips.has(name)) return clips.get(name);
  const arena=arenaTracks.includes(name);
  const buffer = new Float32Array(Math.ceil((arena ? arenaScore(name) : name === 'music' ? 24 : name === 'win' ? 2.4 : 1.04) * rate));
  let seed = 4318;
  function play(start, len, hz, end, vol, mode = 'bell', attack = 0.003) {
    let phase = 0,
      lo = 0;
    for (let i = 0, base = Math.round(start * rate); i < len * rate; i++) {
      const u = i / (rate * len);
      phase += (pi / rate) * hz * (end / hz) ** u;
      let v = Math.sin(phase);
      if (mode === 'noise') {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        lo += (seed / 2147483648 - lo) * 0.36;
        v = lo * (1 + 0.5 * v);
      } else if (mode === 'bell') v += 0.34 * Math.sin(phase * 2.003) + 0.15 * Math.sin(phase * 3.01);
      else if (mode === 'chip') v = 0.65 * Math.asin(v) + 0.15 * Math.sign(v);
      const envelope = Math.min(1, i / (rate * attack)) * (1 - u) ** (mode === 'noise' ? 1.5 : 2.5);
      buffer[(i + base) % buffer.length] += v * envelope * vol;
    }
  }
  if(arena)arenaScore(name,play);
  else if (name === 'music') {
    const keys = [50, 45, 47, 43, 50, 45, 43, 45],
      hz = (n) => 440 * 2 ** ((n - 69) / 12);
    const top = [
      74, 76, 78, 81, 78, 76, 74, 71, 69, 71, 74, 76, 74, 71, 69, 66, 74, 78, 81, 86, 83, 81, 78, 76, 71,
      74, 78, 76, 69, 73, 74, 76,
    ];
    for (let i = 0; i < 8; i++) {
      const low = keys[i],
        ch = [low, low + 7, low + 12, low + (low === 47 ? 15 : 16)],
        t = 3 * i;
      play(t, 3.8, hz(low - 12), hz(low - 12), 0.046, 'sine', 0.065);
      for (let j = 0; j < 8; j++) {
        const f = hz(ch[[0, 1, 3, 2, 1, 2, 3, 1][j]]);
        play(t + j * 0.375, 1.4, f, f, 0.033, 'bell', 0.013);
      }
      for (let j = 0; j < 4; j++) {
        const f = hz(top[i * 4 + j]);
        play(t + j * 0.75, 1.48, f, f, 0.041, 'bell', 0.024);
        play(t + j * 0.75 + 0.285, 1.45, f, f, 0.011, 'bell', 0.03);
      }
    }
  } else if (name === 'rattle') {
    for(const start of [0,.085,.21]) play(start,.13,630,115,.23,'noise');
  } else if (name === 'parry') {
    play(0,.28,1560,1490,.18);
    play(.012,.18,3240,3070,.09);
    play(0,.05,870,300,.15,'noise');
  } else if (name === 'snap') {
    play(0,.11,160,45,.3,'chip');play(.028,.14,970,160,.24,'noise');
  } else if (name === 'spore') {
    play(0,.75,110,660,.18,'noise',.12);
    for (const start of [0,.31,.59]) play(start,.29,750,230,.17,'sine',.01);
  } else if (name === 'howl') {
    play(0, .52, 238, 454, .18, 'sine', .12);
    play(.18, .84, 406, 281, .15, 'sine', .13);
    play(.2, .73, 810, 560, .052, 'sine', .13);
  } else if (name === 'jump') play(0, 0.24, 310, 840, 0.113, 'chip');
  else if (name === 'swing') {
    play(0, 0.2, 600, 100, 0.32, 'noise', 0.04);
    play(0.015, 0.16, 980, 240, 0.053, 'sine', 0.02);
  } else if (name === 'hit' || name === 'hurt') {
    play(0, 0.16, 220, 38, 0.22, 'chip');
    play(0, 0.21, 520, 45, 0.4, 'noise');
    if (name === 'hurt') play(0.025, 0.35, 330, 55, 0.15, 'chip');
    else play(0.01, 0.29, 1210, 680, 0.098);
  } else if (name === 'chop' || name === 'mine') {
    play(0, 0.19, name === 'mine' ? 1380 : 380, name === 'mine' ? 1320 : 168, 0.138);
    play(0, 0.18, 108, 57, 0.22, 'chip');
    play(0.018, 0.19, 620, 113, 0.21, 'noise');
  } else if (name === 'step' || name === 'land' || name === 'plant') {
    let vol = name === 'step' ? 0.078 : 0.22;
    play(0, 0.11, 140, 51, vol * 0.57, 'sine');
    play(0, 0.14, 276, 90, vol, 'noise');
  } else if (name === 'win') {
    [392, 494, 587, 784, 880, 1175, 1568].forEach((f, i) => play(0.133 * i, 1.5, f, f, 0.098));
  } else if (name === 'loot' || name === 'eat') {
    play(0, 0.32, 659, 659, 0.1);
    play(0.092, 0.48, 988, 988, 0.096);
    play(0.18, 0.5, 1319, 1319, 0.074);
  } else play(0, 0.1, 635, 784, 0.063);
  clips.set(name, buffer);
  return buffer;
}
