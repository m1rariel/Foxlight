import {request} from 'node:https';
import {isDeepStrictEqual} from 'node:util';
import {lifetimes,validPacket,validTime} from '../game/diagnostics-schema.js';

function authorized(storage,endpoint,packet) {
  const state = JSON.parse(storage.getItem('foxlight.diagnostics.v1'));
  if (state?.schema !== 1 || state.endpoint !== endpoint) return false;
  const channel = state[packet.kind], now = Date.now();
  const erase = packet.action === 'erase';
  const queue = erase ? channel.erase : channel.pending;
  if (!Array.isArray(queue) || queue[0]?.receipt !== packet.receipt) return false;
  const at = erase ? queue[0].at : packet.record.at;
  // A clock rollback cannot revoke an existing request to erase a remote copy.
  if (!validTime(at) || (!erase && at > now) || at + lifetimes[packet.kind] <= now) return false;
  return erase || (validTime(channel.since) && channel.since <= now &&
    Array.isArray(channel.erase) && !channel.erase.length && isDeepStrictEqual(queue[0].record,packet.record));
}

// Node HTTPS has no browser cookie jar, redirect handling or persistent cache.
// The renderer supplies a packet, never a target or request options.
export function createDiagnosticsTransport(endpoint, storage, post = request) {
  const slots = new Map();
  return (op,kind,body='') => {
    if (!endpoint || (kind !== 'statistics' && kind !== 'crashes')) return 'failed';
    const active = slots.get(kind);
    if (op === 'cancel') {
      slots.delete(kind);
      active?.request.destroy();
      clearTimeout(active?.timeout);
      return 'failed';
    }
    if (op === 'poll') {
      if (active?.status !== 'pending') slots.delete(kind);
      return active?.status ?? 'failed';
    }
    if (op !== 'start' || active || typeof body !== 'string' || Buffer.byteLength(body) > 8192) return 'failed';
    try {
      const packet = JSON.parse(body);
      if (!validPacket(packet) || packet.kind !== kind || !authorized(storage,endpoint,packet)) return 'failed';
      const payload = JSON.stringify(packet);
      const slot = {status:'pending'};
      function finish(status) {
        if (slot.status !== 'pending') return;
        slot.status = status;
        clearTimeout(slot.timeout);
      }
      slot.request = post(endpoint,{method:'POST', agent:false,
        headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}},response => {
        finish(response.statusCode === 204 ? 'success' : 'failed');
        response.destroy();
      });
      slot.request.on('error',() => finish('failed'));
      slot.timeout = setTimeout(() => {
        finish('failed');
        slot.request.destroy();
      },10000);
      slot.request.end(payload);
      slots.set(kind,slot);
      return 'pending';
    } catch { return 'failed'; }
  };
}
