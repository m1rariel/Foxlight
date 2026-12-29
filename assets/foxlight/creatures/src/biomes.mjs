import { stride } from './stride.mjs';

const facets=(b,x,y,n,palette)=>{
  b.poly([[x-n,y],[x-n+2,y-n],[x+1,y-n-3],[x+n,y-n+3],[x+n,y],[x,y+3]],palette[0]);
  b.poly([[x-n+2,y-n],[x+1,y-n-3],[x+3,y-4],[x-n,y]],palette[1]);
  b.poly([[x+1,y-n-3],[x+n,y-n+3],[x+3,y-4]],palette[2]);
};

const crystal=['304b79','55bfd1','d6fff4'], fire=['251e35','83364d','ff9676'], sky=['4665a0','9ed7ed','fff6d7'];
const sway=s=>Math.round(2*Math.sin(s.phase)), floating=s=>-10+Math.round(4*Math.sin(s.phase));
const feet=(b,s,x,y,toe,color,phase)=>{
  const p=stride(s,phase,4);
  b.line(x,y,x+p.dx+toe,y+6-p.up,color,3);
  b.rect(x+p.dx+toe-2,y+5-p.up,5,2,color);
};
const points=(b,x,y,s,k)=>{
  for(let i=0;i<4;i++){
    b.dot(x+(i*7+s.i*3)%28-14,y-(i*5+s.i)%13,k);
  }
};

function crystalCrab(b,s) {
  const y=-14+Math.round(2*sway(s)*s.walk);
  for(const d of [-1,1])for(let i=0;i<3;i++)feet(b,s,d*(6+i*3),-8,d*3,crystal[i%2],i*3+(d>0?3:0));
  facets(b,-4,y+6,14,crystal);
  facets(b,2,y+3,7,['524d87','a18ed9','f2e5ff']);
  for(const d of [-1,1]){
    const x=(d===1?17:-16)+Math.round(d*8*s.hit),u=y-4+d*sway(s);
    b.line(d*7,y,x,u,crystal[1],4);
    b.poly([[x-4,u+5],[x-4,u-4],[x+6,u-7],[x+4,u],[x+7,u+3],[x+2,u+7]],crystal[2]);
  }
  b.eye(6,y-2,'ffd789',s.blink);
}
function prismMoth(b,s) {
  const y=floating(s)-5, flap=Math.round(Math.sin(s.phase)*5+(1-s.wind)*4);
  for(const d of [-1,1]){
    b.poly([[0,y],[d*11,y-8-flap],[d*20,y-11-flap],[d*18,y+3],[d*8,y+5]],d===1?'7795dd':'6459ab');
    b.poly([[d*7,y-3],[d*17,y-8-flap],[d*15,y+1]],d===1?'7bffdf':'ffc1fe');
    b.line(d*4,y+2,d*10,y+5,'efe3ff',2);
  }
  b.oval(0,y,7,3,'715599');b.eye(4,y,'dcfff0',s.blink);
  b.line(4,y-2,9,y-8,'f2dcff');points(b,14,y+3,s,'aaffef');
}
function glassSpider(b,s) {
  const y=floating(s)-6, reach=Math.round(s.hit*7);
  for(const d of [-1,1])for(let i=0;i<4;i++){
    const x=d*(10+i*3)+sway(s);
    b.line(d*4+i-1,y,x,y-6+i+reach,'70a6bd');
    b.line(x,y-6+i+reach,x+d*4,y-11+i+reach,'cbfff5');
  }
  b.line(-3,y,0,y-24,'8caeff');
  facets(b,-4,y+4,8,['41537b','8cbecc','d7fff8']);
  b.oval(6,y,5,4,'5e85a1');
  b.dot(8,y-1,'fff5aa');b.dot(9,y+1,'d7fff8');
}
function eye(b,s,abyss) {
  const y=floating(s)-7, rim=abyss?'4c264c':'36568d', iris=abyss?'cd6ff7':'74efec';
  if(abyss){
    // A horned, hanging orb. The tendrils tighten during the beam warning.
    for(const d of [-1,1]){
      b.poly([[d*5,y-9],[d*15,y-21],[d*14,y-4]],rim);
      b.line(d*10,y-11,d*14,y-18,iris,1);
    }
    for(const d of [-1,1]){
      const u=-22+Math.round(4*s.wind), v=y-5+d*5;
      const curl=Math.round(2*Math.sin(s.phase+d));
      b.line(-9,y-3,u,v+curl,rim,3);
      b.line(u,v+curl,u-4,v+curl-3,iris,1);
    }
    b.oval(0,y-3,16,11,rim);
  }else b.poly([[-17,y-4],[-11,y-12],[8,y-13],[18,y],[10,y+8],[-9,y+8]],rim);
  b.oval(0,y-2,14,7,abyss?'9050b0':'a6e3ed');
  b.oval(4,y-2,7,7,iris);
  b.oval(5,y-2,Math.max(1,4-Math.round(3*s.wind)),6,'281d43');
  b.oval(3,y-5,2,2,'fff4f7');
  for(let i=0;i<4;i++) b.dot(-13+i*7,y-12+Math.round(Math.sin(s.phase+i)*4),iris);
  if(s.hit>.2)b.line(11,y-2,19+Math.round(16*s.hit),y-2,iris,2);
}
function livingGeode(b,s) {
  const lifted=s.clip==='move'||s.wind||s.hit, y=lifted?-11+sway(s):-10+sway(s);
  if(lifted)for(const d of [-1,1])feet(b,s,d*7,-8,d*4,'475276',d===1?0:6);
  facets(b,0,y+4,14,['36314e','645378','a794bc']);
  facets(b,-4,y-4,8,['633e86','ab6dc8','f5caff']);
  facets(b,8,y-1,5,crystal);
  if(lifted)b.line(3,y+2,12+Math.round(5*s.hit),y+3,'e5fff4',2);
}
function spirit(b,s,kind) {
  const y=floating(s)-12;
  const [shade,body,edge]=kind==='shadow'?['2b2349','55417b','c9a1ed']:
    kind==='storm'?['3b568c','6b9dc4','e4f5fb']:['37263d','84627e','f4bdc9'];
  b.poly([[-12,y+2],[-10,y-9],[0,y-14],[10,y-9],[13,y],
    [17,y+7],[6,y+6],[-4,y+10+sway(s)],[-21,y+5]],shade);
  b.poly([[-9,y-5],[0,y-12],[9,y-5],[8,y+2],[-6,y+6],[-13,y+7]],body);
  b.oval(3,y-4,5,3,edge);
  b.dot(4,y-4,shade);b.dot(7,y-4,shade);
  if(kind==='weeping') {
    b.line(4,y-2,2,y+4,edge);b.line(7,y-2,8,y+4,edge);
    b.oval(7,y,2,2,shade);
  } else if(kind==='storm')b.poly([[-3,y],[-7,y+7],[-1,y+6],[-4,y+13],[6,y+4],[1,y+3],[6,y]],'ffdf85');
  else b.line(10,y,17+s.hit*10,y-6,edge,2);
  points(b,-8,y+8,s,edge);
}
function ashImp(b,s) {
  const y=-12+sway(s);
  for(const d of [-1,1])feet(b,s,d*5,-8,2,fire[1],d<0?0:6);
  b.line(-8,y+3,-18,y-1+sway(s),fire[0],3);
  b.poly([[-8,y+3],[-8,y-7],[1,y-12],[9,y-8],[9,y+4],[1,y+8]],fire[1]);
  b.poly([[-7,y-8],[-10,y-18],[-3,y-12],[4,y-12],[8,y-17],[9,y-8]],'343044');
  b.eye(7,y-6,'ffa87d',s.blink);
  const claw=12+Math.round(s.hit*14);
  b.line(5,y+1,claw,y+2,'993b50',4);
  b.line(claw,y+2,claw+4,y-3,'ffd5c0',2);
  points(b,-6,y-2,s,'67536d');
}
function armor(b,s,kind) {
  const marble=kind==='auto'||kind==='guard';
  const p=marble?sky:fire;
  const y=(kind==='guard'?floating(s)-13:-17+sway(s));
  if(kind==='guard') {
    const wing=Math.round(4*Math.sin(s.phase));
    b.poly([[-5,y+5],[-24,y-11-wing],[-14,y-8],[-22,y+3],[-10,y+2]],'81bcd8');
    b.line(-9,y+3,-20,y-7-wing,'e0f3ff',2);
    b.line(-7,y+8,-1,y+13,'e5d6aa',3);
  } else for(const d of [-1,1])feet(b,s,d*6,-8,d*2,p[0],d<0?0:6);
  b.poly([[-11,y-7],[8,y-7],[14,y-1],[9,y+10],[-8,y+10],[-13,y]],p[0]);
  b.poly([[-10,y-6],[9,y-5],[9,y+5],[-6,y+7]],p[1]);
  b.rect(-6,y-17,12,10,p[0]);b.rect(-5,y-16,11,5,p[2]);
  b.line(0,y-11,8,y-11,marble?'5baae4':'ff7155',2);
  const mark=s.wind>.3||s.hit>.3?(marble?'fff3ac':'fff4b2'):p[2];
  b.line(-1,y-4,3,y+1,mark);b.line(3,y+1,-1,y+5,mark);b.line(-1,y+5,-1,y-4,mark);
  const x=11+Math.round(s.hit*13), wy=y+3-Math.round(16*s.wind);
  b.line(7,y-1,x,wy,p[1],5);
  if(kind==='auto') {b.oval(x+2,wy,8,6,p[0]);b.oval(x+3,wy-1,6,4,p[2]);}
  if(kind==='guard') {b.line(x-12,wy+2,x+10,wy-3,'ab7e47',2);b.poly([[x+7,wy],[x+10,wy-7],[x+19,wy-7]],'ffde8c');}
  if(kind==='knight') {
    const sx=x+Math.round(15*s.hit),sy=wy-15+Math.round(13*s.hit);
    b.line(x,wy,sx,sy,'c84352',7);b.line(x,wy,sx,sy,'ffad78',3);
    b.line(x-4,wy-1,x+4,wy-1,'f5c985',2);
  }
}
function beast(b,s,deer) {
  const y=-13+sway(s)+Math.round(3*s.wind), p=deer?sky:fire;
  for(let i=0;i<4;i++)feet(b,s,(i<2?-10:8)+(i%2)*3,-8,i%2?1:-2,p[i%2],i*3);
  b.oval(-2,y,15,deer?7:6,p[0]);b.oval(-3,y-2,12,4,p[1]);
  b.line(-13,y,-20,y-4+sway(s),p[0],3);
  const x=deer?14:16+Math.round(5*s.hit), v=deer?y-10:y-4;
  b.line(7,y,x-3,v,p[1],deer?6:5);b.oval(x,v,7,4,p[0]);
  b.eye(x+2,v,'ffe5a0',s.blink);
  if(deer) {
    b.line(x,v-3,x-4,v-16,'ffdc91',2);b.line(x-3,v-12,x-10,v-17,'ffdc91');
    b.line(x+2,v-4,x+6,v-17,'fff2c4',2);b.line(x+5,v-12,x+10,v-15,'fff2c4');
    for(let i=0;i<4;i++)b.dot(-10+i*6,y-2+(i%2)*4,'fff1b4');
  } else {
    b.poly([[x-8,v-3],[x-8,v-11],[x-2,v-5]],p[1]);b.line(x+1,v+3,x+5,v+3,'e6beaa');
    if(s.wind>.2)b.poly([[x+5,v+2],[x+22,v-5+sway(s)],[x+15,v+4]],'352238');
  }
}
function caster(b,s,moon) {
  const y=-16+sway(s), p=moon?sky:fire;
  b.poly([[-10,y-7],[7,y-7],[11,y+9],[4,y+12],[-13,y+12]],p[0]);
  b.poly([[-7,y-7],[-1,y-4],[3,y+11],[-10,y+10]],p[1]);
  b.poly([[-8,y-8],[-6,y-18],[1,y-21],[9,y-14],[9,y-8],[1,y-6]],p[0]);
  if(moon) {b.oval(2,y-13,6,6,'fff0b0');b.oval(5,y-15,5,5,p[0]);}
  else {b.oval(3,y-12,5,4,'d3a695');b.dot(4,y-12,p[0]);b.dot(6,y-12,p[0]);}
  const x=15+Math.round(s.hit*7);
  b.line(7,y,x,y-4,p[1],4);
  b.line(x+2,y-16,x+2,-2,moon?'bcbcda':'654453',2);
  b.oval(x+2,y-17,4,4,moon?'ebebff':'ff8560');
  points(b,x+2,y-12,s,moon?'fff4c2':'ffb35e');
}
function cloudDrake(b,s) {
  const y=floating(s)-6, wing=Math.round(6*Math.sin(s.phase)), x=12+Math.round(6*s.hit);
  b.line(-3,y,-19,y+3+sway(s),'5f8eb3',4);
  b.poly([[-9,y],[-20,y-10-wing],[-10,y-11-wing],[1,y-1]],'a9d9eb');
  b.poly([[-3,y],[2,y-17+wing],[15,y-12+wing],[7,y+2]],'6ba2ce');
  b.oval(-2,y,12,5,'99c5d7');b.oval(x,y-3,9,5,'d5eef1');
  b.line(x-4,y-6,x-7,y-12,'fff5b5',2);b.eye(x+3,y-4,'ffcf7a',s.blink);
  b.line(x+3,y,x+9,y,'6081a3');
  if(s.wind||s.hit)points(b,x+10,y+1,s,'d9f8ff');
}

export default [crystalCrab,prismMoth,glassSpider,(b,s)=>eye(b,s,false),livingGeode,(b,s)=>spirit(b,s,'shadow'),
  ashImp,(b,s)=>eye(b,s,true),(b,s)=>armor(b,s,'knight'),(b,s)=>spirit(b,s,'weeping'),
  (b,s)=>beast(b,s,false),(b,s)=>caster(b,s,false),
  (b,s)=>armor(b,s,'guard'),(b,s)=>spirit(b,s,'storm'),cloudDrake,(b,s)=>armor(b,s,'auto'),
  (b,s)=>beast(b,s,true),(b,s)=>caster(b,s,true)];
