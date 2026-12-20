import { createHash } from 'node:crypto';
import { release } from 'node:os';
import { readFileSync, writeFileSync, readdirSync, renameSync, mkdirSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join,resolve } from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'.scratch/foxlight/issues');
const read=f=>readFileSync(f,'utf8');
export const stages=['macOS','Процедурный мир','Герои и профессии','Предметы и ремесло','Строительство','Среда и механизмы','Боевая система','Существа и порталы','Боссы и сложность','Сюжет и выпуск'];
const labels=['needs-triage','needs-info','ready-for-agent','ready-for-human','wontfix'];
const statuses=['todo','active','review','rework','done'];
const field=(s,k)=>s.match(new RegExp('^\\*\\*'+k+':\\*\\* (.*)$','m'))?.[1].trim()||'';
function must(v,why){if(!v) throw Error(why)}
function parse(file,text){
  const [main,...tail]=text.split('\n## Comments\n');
  const match=main.match(/^# (\d+): (.+)$/m);
  must(match && file.startsWith(match[1]+'-'),file+' · заголовок и номер расходятся');
  const id=match[1], by=field(main,'Blocked by');
  const deps=by==='None (can start immediately)'?[]:by.split(', ');
  const stage=Number(field(main,'Stage')),label=field(main,'Status'),flow=field(main,'Progress');
  const checks=Array.from(main.matchAll(/^- \[([ x])\] (.+)$/gm),m=>({ok:m[1]==='x',text:m[2]}));
  const history=tail.join('\n').trim().split('\n').filter(Boolean);
  const t={id,title:match[2],body:field(main,'What to build'),stage,label,flow,deps,checks,question:field(main,'Question'),answer:field(main,'Decision'),refs:field(main,'Spec'),plan:field(main,'Plan'),choice:field(main,'Choice'),owner:field(main,'Owner'),proof:field(main,'Verification'),reviewer:field(main,'Reviewer'),history,file};
  t.manual=field(main,'Manual');
  t.request=field(main,'Manual request');
  t.manualProof=field(main,'Manual verification');
  t.buildBy=field(main,'Build by');
  must(['','prototype','review'].includes(t.manual),id+' · неизвестный тип проверки');
  t.revision=createHash('sha256').update(text).digest('hex');
  must(t.body && t.refs && checks.length>=2 && labels.includes(label) && statuses.includes(flow) && stages[stage-1],id+' · проверьте поля и критерии');
  must(deps.length===new Set(deps).size,id+' · повтор зависимости');
  must(!t.question || t.answer || label==='needs-info',id+' · нет решения');
  must(flow!=='done'||(t.owner && t.proof && t.reviewer && t.owner!==t.reviewer && checks.every(x=>x.ok)),id+' · не хватает приёмки');
  return t;
}
export function collect(folder=dir){
  const tickets=readdirSync(folder).filter(x=>x.endsWith('.md')).map(file=>parse(file,read(join(folder,file)))).sort((a,b)=>a.id-b.id);
  must(tickets.length,'Нет задач');
  const ids=new Map();
  for(const [i,t] of tickets.entries()){
    must(Number(t.id)===i+1, t.id+' · пропуск либо повтор номера');
    for(const d of t.deps) must(ids.has(d),t.id+' · отсутствующая или более поздняя зависимость '+d);
    const allSketches=t.deps.filter(id=>ids.get(id).choice==='sketch');
    const declineAllowed=t.choice==='release' && allSketches.some(id=>ids.get(id).flow==='done');
    t.wait=t.deps.filter(id=>{
      const dep=ids.get(id);
      return dep.flow!=='done' && !(declineAllowed && dep.choice==='sketch' && dep.label==='wontfix');
    });
    must(t.flow==='todo'||!t.wait.length,t.id+' · работа начата до закрытия зависимостей');
    t.state=t.flow!=='todo'?t.flow:t.label==='needs-info'?'info':t.label==='wontfix'?'skip':t.wait.length?'blocked':t.label==='ready-for-agent'?'ready':t.label==='ready-for-human'?'human':'triage';
    t.canConfirm=!!t.manual && !t.wait.length && (
      (t.state==='done' && !!t.request && !t.manualProof && t.owner!=='Пользователь' && t.reviewer!=='Пользователь') ||
      (t.state==='review' && !!t.owner && t.owner!=='Пользователь') ||
      (t.state==='ready' && t.manual==='prototype' && !!t.buildBy && t.buildBy!=='Пользователь')
    );
    ids.set(t.id,t);
  }
  return tickets;
}
function write(file,data){
  const tmp=file+'.'+process.pid+'.tmp';
  writeFileSync(tmp,data,{flag:'wx'});
  renameSync(tmp,file);
}
function page(all){
  const src=read(join(root,'tracker/template.html'))
    .replaceAll('SCENE64',()=>readFileSync(join(root,'tracker/scene.png')).toString('base64'))
    .replaceAll('ICON64',()=>readFileSync(join(root,'tracker/icon.png')).toString('base64'));
  const payload=JSON.stringify({stages,tickets:all,updated:new Date().toISOString()}).replaceAll('<','\\u003c');
  return src.replace('/*DATA*/null',()=>payload);
}
function publish(all){
  const html=page(all);
  const out=join(root,'outputs');
  mkdirSync(out,{recursive:true});
  write(join(out,'Foxlight-Tracker.html'),html);
  const n=s=>all.filter(t=>t.state===s).length;
  console.log('Принято '+n('done')+'/'+all.length+' · В работе '+n('active')+' · На проверке '+n('review')+' · На доработке '+n('rework')+' · К старту '+n('ready')+' · Вопросы '+n('info')+' · Зависимости '+n('blocked'));
  for(const t of all.filter(t=>t.state==='ready')) console.log('#'+t.id+' '+t.title);
}
function edit(all,cmd,number,actor,note){
  const t=all.find(x=>Number(x.id)===Number(number));
  must(t,'Нет задачи с таким номером');
  if(cmd==='confirm'){
    must(t.canConfirm,'Сейчас ручная приёмка недоступна. Обновите список задач.');
    must(actor===t.revision,'Карточка изменилась. Обновите список и проверьте условия заново.');
    actor='Пользователь';
    const system=process.platform==='darwin'?'Mac · Darwin '+release():process.platform;
    const result=t.request?'Подтверждён сценарий ручной проверки.':'Подтверждены все критерии ('+t.checks.length+').';
    note='Ручная проверка · '+system+' · '+process.arch+' · '+result;
  }
  must(actor?.trim() && note?.trim() && !/[\r\n]/.test(actor+note),'Укажите имя и однострочное подтверждение');
  const file=join(dir,t.file), original=read(file);
  let [text,...comments]=original.split('\n## Comments\n');
  function set(k,v){
    const row='**'+k+':** '+v;
    const rx=new RegExp('^\\*\\*'+k+':\\*\\* .*$','m');
    text=rx.test(text)?text.replace(rx,()=>row):text.replace('\n## Критерии',()=>row+'\n\n## Критерии');
  }
  const transitions={start:['ready','active'],submit:['active','review'],return:[t.state==='done'?'done':'review','rework'],resume:['rework','active'],accept:['review','done'],answer:['info','todo'],approve:['info','todo'],decline:['info','todo']};
  const move=cmd==='confirm'?[t.state,'done']:cmd==='request-check'?['done','done']:transitions[cmd];
  must(move && t.state===move[0],t.id+' · недопустимый переход из '+t.state);
  if(cmd==='request-check'){
    must(!t.manual && !t.request && !t.manualProof && t.owner!=='Пользователь' && t.reviewer!=='Пользователь',
      'Ручная проверка уже назначена, выполнена или недоступна');
    set('Manual','review');
    set('Manual request',note);
  }
  if(cmd==='return' && t.state==='done'){
    must(!all.some(x=>x.deps.includes(t.id) && x.flow!=='todo'),'Уже начата зависимая задача');
    if(t.request) text=text.replace(/^\*\*Manual:\*\* review\n/m,'');
    text=text.replace(/^\*\*(Reviewer|Verification|Manual request|Manual verification):\*\* .*\n/gm,'').replace(/^- \[x\] /gm,'- [ ] ');
  }
  if(cmd==='start') set('Owner',actor);
  if(cmd==='submit'||cmd==='resume') must(actor===t.owner,'Действие доступно исполнителю');
  if(cmd==='accept'||cmd==='return') must(actor!==t.owner,'Проверяет другой участник');
  if(cmd==='approve'||cmd==='decline'){
    must(t.choice==='sketch','Эта команда только для эскиза');
    set('Decision',note);set('Status',cmd==='approve'?'ready-for-agent':'wontfix');
  }
  if(cmd==='answer'){
    must(t.choice!=='sketch','Используйте approve или decline для эскиза');
    if(t.choice==='route'||t.choice==='abilities'){
      const chosen=[...note.matchAll(/#(\d+)/g)].map(m=>all.find(x=>+x.id===+m[1]));
      const allowed=t.choice==='route'?/^(78|79|80|81)[a-z]/:/^(24|25|26|27|28|29|30|68|69|70|71|72|73|74)/;
      must(chosen.length && chosen.every(x=>x && +x.id<+t.id && allowed.test(x.plan) && x.label!=='wontfix'),'Укажите номера выбранных встреч или умений через # в тексте решения');
      const deps=new Set([...t.deps,...chosen.map(x=>x.id)]);
      const prune=id=>{for(const dep of all.find(x=>x.id===id).deps){deps.delete(dep);prune(dep)}};
      for(const id of [...deps])prune(id);
      set('Blocked by',[...deps].sort((a,b)=>a-b).join(', '));
    }
    set('Decision',note);set('Status','ready-for-agent')
  }
  if(cmd==='confirm' && t.state==='ready') set('Owner',t.buildBy);
  if(cmd==='confirm' && t.state==='done') set('Manual verification',note);
  else if(cmd==='accept'||cmd==='confirm'){
    set('Reviewer',actor);set('Verification',note);
    text=text.replace(/^- \[ \] /gm,'- [x] ');
  }
  set('Progress',move[1]);
  const events={'request-check':'Передано на ручную проверку',confirm:'Подтверждено вручную',start:'Взято в работу',submit:'Передано на проверку',return:'Возвращено',resume:'Возобновлено',accept:'Принято',answer:'Решение',approve:'Эскиз утверждён',decline:'Эскиз отклонён'};
  const log=[...comments.map(c=>c.trim()).filter(Boolean),'- '+new Date().toISOString()+' · '+events[cmd]+' · '+actor+' · '+note].join('\n');
  const next=text.trimEnd()+'\n\n## Comments\n\n'+log+'\n';
  parse(t.file,next);
  write(file,next);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [cmd='refresh',number,who,...more]=process.argv.slice(2);
  const lock=join(dir,'.board-lock');
  let fd;
  try {
    fd=openSync(lock,'wx');
    const all=collect();
    if(cmd==='page') process.stdout.write(page(all));
    else if(cmd==='check') console.log('OK · '+all.length+' задач, '+all.reduce((a,t)=>a+t.deps.length,0)+' связей');
    else {
      if(cmd!=='refresh') edit(all,cmd,number,who?.trim(),more.join(' ').trim());
      publish(collect());
    }
  } catch(e){console.error(e.message);process.exitCode=1}
  finally{ if(fd!==undefined){closeSync(fd);unlinkSync(lock)} }
}
