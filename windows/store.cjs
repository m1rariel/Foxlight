const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {isUtf8} = require('node:buffer');
const diagnostics = 'foxlight.diagnostics.v1', limit = 512 * 1024;
const slot = /^foxlight\.slot\.[a-f0-9]{32}$/;
const legacy = ['foxlight.world.v2','foxlight.valley.v1'];
const keys = new Set([...legacy,diagnostics,'foxlight.active','foxlight.valley.v1.mute',
  'foxlight.coop.v1','foxlight.combat.v1','foxlight.settings.v1','foxlight.last.v1']);

// All writes are synchronous in the single-instance main process.
module.exports = function store(dir) {
  function file(key) {
    if (typeof key !== 'string' || !(keys.has(key) || slot.test(key))) throw Error('Invalid save key');
    return path.join(dir,key);
  }
  function read(key) {
    const name = file(key);
    const stat = fs.lstatSync(name,{throwIfNoEntry:false});
    if (!stat) return null;
    if (!stat.isFile()) throw Error('Invalid save file');
    if (key === diagnostics) {
      if (!stat.size || stat.size > limit) throw Error('Invalid diagnostics size');
      const fd = fs.openSync(name,'r');
      try {
        const data = Buffer.alloc(stat.size + 1);
        if (fs.readSync(fd,data) !== stat.size || !isUtf8(data)) throw Error('Invalid diagnostics');
        return data.subarray(0,stat.size);
      } finally { fs.closeSync(fd); }
    }
    return fs.readFileSync(name);
  }
  function write(key,text,exclusive=false) {
    const name = file(key);
    if (typeof text !== 'string' || !text) throw Error('Invalid save');
    const tmp = path.join(dir,randomUUID()+'.tmp');
    try {
      fs.writeFileSync(tmp,text,{flag:'wx',flush:true});
      if (exclusive) fs.linkSync(tmp,name);
      else fs.renameSync(tmp,name);
    } finally { fs.rmSync(tmp,{force:true}); }
  }
  function probe() {
    fs.mkdirSync(dir,{recursive:true});
    fs.accessSync(dir,fs.constants.W_OK);
  }
  return {
    probe,
    slots() {
      probe();
      return fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile() && slot.test(e.name))
        .map(e=>e.name).sort();
    },
    getItem:key=>read(key)?.toString('utf8') ?? null,
    setItem(key,text) {
      if (key === diagnostics || slot.test(key) || legacy.includes(key)) throw Error('Expected revision');
      probe();
      write(key,text);
    },
    createSlot(key,text) {
      if (!slot.test(key)) return false;
      try { probe(); write(key,text,true); return true; } catch { return false; }
    },
    importLegacy(key,text) {
      if (legacy.includes(key) && !read(key)) { probe(); write(key,text,true); }
    },
    replaceDiagnostics(expected,next) {
      if (typeof expected !== 'string' || typeof next !== 'string' || !next ||
          Buffer.byteLength(expected) > limit || Buffer.byteLength(next) > limit) return false;
      try {
        probe();
        const current = read(diagnostics);
        if (current ? !current.equals(Buffer.from(expected)) : expected !== '') return false;
        write(diagnostics,next,!current);
        return true;
      } catch { return false; }
    },
    replaceWorld(key,expected,next) {
      if (!(slot.test(key) || legacy.includes(key)) || !expected) return 'unavailable';
      try {
        const current = read(key);
        if (!current) return 'unavailable';
        if (!current.equals(Buffer.from(expected))) return 'changed';
        write(key,next);
        return 'saved';
      } catch { return 'unavailable'; }
    }
  };
};
