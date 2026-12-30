import { creatureFingerprint } from './creature-check.js';
import { launcher } from '../game/launcher.js';
import { session } from '../game/session.js';
import { createDiagnostics } from '../game/diagnostics.js';
import { validPacket } from '../game/diagnostics-schema.js';

// Injected by the AppKit host. An unsuccessful write switches the HUD to its
// "no persistence" state rather than silently pretending to have saved.
function write(key, text) {
  if (!nativeWrite(key, text)) throw new Error('Save unavailable');
}
const storage = {
  probe: () => { if (!nativeReady()) throw new Error('Save folder unavailable'); },
  getItem(key) {
    if (key !== 'foxlight.diagnostics.v1' || !nativeLibrary) return nativeRead(key);
    const data = nativeReadDiagnostics();
    if (data == null) throw new Error('Diagnostics unavailable');
    return data;
  },
  slots: nativeSlots,
  createSlot: nativeCreateSlot,
  replaceWorld: nativeReplaceWorld,
  setItem: write,
  removeItem: key => write(key, ''),
};
function transport(op, kind, body = '') {
  if (op === 'start') {
    if (typeof body !== 'string' || body.length > 8192) return 'failed';
    try {
      const packet = JSON.parse(body);
      if (!validPacket(packet) || packet.kind !== kind) return 'failed';
      body = JSON.stringify(packet);
    } catch { return 'failed'; }
  }
  return nativeDiagnosticsTransport(op,kind,body);
}
if (nativeLibrary) storage.replaceDiagnostics = nativeReplaceDiagnostics;
const diagnostics = nativeLibrary && createDiagnostics({
  ...nativeDiagnosticsInfo, storage, platform:'macOS', randomId:nativeRandomID, transport,
  schedule:nativeDiagnosticsWake
});
try {
  globalThis.foxlight = (nativeLibrary ? launcher : session)({
    storage, diagnostics,
    sound: { enable: nativeAudio, play: nativePlay },
    fullscreen: nativeFullscreen,
  });
} catch (error) {
  if (diagnostics) diagnostics.report('startup',error);
  throw error;
}
globalThis.foxlight.checkCreatures = () =>
  typeof globalThis.nativeCreatureSheet === 'function' && creatureFingerprint() === CREATURE_FINGERPRINT;
