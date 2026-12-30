import test from 'node:test';
import assert from 'node:assert/strict';
import { launcher } from '../game/launcher.js';

function setup(scale) {
  const menu=launcher({
    storage:{slots:()=>[],getItem:k=>k==='foxlight.settings.v1'?JSON.stringify({scale}):null},
    sound:{enable(){},play(){}},fullscreen(){},
  });
  menu.keyDown('Enter');
  return menu;
}

function pixels(menu,w=512,h=288) {
  return Buffer.from(menu.frame(500,w,h));
}

for(const scale of [80,90,100]) {
  test('#269 · keyboard focus stays visible on fields and selected choices at '+scale+'%',()=>{
    const menu=setup(scale);
    const plain=pixels(menu);
    for(const id of ['name','seed','random','size:small','size:medium','size:large','difficulty','hero:0']) {
      menu.keyDown('Tab');
      assert.ok(!pixels(menu).equals(plain),id);
    }
    menu.point(-1,-1);
    assert.ok(pixels(menu).equals(plain));
  });

  test('#269 · keyboard focus survives resize without a second hover at '+scale+'%',()=>{
    const menu=setup(scale);
    pixels(menu);
    menu.keyDown('ArrowLeft');
    // After resize the abilities button occupies the old launch position.
    const height=288+Math.round(112*scale/100);
    menu.point(370,245,true); // AppKit recomputes the pointer during layout.
    const resized=pixels(menu,512,height);
    menu.point(-1,-1);
    pixels(menu,512,height);
    menu.keyDown('ArrowLeft');
    assert.ok(pixels(menu,512,height).equals(resized));
  });
}

test('#269 · selecting the name field with Tab and Enter edits the intended field',()=>{
  const menu=setup(100);
  const initial=pixels(menu);
  menu.keyDown('Tab');
  menu.keyDown('Enter');
  menu.keyDown('Text','Север');
  menu.keyDown('Enter');
  menu.point(-1,-1);
  const edited=pixels(menu);
  let changed=0;
  for(let i=0;i<edited.length;i+=4) {
    if(initial.readUInt32LE(i)===edited.readUInt32LE(i))continue;
    const x=(i/4)%512,y=Math.floor(i/2048);
    assert.ok(x>=44 && x<248 && y>=71 && y<93);
    changed++;
  }
  assert.ok(changed>0);
});
