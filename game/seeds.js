// Seed/plant kinds registry
//
// Model вида: { id, seed, plant, produce, growth }
// - seed: семя (что сажают)
// - plant: растение (что растёт)
// - produce: продукт (что попадает в инвентарь)
// - growth: время роста в секундах

export const SEED_KINDS = Object.freeze({
  mint: {id:'mint',seed:'mintSeeds',plant:'mint',produce:'mint',growth:12},
  // Подтвержденный вид: существующий урожай долины
  // produce = предмет каталога 'crop', имя «Урожай»
  // growth = константа из game/world.js (export const growth = 9)
  crop: {
    id: 'crop',
    seed: 'crop',
    plant: 'crop',
    produce: 'crop',
    growth: 9,
  }
});

// Lookup functions with safe behaviour on unknown kinds

export function kindFor(id) {
  return typeof id === 'string' && Object.hasOwn(SEED_KINDS, id) ? SEED_KINDS[id] : null;
}

export function produceFor(id) {
  const kind = kindFor(id);
  return kind ? kind.produce : null;
}

export function growthFor(id) {
  const kind = kindFor(id);
  return kind ? kind.growth : 0;
}

// Garden state model
//
// beds — массив грядок (3 штуки, как в world.js),
// каждый элемент хранит { kind: string, progress: number }
// или null, если грядка пуста.

export function bedAt(beds, bed) {
  if (!Array.isArray(beds) || !Number.isInteger(bed)) return null;
  const idx = bed - 1; // номера грядок 1-индексированы в UI
  if (idx < 0 || idx >= beds.length) return null;
  return beds[idx] ?? null;
}

export function plantKind(beds, bed, kind) {
  if (!Array.isArray(beds) || !Number.isInteger(bed) || !kindFor(kind?.id)) return;
  const idx = bed - 1;
  if (idx < 0 || idx >= beds.length || beds[idx] != null) return;
  beds[idx] = { kind: kind.id, progress: 0 };
}

function validPlant(bed) {
  return bed && typeof bed === 'object' && kindFor(bed.kind) &&
    Number.isFinite(bed.progress) && bed.progress >= 0 && bed.progress <= growthFor(bed.kind);
}

// Serialization in style of game/professions.js
// Converts beds array to a JSON-safe format.

export function serialize(beds) {
  const out = { version: 1, beds: [] };
  if (Array.isArray(beds)) {
    for (const bed of beds) {
      if (validPlant(bed)) {
        out.beds.push({ kind: bed.kind, progress: bed.progress });
      } else if (bed === null || bed === undefined) {
        out.beds.push(null);
      } else {
        // bad data — push null for safety
        out.beds.push(null);
      }
    }
  }
  return out;
}

// Restore beds from serialized data
// Broken or missing data → безопасное состояние (пустые грядки).

export function restoreBeds(data) {
  const beds = Array(3).fill(null); // 3 beds, default empty
  if (!data || typeof data !== 'object') return beds;
  const saved = data.beds;
  if (Array.isArray(saved)) {
    for (let i = 0; i < 3; i++) {
      if (i < saved.length) {
        const entry = saved[i];
        if (validPlant(entry)) {
          beds[i] = { kind: entry.kind, progress: entry.progress };
        }
        // bad data stays as null (empty bed)
      }
    }
  }
  return beds;
}
