import { exactKeys, kinds, lifetimes, validRecord, validPacket, validReceipt, validTime } from './diagnostics-schema.js';

const key = 'foxlight.diagnostics.v1';
const queueLimit = { statistics: 96, crashes: 48 };
const receiptLimit = 1536;
const blank = () => ({ since:0, current:null, pending:[], sent:[], erase:[] });
const fresh = endpoint => ({ schema:1, endpoint, statistics:blank(), crashes:blank() });
const validProof = p => exactKeys(p,['at','receipt']) && validTime(p.at) && validReceipt(p.receipt);
function afterConsent(kind, channel, record) {
  const since=channel.since;
  return record.at>=(kind==='statistics'?Math.floor(since/3600000)*3600000:since);
}
function validChannel(kind, value, online) {
  if (!exactKeys(value,['since','current','pending','sent','erase']) ||
      !(value.since===0 || validTime(value.since)) ||
      !(value.current===null || validRecord(kind,value.current) && afterConsent(kind,value,value.current)) ||
      !Array.isArray(value.pending) || value.pending.length>queueLimit[kind] ||
      !value.pending.every(p => exactKeys(p,['receipt','record']) && validRecord(kind,p.record) && afterConsent(kind,value,p.record) &&
        (p.receipt===null || (online && validReceipt(p.receipt)))) ||
      ![value.sent,value.erase].every(list => Array.isArray(list) && list.every(validProof))) return false;
  const proofs = [...value.sent,...value.erase,...value.pending.filter(p=>p.receipt)];
  return (online || !proofs.length) && proofs.length<=receiptLimit &&
    new Set(proofs.map(p=>p.receipt)).size===proofs.length &&
    (value.since>0 || (value.current===null && !value.pending.length && !value.sent.length));
}
const proof = item => ({ at:item.record.at, receipt:item.receipt });

// Persist a single atomic document independent of world saves. A receipt
// belongs to ONE record. Only the receipt outlives an acknowledged upload.
export function diagnosticsStore({storage,endpoint,randomId,transport,clock}) {
  let data=fresh(endpoint), raw='', locked=false, dirty=false, warning='', expiry=Infinity;
  let retryWriteAt=0, lastClock=0;
  const online=!!endpoint, jobs={}, next={statistics:0,crashes:0}, backoff={statistics:0,crashes:0};
  function cancel(kind,force=false) {
    if (online && (jobs[kind] || force)) {
      try { transport('cancel',kind,''); } catch { /* The request might already be gone. */ }
      delete jobs[kind];
    }
    next[kind]=backoff[kind]=0;
  }
  function suspend() {
    for (const kind of kinds) cancel(kind);
    data=fresh(endpoint);
    locked=true;
    dirty=false;
    warning='Данные недоступны. Перезапустите игру';
  }
  function load() {
    try { raw=storage.getItem(key) ?? ''; }
    catch { suspend(); return; }
    if (!raw) return;
    let saved;
    try { saved=JSON.parse(raw); } catch { /* Invalid preference means no consent. */ }
    if (!exactKeys(saved,['schema','endpoint',...kinds]) || saved.schema!==1 ||
        typeof saved.endpoint!=='string' || !kinds.every(k=>validChannel(k,saved[k],!!saved.endpoint))) {
      warning='Выбор не прочитан. Сбор выключен';
      return;
    }
    // A local choice never authorizes sending anything, nor does a choice
    // made for a different destination. Do not migrate those events.
    if (saved.endpoint===endpoint) data=saved;
    else { warning='Условия изменились. Сбор выключен'; dirty=true; }
  }
  function persist() {
    if (locked) return false;
    const text=JSON.stringify(data);
    try {
      if (text!==raw && !storage.replaceDiagnostics(raw,text)) throw Error();
      raw=text;
      retryWriteAt=0;
      dirty=false;
      if (warning.startsWith('Не сохранено')) warning='';
      return true;
    } catch {
      // Stop processing on conflict. A failed revoke must never re-enable
      // collection or start a submission from this process.
      try { if ((storage.getItem(key) ?? '')!==raw) { suspend(); return false; } }
      catch { /* Keep a pending revocation when the disk is temporarily offline. */ }
      retryWriteAt=clock()+2000;
      dirty=true;
      warning='Не сохранено. Повторите до выхода';
      return false;
    }
  }
  function prune(now) {
    expiry=Infinity;
    for (const kind of kinds) {
      const channel=data[kind];
      function live(at) {
        const until=at+lifetimes[kind];
        if (until<=now) { dirty=true; return false; }
        expiry=Math.min(expiry,until);
        return true;
      }
      if (channel.current && !live(channel.current.at)) channel.current=null;
      channel.pending=channel.pending.filter(item=>live(item.record.at));
      channel.sent=channel.sent.filter(item=>live(item.at));
      channel.erase=channel.erase.filter(item=>live(item.at));
      if (jobs[kind] && jobs[kind].until<=now) cancel(kind);
    }
  }
  function append(kind,record) {
    const channel=data[kind];
    if (!channel.since || !validRecord(kind,record) || !afterConsent(kind,channel,record)) return;
    if (channel.pending.length>=queueLimit[kind]) {
      // Never discard the only proof for a request that may be in flight.
      const index=channel.pending.findIndex(item=>!item.receipt);
      if (index<0) return;
      channel.pending.splice(index,1);
    }
    channel.pending.push({receipt:null,record});
    expiry=Math.min(expiry,record.at+lifetimes[kind]);
    dirty=true;
  }
  function setCurrent(kind,record) {
    const channel=data[kind];
    if (!channel.since || (record && (!validRecord(kind,record) || !afterConsent(kind,channel,record)))) return;
    channel.current=record;
    if (record) expiry=Math.min(expiry,record.at+lifetimes[kind]);
    dirty=true;
  }
  function consent(kind,enable) {
    if (!kinds.includes(kind) || typeof enable!=='boolean' || locked) return false;
    const channel=data[kind];
    if (!!channel.since===enable) return !dirty || persist();
    cancel(kind,!enable);
    if (enable) channel.since=clock();
    else {
      const erase=channel.erase.concat(channel.sent,channel.pending.filter(item=>item.receipt).map(proof));
      data[kind]={...blank(),erase};
      prune(clock());
    }
    if (!persist()) {
      if (enable) channel.since=0;
      return false;
    }
    warning='';
    return true;
  }
  function retry(kind,now) {
    // A native request may have been started even when the bridge threw.
    // Release that slot before any retry or deletion request.
    try { transport('cancel',kind,''); } catch { /* best effort */ }
    delete jobs[kind];
    backoff[kind]=Math.min(300000,(backoff[kind] || 2500)*2);
    next[kind]=now+backoff[kind];
  }
  function due(kind) {
    const ch=data[kind];
    if (jobs[kind] || ch.erase.length) return next[kind];
    if (!ch.since || !ch.pending.length || ch.sent.length>=receiptLimit) return Infinity;
    // Clock rollback must not destroy the capability to erase a server copy.
    // Only a submission waits for the local clock to catch up.
    return Math.max(next[kind],ch.since,ch.pending[0].record.at);
  }
  function pump(kind,now) {
    const channel=data[kind];
    if (now<due(kind)) return;
    const job=jobs[kind];
    if (job) {
      const result=transport('poll',kind,'');
      if (result==='pending') { next[kind]=now+250; return; }
      if (result!=='success') return retry(kind,now);
      delete jobs[kind];
      if (job.action==='erase') { channel.erase.shift(); prune(now); }
      else channel.sent.push(proof(channel.pending.shift()));
      backoff[kind]=0;
      next[kind]=now+250;
      persist();
      return;
    }
    const action=channel.erase.length?'erase':'submit';
    const item=action==='erase' ? channel.erase[0] : channel.pending[0];
    if (!item.receipt) {
      if (channel.sent.length>=receiptLimit) return;
      const receipt=randomId();
      if (!validReceipt(receipt)) return retry(kind,now);
      item.receipt=receipt;
      if (!persist()) return;
    }
    // Re-check the durable choice immediately before crossing the native bridge.
    if (storage.getItem(key)!==raw) { suspend(); return; }
    const packet={schema:1,action,kind,receipt:item.receipt};
    if (action==='submit') packet.record=item.record;
    if (!validPacket(packet) || transport('start',kind,JSON.stringify(packet))!=='pending')
      return retry(kind,now);
    jobs[kind]={action,until:(item.at ?? item.record.at)+lifetimes[kind]};
    next[kind]=now+250;
  }
  function tick(now,send=true) {
    if (locked) return;
    if (now<lastClock) {
      retryWriteAt=0;
      for (const kind of kinds) if (next[kind]>now) next[kind]=now;
    }
    lastClock=now;
    if (now>=expiry) prune(now);
    if (dirty && (send && now<retryWriteAt || !persist())) return;
    if (online && send) for (const kind of kinds) {
      if (locked || dirty) break;
      try { pump(kind,now); } catch { retry(kind,now); }
    }
  }
  load();
  prune(clock());
  // A killed process cannot run an exception handler. Preserve the previous
  // partial summary, and distinguish an interruption from a known JS fault.
  for (const kind of kinds) {
    if (data[kind].current) {
      append(kind,data[kind].current);
      data[kind].current=null;
    }
  }
  return {
    enabled:kind=>!!data[kind].since, current:kind=>data[kind].current,
    collecting:(kind,now)=>!!data[kind].since && data[kind].since<=now,
    wakeAt() {
      if (locked) return Infinity;
      if (dirty) return Math.min(expiry,retryWriteAt);
      return online?Math.min(expiry,due('statistics'),due('crashes')):expiry;
    },
    append, setCurrent, consent, tick,
    busy:()=>!!(dirty || data.statistics.erase.length || data.crashes.erase.length),
    stop(){ for (const kind of kinds) cancel(kind); },
    status() {
      const now=clock();
      const skew=kinds.some(kind=>data[kind].since>now || data[kind].pending[0]?.record.at>now);
      return {statistics:!!data.statistics.since,crashes:!!data.crashes.since,online,
        warning:warning || (skew?'Проверьте часы устройства':data.statistics.erase.length || data.crashes.erase.length ? 'Удаление на сервере ожидает связи' :
          backoff.statistics || backoff.crashes ? 'Нет связи. Повторим отправку' : ''),
        statisticsCount:data.statistics.pending.length+(data.statistics.current?1:0),crashesCount:data.crashes.pending.length};
    },
  };
}
