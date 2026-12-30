// Seed/plant kinds registry
//
// Model вида: { id, seed, plant, produce, growth }
// - seed: семя (что сажают)
// - plant: растение (что растёт)
// - produce: продукт (что попадает в инвентарь)
// - growth: время роста в секундах

// A hybrid is a stable variety. The parents determine the extra seed,
// never the identity of the plant harvested or the seed it returns.
function variety(id, name, genitive, growth, parents, recipe, potion, title) {
  return {id, name, seedName:'Семена '+genitive, growth, parents, recipe, potion, title,
    plant:id, produce:id, seed:id+'Seeds'};
}

export const hybrids = [
  variety('dawnBloom','Заряница','заряницы',14,['crop','mint'],'R244','healingPotion','Алое исцеление'),
  variety('moonBell','Лунник','лунника',16,['dawnBloom','mint'],'R245','clarityPotion','Лунная ясность'),
  variety('sunBloom','Солнцецвет','солнцецвета',16,['dawnBloom','crop'],'R246','staminaPotion','Солнечная бодрость'),
  variety('starBloom','Звездоцвет','звездоцвета',20,['moonBell','sunBloom'],'R247','windPotion','Звёздный ветер'),
];

export const SEED_KINDS = Object.freeze({
  ...Object.fromEntries(hybrids.map(kind=>[kind.id,kind])),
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

// The starter crop uses the permanent seeds tool, not a stack of produce.
const sowable=new Map([SEED_KINDS.mint,...hybrids].map(k=>[k.seed,k]));
export const kindForSeed = item => sowable.get(item) ?? null;

export function cross(a,b) {
  return hybrids.find(({parents:[left,right]})=>
    (a===left && b===right) || (a===right && b===left));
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
