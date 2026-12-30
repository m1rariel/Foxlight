const {test} = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const {setTimeout: delay} = require('node:timers/promises');
const {createTransport} = require('./net.cjs');

async function setup(t, options = {}) {
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const make = () => {
    const transport = createTransport({port, ...options});
    t.after(() => transport('stop'));
    return transport;
  };
  return {port, make};
}
async function until(transport, type, predicate = () => true) {
  const deadline = Date.now() + 3000;
  const seen = [];
  while (Date.now() < deadline) {
    seen.push(...JSON.parse(transport('poll')));
    const event = seen.find(e => e[0] === type && predicate(e));
    if (event) return event;
    await delay(5);
  }
  assert.fail(`Missing ${type}: ${JSON.stringify(seen)}`);
}
async function raw(t, port) {
  const socket = net.createConnection({port,host:'127.0.0.1'});
  socket.on('error', () => {});
  t.after(() => socket.destroy());
  await new Promise(resolve => socket.once('connect', resolve));
  return socket;
}

test('host/client: IPv4, UTF-8, LF, snapshots, guest limits, disconnect, stop', async t => {
  const {make,port} = await setup(t);
  const host = make(), client = make();
  assert.equal(host('host'), '1');
  assert(net.isIPv4((await until(host, 'listen'))[2]));
  assert.equal(client('join',0,'localhost'), '0');
  assert.equal(client('join',0,'127.0.0.1'), '1');
  assert.deepEqual(await until(client, 'open'), ['open',1,'']);
  assert.deepEqual(await until(host, 'open'), ['open',1,'']);
  assert.equal(client('send',1,'Привет 🦊'), '1');
  assert.deepEqual(await until(host, 'data'), ['data',1,'Привет 🦊']);
  assert.equal(client('send',1,'x\ny'), '0');
  assert.equal(client('send',1,'я'.repeat(2049)), '0');
  const snapshot = 'я'.repeat(512 * 1024);
  assert.equal(host('send',1,snapshot), '1');
  assert.equal((await until(client,'data'))[2], snapshot);
  assert.equal(host('send',1,snapshot+'a'), '0');
  const second = await raw(t,port), third = await raw(t,port);
  await until(host,'open',e=>e[1]===3);
  const fourth = await raw(t,port);
  await new Promise(resolve=>fourth.once('close',resolve));
  assert.equal(host('send',4,'x'),'0');
  assert.equal(host('drop',1), '1');
  await until(client,'close');
  await until(host,'close',e=>e[1]===1);
  const fifth = await raw(t,port);
  await until(host,'open',e=>e[1]===4);
  assert.equal(host('stop'),'1');
  assert.equal(host('poll'),'[]');
  assert.equal(host('send',4,'x'),'0');
  for (const socket of [second,third,fifth]) socket.destroy();
});

test('fragmented and multiple lines preserve Unicode; invalid and oversized input closes peer', async t => {
  const {make,port} = await setup(t);
  const host = make(); host('host'); await until(host,'listen');
  const socket = await raw(t,port); await until(host,'open');
  const unicode = Buffer.from('🦊\n');
  socket.write(unicode.subarray(0,2)); await delay(10);
  assert.equal(host('poll'),'[]');
  socket.write(Buffer.concat([unicode.subarray(2),Buffer.from('two\n\n')]));
  await delay(30);
  assert.deepEqual(JSON.parse(host('poll')), [['data',1,'🦊'],['data',1,'two'],['data',1,'']]);
  socket.write(Buffer.from([0xff,10]));
  await until(host,'error',e=>e[2]==='Invalid UTF-8');
  const big = await raw(t,port); await until(host,'open');
  big.write('x'.repeat(4097));
  await until(host,'error',e=>e[2]==='Network line too long');
});

test('idle timeout, listen error, event queue bound and stale events after stop', async t => {
  const {make,port} = await setup(t,{timeoutMs:100});
  const host = make(); host('host'); await until(host,'listen');
  const competing = make(); competing('host');
  await until(competing,'error',e=>e[2].includes('EADDRINUSE'));
  const idle = await raw(t,port); await until(host,'open');
  await until(host,'error',e=>e[2]==='Connection timed out');
  idle.destroy();
  const flood = await raw(t,port); await until(host,'open');
  const healthy = await raw(t,port); await until(host,'open');
  flood.write('x\n'.repeat(600));
  await delay(50);
  const overflow = JSON.parse(host('poll'));
  assert(overflow.some(e=>e[0]==='error' && e[1]===2 && e[2]==='Network event queue overflow'));
  assert(overflow.some(e=>e[0]==='close' && e[1]===2));
  assert(!overflow.some(e=>e[1]===3));
  healthy.write('still connected\n');
  assert.deepEqual(await until(host,'data'),['data',3,'still connected']);
  const replacement = await raw(t,port);
  assert.deepEqual(await until(host,'open'),['open',4,'']);
  replacement.destroy(); healthy.destroy();
  assert.equal(host('stop'),'1');
  await delay(20); assert.equal(host('poll'),'[]');
  assert.match(host('code'),/^\d{6}$/);
  assert.equal(host('send','1','x'),'0');
  assert.equal(host('unknown'),'0');
  host('host'); host('stop'); await delay(20);
  assert.equal(host('poll'),'[]');
});

test('client bounds incoming snapshots and reports connection refusal', async t => {
  const {make,port} = await setup(t);
  const client = make();
  client('join',0,'127.0.0.1');
  await until(client,'error',e=>e[2].includes('ECONNREFUSED'));
  const server = net.createServer();
  t.after(() => server.close());
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  const connected = new Promise(resolve=>server.once('connection',resolve));
  client('join',0,'127.0.0.1');
  const socket = await connected;
  socket.on('error',()=>{});
  t.after(()=>socket.destroy());
  await until(client,'open');
  socket.write('x'.repeat(1024*1024+1)+'\n');
  await until(client,'error',e=>e[2]==='Network line too long');
});

test('outgoing queue is bounded and UTF-8 BOM is preserved', async t => {
  const {make} = await setup(t);
  const host = make(), client = make();
  host('host'); await until(host,'listen');
  client('join',0,'127.0.0.1'); await until(client,'open'); await until(host,'open');
  client('send',1,'\uFEFFvalue');
  assert.equal((await until(host,'data'))[2],'\uFEFFvalue');
  const accepted = Array.from({length:10},()=>host('send',1,'x'.repeat(1024*1024)));
  assert.equal(accepted.filter(v=>v==='1').length,7);
  host('stop'); client('stop');
});
