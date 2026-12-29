import {stride} from './stride.mjs';
// Local coordinates are relative to the ground directly below each creature.
const { sin, cos, PI, max, min } = Math
const ink = '271d34', cream = 'fff4cb', gold = 'ffc349'
const bark = ['633044', 'a85435', 'd98146']
const wood = ['98482d', 'e39a51', 'ffd886']
const leaf = ['35533c', '78a336', 'c5e74c']
const teal = ['183049', '22606c', '439995']
const moss = ['344936', '648039', 'a6bd43']
const red = ['7c243a', 'ce403b', 'ff8453']
const honey = ['ad4827', 'ee9222', 'ffda4b']
const blue = ['1c2845', '30507b', '65a6cc']

function stroke(p, points, c, width = 1) {
  for (let i = 1; i < points.length; i++) p.line(...points[i-1], ...points[i], c, width)
}
function twig(p, points, colors, size) {
  stroke(p, points, colors[0], size)
  stroke(p, points, colors[1], size-2)
  stroke(p, points.map(([x,y]) => [x,y-1]), colors[2])
}
function sprout(p,x,y,d) {
  p.poly([[x,y],[x+d*2,y-4],[x+d*8,y-5],[x+d*6,y-1],[x,y+1]],leaf[0])
  p.poly([[x,y],[x+d*3,y-4],[x+d*7,y-5],[x+d*5,y-2]],leaf[1])
  p.line(x+d*3,y-4,x+d*6,y-5,leaf[2])
}
function spark(p,x,y,r) {
  p.poly([[x,y-r],[x+1,y-1],[x+r,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r,y],[x-1,y-1]],gold)
  p.oval(x,y,1,1,cream)
}

function compression(clip,i) {
  if(clip !== 'move' && clip !== 'attack') return 0
  if(i<2) return clip==='move' ? [.45,1][i] : 0
  return i>=9 ? [1,.62,.12][i-9] : 0
}

function slime(p,{phase:a,clip,i,jump,wind,hit:h,blink,fall,recoil}) {
  const jelly = ['39853d','87c82c','c9ee4a']
  const w = max(wind,.8*compression(clip,i))
  const lift = jump*(1+Math.abs(i-5))*.55
  const y = -2
  const r = 11+sin(a)-7*w-6*fall+3*lift-3*recoil-2*h
  const x = 6*h-3*w+sin(a)*2
  p.orb(x,y-r,14+4*w-2*lift,r,jelly)
  p.oval(x,y-r*.65,12,r*.6,jelly[1])
  for (const j of [-1,0,1]) {
    const u = x-jump*(3+4*h)+j*(10+5*w-5*jump)
    p.orb(u,y-1-jump*Math.abs(j)*3,7-2*jump,2,jelly)
  }
  p.oval(x-6,y-1.6*r,3,1,'ebff9b')
  p.dot(x-10,y-1.35*r,cream)
  spark(p,x-4,y-r*.72,min(r*.7,5+cos(a)))
  p.eye(x+2,y-r*1.22,ink,blink)
  p.eye(x+10,y-r*1.22,ink,blink)
  p.oval(x+6,y-r*.83,2,1+h,ink)
  p.line(x+5,y-r*.83+1,x+6,y-r*.83+1,'ff8575')
  p.orb(x-12-5*jump,y-r*2-3+cos(a)*2+6*jump,2,2,jelly)
}

function hedgehog(p,s) {
  const {phase:a,walk,wind,hit:h,blink,fall}=s
  const w = max(wind,h), x = 9*h+cos(a), y = -15-2*w+sin(a)*(1+walk)-walk
  const turn = 2*PI*h
  for (const d of [-1,1]) {
    const {dx,up}=stride(s,d>0?0:6,3)
    const toe = (walk?0:x)+7*d+dx
    p.oval(toe,-3-5*w-up,4,2,bark[0])
  }
  const face = x+11-10*w
  p.orb(face,y+3,8,7,wood)
  p.poly([[face+3,y],[face+14,y+4],[face+4,y+8]],'ffe3af')
  p.oval(face+12,y+4,2,2,ink)
  p.eye(face+5,y+1,ink,blink)
  p.oval(face+3,y+4,2,1,'f48b7d')
  p.orb(face,y-4,3,3,bark)
  p.orb(x-2,y,13+2*w,11+2*w,bark)
  for (let j=0;j<12;j++) {
    const b = (1-w)*(.9+j*.35)+w*(j*PI/6+turn)
    const point = (r,t=0) => [x-2+r*cos(b+t),y+r*sin(b+t)]
    const tip = point(12+j%2+2*w,-.25)
    p.poly([point(8,-.4),tip,point(12,.18),point(8,.26)],bark[0])
    p.poly([point(9,-.3),tip,point(11,.07)],j%2?bark[2]:bark[1])
  }
  for(let j=0;j<6;j++) {
    const b = j*PI/3+turn
    const u = x-2+(-9+j*3)*(1-w)+cos(b)*9*w
    const v = y-(10+j%2*4)*(1-w)+sin(b)*9*w
    if (j===0 || j===4) sprout(p,u,v,j===0?-1:1)
    p.orb(u,v,3,3,['852043','df284e','ff7780'])
    p.dot(u-1,v-1,cream)
  }
}

function wing(p,x,y,u,v,size,c) {
  const dx = u-x, dy = v-y, length = Math.hypot(dx,dy)
  const nx = -dy/length*size, ny = dx/length*size
  const at = (t,d) => [x+dx*t+nx*d,y+dy*t+ny*d]
  const edge = [at(0,0),at(.46,-.8),at(.86,-1),at(1,-.54),at(.98,.28),at(.75,.86),at(.4,.64),at(0,0)]
  p.poly(edge,c)
  stroke(p,edge,teal[0])
  stroke(p,[at(0,0),at(.61,0),at(.88,-.65)],'7bb1a5')
  p.line(...at(.61,0),...at(.73,.73),'7bb1a5')
  p.line(...at(.55,-.56),...at(.8,-.69),cream)
}

function wasp(p,{phase:a,walk,wind,hit:h,fall,blink}) {
  const w = max(wind,h), x=6*h+cos(a), y=-30+sin(a)*(2+3*walk)+fall*7
  const head=y+walk*(4+3*cos(a))
  const b = 2.92-2.67*w+sin(a)*.1+.085*(head-y)
  const at = (r,d=0) => [x+cos(b)*r-sin(b)*d,y+sin(b)*r+cos(b)*d]
  for(const d of [-1,1]) {
    const beat = sin(3*a+d*.45)
    if(walk) wing(p,x,y-3,x-18+d*9,y-4+beat*20,5,'ffe6a9')
    else wing(p,x,y-3,x-16+d*6,y-15+beat*9,5,'ffe6a9')
    stroke(p,[[x+d*4,y],[x+d*7,y+6],[x+d*9-6*walk,y+10],[x+d*12-9*walk,y+9]],ink,2)
  }
  p.orb(x,y,8,7,bark)
  p.orb(x+8,head-4,8,8,honey)
  for(const d of [4,11]) stroke(p,[[x+d,head-10],[x+d+3,head-16],[x+d+6,head-15+sin(a)]],ink,2)
  p.eye(x+10,head-5,ink,blink)
  p.line(x+7,head-9,x+11,head-7,bark[0],2)
  p.poly([at(15,-3),at(24+5*h),at(15,3)],ink)
  p.orb(...at(12),9,8,honey)
  for(const r of [12,17]) stroke(p,[at(r-2,-6),at(r,0),at(r-2,6)],ink,3)
  p.orb(...at(7),5,8,bark)
  for(const d of [-4,0,4]) p.line(...at(5,d),...at(8,d-2),wood[1],2)
}

function boar(p,s) {
  const {phase:a,walk,wind:w,hit:h,blink,fall}=s
  const y=-15+sin(a*2)*(1+walk)+3*fall
  const x=5*h-3*w
  stroke(p,[[x-13,y],[x-19,y-5],[x-22,y-3+sin(a)*2],[x-20,y]],bark[0],2)
  for(const d of [-1,1]) for(const side of [-1,1]) {
    const {dx,up}=stride(s,d===side?0:6,4)
    const u=x+10*d, toe=u+side*3+dx+4*h
    const v=-3-up
    stroke(p,[[u,y],[u-3*d,y+7],[toe,v]],side===1?bark[1]:bark[0],5)
    p.rect(toe-2,v,5,2,ink)
  }
  p.orb(x-2,y,15,11,bark)
  for(let j=0;j<6;j++) {
    const u=x-12+j*4, v=y-8-sin(j*.6)*4
    p.poly([[u,v+4],[u-4,v-3],[u+4,v-1],[u+7,v+5]],j%2?bark[1]:bark[0])
    p.line(u,v,u+2,v+2,bark[2])
  }
  const u=x+10+2*h,v=min(-10,y+6*w+3*h)
  p.orb(u,v,10,9,bark)
  p.poly([[u-6,v-3],[u-10+cos(a)*2,v-12],[u,v-7]],bark[0])
  p.line(u-7,v-9,u-5,v-6,'f18d68',2)
  p.eye(u+3,v-2,'fff2b7',blink)
  p.line(u-1,v-6,u+6,v-3,ink,2)
  p.orb(u+9,v+2,5,4,wood)
  for(const k of [8,11]) p.oval(u+k,v+2,1,2,bark[0])
  for(const k of [-2,14]) {
    const t=min(-3,v+4)
    twig(p,[[u+k,t],[u+k+3,t-1],[u+k+5,t-8+6*w]],wood,3)
    p.line(u+k+4,t-3+2*w,u+k+1,t-6+3*w,wood[2],2)
  }
}

// The wrist leads the outer primaries on each reversal.
function flightWing(p,x,y,a,colors,band,far) {
  const wrist = [x-5+4*cos(a), y-2+sin(a)*11]
  const tips = []
  for(let i=0;i<6;i++) {
    const u=x-6-3*i+5*cos(a)+(far?9:0)
    const v=y-2+sin(a-.32-i*.045)*(21-Math.abs(2-i)*2)
    tips.push([u,v])
  }
  p.poly([[x,y],wrist,...tips],colors[0])
  for(const [u,v] of tips) {
    p.line(...wrist,u,v,colors[0],4)
    p.line(...wrist,u,v,far?colors[1]:colors[2],2)
    p.line(...wrist,(u+wrist[0])/2,(v+wrist[1])/2,band,3)
  }
  twig(p,[[x,y],wrist],colors,7)
}

function magpie(p,{phase:a,walk,wind:w,hit:h,blink,fall}) {
  const x=10*h+cos(a),y=-26+sin(a)*(2+3*walk)-5*walk+4*w+fall*6
  if(walk) flightWing(p,x+2,y,2*a+.26,blue,blue[2],true)
  const tail = [[x-7,y],[x-14,y+5-12*w],[x-23,y+5-23*w],[x-27,y+1-22*w],[x-29,y-6-15*w+sin(a)*3]]
  twig(p,tail,blue,7)
  p.poly([tail[3],tail[4],[x-30+14*w,y-11-18*w]],blue[2])
  for(const d of [-1,1]) stroke(p,[[x+2*d,y+3],[x+2*d-2-walk*6,y+10-walk*4],[x+2*d+1-walk*12,y+10-walk*4]],ink,2)
  p.orb(x,y,11,7,blue)
  p.oval(x+3,y+3,6,4,cream)
  const flap=sin(a)*11
  if(walk) flightWing(p,x,y,2*a,blue,cream,false)
  else for(const d of [-1,1]) {
    for(let i=0;i<5;i++) {
      const u=x+5*d-8-i*3,v=y-15+flap+Math.abs(i-2)*3+5*w
      p.line(x,y,u,v,ink,4)
      p.line(x,y,u,v,blue[1],2)
      p.line(x,y,(x+u)/2,(y+v)/2,'cedae3',3)
    }
    p.orb(x,y-2,6,4,blue)
  }
  const v=y-6+10*w+4*h+walk*(4+3*cos(a))
  p.orb(x+9,v,7,6,blue)
  p.poly([[x+14,v-2],[x+24,v+2],[x+14,v+2]],ink)
  p.poly([[x+14,v+1],[x+22,v+2+4*h],[x+13,v+3]],blue[0])
  p.eye(x+11,v-1,cream,blink)
}

function stump(p,s) {
  const {phase:a,walk,wind:w,hit:h,blink,fall}=s
  const x=4*h,y=-17+sin(a)-9*w+4*h+3*fall
  for(const d of [-1,1]) {
    const u=x+d*12,v=y-2+sin(a+d)*2
    twig(p,[[x,y],[u,v],[u+d*4,v-7]],bark,5)
    sprout(p,u+d*4,v-7,d)
    sprout(p,u,v-2,-d)
  }
  p.rect(x-11,y-10,23,20,bark[0])
  for(let j=0;j<7;j++) {
    const u=x-10+j*3
    p.rect(u,y-9,3,17+j%3,bark[j===6?0:1])
    p.line(u,y-8,u,y-3+j%3,bark[2])
    p.line(u+1,y+8,u+1,y+5-j%4,bark[0])
  }
  for(const d of [-1,1]) for(const j of [1,2]) {
    const u=x+d*5*j
    const {dx,up}=stride(s,(j===1)===(d>0)?0:6,4)
    const toe=x+d*(6*j+4)+dx+5*h
    const v=-3-6*w-up
    twig(p,[[u,y+4],[u+4*d,y+7],[toe,v],[toe+3*d,v]],bark,5)
  }
  p.orb(x,y-10,12,5,wood)
  for(const r of [8,5,2]) {
    p.oval(x,y-10,r,r/2,bark[1])
    p.oval(x,y-10,r-1,max(0,r/2-1),wood[2])
  }
  sprout(p,x-5,y-13,-1)
  sprout(p,x-5,y-13,1)
  for(const d of [-1,1]) p.eye(x+2+5*d,y-2,gold,blink)
  p.oval(x+2,y+2,2,1+2*h,ink)
}

function toad(p,{phase:a,clip,i,jump,wind:w,hit:h,blink}) {
  const flat=compression(clip,i)
  const x=6*h,y=-14+3*flat+cos(a)
  const thrust=jump*min(1,(9-i)/4)
  const reach=jump*min(1,(i-1)/4)
  p.orb(x-3,y,14+2*flat,10-3*flat,teal)
  p.orb(x-12-3*thrust,y+3,7,7-2*flat,moss)
  for(const d of [-1,1]) {
    const toe=x+d*(12+4*flat)+(d<0?-14*thrust:9*reach)
    const v=-3-(d<0?6*thrust:5*reach)
    const knee=x+d*(14+3*flat)+(d<0?-6*thrust:3*reach)
    twig(p,[[x+d*9,y],[knee,y+6-4*jump],[toe,v]],teal,5)
    for(let k=0;k<3;k++) p.line(toe,v,toe+(2+k*2)*(d<0?1-2*thrust:1),v-k,moss[2],2)
  }
  for(const j of [0,1,2,3]) p.orb(x-12+j*4,y-6-j%2*3,2,2,moss)
  p.orb(x+5,y-6,11,7,teal)
  for(const d of [-2,9]) {
    p.orb(x+d,y-11,4,4,moss)
    p.eye(x+d+1,y-11,gold,blink)
  }
  const r=6+6*w+sin(a)-2*h
  const v=min(y+3,-2-r)
  p.orb(x+9,v,r+1,r,['73923a','b1cd52','e3ee90'])
  p.oval(x+7,v-r*.6,2,1,cream)
  p.dot(x+4,v-1,cream)
  p.line(x+3,y-5,x+15,y-4,ink,2)
  if(h) {
    const u=x+14+14*h
    p.line(x+11,y-4,u,y-3,'c34268',3)
    p.oval(u,y-3,2,2,'ff8196')
  }
}

function leech(p,{phase:a,walk,wind:w,hit:h}) {
  const x=6*h-5*w
  p.oval(-3,-4,16,3,teal[0])
  for(let i=0;i<=15;i++) {
    const t=i/15
    const u=x*t-9*sin(PI*t*1.6)+sin(a-t*5)*(2+walk*3)+12*h*t
    const v=-7-t*(19+13*w-9*h+2*cos(a))
    p.orb(u,v,6,5,i%3===0?['162038','25455b','337479']:teal)
    if(i===5||i===12) stroke(p,[[u-3,v-2],[u-7,v],[u-7,v+5]],moss[1],2)
    if(i!==15) continue
    const r=5+3*w+2*h
    p.orb(u,v,r+2,10,teal)
    p.oval(u+1,v,r,8,'89343c')
    p.oval(u+1,v,r-1,7,ink)
    for(let j=0;j<12;j++) {
      const b=j*PI/6
      const pt=(a,d) => [u+1+cos(a)*r*d,v+sin(a)*8*d]
      p.poly([pt(b-.18,1),pt(b+.18,1),pt(b,.48+.19*w)],cream)
    }
  }
}

function heron(p,{phase:a,walk,wind:w,hit:h,blink}) {
  const y=-24+sin(a)*(1+3*walk)-6*walk
  if(walk) flightWing(p,0,y,a+.3,teal,moss[1],true)
  for(const d of [-1,1]) {
    if(walk) {
      const v=y+6+3*d+2*cos(a+d)
      stroke(p,[[-4,y],[-16,y+5+d*2],[-29,v],[-34,v+d]],'93633b',2)
      p.line(-29,v,-34,v-d,gold)
      continue
    }
    const u=d*4,v=-1
    stroke(p,[[d*3,y],[u-4,y+11],[u,v],[u+5,v]],'93633b',2)
    p.line(u,v,u+4,v-2,gold)
  }
  p.poly([[-8,y-5],[-21,y+7],[-10,y+4],[-14,y+8],[3,y+3]],teal[0])
  p.orb(-3,y,13,7,teal)
  for(let j=0;j<4;j++) {
    const u=-14+j*3
    p.poly([[u,y+3],[u+6,y-6],[u+10,y-5],[u+6,y]],j%2?moss[1]:teal[2])
  }
  if(walk) flightWing(p,-2,y,a,teal,'c1dcc8',false)
  const x=10-4*w+12*h+cos(a)*(1-h)+walk*9,v=y-16+9*w+13*h+walk*(11+2*cos(a))
  const neck=[[4,y],[10+6*w,y-6+walk*5],[3-4*w+14*h+walk*11,v+6-walk*5],[x,v]]
  twig(p,neck,['357176','bcddcc','fff3cd'],6)
  for(const d of [0,1]) {
    const tip=x-14-d*4,top=v-9+d*4+sin(a)+8*w
    p.line(x,v-3,tip,top,moss[1],2)
    p.line(tip,top,tip-4,top-3,bark[1],3)
    p.dot(tip-4,top-4,wood[2])
  }
  p.orb(x,v,7,5,teal)
  p.poly([[x+4,v-1],[x+15,v+5+6*h],[x+4,v+2]],gold)
  p.line(x+5,v+1,x+15,v+5+6*h,wood[0])
  p.eye(x+2,v-1,gold,blink)
}

function hermit(p,s) {
  const {phase:a,walk,wind:w,hit:h,blink}=s
  const y=-13+sin(2*a)*(1+walk)
  for(let j=0;j<5;j++) {
    const {dx,up}=stride(s,6*(j%2),4)
    const u=-15+j*6, toe=u+dx
    stroke(p,[[u*.65,y],[u,y+3],[toe-3,-2-up]],red[0],3)
    p.line(u,y+3,toe-3,-3-up,red[1])
  }
  const x=-4-7*w+cos(a),v=y-7+3*w+sin(a)
  p.orb(x,v,14,13,['56545a','ac936c','e0c895'])
  let prev=[x,v]
  for(let j=1;j<=32;j++) {
    const b=j*.36+w,r=j*.34
    const pt=[x+cos(b)*r,v+sin(b)*r]
    p.line(...prev,...pt,'684c40',2)
    p.line(prev[0],prev[1]-1,pt[0],pt[1]-1,'f3da9c')
    prev=pt
  }
  for(let i=0;i<4;i++) p.orb(x-9+i*4,v-10+i%2,3,2,moss)
  p.orb(7,y,9,6,red)
  for(const d of [3,11]) {
    p.line(d,y,d+2,y-8,red[0],3)
    p.eye(d+2,y-8,gold,blink)
  }
  for(const d of [-1,1]) {
    if(d>0 && s.attackLayer==='claw') continue
    const u=d<0?-5:19+9*h-3*w, t=y+(d<0?3:-12*w+2*h)+sin(a+d)*2
    twig(p,[[7,y],[u-4,t+2],[u,t]],red,5)
    p.orb(u,t,5,5,red)
    for(const j of [-1,1]) {
      p.poly([[u,t+j*4],[u+6,t+j*(4+2*w)],[u+9,t+j*(1+4*w-h)],[u,t+j]],red[1])
    }
    p.line(u,t-4,u+5,t-4,red[2])
  }
}

function dragonfly(p,{phase:a,walk,wind,hit:h,blink,fall}) {
  const w=max(wind,h), x=6*h,y=-33+sin(a)*(2+3*walk)+3*fall
  const pitch=walk*(3+3*cos(a))
  let u=x,v=y
  for(let j=0;j<9;j++) {
    const b=2.89+.1*pitch+.15*sin(a-j*.5)-w*(.36+j*.36)
    u+=2.6*cos(b)
    v+=2.4*sin(b)
    p.orb(u,v,3,2,j%2?moss:teal)
  }
  p.line(u,v,u,v+3,ink,2)
  p.orb(u,v+6,5,5,honey)
  p.oval(u,v+6,3,3,cream)
  p.line(u,v+2,u,v+10,wood[0])
  p.rect(u-3,v+1,7,2,wood[0])
  p.rect(u-2,v+10,5,2,wood[0])
  for(const d of [-1,1]) {
    stroke(p,[[x+d*4,y],[x+d*6,y+5],[x+d*6-2,y+9]],ink,2)
    for(let j=0;j<2;j++) {
      const beat=sin(3*a+j*.86)
      const reach=walk ? 22+j*6-6*Math.abs(beat) : 19+j*6
      const lift=walk ? -3+j*4+beat*18 : -13+j*9+beat*9
      wing(p,x,y,x+d*reach-5*walk,y+lift,3+j,'cbe7c1')
    }
  }
  p.orb(x,y,7,5,teal)
  p.orb(x+8,y+pitch,7,6,teal)
  for(const d of [6,13]) {
    p.orb(x+d,y+pitch-1,4,5,honey)
    p.eye(x+d+1,y+pitch-1,cream,blink)
  }
}

function doll(p,s) {
  const {phase:a,walk,wind:w,hit:h,blink,fall}=s
  const x=-4*w+5*h,y=-33+sin(a)*(1+walk)+fall*7+4*h
  for(const d of [-1,1]) {
    const {dx,up}=stride(s,d>0?0:6,6)
    const u=x+d*9+dx
    const toe=u+(d>0?12*w+17*h:0)
    const v=-2-(d>0?14*w:0)-up
    const foot=u+(toe-u)*.62
    const step=y-3+(v-y+3)*.62
    twig(p,[[x,y],[u-d*3,y+8],[foot,step]],['40363c','907957','c8af79'],5)
    twig(p,[[u,y-3],[toe,v]],bark,3)
    p.line(foot-2,step,foot+3,step,wood[2],2)
    twig(p,[[x,y-3],[u-d*3,y+4],[u,y]],wood,4)
    p.orb(u,y,3,3,wood)
  }
  for(let j=0;j<7;j++) {
    const u=x-10+j*3
    p.poly([[x,y-8],[u-3,y+5],[u-3+sin(a+j)*2,y+9+j%3*3],[u+4,y+3]],j%2?teal[0]:moss[0])
    p.line(u,y,u-2,y+5,moss[1])
  }
  p.orb(x+2,y-8,10,9,moss)
  p.orb(x+4,y-7,8,7,['715344','c69b69','e9c690'])
  for(const d of [1,8]) {
    p.oval(x+d,y-8,3,3,ink)
    if(!blink) for(const j of [-1,1]) p.line(x+d-1,y-8+j,x+d+1,y-8-j,gold)
  }
  p.line(x+1,y-4,x+8,y-4,ink)
  for(const j of [2,5,7]) p.line(x+j,y-5,x+j,y-3,ink)
  for(let j=0;j<5;j++) {
    const u=x-7+j*3
    p.orb(u,y-15,3,2,moss)
    p.line(u,y-15,u-3,y-12+j%2*3,moss[1],2)
  }
}

export default [slime,hedgehog,wasp,boar,magpie,stump,toad,leech,heron,hermit,dragonfly,doll]
