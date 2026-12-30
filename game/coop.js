import {Screen,W,H} from './art.js';
import {text} from './type.js';
import {guestProfile,guestSession,remoteInput,validKey} from './coop-player.js';
import {hostView,clientView} from './coop-state.js';
import {characters} from './characters.js';
import {drawPortrait} from './hero.js';

const protocol='FOX2 ';
const validId=value=>typeof value==='string' && /^[a-f0-9]{32}$/.test(value);
const identityKey='foxlight.coop.v1';
const joinErrors={
  busy:'Этот персонаж уже в игре',
  profile:'Хост не смог загрузить персонажа',
  storage:'У хоста недоступно сохранение мира',
  full:'Нет места для нового персонажа',
};

// Keep a separate random return key for each world. No inventory or stats
// are accepted from the network, even on the first visit.
function returnKey(storage,world,net) {
  const raw=storage.getItem(identityKey);
  const known=raw==null?{}:JSON.parse(raw);
  if(!known || typeof known!=='object' || Array.isArray(known) ||
     Object.entries(known).some(([k,v])=>!validId(k)||!validId(v)))throw Error('Invalid identity file');
  if(!Object.hasOwn(known,world)){
    const id=net('identity',0,'');
    if(!validId(id))throw Error('Invalid identity');
    known[world]=id;
    storage.setItem(identityKey,JSON.stringify(known));
  }
  if(!validId(known[world]))throw Error('Invalid return key');
  return known[world];
}
const clips=new Set('rattle parry snap spore howl jump swing hit hurt chop mine step land plant win loot eat'.split(' '));
const validIP=s=>s.split('.').length===4 && s.split('.').every(n=>/^(0|[1-9][0-9]{0,2})$/.test(n) && +n<=255);

export function cooperative(base,current,net,sound,storage) {
  let choice=0,decode;
  let mode='',ip='',code='',field=0,error='',host,remote,started=0,now=0;
  let muted=false,x=0,y=0,show=true,notice='',until=0,screen,pointer;
  const peers=new Map();
  const portrait=new Screen(36,61);
  const send=(id,line)=>net('send',id,line)==='1';
  function message(line) { notice=line; until=now+4000; }
  function stop(reason='') {
    net('stop',0,'');
    if(host) {
      if(current()?.world===host) {
        base.save();
        if(!base.status().persistence)reason='Мир не записан · проверьте сохранение';
      }
      delete host.captureProfiles;
      delete host.saveGuestDefeat;
      delete host.party;
      delete host.guests;
      delete host.encounterTurn;
    }
    if(mode==='guest')sound.enable(false);
    peers.clear();
    mode='';host=remote=pointer=decode=null;code='';error='';
    message(reason);
  }
  function disconnect(id) {
    const peer=peers.get(id);
    if(peer?.player) {
      // Capture the guest before dropping their live state, including on EOF.
      base.save();
      host.party=host.party.filter(h=>h!==peer.player.world.h);
      host.guests.delete(peer.player.world);
    }
    peers.delete(id);
    net('drop',id,'');
  }
  function hostEvent(type,id,line) {
    if(type==='listen'){ip=line;return;}
    if(!id)return stop('Порт 38476 недоступен');
    if(type==='open') {
      peers.set(id,{since:now,inputs:0,pending:0,last:-Infinity,sounds:[]});
      return;
    }
    const p=peers.get(id);
    if(!p)return;
    if(type==='close'||type==='error') {
      disconnect(id);return;
    }
    // Let the native transport flush the error before closing the connection.
    function reject(reason) {
      p.rejected=true;
      if(!send(id,'E'+reason))disconnect(id);
    }
    if(p.rejected)return;
    if(!p.player) {
      if(!p.verified) {
        if(line!==protocol+code)return disconnect(id);
        p.verified=true;
        if(!send(id,'W'+host.coopId))disconnect(id);
        return;
      }
      const match=/^P([0-9a-f]{32}):([a-z]+)$/.exec(line);
      if(!match || !characters.some(c=>c.id===match[2]) || host.party.length>=4)return disconnect(id);
      const [,identity,species]=match;
      if([...peers.values()].some(other=>other.identity===identity))return reject('busy');
      if(!base.status().persistence)return reject('storage');
      const saved=host.coopProfiles[identity];
      if(saved===null)return reject('profile');
      if(!saved && Object.keys(host.coopProfiles).length>=256)return reject('full');
      p.view=hostView();
      try {
        p.player=guestSession(host,p.sounds,saved?.species??species,saved,p.view.draw,identity);
      } catch {return reject('profile');}
      p.identity=identity;
      host.party.push(p.player.world.h);
      host.guests.add(p.player.world);
      base.save();
      if(!base.status().persistence) {
        host.guests.delete(p.player.world);
        host.party.pop();
        p.player=null;
        reject('storage');
      }
      return;
    }
    if(line==='ack' && p.pending>0){p.pending--;return;}
    if(++p.inputs>100)return disconnect(id);
    let packet;
    try {packet=JSON.parse(line);} catch {return disconnect(id);}
    if(!remoteInput(p.player,packet))disconnect(id);
  }
  function stream() {
    for(const [id,p] of peers) {
      if(!p.player) {
        if(now-p.since>6000)disconnect(id);
        continue;
      }
      if(now-p.last<32)continue;
      p.last=now;
      p.player.frame(now,W,H);
      if(p.pending>=2)continue;
      if(!send(id,p.view.packet(p.sounds.join(',')))){disconnect(id);continue;}
      p.sounds.length=0;
      p.pending++;
    }
  }
  function clientEvent(type,id,line) {
    if(type==='open') {send(id,protocol+code);return;}
    if(type!=='data')return stop(mode==='guest'?'Хост отключился':'Проверьте адрес и код комнаты');
    if(mode==='joining' && line[0]==='E' && Object.hasOwn(joinErrors,line.slice(1)))
      return stop(joinErrors[line.slice(1)]);
    if(mode==='joining' && !decode && line.startsWith('W') && validId(line.slice(1))) {
      let identity;
      try {identity=returnKey(storage,line.slice(1),net);}
      catch {return stop('Не удалось сохранить ключ персонажа');}
      decode=clientView();
      if(!send(id,'P'+identity+':'+characters[choice].id))stop('Связь потеряна');
      return;
    }
    const split=line.indexOf(':');
    if(!decode || split<1||split>128)return stop('Ошибка формата кадра');
    try {remote=decode(line[0],line.slice(split+1));}
    catch {return stop('Ошибка данных от хоста');}
    if(mode!=='guest') {
      mode='guest';
      muted=base.status().mute;
      sound.enable(!muted);
    }
    for(const name of line.slice(1,split).split(','))if(!muted && clips.has(name))sound.play(name);
    send(id,'ack');
  }
  function poll() {
    if(!mode || mode==='form')return;
    if(host && (current()?.world!==host || host.fallen || host.expedition))return stop();
    for(const p of peers.values())p.inputs=0;
    for(const event of JSON.parse(net('poll',0,''))) {
      if(!mode)break;
      if(host)hostEvent(...event);
      else clientEvent(...event);
    }
    if(mode==='joining' && now-started>10000)stop('Хост не отвечает');
  }
  function keyDown(k,chars='',shift=false) {
    if(k==='F8' && mode)return stop('Сеанс завершён');
    if(mode==='guest') {
      if(k==='KeyM'){muted=!muted;sound.enable(!muted);return;}
      if(validKey(k))input('keyDown',k,chars.slice(0,4));
      return;
    }
    if(mode==='joining') {if(k==='Escape')stop();return;}
    if(mode==='form') {
      if(k==='Escape')return stop();
      if(k==='ArrowLeft'||k==='ArrowRight')choice=(choice+characters.length+(k==='ArrowRight'?1:-1))%characters.length;
      if(k==='Tab' || k==='ArrowUp' || k==='ArrowDown')field=1-field;
      if(k==='Enter') {
        if(!validIP(ip)) {field=0;error='Проверьте IPv4';return;}
        if(!field){field=1;return;}
        if(code.length!==6){error='Нужно 6 цифр';return;}
        decode=null;
        mode='joining';started=now;
        if(net('join',0,ip)!=='1')stop('Не удалось подключиться');
        return;
      }
      if(k==='Backspace') {
        if(field)code=code.slice(0,-1);
        else ip=ip.slice(0,-1);
      }
      const c=/^Digit\d$/.test(k)?k.at(-1):chars;
      if(field && /^\d$/.test(c) && code.length<6)code+=c;
      if(!field && /^[\d.,]$/.test(c) && ip.length<15)ip+=c===','?'.':c;
      if(k!=='Enter')error='';
      return;
    }
    if(k==='F6') {
      if(host){show=!show;return;}
      if(base.status().mode!=='play' || !current())return message('Сначала войдите в мир');
      const g=current().world;
      if(g.expedition || g.fallen || g.h.hp<=0 || g.noclip)return message('Вернитесь в обычный мир');
      if(g.rules.permanent)return message('В мире с одной жизнью сеть недоступна');
      if(!base.status().persistence)return message('Сохранение недоступно');
      g.coopId??=net('identity',0,'');
      g.coopProfiles??={};
      if(!validId(g.coopId) || typeof g.coopProfiles!=='object' || Array.isArray(g.coopProfiles))
        return message('Не удалось прочитать профили мира');
      g.saveGuestDefeat=()=>{base.save();return base.status().persistence;};
      g.captureProfiles=()=>{
        for(const peer of peers.values())if(peer.player)
          g.coopProfiles[peer.identity]=guestProfile(peer.player.world);
      };
      host=g;host.party=[g.h];host.guests=new Set();mode='host';show=true;ip='';
      base.save();
      if(!base.status().persistence)return stop('Не удалось записать мир');
      code=net('code',0,'');
      if(net('host',0,'')!=='1')stop('Не удалось открыть порт 38476');
      return;
    }
    if(k==='F7' && !mode) {
      if(base.status().mode!=='title')return message('Подключение из главного меню');
      mode='form';ip='';code='';field=0;error='';notice='';
      return;
    }
    return base.keyDown(k,chars,shift);
  }
  function input(op,...args) {
    if(pointer){send(1,JSON.stringify(pointer));pointer=null;}
    if(!send(1,JSON.stringify([op,...args])))stop('Связь потеряна');
  }
  function route(op,...args) {
    if(mode==='form' && op==='pointerDown' && args[0]===0){
      const dx=args[1]-x-W/2,dy=args[2]-y-H/2;
      if(Math.abs(dx)<=128) {
        if(dy>=-103 && dy<-79)field=0;
        if(dy>=-73 && dy<-49)field=1;
        if(dy>=-26 && dy<39 && dx>=-115 && dx<115)choice=Math.floor((dx+115)/46);
        if(dy>=92 && dy<=117) {
          if(dx<0)stop();
          else {field=1;keyDown('Enter');}
        }
      }
      return;
    }
    if(mode==='form'||mode==='joining')return;
    if(mode!=='guest')return base[op](...args);
    if(op==='point'||op==='movePointer') {
      pointer=['point',args[0]-x,args[1]-y];
      return;
    }
    if(op==='release' && typeof args[0]==='string' && !validKey(args[0]))return;
    if((op==='release'||op==='pointerDown') && typeof args[0]==='number' && args[0]>2)return;
    if(typeof args[0]==='number' && args.length>=3){args[1]-=x;args[2]-=y;}
    if(op==='wheel')args[0]=Math.max(-2048,Math.min(2048,args[0]));
    input(op,...args);
  }
  function frame(time,w=W,h=H) {
    now=time;
    poll();
    if(mode==='guest' && pointer){send(1,JSON.stringify(pointer));pointer=null;}
    if(!mode && (!notice || now>=until))return base.frame(now,w,h);
    if(screen?.w!==w || screen.h!==h)screen=new Screen(w,h);
    x=Math.floor((w-W)/2);y=Math.floor((h-H)/2);
    const cx=x+256,cy=y+144;
    if(mode==='guest') {
      if(!x && !y && w===W && h===H)return remote.bytes;
      screen.data.fill(0xff21190e);
      for(let j=0;j<H;j++)screen.data.set(remote.data.subarray(j*W,(j+1)*W),x+(y+j)*w);
      return screen.bytes;
    }
    const pixels=base.frame(now,w,h);
    if(host)stream();
    screen.bytes.set(pixels);
    if(mode==='form'||mode==='joining') {
      screen.r(cx-153,cy-135,306,270,'6ab9a6');
      screen.r(cx-152,cy-134,304,268,'102532');
      const line=(str,dy,color='fff0cc')=>text(screen,str,cx,cy+dy,color,.5);
      line('СЕТЕВАЯ ИГРА',-121,'83e2ca');
      if(mode==='joining'){
        line('Подключение к '+ip,-8);
        line('Esc · назад',73);
      }
      else {
        for(let i=0;i<2;i++) {
          const top=cy-103+i*30;
          screen.r(cx-128,top,256,24,field===i?'285859':'193745');
          text(screen,i?'Код комнаты':'IPv4 хоста',cx-118,top+8,'b8d5ca');
          text(screen,(i?code:ip)+(field===i?'_':''),cx+118,top+8,'ffce82',1);
        }
        line('Новый герой · выбор стрелками',-41,'b8d5ca');
        characters.forEach((hero,i)=>{
          const left=cx-113+i*46;
          screen.r(left,cy-26,42,65,i===choice?hero.accent:'193745');
          screen.r(left+1,cy-25,40,63,i===choice?'285859':'193745');
          drawPortrait(portrait,{species:hero.id,grounded:true,face:1,stride:0,vx:0,tool:5},now/1000);
          screen.blit(portrait,left+3,cy-25);
        });
        line(characters[choice].name,47,characters[choice].accent);
        line(error||'При повторном входе вернётся ваш герой',68,error?'ffab84':'b8d5ca');
        screen.r(cx-128,cy+92,123,25,'193745');
        screen.r(cx+5,cy+92,123,25,'285859');
        text(screen,'Esc · назад',cx-66,cy+100,'b8d5ca',.5);
        text(screen,'Enter · войти',cx+66,cy+100,'fff0cc',.5);
      }
    } else {
      const label=host && !base.status().persistence?'Не удалось сохранить мир и персонажей':
        host && show?'Хост '+ip+'   Код '+code+'   Игроки '+host.party.length+'/4   F6 скрыть   F8 стоп':
        now<until?notice:'';
      if(label) {
        screen.r(cx-213,h-15,426,14,'102532');
        text(screen,label,cx,h-12,'9ee9cf',.5);
      }
    }
    return screen.bytes;
  }
  return {...base,frame,keyDown,
    needsTimedFrame:()=>!!mode || now<until || base.needsTimedFrame(),
    commandEnabled:k=>mode==='form'?k==='Backspace':mode==='guest'||mode==='joining'?false:base.commandEnabled(k),
    status:()=>({...base.status(),network:mode,players:host?.party.length,...(mode==='guest'?{mode:'play'}:{})}),
    point:(...a)=>route('point',...a),movePointer:(...a)=>route('movePointer',...a),
    pointerDown:(...a)=>route('pointerDown',...a),release:(...a)=>route('release',...a),
    wheel:(...a)=>route('wheel',...a),
    blur(){if(mode==='guest'){input('clear');return true;}return base.blur();}
  };
}
