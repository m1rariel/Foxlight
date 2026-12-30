import { launcher } from '../game/launcher.js';
import { createDiagnostics } from '../game/diagnostics.js';
import { sample } from '../game/audio.js';
import { W, H } from '../game/art.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d', {alpha:false});
let audio, music, enabled = false, track = 'music';
const clips = new Map(), effects = new Map();
function play(name) {
  const loop = name === 'music' || name.startsWith('boss_');
  if (loop) {
    if (track === name && music) return;
    music?.stop();
    music = null;
    track = name;
  }
  if (!enabled) return;
  if (!clips.has(name)) {
    const pcm = sample(name);
    const buffer = audio.createBuffer(1, pcm.length, 44100);
    buffer.copyToChannel(pcm.map(Math.tanh), 0);
    clips.set(name, buffer);
  }
  const source = audio.createBufferSource();
  source.buffer = clips.get(name);
  source.loop = loop;
  source.connect(audio.destination);
  if (loop) music = source;
  else {
    effects.get(name)?.stop();
    effects.set(name,source);
    source.onended = () => {
      if (effects.get(name) === source) effects.delete(name);
    };
  }
  source.start();
}
function enable(on) {
  enabled = on;
  if (on) {
    audio ??= new AudioContext();
    audio.resume();
    play(track);
  } else {
    for (const effect of effects.values()) effect.stop();
    effects.clear();
    audio?.suspend();
  }
}

// Keep the previous Windows profile intact. Only import missing records.
try {
  for (const key of ['foxlight.valley.v1','foxlight.world.v2','foxlight.active','foxlight.valley.v1.mute']) {
    const value = localStorage.getItem(key);
    if (!value || window.storage.getItem(key) !== null) continue;
    if (key.endsWith('.v1') || key.endsWith('.v2')) window.storage.importLegacy(key,value);
    else window.storage.setItem(key,value);
  }
} catch (error) { console.warn('Legacy import',error); }
let game, diagnosticsWake;
function schedule(ms) {
  clearTimeout(diagnosticsWake);
  diagnosticsWake = undefined;
  if (!Number.isFinite(ms) || ms <= 0) return;
  diagnosticsWake = setTimeout(() => {
    diagnosticsWake = undefined;
    game?.serviceDiagnostics();
  }, Math.min(ms,3600000));
}
const diagnostics = createDiagnostics({
  ...window.foxDiagnostics.info(), storage:window.storage, platform:'Windows',
  randomId:() => crypto.randomUUID().replaceAll('-',''), transport:window.foxDiagnostics.transport, schedule
});
window.addEventListener('error',event => diagnostics.report('uncaught',event.error));
window.addEventListener('unhandledrejection',event => diagnostics.report('rejection',event.reason));
try {
  game = launcher({
    storage: window.storage, diagnostics,
    sound: {play, enable}, fullscreen: window.toggleFullscreen
  });
} catch (error) {
  diagnostics.report('startup',error);
  throw error;
}
// pagehide follows beforeunload only once the close was actually accepted.
window.addEventListener('pagehide',() => {
  schedule(0);
  game.closeDiagnostics();
});

function frame(now) {
  const scale = Math.min(innerWidth/W, innerHeight/H);
  if (scale > 0) {
    const w = Math.ceil(innerWidth/scale), h = Math.ceil(innerHeight/scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.putImageData(new ImageData(game.frame(now,w,h),w,h),0,0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const coords = e => [e.clientX*canvas.width/innerWidth, e.clientY*canvas.height/innerHeight];
canvas.onmousemove = e => game.movePointer(...coords(e));
canvas.onmouseleave = () => game.movePointer(-1,-1);
canvas.onmousedown = e => {
  e.preventDefault();
  if (e.button === 0 || e.button === 2) game.pointerDown(e.button,...coords(e),e.button === 2,false,
    {shiftKey:e.shiftKey,altKey:e.altKey,ctrlKey:e.ctrlKey});
};
window.onmouseup = e => game.release(e.button,...coords(e));
canvas.oncontextmenu = e => e.preventDefault();
let scroll = 0, lastWheel = 0;
canvas.onwheel = e => {
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
  if (e.timeStamp - lastWheel > 180 || scroll * e.deltaY < 0) scroll = 0;
  lastWheel = e.timeStamp;
  scroll += e.deltaY * unit;
  if (Math.abs(scroll) >= 26) {
    game.wheel(scroll);
    scroll = 0;
  }
};
window.onkeydown = e => {
  if (e.metaKey || e.ctrlKey || (e.altKey && e.code === 'F4')) return;
  e.preventDefault();
  if (e.repeat && !(e.code === 'Backspace' && game.commandEnabled(e.code))) return;
  if (e.code === 'F11') return window.toggleFullscreen();
  game.keyDown(e.code,e.key.length === 1 ? e.key : '',e.shiftKey);
};
window.onkeyup = e => game.release(e.code);
window.onblur = () => game.blur();
window.onbeforeunload = e => {
  if (!game.blur()) { e.preventDefault(); e.returnValue = false; }
};
