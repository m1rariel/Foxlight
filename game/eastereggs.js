// Easter eggs for Foxlight — hidden messages that respect the world tone
// (foxes, fireflies, beacons, five creatures). Updates discovery flags only.

export const maxResourceCount = 999;

// ---------- createEggState / serialize / restore (style: game/professions.js) ----------

export function createEggState() {
  return {
    found: {
      'midnight-beacon': false,
      'resource-limit': false,
    },
  };
}

export function serialize(state) {
  return { version: 1, found: restore(state).found };
}

export function restore(data) {
  const state = createEggState();
  for (const key of Object.keys(state.found)) {
    state.found[key] = data?.found?.[key] === true;
  }
  return state;
}

// ---------- checkEasterEggs ----------

// Accepts: { minutes, lit, bag, found }
// Returns: array of { id, message } for triggered eggs (each egg fires at most once)

// Two simplest eggs:
//  1) Midnight at the lit beacon — check time-of-day boundary and lit flag.
//  2) Resource limit reached — when one resource hits 999.

function mod(n, m) {
  return ((n % m) + m) % m;
}

export function checkEasterEggs(state) {
  const results = [];
  const { minutes, lit, bag, found } = state;

  // Easter egg 1: Midnight at the lit beacon
  if (!found['midnight-beacon']) {
    const t = mod(minutes, 1440); // time of day in minutes
    // Midnight boundary: first 10 min or last 10 min of the day
    const isMidnight = t < 10 || t > 1430;
    if (isMidnight && lit) {
      results.push({
        id: 'midnight-beacon',
        message: 'Полночь у зажжённого маяка',
      });
      found['midnight-beacon'] = true;
    }
  }

  // Easter egg 2: Resource limit reached
  if (!found['resource-limit']) {
    if (bag.some(count => count >= maxResourceCount)) {
      results.push({
        id: 'resource-limit',
        message: 'Предел ресурсов достигнут',
      });
      found['resource-limit'] = true;
    }
  }

  return results;
}