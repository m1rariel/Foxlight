import { diagnosticsStore } from './diagnostics-store.js';
import { codes, errorTypes, regions, stages, validVersion } from './diagnostics-schema.js';

// Stack lines contain arbitrary messages, file paths and URL parameters.
// Extract only exact names of known engine calls, never a line or a message.
function failure(error, entry) {
  const trace=stages.includes(entry)?[entry]:[];
  let type='Unknown';
  try {
    if (errorTypes.includes(error?.name)) type=error.name;
    if (typeof error?.stack==='string') for (const line of error.stack.slice(0,4096).split('\n')) {
      const name=/^\s*(?:at (?:Object\.)?)?([a-zA-Z]+)(?:@| \()/.exec(line)?.[1];
      if (stages.includes(name) && !trace.includes(name)) trace.push(name);
      if (trace.length===6) break;
    }
  } catch { /* An exception can itself have a throwing getter. */ }
  return {type,trace};
}

const hour=3600000;
function increment(counter, biome) {
  if (regions.includes(biome)) counter[biome]=Math.min((counter[biome] || 0)+1,100000);
}

export function createDiagnostics({storage,platform,version,osVersion,endpoint='',randomId,transport,schedule,clock=Date.now}) {
  // The address is baked into the signed application, never supplied by a
  // world, co-op peer, preference, or downloaded content.
  if (typeof endpoint!=='string' || !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[\w.~/-]*)?$/i.test(endpoint)) endpoint='';
  const store=diagnosticsStore({storage,endpoint,randomId,transport,clock});
  const common={platform,version:validVersion(version)?version:'0'};
  const system=validVersion(osVersion)?osVersion:'0';
  let mode='menu', closed=false, lastCheckpoint=0, lastTick=0, previousTime=null;
  let world, stats, elapsed=0, previousRegion, arena, markerTime=0, lastFailure=-Infinity;
  const seen=new WeakSet();
  let wakeAt=Infinity;
  // Static AppKit menus stop the frame clock. Network replies, cleanup and
  // a failed preference write still need a wake, without rendering at 60 fps.
  function flush(now) {
    store.tick(now);
    if (!schedule || closed) return;
    const heartbeat=store.current('crashes') ? markerTime+60000 : Infinity;
    const desired=Math.min(store.wakeAt(),heartbeat);
    if (desired===wakeAt) return;
    wakeAt=desired;
    try { schedule(desired===Infinity?0:Math.max(50,Math.min(3600000,desired-now))); }
    catch { wakeAt=Infinity; }
  }
  function service(game) {
    if (closed) return false;
    wakeAt=Infinity;
    const now=clock();
    const visible=game.status().mode==='privacy';
    const before=visible && JSON.stringify(store.status());
    if (store.current('crashes')) mark(now);
    flush(now);
    return visible && before!==JSON.stringify(store.status());
  }

  function mark(now) {
    if (!store.collecting('crashes',now)) return;
    const marker=store.current('crashes');
    if (!marker || mode!==marker.mode || now-markerTime>=60000) {
      store.setCurrent('crashes',{...common,osVersion:system,mode,at:now,
        code:'interrupted',type:'Unknown',trace:[]});
      markerTime=now;
    }
  }
  function report(code,error,entry=code) {
    if (closed || !store.enabled('crashes') || !codes.includes(code)) return;
    const now=clock();
    if (!store.collecting('crashes',now) || now>=lastFailure && now-lastFailure<10000) return;
    if (error && typeof error==='object') {
      if (seen.has(error)) return;
      seen.add(error);
    }
    lastFailure=now;
    store.append('crashes',{...common,osVersion:system,mode,at:now,code,...failure(error,entry)});
    // If the engine terminates here, the concrete report replaces the
    // interruption marker. A later successful frame arms it again.
    store.setCurrent('crashes',null);
    flush(now);
  }
  function resetStats() {
    stats=world=previousRegion=arena=undefined;
    previousTime=null;
    elapsed=0;
  }
  function checkpoint(now,finish=false) {
    if (!stats || !store.enabled('statistics')) return;
    stats.seconds=Math.min(86400,Math.floor(elapsed/1000));
    if (finish) {
      store.append('statistics',stats);
      store.setCurrent('statistics',null);
      resetStats();
    } else store.setCurrent('statistics',stats);
    lastCheckpoint=now;
  }
  function observe(state,active,time,now) {
    const playing=state.mode==='play' && (active || state.network==='guest');
    if (stats && (state.mode==='title' || (playing && (mode!==stats.mode || world!==active)) ||
      now-stats.at>=86400000)) checkpoint(now,true);
    if (!playing) {
      if (previousTime!==null) checkpoint(now);
      previousTime=null;
      return;
    }
    if (!stats) {
      stats={...common,mode,at:Math.max(1,Math.floor(now/hour)*hour),seconds:0,visits:{},victories:{}};
      world=active;
    }
    if (previousTime!==null) {
      const delta=time-previousTime;
      if (delta>0 && delta<=2000) elapsed+=delta;
    }
    previousTime=time;
    // Guests see a remote scene. Never inspect peer data, inventories or saves.
    if (active && mode!=='guest') {
      const scene=active.expedition;
      if (arena && arena.actor.hp===0) increment(stats.victories,arena.biome);
      arena=scene?.boss ? {actor:scene.boss,biome:scene.portal?.biome} : null;
      if (!scene && active.h?.hp>0) {
        const region=active.map?.biomeAt?.(active.h.x,active.h.y-1) ?? 'valley';
        if (previousRegion!==region) {
          increment(stats.visits,region);
          previousRegion=region;
        }
      }
    }
    if (store.current('statistics')!==stats || now-lastCheckpoint>=60000) checkpoint(now);
  }
  function afterFrame(game,getWorld,time) {
    if (closed || (!store.enabled('statistics') && !store.enabled('crashes') && !store.busy())) return;
    const now=clock();
    if (store.enabled('statistics') || store.enabled('crashes')) {
      const state=game.status(), active=getWorld();
      mode=state.network==='guest' ? 'guest' : state.network==='host' ? 'host' : active ? 'solo' : 'menu';
      mark(now);
      if (store.collecting('statistics',now)) observe(state,active,time,now);
      else previousTime=null;
    }
    if (now-lastTick>=250 || now<lastTick || store.busy() && now-lastTick>=50) {
      flush(now);
      lastTick=now;
    }
  }
  function close() {
    if (closed) return;
    closed=true;
    if (schedule && wakeAt!==Infinity) {
      try { schedule(0); } catch { /* The window is already closing. */ }
    }
    const now=clock();
    checkpoint(now,true);
    store.setCurrent('crashes',null);
    store.tick(now,false);
    store.stop();
    resetStats();
  }
  function setConsent(kind,enable) {
    if (closed) return false;
    const saved=store.consent(kind,enable);
    if (!store.enabled('statistics')) resetStats();
    const now=clock();
    if (saved && kind==='crashes' && enable) mark(now);
    flush(now);
    return saved;
  }
  function wrap(game,getWorld) {
    const result={...game,closeDiagnostics:close,reportFailure:report,serviceDiagnostics:()=>service(game)};
    for (const [name,fn] of Object.entries(game)) {
      if (typeof fn!=='function') continue;
      result[name]=function(...args) {
        let value;
        try { value=fn.apply(game,args); }
        catch (error) {
          report('engine',error,name);
          throw error;
        }
        // Diagnostics are optional. They cannot change simulation results or
        // turn a successful world save into a failed one.
        try {
          if (name==='frame') afterFrame(game,getWorld,args[0]);
          if (!closed && (name==='blur' || name==='save')) {
            const now=clock();
            checkpoint(now);
            previousTime=null;
            flush(now);
          }
        } catch { /* A platform or storage failure must not break play. */ }
        return value;
      };
    }
    return result;
  }
  mark(clock());
  flush(clock());
  return { status:store.status, setConsent, report, close, wrap };
}
