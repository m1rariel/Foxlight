const net = require('node:net');
const os = require('node:os');
const {randomInt,randomUUID} = require('node:crypto');

const PORT = 38476;
const MAX_SNAPSHOT = 1024 * 1024;
const MAX_COMMAND = 4096;
const MAX_EVENTS = 512;
const MAX_QUEUE = 8 * MAX_SNAPSHOT;
const CONTROL_RESERVE = 16;
const MAX_PEER_EVENTS = 128;
const MAX_PEER_QUEUE = 4 * MAX_SNAPSHOT;

// Node-only transport; the renderer receives only the synchronous command bridge.
function createTransport({port = PORT, timeoutMs = 15000} = {}) {
  let server = null, role = '', generation = 0, nextId = 1;
  let events = [], eventBytes = 0;
  const peers = new Map();
  function stop() {
    generation++;
    role = '';
    if (server) { server.close(); server = null; }
    for (const peer of peers.values()) peer.socket.destroy();
    peers.clear(); events = []; eventBytes = 0;
  }
  function emit(type, id, data = '') {
    const bytes = Buffer.byteLength(data) + 32;
    const peerEvents = type === 'data' ? events.filter(e => e[0] === 'data' && e[1] === id) : [];
    const peerBytes = peerEvents.reduce((sum,e) => sum + Buffer.byteLength(e[2]) + 32, 0);
    if (type === 'data' && (peerEvents.length >= MAX_PEER_EVENTS || peerBytes + bytes > MAX_PEER_QUEUE ||
        events.length >= MAX_EVENTS - CONTROL_RESERVE || eventBytes + bytes > MAX_QUEUE)) {
      // Discard only this sender's pending payloads. Control events retain their
      // reserved slots so the game observes the error and close of this peer.
      events = events.filter(e => e[0] !== 'data' || e[1] !== id);
      eventBytes = events.reduce((sum,e) => sum + Buffer.byteLength(e[2]) + 32, 0);
      peers.get(id)?.socket.destroy();
      emit('error', id, 'Network event queue overflow');
      return false;
    }
    events.push([type, id, data]); eventBytes += bytes;
    return true;
  }
  function attach(socket, id, token, incomingLimit, connected) {
    const peer = {socket, connected, buffer: Buffer.alloc(0), pending: 0};
    peers.set(id, peer);
    const current = () => token === generation && peers.get(id) === peer;
    socket.setNoDelay(true);
    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => {
      if (current()) { emit('error', id, 'Connection timed out'); socket.destroy(); }
    });
    socket.on('error', error => { if (current()) emit('error', id, error.message); });
    socket.on('close', () => {
      if (!current()) return;
      peers.delete(id); emit('close', id);
    });
    socket.on('connect', () => {
      if (!current()) return;
      peer.connected = true; emit('open', id);
    });
    socket.on('data', chunk => {
      if (!current()) return;
      let start = 0;
      while (start < chunk.length && current()) {
        const end = chunk.indexOf(10, start);
        const part = chunk.subarray(start, end < 0 ? chunk.length : end);
        if (peer.buffer.length + part.length > incomingLimit) {
          emit('error', id, 'Network line too long'); socket.destroy(); return;
        }
        peer.buffer = peer.buffer.length ? Buffer.concat([peer.buffer, part]) : part;
        if (end < 0) break;
        try {
          const line = new TextDecoder('utf-8', {fatal:true,ignoreBOM:true}).decode(peer.buffer);
          peer.buffer = Buffer.alloc(0);
          if (!emit('data', id, line)) return;
        } catch { emit('error', id, 'Invalid UTF-8'); socket.destroy(); return; }
        start = end + 1;
      }
    });
    if (connected) emit('open', id);
  }
  return function foxNet(op, id = 0, data = '') {
    if (typeof op !== 'string' || !Number.isSafeInteger(id) || typeof data !== 'string') return '0';
    if (op === 'poll') {
      const result = JSON.stringify(events); events = []; eventBytes = 0; return result;
    }
    if (op === 'identity') return randomUUID().replaceAll('-', '');
    if (op === 'code') return String(randomInt(100000, 1000000));
    if (op === 'stop') { stop(); return '1'; }
    if (op === 'host') {
      stop(); role = 'host'; nextId = 1;
      const token = generation;
      const listener = net.createServer(socket => {
        if (token !== generation || peers.size >= 3 || events.length >= MAX_EVENTS - CONTROL_RESERVE) {
          socket.destroy(); return;
        }
        attach(socket, nextId++, token, MAX_COMMAND, true);
      });
      server = listener;
      listener.on('error', error => { if (token === generation) emit('error', 0, error.message); });
      listener.listen({port, host:'0.0.0.0'}, () => {
        if (token !== generation) return;
        const addresses = Object.values(os.networkInterfaces()).flat();
        emit('listen', 0, addresses.find(a => a.family === 'IPv4' && !a.internal)?.address || '127.0.0.1');
      });
      return '1';
    }
    if (op === 'join') {
      if (!net.isIPv4(data)) return '0';
      stop(); role = 'client';
      const socket = new net.Socket();
      attach(socket, 1, generation, MAX_SNAPSHOT, false);
      socket.connect({port, host:data, family:4});
      return '1';
    }
    if (op === 'drop') {
      const peer = peers.get(id);
      if (!peer) return '0';
      peer.socket.destroy(); return '1';
    }
    if (op === 'send') {
      const peer = peers.get(id);
      if (!peer?.connected || peer.socket.destroyed || data.includes('\n')) return '0';
      const size = Buffer.byteLength(data);
      if (size > (role === 'host' ? MAX_SNAPSHOT : MAX_COMMAND) || peer.pending + size + 1 > MAX_QUEUE) return '0';
      peer.pending += size + 1;
      try {
        peer.socket.write(data + '\n', () => { peer.pending -= size + 1; });
        return '1';
      } catch { peer.pending -= size + 1; return '0'; }
    }
    return '0';
  };
}
module.exports = {createTransport, PORT};
