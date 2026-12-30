// One allowlist for both the game and the intake service. Never transmit
// an exception object, stack string, snapshot or user-generated label.
export const kinds = ['statistics', 'crashes'];
export const lifetimes = { statistics: 90 * 86400000, crashes: 30 * 86400000 };
export const regions = ['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
export const stages = ['frame','draw','render','step','tick','update','save','load','launcher','session',
  'keyDown','release','wheel','pointerDown','movePointer','point','blur','status','commandEnabled',
  'needsTimedFrame','poll','stream','applySettings','createGame','snapshot','parseWorld','startup'];
export const codes = ['startup','uncaught','rejection','render','interrupted','engine'];
export const errorTypes = ['Error','TypeError','RangeError','ReferenceError','SyntaxError','Unknown'];
export const validVersion = v => typeof v === 'string' && /^[0-9]{1,5}(\.[0-9]{1,5}){0,3}$/.test(v);
export const validReceipt = v => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
export const validTime = n => Number.isSafeInteger(n) && n > 0;
export function exactKeys(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
}
function counters(values) {
  return !!values && typeof values === 'object' && !Array.isArray(values) &&
    Object.entries(values).every(([key,n]) => regions.includes(key) && Number.isInteger(n) && n>0 && n<=100000);
}
export function validRecord(kind, r) {
  if (!r || !validTime(r.at) || !['macOS','Windows'].includes(r.platform) || !validVersion(r.version)) return false;
  const common=['at','platform','version','mode'];
  if (!['solo','host','guest'].includes(r.mode) && !(kind==='crashes' && r.mode==='menu')) return false;
  if (kind==='statistics') return exactKeys(r,[...common,'seconds','visits','victories']) &&
    Number.isInteger(r.seconds) && r.seconds>=0 && r.seconds<=86400 && counters(r.visits) && counters(r.victories);
  return kind==='crashes' && exactKeys(r,[...common,'osVersion','code','type','trace']) &&
    validVersion(r.osVersion) && codes.includes(r.code) && errorTypes.includes(r.type) &&
    Array.isArray(r.trace) && r.trace.length<=6 && r.trace.every(step => stages.includes(step));
}
export function validPacket(packet) {
  if (!packet || packet.schema!==1 || !kinds.includes(packet.kind) || !validReceipt(packet.receipt)) return false;
  const keys=['schema','action','kind','receipt'];
  return packet.action==='erase' ? exactKeys(packet,keys) :
    packet.action==='submit' && exactKeys(packet,[...keys,'record']) && validRecord(packet.kind, packet.record);
}
