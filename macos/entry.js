import { creatureFingerprint } from './creature-check.js';
import { session } from '../game/session.js';

// Injected by the AppKit host. An unsuccessful write switches the HUD to its
// "no persistence" state rather than silently pretending to have saved.
function write(key, text) {
  if (!nativeWrite(key, text)) throw new Error('Save unavailable');
}
globalThis.foxlight = session({
  storage: {
    probe: () => { if (!nativeReady()) throw new Error('Save folder unavailable'); },
    getItem: nativeRead,
    setItem: write,
    removeItem: key => write(key, ''),
  },
  sound: { enable: nativeAudio, play: nativePlay },
  fullscreen: nativeFullscreen,
});
globalThis.foxlight.checkCreatures = () =>
  typeof globalThis.nativeCreatureSheet === 'function' && creatureFingerprint() === CREATURE_FINGERPRINT;
