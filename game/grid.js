// Pure grid model for the future block-world layer.
// Stores only CHANGES (deltas) from a base map supplied by the caller.
// Two independent layers: 'front' (solid, collides) and 'back' (scenery wall).

import { floor } from './art.js';

// One block cell in game pixels. Matches the sprite scale in art.js/valley.js
// (hero body ~32 px, tiles are 16 px).
export const CELL = 16;

// Width of a chunk in cells. Chosen to keep save objects small while still
// covering the visible screen in a few chunks.
export const CHUNK_CELLS = 32;

// Supported layers. Keeps magic strings out of callers.
export const LAYERS = Object.freeze(['front', 'back']);

const CHUNK_WIDTH = CELL * CHUNK_CELLS;
const VALID_LAYERS = new Set(LAYERS);

const sane = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;

function cellOf(pixel) {
  return floor(pixel / CELL);
}

export function chunkOf(pixelX) {
  return floor(pixelX / CHUNK_WIDTH);
}

function key(cx, cy) {
  return `${cx},${cy}`;
}

function getChunk(grid, cx, cy, create = false) {
  const ix = chunkOf(cx * CELL);
  const chunkKey = `${ix}`;
  if (!grid.chunks[chunkKey] && create) grid.chunks[chunkKey] = {};
  return grid.chunks[chunkKey] || null;
}

function readCell(grid, cx, cy) {
  const chunk = getChunk(grid, cx, cy, false);
  return chunk ? chunk[key(cx, cy)] : undefined;
}

function writeCell(grid, cx, cy, value) {
  const chunk = getChunk(grid, cx, cy, true);
  const k = key(cx, cy);
  if (value === undefined) {
    delete chunk[k];
    if (Object.keys(chunk).length === 0) delete grid.chunks[chunkOf(cx * CELL)];
  } else {
    chunk[k] = value;
  }
}

export function createGrid() {
  return { chunks: Object.create(null) };
}

function normalizeArgs(x, y, layer) {
  if (!VALID_LAYERS.has(layer) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const cx = cellOf(x);
  const cy = cellOf(y);
  if (!sane(cx, -1e7, 1e7) || !sane(cy, -1e7, 1e7)) return null;
  return { cx, cy, layer };
}

function validMaterial(material) {
  return typeof material === 'string' && material.length > 0 && material.length <= 32;
}

export function materialAt(grid, x, y, layer, baseAt) {
  const args = normalizeArgs(x, y, layer);
  if (!args) return null;
  const { cx, cy } = args;
  const delta = readCell(grid, cx, cy);
  if (delta && Object.prototype.hasOwnProperty.call(delta, layer)) {
    return delta[layer] || null;
  }
  if (typeof baseAt === 'function') {
    const base = baseAt(cx * CELL, cy * CELL, layer);
    return validMaterial(base) ? base : null;
  }
  return null;
}

export function hasPlacedWall(grid, x, y) {
  return !!readCell(grid, cellOf(x), cellOf(y))?.back;
}

export function hasFrontEdit(grid, x, y) {
  return readCell(grid, cellOf(x), cellOf(y))?.front !== undefined;
}

export function mine(grid, x, y, layer, baseAt) {
  const args = normalizeArgs(x, y, layer);
  if (!args) return { ok: false, material: null };
  const { cx, cy } = args;

  const delta = readCell(grid, cx, cy);
  const hasDelta = delta && Object.prototype.hasOwnProperty.call(delta, layer);
  let current;
  if (hasDelta) {
    current = delta[layer] || null;
  } else {
    const base = typeof baseAt === 'function' ? baseAt(cx * CELL, cy * CELL, layer) : null;
    current = validMaterial(base) ? base : null;
    if (current) {
      // Mark that this base cell has been removed.
      writeCell(grid, cx, cy, { ...(delta || {}), [layer]: null });
    }
  }

  if (!current) return { ok: false, material: null };

  if (hasDelta) {
    const next = { ...delta };
    const base = typeof baseAt === 'function' ? baseAt(cx * CELL, cy * CELL, layer) : null;
    // Removing a placed block must not reveal a previously mined base block.
    if (validMaterial(base)) next[layer] = null;
    else delete next[layer];
    if (Object.keys(next).length === 0) {
      writeCell(grid, cx, cy, undefined);
    } else {
      writeCell(grid, cx, cy, next);
    }
  }

  return { ok: true, material: current };
}

export function place(grid, x, y, material, layer, baseAt) {
  if (!validMaterial(material)) return { ok: false, consumed: 0 };
  const args = normalizeArgs(x, y, layer);
  if (!args) return { ok: false, consumed: 0 };
  const { cx, cy } = args;

  if (materialAt(grid, x, y, layer, baseAt)) return { ok: false, consumed: 0 };

  const delta = readCell(grid, cx, cy);
  writeCell(grid, cx, cy, { ...(delta || {}), [layer]: material });
  return { ok: true, consumed: 1 };
}

export function serialize(grid) {
  const out = { version: 1, chunks: {} };
  for (const chunkKey of Object.keys(grid.chunks)) {
    const chunk = grid.chunks[chunkKey];
    const clean = {};
    for (const cellKey of Object.keys(chunk)) {
      const cell = chunk[cellKey];
      if (!cell || typeof cell !== 'object') continue;
      const layers = {};
      for (const layer of LAYERS) {
        if (Object.prototype.hasOwnProperty.call(cell, layer)) {
          const value = cell[layer];
          if (value === null || validMaterial(value)) layers[layer] = value;
        }
      }
      if (Object.keys(layers).length) clean[cellKey] = layers;
    }
    if (Object.keys(clean).length) out.chunks[chunkKey] = clean;
  }
  return out;
}

function validCoordPair(str) {
  if (typeof str !== 'string') return null;
  const parts = str.split(',');
  if (parts.length !== 2) return null;
  const cx = Number(parts[0]);
  const cy = Number(parts[1]);
  if (!Number.isInteger(cx) || !Number.isInteger(cy)) return null;
  if (!sane(cx, -1e7, 1e7) || !sane(cy, -1e7, 1e7)) return null;
  return { cx, cy };
}

export function restore(data) {
  const grid = createGrid();
  if (!data || typeof data !== 'object' || data.version !== 1) return grid;
  const chunks = data.chunks;
  if (!chunks || typeof chunks !== 'object') return grid;

  for (const chunkKey of Object.keys(chunks)) {
    if (!/^-?\d+$/.test(chunkKey)) continue;
    const chunk = chunks[chunkKey];
    if (!chunk || typeof chunk !== 'object') continue;
    const clean = {};
    for (const cellKey of Object.keys(chunk)) {
      const coords = validCoordPair(cellKey);
      if (!coords) continue;
      if (`${chunkOf(coords.cx * CELL)}` !== chunkKey || key(coords.cx, coords.cy) !== cellKey) continue;
      const cell = chunk[cellKey];
      if (!cell || typeof cell !== 'object') continue;
      const layers = {};
      for (const layer of LAYERS) {
        if (Object.prototype.hasOwnProperty.call(cell, layer)) {
          const value = cell[layer];
          if (value === null || validMaterial(value)) layers[layer] = value;
        }
      }
      if (Object.keys(layers).length) clean[cellKey] = layers;
    }
    if (Object.keys(clean).length) grid.chunks[chunkKey] = clean;
  }
  return grid;
}
