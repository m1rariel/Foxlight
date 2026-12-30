import test from 'node:test';
import assert from 'node:assert/strict';
import {Screen} from '../game/art.js';
import {text, width} from '../game/type.js';
import {hud} from '../game/ui.js';
import {characters} from '../game/characters.js';
import {createGame} from '../game/world.js';
import {presets, labels, changeRule} from '../game/difficulty.js';
import {deathPreview, respawnLabel, worldDifficulty, customRules, difficultySummary, ruleValue, ruleLabels, drawDifficultySummary} from '../game/difficulty-ui.js';

const g=createGame();
function render(mode,rules=presets[1],extra={},w=512,h=288) {
  const b=new Screen(w,h),app={mode,rules,selectedCharacter:0,worldSize:'small',seedText:'42',...extra};
  hud(b,g,0,app);return {b,app};
}
function targets(app) {
  for(const [i,a] of app.hits.entries()) {
    assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=app.w&&a.y+a.h<=app.h,a.id+' is in bounds');
    for(const b of app.hits.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+' overlaps '+b.id);
  }
}

test('four presets show mode, losses, death outcome and the rescue rule',()=>{
  for(const rules of presets) {
    const lines=difficultySummary(rules);
    assert.equal(lines[0],labels[rules.mode]);
    assert.ok(lines[1].includes(rules.coins+'%'));
    assert.ok(lines[1].includes(['Нет','25% материалов','Всё'][rules.items]));
    assert.ok(lines[2].includes(rules.permanent?'Навсегда':'Возрождение'));
    assert.equal(lines[3],'Огоньки Лиса и жизни Кота спасают от потерь');
    assert.ok(lines.every(line=>!line.includes(':')&&!line.includes('#156')));
    assert.equal(customRules(rules),false);
  }
  assert.equal(difficultySummary()[0],'Обычный');
});

test('all-item losses explain the fate of carried items, chests and keys for either outcome',()=>{
  for (const {coins} of presets) for (const permanent of [false,true]) {
    const rules={...presets[3],coins,permanent};
    const lines=difficultySummary(rules);
    assert.match(lines[1],/Всё переносимое/);
    assert.equal(lines[2],permanent
      ? 'Смерть · Навсегда · Сундуки пустеют, ключ исчезает'
      : 'Смерть · Возрождение · Сундуки и ключ сохраняются');
    assert.ok(lines.every(line=>width(line)<=303));
    assert.ok(width(lines[1]+' · '+lines[2].slice('Смерть · '.length))<=454);
  }
});

test('chest and key outcomes are visible in both summaries and the difficulty panel',()=>{
  for (const permanent of [false,true]) {
    const rules={...presets[3],permanent};
    const outcome=permanent?'Навсегда':'Возрождение';
    const chests=permanent?'Сундуки пустеют, ключ исчезает':'Сундуки и ключ сохраняются';
    for (const [w,h] of [[512,288],[699,320],[1024,384]]) {
      const x=Math.floor(w/2),y=Math.floor((h-288)/2);
      for (const [mode,difficultyOpen,label,left,top,color,align] of [
        ['create',false,'Монеты 100% · Всё переносимое · '+outcome+' · '+chests,x,y+226,'fff1c8',.5],
        ['worlds',false,'Смерть · '+outcome+' · '+chests,x-78,y+135,'fff1c8',0],
        ['create',true,'Всё переносимое · '+chests,x,y+238,'c99b73',.5],
      ]) {
        const {b}=render(mode,rules,{difficultyOpen},w,h);
        const expected=new Screen(w,h);
        text(expected,label,left,top,color,align);
        const row=top*w,end=(top+8)*w;
        assert.ok(expected.data.subarray(row,end).some(Boolean));
        for (let i=row;i<end;i++) {
          if (expected.data[i]) assert.equal(b.data[i],expected.data[i],mode+' · '+label);
        }
      }
    }
  }
});

test('manual changes retain their base mode and identify every changed rule',()=>{
  for(const key of Object.keys(ruleLabels)) {
    const rules=changeRule(presets[1],key);
    assert.ok(customRules(rules));
    assert.ok(difficultySummary(rules)[0].includes('Обычный · Свои настройки'));
    assert.notEqual(ruleValue(rules,key),ruleValue(presets[1],key));
    for(const other of Object.keys(ruleLabels))if(other!==key)assert.equal(rules[other],presets[1][other]);
  }
});

test('hero and world selection retain all previous button coordinates',()=>{
  for(const [w,h] of [[512,288],[699,320],[1024,384]]) {
    const dx=Math.floor(w/2)-256,dy=Math.floor((h-288)/2);
    for(const mode of ['create','worlds']) {
      const {app}=render(mode,presets[1],{hasWorld:true,hasValley:true},w,h);
      const expected=mode==='create'?{
        worlds:[398,18,85,19],
        'character-fox':[29,42,86,71], 'character-cat':[121,42,86,71],
        'character-wolf':[213,42,86,71], 'character-raccoon':[305,42,86,71], 'character-rabbit':[397,42,86,71],
        'create-confirm':[180,251,152,20],
      }:{
        'size-small':[31,41,146,22], 'size-medium':[183,41,146,22], 'size-large':[335,41,146,22],
        'seed-random':[382,82,99,27], 'world-create':[178,173,303,28],
        'world-resume':[31,214,222,24], 'valley-resume':[259,214,222,24], 'world-cancel':[188,247,136,21],
      };
      for(const [id,[x,y,ew,eh]]of Object.entries(expected)) {
        const hit=app.hits.find(hit=>hit.id===id);assert.ok(hit,id);
        assert.deepEqual([hit.x,hit.y,hit.w,hit.h],[x+dx,y+dy,ew,eh]);
      }
      assert.ok(app.hits.some(hit=>hit.id==='difficulty'));
      targets({...app,w,h});
    }
  }
});

test('difficulty panel replaces selection and exposes only preset, rule and close controls',()=>{
  const ids=['difficulty-close',...presets.map((_,i)=>'preset-'+i),...Object.keys(ruleLabels).map(key=>'rule-'+key)].sort();
  for(const mode of ['create','worlds'])for(const [w,h] of [[512,288],[699,320],[1024,384]]) {
    const {app}=render(mode,presets[3],{difficultyOpen:true},w,h);
    assert.deepEqual(app.hits.map(hit=>hit.id).sort(),ids);
    targets({...app,w,h});
  }
});

test('summaries fit before confirmation and render changed rules visibly',()=>{
  for(const rules of presets) {
    const lines=difficultySummary({...rules,hp:rules.hp===75?100:75});
    assert.ok(lines.every(line=>width(line)<=303));
    for(const replacing of [false,true]) {
      const header=lines[0]+' · '+(replacing?'Прежнее сохранение будет удалено':'Героя после старта не сменить');
      assert.ok(width(header)<=454);
      const b=new Screen(512,288);drawDifficultySummary(b,{rules,replacing},256,216,true);
      assert.ok(b.data.some(pixel=>pixel!==0));
    }
  }
  const original=render('create').b.data;
  for(const rules of [presets[0],presets[2],presets[3],changeRule(presets[1],'coins')])assert.notDeepEqual(render('create',rules).b.data,original);
  assert.notDeepEqual(render('create',presets[1],{replacing:true}).b.data,original);
});


test('hero descriptions end before the summary and summary ends before confirmation',()=>{
  for(const character of characters)for(const [i,[,description]]of character.abilities.entries()) {
    let line='',lines=1;
    for(const word of description.split(' ')) {
      const next=line?line+' '+word:word;
      if(width(next)>436){lines++;line=word;}else line=next;
    }
    const bottom=137+i*23+9+(lines-1)*9+8;
    const border=i===2?212:137+(i+1)*23-4;
    assert.ok(bottom<border,character.id+' description touches divider or border');
    assert.ok(bottom<=216,character.id+' description reaches '+bottom);
  }
  assert.ok(236+8<251,'Summary including text shadow ends before confirm');
});

test('#304 · loss text fits the creation panel and the longest library row',()=>{
  for(const base of presets)for(const {coins} of presets)for(const items of [0,1,2])for(const permanent of [false,true]){
    const rules={...base,coins,items,permanent};
    const [losses,exceptions]=deathPreview(rules);
    assert.ok(losses.includes(coins+'%') && losses.includes(['Вещи остаются','25% материалов','Всё переносимое'][items]));
    assert.ok(losses.endsWith(permanent?'Без возрождения':'Возрождение'));
    assert.equal(exceptions.includes('Сундуки'),items===2);
    if(items===2)assert.ok(exceptions.includes(permanent?'ключ исчезает':'ключ сохраняются'));
    assert.ok(width(losses)<=424&&width(exceptions)<=424);
    const line='Кролик · Большой · 999999 · '+worldDifficulty(rules)+' · '+respawnLabel(rules);
    assert.ok(width(line)<=389);
  }
});
