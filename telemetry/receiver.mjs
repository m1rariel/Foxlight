// Only the reverse proxy should be reachable over the network. The game
// connects over HTTPS. There is no public read API or request log.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join, isAbsolute } from 'node:path';
import { lstatSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validPacket, lifetimes } from '../game/diagnostics-schema.js';

const bodyLimit=8192, path='/v1/telemetry';
const hash = receipt => createHash('sha256').update(receipt).digest('hex');

export function openLedger(directory, clock=Date.now) {
  if (!directory || !isAbsolute(directory)) throw Error('Укажите абсолютный путь FOXLIGHT_DATA_DIR');
  mkdirSync(directory,{recursive:true,mode:0o700});
  const dir=lstatSync(directory);
  if (!dir.isDirectory() || (dir.mode & 0o077) || (process.getuid && dir.uid!==process.getuid()))
    throw Error('Нужна закрытая папка данных этого пользователя с правами 0700');
  const file=join(directory,'reports.sqlite');
  const stat=lstatSync(file,{throwIfNoEntry:false});
  if (stat && (!stat.isFile() || stat.nlink!==1)) throw Error('Не удалось открыть базу отчётов');
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA secure_delete=ON;
    PRAGMA journal_mode=DELETE;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS reports (
      kind TEXT NOT NULL, token TEXT NOT NULL, expires INTEGER NOT NULL, body TEXT,
      PRIMARY KEY(kind,token)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS reports_expiry ON reports(expires);`);
  const purge=db.prepare('DELETE FROM reports WHERE expires<=?');
  const first=db.prepare('SELECT min(expires) AS at FROM reports');
  const submit=db.prepare('INSERT INTO reports VALUES (?,?,?,?) ON CONFLICT(kind,token) DO NOTHING');
  // An erase may arrive before a cancelled upload. Keep only the hash to
  // prevent a delayed retry from recreating the record. Never extend its TTL.
  const erase=db.prepare(`INSERT INTO reports VALUES (?,?,?,NULL)
    ON CONFLICT(kind,token) DO UPDATE SET body=NULL, expires=min(expires,excluded.expires)`);
  let timer;
  function sweep() {
    clearTimeout(timer);
    const now=clock();
    purge.run(now);
    const at=first.get().at;
    if (at!==null) timer=setTimeout(() => {
      try { sweep(); }
      catch { console.error('Сбой очистки базы отчётов'); process.exitCode=1; process.exit(1); }
    },Math.max(1,Math.min(at-now,3600000))).unref();
  }
  sweep();
  function accept(packet) {
    if (!validPacket(packet)) return 400;
    const {kind,action,record,receipt}=packet, token=hash(receipt);
    const now=clock(), ttl=lifetimes[kind];
    if (action==='erase') erase.run(kind,token,now+ttl);
    else {
      if (record.at<=now-ttl || record.at>now+300000) return 422;
      // Use the earlier of creation and receipt. Offline time and retries
      // cannot start a fresh retention period.
      submit.run(kind,token,Math.min(now,record.at)+ttl,JSON.stringify(record));
    }
    sweep();
    return 204;
  }
  function summary() {
    sweep();
    const sessions=new Map(),failures=new Map();
    for (const {kind,body} of db.prepare('SELECT kind,body FROM reports WHERE body IS NOT NULL AND expires>?').iterate(clock())) {
      const r=JSON.parse(body);
      if (kind==='statistics') {
        const {platform,version,mode}=r, key=[platform,version,mode].join('/');
        const row=sessions.get(key) ?? {platform,version,mode,sessions:0,seconds:0,visits:{},victories:{}};
        row.sessions++;
        row.seconds+=r.seconds;
        for (const field of ['visits','victories']) for (const [id,n] of Object.entries(r[field]))
          row[field][id]=(row[field][id] || 0)+n;
        sessions.set(key,row);
      } else {
        const {platform,version,osVersion,mode,code,type,trace}=r;
        const key=[platform,version,osVersion,mode,code,type,...trace].join('/');
        const row=failures.get(key) ?? {platform,version,osVersion,mode,code,type,trace,count:0};
        row.count++;
        failures.set(key,row);
      }
    }
    return {statistics:[...sessions.values()],crashes:[...failures.values()]};
  }
  return {accept,summary,close(){clearTimeout(timer);db.close();}};
}

export function receiver(ledger, {rate=60,burst=120}={}) {
  let credit=burst, previous=performance.now();
  const server=createServer({maxHeaderSize:8192,headersTimeout:10000,requestTimeout:15000,
    connectionsCheckingInterval:1000},(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    function end(status) {
      if (status!==204) res.setHeader('Connection','close');
      res.writeHead(status);
      res.end();
    }
    if (req.url!==path) return end(404);
    if (req.method!=='POST') return end(405);
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'') ||
        req.headers['content-encoding']) return end(415);
    if (Number(req.headers['content-length'])>bodyLimit) return end(413);
    const now=performance.now();
    credit=Math.min(burst,credit+(now-previous)*rate/1000);
    previous=now;
    if (credit<1) return end(429);
    credit--;
    let size=0;
    const chunks=[];
    req.on('data',chunk=>{
      if (res.writableEnded) return;
      size+=chunk.length;
      if (size>bodyLimit) return end(413);
      chunks.push(chunk);
    });
    req.on('error',()=>res.destroy());
    req.on('end',()=>{
      if (res.writableEnded || !req.complete) return;
      let packet;
      try { packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
      catch { return end(400); }
      try { end(ledger.accept(packet)); }
      catch { end(503); }
    });
  });
  server.maxConnections=64;
  server.maxRequestsPerSocket=100;
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  process.umask(0o077);
  const ledger=openLedger(process.env.FOXLIGHT_DATA_DIR);
  if (process.argv[2]==='summary') {
    try { console.log(JSON.stringify(ledger.summary(),null,2)); }
    finally { ledger.close(); }
  } else {
    const port=Number(process.env.PORT ?? 8091);
    if (!Number.isInteger(port) || port<1 || port>65535) throw Error('Неверный PORT');
    const server=receiver(ledger);
    server.listen(port,'127.0.0.1',()=>console.log('Приёмник Foxlight слушает 127.0.0.1:'+port+path));
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close());
    server.once('close',()=>ledger.close());
  }
}
