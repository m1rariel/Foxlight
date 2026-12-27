import {stride} from './stride.mjs';

// Desert and peaks. Coordinates are local to the grounded pivot.
const ink = '21182f', gold = 'ffcb58', white = 'fff6d8', frost = 'acfeff'
const clay = ['73344a','bc5543','f18d54'], sand = ['87503d','cf8a49','ffd685']
const jade = ['18364b','167270','4fb994'], night = ['242039','483353','86516d']
const slate = ['262843','495378','8493ad'], snow = ['586286','a4c6de','e8ffff']
const ice = ['275587','36a9d1','8bf4ff'], violet = ['322453','64459e','be8aff']
const {sin,cos,max,min,PI} = Math
const first = s => min(1,2*s.wind)
const late = s => max(0,2*s.wind-1)
const bob = s => sin(s.phase)*(1-s.walk)-2*s.walk*Math.abs(sin(s.phase))

function shape(p,x,y,c,...points) {
  p.poly(points.map(([u,v])=>[x+u,y+v]),c)
}

// Split facets give each blade a lit edge regardless of its angle.
function blade(p,x,y,u,v,r,[a,b,c]) {
  const scale = r/(Math.hypot(u-x,v-y)||1)
  const dx = (v-y)*scale, dy = (x-u)*scale
  const l = [x+dx,y+dy], h = [x-dx,y-dy], tip = [u,v]
  p.poly([l,tip,h,[x-(u-x)*.18,y-(v-y)*.18]],a)
  p.poly([h,tip,[x,y]],b)
  p.poly([l,tip,[x,y]],c)
  p.line(x,y,u,v,b)
}

function mimic(p,s) {
  const jump=s.jump||0, attack=s.clip==='attack'
  const squash=(s.walk||attack)?[1,3,0,0,0,0,0,0,0,3,2,0][s.i]:0
  const y=-14+squash
  const gape=attack?[14,10,9,13,16,19,10,4,2,0,0,0][s.i]:0
  const open=attack?gape:14*s.wind+8*jump+s.recoil*6
  const lid=y-open+(s.clip==='tell'?sin(s.i*4)*1.5:0)
  p.rect(-16-squash,y+1,33+2*squash,13-squash,clay[0])
  for(let i=0;i<3;i++) {
    p.rect(-15-squash,y+2+i*(4-squash/2),31+2*squash,3,i===2?'9a4037':'c36639')
    p.rect(-10+i*6,y+2+i*(4-squash/2),5,1,'e7914d')
  }
  p.poly([[-16,y+2],[-16,lid],[16,lid],[16,y+2]],ink)
  if(open>2) {
    p.oval(1,y-2,11,min(5,open*.4),'8c2849')
    for(let i=-13;i<=13;i+=5) {
      blade(p,i,y+1,i+1,y-min(5,open*.45),2,sand)
      blade(p,i+2,lid,i+2,lid+min(6,open*.5),2,[sand[0],white,white])
    }
    if(s.attackLayer!=='tongue') {
      const tx=attack?[16,14,12,16,20,27,35,16,6,0,0,0][s.i]:7+9*s.wind
      const ty=y-3-min(open*.35,5)+sin(s.phase*2)
      p.line(0,y-1,tx*.6,ty-3,'c73761',5)
      p.line(tx*.6,ty-3,tx,ty,'e94766',4)
      p.line(tx*.6,ty-4,tx,ty-1,'ff9181')
    }
  }
  shape(p,0,lid,clay[0],[-17,0],[-17,-7],[-12,-12],[12,-12],[17,-7],[17,0])
  p.rect(-15,lid-7,31,5,clay[1])
  p.rect(-12,lid-10,25,3,clay[2])
  for(const x of [-14,11]) {
    for(const [top,h] of [[lid-8,8],[y+1,12-squash]]) {
      p.rect(x,top,4,h,sand[1])
      p.rect(x,top,1,h,gold)
      p.dot(x+2,top+3,ink)
    }
  }
  p.rect(-17,lid-2,35,2,gold)
  p.rect(-3,lid-4,7,6,sand[1])
  p.rect(-2,lid-4,5,4,gold)
  p.rect(0,lid-3,1,4,ink)
  if(open<3) {
    // Movement behind the seam, while both hinges stay shut.
    p.rect(-15,y,31,1,ink)
    const glint=6+3*sin(s.phase)
    if(!s.blink) p.rect(glint,y,3,1,s.i<2?'f69341':'ad3b38')
    if(s.i<5) p.dot(-10+4*s.i,lid-9,white)
  }
}

function scorpion(p,s) {
  const y=-12+sin(s.phase)
  // In a split pose only the world-space limb attacks. The other rests.
  const tension=s.attackLayer?0:s.clip==='attack'?[1,1,1,1,1,1,.95,.8,.55,.3,.1,0][s.i]:s.wind
  const strike=s.attackLayer?0:s.hit
  if (s.attackLayer!=='tail') scorpionTail(p,s,y,tension,strike)

  function legs(side) {
    for(let i=0;i<4;i++) {
      const {dx,up}=stride(s,(i+(side<0?1:0))%2*6,3)
      const root=-12+5*i, knee=root+(i-1.5)*3+side*2
      const foot=knee-3+dx
      const floor=-2-up-(side<0?2:0)
      const color=side<0?night[1]:clay[1]
      p.line(root,y+2,knee,-8,color,3)
      p.line(knee,-8,foot,floor,color,2)
      p.line(foot,floor,foot+2,floor,night[0],2)
      p.dot(knee,-9,gold)
    }
  }
  function claw(side) {
    const x=17-side*3+4*strike, h=-15+side*6+side*tension
    const gap=2+3*tension-4*strike
    p.line(3,y,x-5,h,night[0],6)
    p.line(3,y-1,x-5,h-1,clay[1],3)
    p.orb(x-5,h,4,4,sand)
    p.orb(x,h,6,5,clay)
    for(const d of [-1,1]) {
      shape(p,x,h,clay[d===1?1:2],[1,d],[3,d*5],[9,d*(gap+2)],[12,d*gap],[7,d*gap],[4,d])
      p.line(x+3,h+d*4,x+8,h+d*(gap+1),sand[2])
      p.line(x+8,h+d*(gap+1),x+12,h+d*gap,gold)
    }
  }
  legs(-1)
  if (s.attackLayer!=='claws') claw(-1)
  p.orb(-5,y,14,7,night)
  for(let i=0;i<4;i++) {
    const x=-14+i*4
    p.orb(x,y,4,6,clay)
    p.line(x-2,y-3,x+1,y-4,sand[2])
  }
  legs(1)
  p.orb(4,y-1,7,6,night)
  p.eye(6,y-3,gold,s.blink)
  p.dot(2,y-4,gold)
  if (s.attackLayer!=='claws') claw(1)
}

function scorpionTail(p,s,y,tension,strike) {
  const glow='bcfa63'
  // Tail keys run from the abdomen through the hard ridge to the venom sac.
  const rest=[[-14,-15],[-21,-19],[-24,-26],[-24,-34],[-22,-42],[-17,-48],[-10,-49]]
  const arch=[[-14,-15],[-20,-21],[-20,-30],[-15,-37],[-6,-41],[4,-42],[13,-39]]
  const lash=[[-14,-15],[-8,-22],[-2,-28],[6,-30],[14,-30],[22,-28],[29,-23]]
  let u=-10,v=y
  for(let i=0;i<rest.length;i++) {
    const mix=k=>rest[i][k]*(1-tension)+arch[i][k]*(tension-strike)+lash[i][k]*strike
    const x=mix(0)+sin(s.phase+i*.25)*i*.25*(1-strike), h=mix(1)+cos(s.phase)*(1-strike)
    p.line(u,v,x,h,ink,6)
    p.line(u,v,x,h,clay[1],3)
    p.orb(x,h,5,5,night)
    shape(p,x,h,clay[1],[-4,-2],[-1,-5],[4,-2],[3,2],[-2,3])
    p.line(x-4,h-2,x-1,h-4,sand[2],2)
    p.line(x-1,h-4,x+3,h-2,clay[2])
    p.rect(x-1,h-1,2,3,gold)
    u=x;v=h
  }
  p.orb(u,v,6,5,jade)
  p.orb(u+2,v+1,3,3,[jade[1],jade[2],glow])
  const tip=u+7, drop=v+10
  shape(p,u,v,jade[0],[1,-3],[7,-1],[9,4],[7,10],[4,4],[0,2])
  p.line(u+5,v,u+7,v+4,glow,2)
  p.line(u+7,v+4,tip,drop,glow)
  p.dot(tip,drop,white)
}

function cobra(p,s) {
  const x=4+3*sin(s.phase)+15*s.hit, y=-34+2*cos(s.phase)-4*s.wind+17*s.hit
  const hood=7+9*s.wind
  p.orb(-3,-8,16,6,jade)
  p.orb(-7,-12,12,5,jade)
  for(let i=0;i<11;i++) {
    const t=i/10, u=t*x-(1-t)*9+sin(t*PI)*7, v=-10+(y+10)*t
    p.orb(u,v,5,5,jade)
    p.line(u+1,v+2,u+4,v+1,sand[1],2)
  }
  p.orb(x-3,y+1,hood,12,jade)
  for(const side of [-1,1]) {
    const u=x-3+side*(hood-3)
    p.line(u,y-5,u-side*2,y+5,gold,2)
    p.dot(u,y-4,white)
  }
  const r=1+9*s.wind
  p.oval(x-3,y-9,r+1,11,clay[1])
  p.oval(x-3,y-9,r,10,gold)
  p.oval(x-3,y-9,max(1,r-2),7,'fa8d32')
  p.orb(x+2,y,9,6,jade)
  p.oval(x+6,y+3,6,2,sand[2])
  p.eye(x+4,y-2,gold,s.blink)
  p.dot(x+10,y,ink)
  if(s.attackLayer!=='tongue' && (s.hit>.1 || s.i<4)) {
    p.line(x+10,y+3,x+13,y+4,'fd5575')
    for(const d of [-1,1]) p.line(x+13,y+4,x+14,y+4+d,'fd5575')
  }
}

// A side-on stroke with a shorter far wing, trailing tips and tucked feet.
function fly(p,s,y,coat,edge,membrane=false) {
  function wing(near) {
    const a=s.phase*(membrane?2:1)+(near?0:.32)
    const reach=near?1:.8, rise=cos(a), trail=cos(a-.52)
    const wrist=near?-7:6, h=y-14*rise*reach
    const tip=near?-32:-12, v=y-23*trail*reach
    p.line(3,y,wrist,h,coat[0],7)
    if(membrane) {
      const points=[[tip,v],[-23,v*.65+y*.35],[-14,y+6-13*trail],[-3,y+5]]
      for(let j=0;j<3;j++) {
        const [u,b]=points[j], [w,c]=points[j+1]
        p.poly([[wrist,h],[u,b],[(u+w)/2,(b+c)/2-4*rise],[w,c]],coat[near?1:0])
        p.line(wrist,h,u,b,coat[2],2)
      }
      blade(p,wrist,h,wrist+3,h-6,2,edge)
    } else {
      for(let i=0;i<6;i++) {
        const u=tip+i*2, b=v+rise*i*3
        blade(p,wrist+i,h+rise*i,u,b,3,near&&i%2?edge:coat)
      }
    }
    p.line(wrist,h,tip,v,edge[1],3)
    p.line(3,y-2,wrist,h-2,coat[2],2)
  }
  wing(false)
  for(const d of [-1,1]) {
    blade(p,-10,y+d*2,-26,y+d*6+3*sin(s.phase),4,coat)
    p.line(-4,y+3,-12,y+7+d,membrane?coat[1]:gold,2)
  }
  p.orb(-2,y,16,8,coat)
  p.orb(6,y,9,7,coat)
  wing(true)
}

// Primaries rotate about the wrist. The owl folds its fan into a diving point.
function raptor(p,s,owl) {
  const x=6*s.hit, y=s.walk?-31+4*sin(s.phase):-28+2*sin(s.phase)+6*s.hit
  const spread=owl?first(s):s.wind, fold=owl?late(s):0
  const flutter=sin(s.phase*2)*(.22+.36*s.walk)*(1-spread)*(1-s.hit)
  const coat=owl?snow:night, edge=owl?ice:clay
  if(s.walk) fly(p,s,y,coat,edge)
  else for(const d of [1,-1]) {
    const wrist=x+d*(12+6*spread-7*fold), h=y-7-6*spread+flutter*9
    shape(p,x,y,coat[0],[0,-4],[wrist-x,h-y-3],[wrist-x+d*6,h-y+9],[0,6])
    for(let i=0;i<6;i++) {
      const a=.1+i*.24+flutter-spread*.93
      let tx=wrist+d*(14-i*.5)*cos(a), ty=h+16*sin(a)
      const dive=max(fold,s.hit)
      tx+=(x-28+i*2-tx)*dive
      ty+=(y-16+i*3-ty)*dive
      blade(p,wrist-d*i,h+i,tx,ty,3,i%2?edge:coat)
    }
    p.line(x,y-4,wrist,h,coat[1],6)
    p.line(x,y-6,wrist,h-2,coat[2],2)
  }
  if(!s.walk) for(const d of [-1,1]) {
    const u=x+d*4+10*s.hit
    p.line(x+d*3,y+6,u,y+12,gold,2)
    blade(p,u,y+12,u+5,y+15,2,sand)
  }
  if(!s.walk) p.orb(x,y,10,12,coat)
  for(let i=0;i<3;i++) {
    for(let j=0;j<3;j++) {
      const u=x-6+i*5+j%2, v=y+j*3
      p.line(u,v,u+2,v+2,coat[0])
      p.line(u+2,v+2,u+4,v,coat[0])
    }
  }
  const u=s.walk?15:x+6+5*s.hit-(owl?0:4*s.wind), v=s.walk?y-3:y-8+(owl?fold:7*s.wind)+6*s.hit
  if(owl) {
    for(const d of [-1,1]) blade(p,u+d*6,v-3,u+d*10,v-13,4,ice)
    p.orb(u,v,11,9,slate)
    for(const d of [-1,1]) {
      p.orb(u+d*5,v,5,6,snow)
      p.eye(u+d*5+1,v,gold,s.blink)
      p.line(u+d*8,v-4,u+d,v-2,ice[0],2)
    }
    blade(p,u,v+2,u+2,v+7,2,sand)
  } else {
    p.orb(u-4,v+5,9,5,sand)
    p.orb(u,v,8,9,clay)
    shape(p,u,v,sand[2],[-8,-5],[-3,-9],[6,-7],[9,0],[4,6],[-4,3])
    p.line(u-5,v-5,u+2,v-2,clay[1],2)
    p.eye(u+3,v,gold,s.blink)
    shape(p,u,v,gold,[6,0],[13,3],[11,9],[9,5],[5,4])
    p.dot(u+8,v+2,clay[0])
  }
}

function scarab(p,s) {
  const mount=s.wind+.6*s.hit
  const ball=7-5*s.wind+17*s.hit
  p.orb(ball,-12,10,10,sand)
  for(let i=0;i<5;i++) {
    // Five identical grooves. One groove per cycle rolls 2π × 11 / 5 ≈ 14 px.
    const a=PI*.4*i-s.wind*.6+s.walk*s.phase/5+s.hit*2
    const u=ball+7*cos(a), v=-12+7*sin(a)
    p.line(u,v,ball+4*cos(a-.3),-12+4*sin(a-.3),sand[0])
    p.dot(u+1,v,sand[2])
  }
  const x=-14+15*mount-4*s.hit, y=-12-19*mount+bob(s)
  for(let i=0;i<3;i++) {
    const u=x-7+i*7
    const {dx,up}=stride(s,i%2*6,3)
    p.line(u,y,u+4,y+5,jade[0],3)
    p.line(u+4,y+5,u+1+dx,s.walk?-2-up:y+9,gold,2)
  }
  p.orb(x,y,11,8,jade)
  p.orb(x+8,y,6,6,jade)
  for(let i=-1;i<=1;i++) {
    const u=x-4+i*4
    p.line(u-1,y-6,u+2,y+4,i===0?gold:jade[0])
    p.dot(u,y-5,white)
  }
  p.line(x-12,y,x+2,y+3,jade[0],2)
  p.eye(x+10,y-1,gold,s.blink)
  blade(p,x+10,y-3,x+15,y-11,2,sand)
  p.line(x+9,y+3,x+15+6*s.hit,y+7,gold,2)
}

function beast(p,s,kind) {
  const dog=kind==='hound', goat=kind==='ram'
  const hide=dog?clay:goat?slate:snow
  const brace=dog?s.wind:late(s)
  const leap=kind==='leopard'&&s.clip==='attack'
  const jump=leap?s.jump:0
  const squash=leap&&s.i===9?3:0
  const x=-3*s.wind+5*s.hit, y=-15+bob(s)+(!dog?4*brace:0)+(leap?squash:-4*s.hit)
  const back=y-(dog?6*s.wind:0)
  for(const d of dog||goat?[0]:[-1,1]) {
    let u=x-10, v=back
    for(let i=1;i<=7;i++) {
      const a=i/7, tx=x-10-(goat?8:20)*a
      const ty=back-(goat?5:10)*a+sin(s.phase-a*5)*a*3+d*(2+8*first(s))*a*a
      p.line(u,v,tx,ty,i%3===0?hide[0]:hide[1],goat?5:3)
      u=tx; v=ty
    }
    p.orb(u,v,3,2,hide)
  }
  function legs(side) {
    for(const d of [-1,1]) {
      const {dx,up}=stride(s,d===side?0:6,4)
      const u=x+d*9+side*2, knee=u+dx*.6-d*3+d*jump*9
      const foot=u+dx+d*(leap?jump*12:4*s.hit)
      const lift=goat&&d===1&&side===1&&s.clip==='tell'?6*Math.abs(sin(PI*min(1,s.t*2))):0
      const v=-3-lift-up-(leap?jump*(7+2*d):3*s.hit)
      const c=side===1?hide[1]:hide[0]
      p.line(u,y,knee,y+6,c,5)
      p.line(knee,y+6,foot,v,c,3)
      p.rect(foot-1,v-1,5,3,goat?ink:hide[0])
      if(!goat) p.rect(foot+2,v,2,1,white)
    }
  }
  legs(-1)
  p.orb(x,y,15,7,dog?night:hide)
  p.orb(x-7,back,8,8,hide)
  p.orb(x+9,y-2,7,9,hide)
  legs(1)
  if(dog) {
    for(let i=0;i<5;i++) {
      const u=x-11+i*(5+s.wind), v=back-3+i*s.wind
      shape(p,u,v,ink,[-4,-3],[3,-5],[4,3],[1,8],[-4,4])
      shape(p,u,v,clay[1],[-3,-3],[2,-4],[3,2],[0,6],[-3,3])
      p.line(u-3,v-2,u+2,v-3,clay[2],2)
      p.line(u-2,v+1,u+2,v,gold)
    }
  } else if(goat) {
    for(let i=0;i<4;i++) blade(p,x+3+i*3,y-4,x+2+i*3,y+6+i%2,3,snow)
  } else {
    for(let i=0;i<7;i++) {
      const u=x-11+i*3, v=y-4+i%2*4
      p.oval(u,v,2,2,slate[1])
      p.dot(u,v,snow[2])
    }
  }
  const u=x+13+2*s.hit, v=y-8+5*brace+5*s.hit
  for(const d of [-1,1]) {
    if(goat) {
      const aim=max(brace,s.hit)
      blade(p,u+d*4,v-4,u+(4+d*6)*(1-aim)+15*aim,v-21+19*aim+d*2,4,ice)
    } else {
      p.orb(u+d*5,v-6,3,4,hide)
      p.oval(u+d*5,v-7,1,2,hide[0])
    }
  }
  p.orb(u,v,8,7,hide)
  p.orb(u+6,v+3,5,3,goat?snow:sand)
  p.rect(u+9,v+1,3,2,ink)
  p.eye(u+3,v-1,dog?gold:frost,s.blink)
  p.line(u-1,v-5,u+5,v-3,hide[0],2)
  if(!goat) {
    p.line(u+3,v+5,u+10,v+5,ink,2)
    blade(p,u+6,v+4,u+7,v+8+2*s.hit,1,snow)
  }
}

function golem(p,s) {
  const x=4*s.hit, y=-25+bob(s)
  function block(u,v,w,h) {
    shape(p,u,v,slate[0],[-w,-h+3],[-w+3,-h],[w-1,-h],[w,h-2],[w-3,h],[-w+1,h])
    shape(p,u,v,slate[1],[-w,-h+3],[w-2,-h+1],[w-3,h-4],[-w+1,h-2])
    p.line(u-w+1,v-h+2,u+w-2,v-h,slate[2],2)
    p.line(u-w+2,v-h+1,u,v-h,ice[2])
    p.line(u+1,v-h+2,u-1,v-h+5,slate[0])
  }
  for(const d of [-1,1]) {
    const {dx,up}=stride(s,d===1?0:6,4)
    const u=d*8+dx, v=-7-up
    block(u,y+9,6,8)
    block(u,v,7,5)
    block(x+d*13,y-4,8,8)
  }
  p.orb(x,y,13,13,slate)
  p.orb(x+2,y,7,8,ice)
  p.orb(x+2,y,2+2*first(s),4,[ice[2],frost,white])
  for(const d of [-1,1]) {
    const u=x+2+d*(5+6*first(s))
    block(u,y-3,5,6)
    block(u,y+6,5,4)
  }
  block(x+3,y-14,9,7)
  p.rect(x-1,y-15,12,3,ink)
  p.rect(x+2,y-14,8,s.blink?1:2,frost)
  const u=x+14-20*late(s)+10*s.hit, v=y+9-7*late(s)-9*s.hit
  p.line(x-12,y-4,x-18,y+8,slate[1],8)
  block(x-18,y+9,6,7)
  p.line(x+12,y-5,u,v,slate[0],9)
  block(u,v,8,8)
  for(let i=0;i<3;i++) p.line(u-4+i*4,v,u-4+i*4,v+5,slate[0])
}

function bat(p,s) {
  const y=(s.walk?-31:-25)+sin(s.phase*2)*3+7*s.hit
  const spread=late(s), wave=cos(s.phase*2)*(1-spread)
  if(s.walk) fly(p,s,y,violet,ice,true)
  else for(const d of [-1,1]) {
    const u=d*(13+5*spread+wave*3), v=y-7-8*spread+wave*7
    const tip=d*(26+8*spread-10*s.hit)
    const points=[[tip,v+5],[u+d*5,y+5+wave*3],[u-d*3,y+3],[4*d,y+7]]
    for(let i=0;i<3;i++) {
      const [a,b]=points[i], [c,h]=points[i+1]
      p.poly([[u,v],[a,b],[(a+c)/2,(b+h)/2-4],[c,h]],violet[i%2])
      p.line(u,v,a,b,violet[2])
    }
    p.line(d*5,y,u,v,ice[1],3)
    p.line(u,v,tip,v+5,ice[2],2)
    blade(p,u,v,u+d*2,v-5,2,ice)
    const ear=d*(8+9*first(s))
    blade(p,d*5,y-3,ear,y-23+7*first(s),6,ice)
    blade(p,d*5,y-5,ear,y-20+7*first(s),3,violet)
    p.line(d*2,y+5,d*5,y+10,night[1],2)
  }
  const face=s.walk?13:0
  if(s.walk) {
    for(const d of [-1,1]) {
      blade(p,face+d*5,y-3,face-6+d*11,y-21,6,ice)
      blade(p,face+d*5,y-5,face-6+d*11,y-18,3,violet)
    }
  } else p.orb(0,y+3,7,7,violet)
  p.orb(face+1,y-2,9,7,violet)
  for(const d of [-1,1]) {
    p.eye(face+2+d*4,y-2,frost,s.blink)
    blade(p,face+2+d*2,y+2,face+2+d*2,y+5+s.hit*3,1,snow)
  }
  p.oval(face+2,y+1,2,1,night[0])
  blade(p,face+1,y-6,face+1,y-12,3,ice)
}

function centipede(p,s) {
  let x,y
  for(let i=0;i<9;i++) {
    const a=s.phase-i*.86
    x=-22+i*(5-1.6*first(s)+.8*s.hit)
    y=-11+sin(a)*(1+s.walk)-max(0,i-4)**2*(late(s)*1.5+s.hit*.36)
    for(const d of [-1,1]) {
      const {dx,up}=stride(s,(2*i+(d===1?0:6))%12,2)
      const foot=x+3+dx
      const h=(s.walk?-5:y+6)+d*2-up
      p.line(x,y,foot-2,h,slate[1],2)
      p.line(foot-2,h,foot+2,h-1,ice[2])
    }
    p.orb(x,y,5,5,slate)
    shape(p,x,y,slate[0],[-5,1],[-6,-4],[-3,-7],[3,-5],[4,2],[0,4])
    shape(p,x,y,ice[0],[-5,0],[-5,-4],[-3,-6],[2,-4],[3,1],[0,3])
    p.line(x-4,y-4,x+1,y-5,ice[2],2)
    p.line(x-4,y-3,x-2,y+1,ice[1])
    p.dot(x,y,white)
  }
  p.orb(x+2,y,7,6,slate)
  p.eye(x+5,y-1,frost,s.blink)
  for(const d of [-1,1]) {
    blade(p,x+7,y+d*3,x+12,y+d*(1+4*s.wind),2,ice)
    p.line(x+2,y-4,x+4+d*6,y-11+2*sin(s.phase+d),ice[1])
    p.dot(x+4+d*6,y-11+2*sin(s.phase+d),white)
  }
}

export default [
  mimic, scorpion, cobra, (p,s)=>raptor(p,s,false), scarab, (p,s)=>beast(p,s,'hound'),
  (p,s)=>beast(p,s,'ram'), (p,s)=>raptor(p,s,true), golem, (p,s)=>beast(p,s,'leopard'), bat, centipede
]
