import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,rmSync} from 'node:fs';
import store from '../windows/store.cjs';

test('#615 · slots survive restart, reject collisions and stale revisions', t=>{
  const dir=mkdtempSync(join(tmpdir(),'fox-store-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const s=store(dir), key='foxlight.slot.'+'a'.repeat(32);
  assert.deepEqual(s.slots(),[]);
  assert.equal(s.createSlot(key,'Мир'),true);
  assert.equal(s.createSlot(key,'other'),false);
  assert.equal(s.replaceWorld(key,'old','x'),'changed');
  assert.equal(s.getItem(key),'Мир');
  assert.equal(s.replaceWorld(key,'Мир','new'),'saved');
  assert.deepEqual(store(dir).slots(),[key]);
  assert.equal(store(dir).getItem(key),'new');
  for(const bad of ['../file',key.slice(1),key+'x',key.slice(0,-1)]) {
    assert.equal(s.createSlot(bad,'bad'),false);
    assert.equal(s.replaceWorld(bad,'new','x'),'unavailable');
    assert.throws(()=>s.getItem(bad));
  }
  const old='foxlight.world.v2';
  s.importLegacy(old,'first');
  s.importLegacy(old,'second');
  assert.equal(s.getItem(old),'first');
  assert.equal(s.replaceWorld(old,'first','current'),'saved');
  assert.throws(()=>s.setItem(old,'oops'));
});
