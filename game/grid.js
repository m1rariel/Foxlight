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

const CELL_LIMIT = 1e7;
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

function readCell(grid, cx, cy) {
  const chunk = grid.chunks[floor(cx / CHUNK_CELLS)];
  return chunk ? chunk[key(cx, cy)] : undefined;
}

// Physics caches can compare this marker without retaining an old world.
const revisions = new WeakMap();
export function gridRevision(grid) {
  let marker = revisions.get(grid.chunks);
  if (!marker) revisions.set(grid.chunks, marker = {});
  return marker;
}

// Removing a cell reduces the known minimum by one. Placements can only
// raise the actual count, so recount only when the chunk could be empty.
// A copied or restored chunk gets its own count on the first removal.
const minimumCells = new WeakMap();
function writeCell(grid, cx, cy, value) {
  revisions.delete(grid.chunks);
  const ix = floor(cx / CHUNK_CELLS);
  const chunk = grid.chunks[ix] ??= {};
  const k = key(cx, cy);
  if (value === undefined) {
    delete chunk[k];
    const previous = minimumCells.get(chunk);
    const left = previous > 1 ? previous - 1 : Object.keys(chunk).length;
    if (left === 0) delete grid.chunks[ix];
    else minimumCells.set(chunk, left);
  } else {
    chunk[k] = value;
  }
}

export function createGrid() {
  return { chunks: Object.create(null) };
}

// floor(pixel / CELL) must be in [-1e7, 1e7]. Checking the half-open pixel
// interval also rejects non-finite numbers before converting coordinates.
const validPixel = p => typeof p === 'number' && p >= -CELL_LIMIT * CELL && p < (CELL_LIMIT + 1) * CELL;
const validPoint = (x, y, layer) => VALID_LAYERS.has(layer) && validPixel(x) && validPixel(y);

function validMaterial(material) {
  return typeof material === 'string' && material.length > 0 && material.length <= 32;
}

export function materialAt(grid, x, y, layer, baseAt) {
  if (!validPoint(x, y, layer)) return null;
  const cx = cellOf(x), cy = cellOf(y);
  return cellMaterial(readCell(grid, cx, cy), cx, cy, layer, baseAt);
}

function cellMaterial(delta, cx, cy, layer, baseAt) {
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
  if (!validPoint(x, y, layer)) return { ok: false, material: null };
  const cx = cellOf(x), cy = cellOf(y);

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
  if (!validPoint(x, y, layer)) return { ok: false, consumed: 0 };
  const cx = cellOf(x), cy = cellOf(y);

  const delta = readCell(grid, cx, cy);
  if (cellMaterial(delta, cx, cy, layer, baseAt)) return { ok: false, consumed: 0 };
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
  if (!sane(cx, -CELL_LIMIT, CELL_LIMIT) || !sane(cy, -CELL_LIMIT, CELL_LIMIT)) return null;
  return { cx, cy };
}

export function restore(data) {
  const grid = createGrid();
  scanGrid(data, grid, false);
  return grid;
}

// A world may autosave immediately. Reject it if a tolerant restore would
// drop edits. The library only validates, without building a second grid.
export function readWorldGrid(data, target) {
  return scanGrid(data, target, true);
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function scanGrid(data, grid, strict) {
  if (data?.version !== 1 || !record(data.chunks)) return false;
  const chunks = data.chunks;
  if (grid) revisions.delete(grid.chunks);

  for (const chunkKey of Object.keys(chunks)) {
    const chunk = chunks[chunkKey];
    if (!/^-?\d+$/.test(chunkKey) || !record(chunk)) {
      if (strict) return false;
      continue;
    }
    const clean = grid && {};
    for (const cellKey of Object.keys(chunk)) {
      const coords = validCoordPair(cellKey);
      const cell = chunk[cellKey];
      if (!coords || `${chunkOf(coords.cx * CELL)}` !== chunkKey ||
          key(coords.cx, coords.cy) !== cellKey || !record(cell)) {
        if (strict) return false;
        continue;
      }
      const layers = grid && {};
      let found = false;
      for (const layer of Object.keys(cell)) {
        const value = cell[layer];
        if (!VALID_LAYERS.has(layer) || (value !== null && !validMaterial(value))) {
          if (strict) return false;
          continue;
        }
        if (grid) layers[layer] = value;
        found = true;
      }
      if (!found && strict) return false;
      if (grid && found) clean[cellKey] = layers;
    }
    if (grid && Object.keys(clean).length) grid.chunks[chunkKey] = clean;
  }
  return true;
}
