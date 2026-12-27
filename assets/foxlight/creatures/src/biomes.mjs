import { stride } from './stride.mjs';

const facets=(b,x,y,n,palette)=>{
  b.poly([[x-n,y],[x-n+2,y-n],[x+1,y-n-3],[x+n,y-n+3],[x+n,y],[x,y+3]],palette[0]);
  b.poly([[x-n+2,y-n],[x+1,y-n-3],[x+3,y-4],[x-n,y]],palette[1]);
  b.poly([[x+1,y-n-3],[x+n,y-n+3],[x+3,y-4]],palette[2]);
};

const crystal=['304b79','55bfd1','d6fff4'];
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
function eye(b,s) {
  const y=floating(s)-7, rim='36568d', iris='74efec';
  b.poly([[-17,y-4],[-11,y-12],[8,y-13],[18,y],[10,y+8],[-9,y+8]],rim);
  b.oval(0,y-2,14,7,'a6e3ed');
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
function spirit(b,s) {
  const y=floating(s)-12;
  const [shade,body,edge]=['2b2349','55417b','c9a1ed'];
  b.poly([[-12,y+2],[-10,y-9],[0,y-14],[10,y-9],[13,y],
    [17,y+7],[6,y+6],[-4,y+10+sway(s)],[-21,y+5]],shade);
  b.poly([[-9,y-5],[0,y-12],[9,y-5],[8,y+2],[-6,y+6],[-13,y+7]],body);
  b.oval(3,y-4,5,3,edge);
  b.dot(4,y-4,shade);b.dot(7,y-4,shade);
  b.line(10,y,17+s.hit*10,y-6,edge,2);
  points(b,-8,y+8,s,edge);
}
export default [crystalCrab,prismMoth,glassSpider,eye,livingGeode,spirit];
