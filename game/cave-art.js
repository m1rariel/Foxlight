import { caveLights } from './cave-light.js';
import { layers } from './assets/rock-layers.js';
import { landscapeAt } from './biomes.js';
import { sandstoneWall } from './sandstone.js';
import { pal, surface, mix, mod, rgb } from './art.js';
import { hash } from './strata.js';
import { sprites } from './assets/minerals.js';

const styles = {
  valley: { layer:33, rock:'321f32 512c39 713c3c', rim:'c4df71 679645 352438' },
  jungle: { layer:66, wall:'0c1421 112435 15323c 1a4244', rock:'162d34 203c3c 31524a 395840 436649 536b4a 597e54 6d9256 84a95d', rim:'cef085 679548 192733' },
  mushroom: { layer:98, rock:'241b38 39294d 53395c 72517a', rim:'e1aecf 9468a4 2b1c3d' },
  sky: { layer:61, rock:'383655 514f74 706c95 9392af a9a8bf', rim:'e5f4ce 9aaa90 393452' },
  desert: { layer:55, wall:'170f20 2a1726 402032 552939', rock:'77404a 9b5345 b36a49 c77a4b d79353 e3a959 efc577', rim:'ffeda1 dc9d59 603448' },
  sandstone: { layer:55,
    rock:'58283a 793a3c 93473b b75d3e d37d47 e39a56 f4c379', rim:'ffdc8d dc934e 502338',
    wall:'130f21 301929 522738 754039', ceiling:'552637 823939 b3633a',
    gem:'562237 a44132 e87a34 ffbc57 fff3b0', glow:'ff9a39',
  },
  crystal: { layer:33,
    rock: '151128 251d39 342945', rim: 'a98ab5 76628e 312641',
    wall: '050519 09081b 0b0a20 110d27', ceiling: '18132f 261f47 34275c',
    gem: '251940 643d9a a469f1 dfa2ff fff1ff', glow: 'ad54fc',
  },
  frost: { layer:83,
    rock: '18213b 213351 304969 425f81 5983a3 88b8cf b3e7ed', rim: 'dcffff 8dcce6 273351',
    wall: '0c142b 101e38 15284b 20355b 274467 33567b 476e94', ceiling: '203553 3b6481 5787a4',
    gem: '162749 32618c 54b7da 99edff efffff', glow: '58beff',
  },
  depths: { layer:35,
    rock: '1f101f 361828 592233', rim: 'ff9260 a44e40 311829',
    wall: '160e20 200f24 2c1126 391426 471828 5f202c 802934 983b34 b14d37', ceiling: '21101f 371a28 532233',
    gem: '340f24 93253d ea482b ff9b33 ffe288', glow: 'ff4d12',
  },
};
const mineralPalette = colors => [0, ...pal(colors)];
const normal = mineralPalette('121932 135079 2094ae 4ae5db e3fffc');
const rare = mineralPalette('441339 93325d f18127 ffd14e fffbd7');
const cache = new Map();
const wood = pal('000000 241621 32202a 41222a 502931 663633 7f4739 98563e ad704c c78d55 d5a775 f7e1ad');

function sheet(biome) {
  if (cache.has(biome)) return cache.get(biome);
  const style = styles[biome], rock = pal(style.rock), rim = pal(style.rim);
  const wall = pal(style.wall || '100c1e 171228 231b31 302037');
  const ceiling = pal(style.ceiling || '171228 231b31 302037');
  const front = surface(224,144), back = surface(224,144), soil = surface(224,144);
  const eaves = surface(224,16);
  for (let y=0;y<144;y++) for (let x=0;x<224;x++) {
    // Stagger the library patches. Blend the two overlapping margins,
    // never reflect the same rock around a four-way junction.
    const tx = mod(x+Math.round(8*Math.sin(y*Math.PI/72)),224);
    const ty = mod(y+Math.round(8*Math.sin(x*Math.PI/112)),144);
    const u = tx%112, v = ty%72;
    const sample = (layer,palette) => {
      const row = j => u>=25 ? palette[layer[j][u]] :
        mix(palette[layer[j][112+u]],palette[layer[j][u]],u/25);
      return v>=17 ? row(v) : mix(row(v+72),row(v),v/17);
    };
    const tone = Number(layers[98][v][u]);
    const color = sample(layers[style.layer],rock);
    front.p(x,y,mix(color,rock[0],(3-tone)*.055));
    const earth = Number(layers[37][v][u]);
    const loam = biome==='valley' ? 'b65739' : rim[1];
    soil.p(x,y,mix(color,loam,.12 + earth*.14));
    let bg = sample(layers[98],wall);
    if (biome==='frost') bg = mix('060a1c',sample(layers[style.layer],wall),.54);
    if (biome==='depths') {
      const volcanic = Number(layers[72][v][u]);
      if (volcanic) bg = mix('090716',wall[volcanic-1],.51);
    }
    back.p(x,y,bg);
    if (y<16) {
      const n = Number(layers[biome==='frost'?34:100][y][Math.min(x,223-x)]);
      if (n) eaves.p(x,y,ceiling[n-1]);
    }
  }
  const value = {
    biome, front, back:biome==='sandstone' ? sandstoneWall(back) : back, soil, eaves, rim,
    gem:style.gem && mineralPalette(style.gem), glow:style.glow,
  };
  cache.set(biome,value);
  return value;
}

// Blend textures at boundaries and corners without changing logical biomes.
function materials(g,x,y,biome) {
  const base = sheet(biome);
  if (!g.map.biomeAt || y<0) return [[base,1]];
  const sample = (i,j) => landscapeAt(g,x+i*16,Math.max(0,y+j*16));
  if (sample(-5,-5)===biome && sample(6,-5)===biome &&
      sample(-5,6)===biome && sample(6,6)===biome) {
    // Sandstone descends from above. Its curved tip can enter the top
    // edge of a crystal patch without reaching either corner.
    let uniform = true;
    if ((biome==='crystal' || biome==='sandstone') && g.map.biomeAt(x+96,0)==='desert') {
      const edge=biome==='crystal' ? -5 : 6;
      for (let i=-4;i<=5 && uniform;i++) uniform = sample(i,edge)===biome;
    }
    if (uniform) return [[base,1]];
  }
  // Four overlapping triangular filters. Neighbours share the same two
  // edge samples, even at a junction of three or more materials.
  const weights = new Map();
  for (let j=-5;j<=6;j++) for (let i=-5;i<=6;i++) {
    const key = sample(i,j);
    if (!weights.has(key)) weights.set(key,[0,0,0,0]);
    const w=weights.get(key);
    const l=6-Math.abs(i), r=6-Math.abs(i-1), t=6-Math.abs(j), d=6-Math.abs(j-1);
    w[0]+=l*t; w[1]+=r*t; w[2]+=l*d; w[3]+=r*d;
  }
  let sum = 0;
  return Array.from(weights,([key,corners])=>{
    const w=corners[0]+corners[1]+corners[2]+corners[3];
    return [sheet(key),w/(sum+=w),w,corners];
  });
}

function transition(b,blend,key,sx,x,y,cover) {
  const sy=y+b.offsetY, start=Math.max(0,-sx), end=Math.min(16,b.w-sx);
  const layers=blend.map(([source,,,w])=>{
    const img=source[key];
    return {img,w,u:mod(x,img.w),v:mod(y,img.h)};
  });
  for (let i=Math.max(0,-sy);i<Math.min(16,b.h-sy);i++) {
    for (const layer of layers) {
      const {img,w,u,v}=layer;
      layer.offset=((v+i)%img.h)*img.w+u;
      layer.left=w[0]*(16-i)+w[2]*i;
      layer.right=w[1]*(16-i)+w[3]*i;
    }
    let dst=(sy+i)*b.w+sx+start;
    for (let j=start;j<end;j++,dst++) {
      let red=0, green=0, blue=0;
      for(const layer of layers) {
        const weight=layer.left*(16-j)+layer.right*j;
        const pixel=layer.img.data[layer.offset+j];
        red+=(pixel&255)*weight;
        green+=((pixel>>8)&255)*weight;
        blue+=((pixel>>16)&255)*weight;
      }
      // Each filter sums to 36²; the two interpolation axes each sum to 16.
      const scale=1/(36*36*16*16);
      const color=rgb(Math.round(red*scale),Math.round(green*scale),Math.round(blue*scale));
      b.data[dst]=cover ? mix(color,b.data[dst],cover) : color;
    }
  }
}

function section(b, image, sx, y, x, weight=1) {
  const start = Math.max(0,-sx), end = Math.min(16,b.w-sx);
  const sy = y + b.offsetY;
  if (start>=end || sy<=-16 || sy>=b.h) return;
  const u = mod(x,image.w);
  if(globalThis.nativeStrata && Number.isInteger(sx) && Number.isInteger(sy)) {
    if(image.plane===undefined) image.freezeLayer();
    if(image.plane>=0 && globalThis.nativeStrata(b.data,b.w,b.h,image.plane,sx,sy,u,mod(y,image.h),weight)) return;
  }
  for (let i=Math.max(0,-sy);i<Math.min(16,b.h-sy);i++) {
    let dst = (sy+i)*b.w + sx + start;
    const row = mod(y+i,image.h)*image.w;
    for (let j=start;j<end;j++,dst++) {
      const pixel = image.data[row + (u+j)%image.w];
      if (pixel) b.data[dst] = weight===1 ? pixel : mix(b.data[dst],pixel,weight);
    }
  }
}

// Faceted crystals vary in height, tilt, count and placement within a shelf.
function cluster(b,sx,y,n,gem,height) {
  const count = 2 + (n>>>12)%4;
  for (let i=0;i<count;i++) {
    const t = hash(n,i,7);
    const x = sx+3+Math.round(i*9/(count-1)), lean = (t%5)-2;
    const h = i===1 ? height : Math.floor(height*(.35+(t>>>8)%50/100));
    const r = h>13 ? 3 : 2;
    for (let j=0;j<h;j++) {
      const cx = x+Math.round(lean*j/h);
      const w = Math.min(r,h-j-1);
      b.r(cx-w,y-1-j,2*w+1,1,gem[1]);
      if (w) {
        b.r(cx-w+1,y-1-j,w,1,gem[j>h*.64 ? 4 : 3]);
        b.r(cx+1,y-1-j,w-1,1,gem[2]);
      }
      if (j>=h-3) b.p(cx,y-1-j,gem[5]);
    }
  }
}

function timber(b,sx,y,post) {
  b.r(sx,y,16,6,'261722');
  b.r(sx,y+1,16,3,'894a39');
  b.r(sx,y+1,16,1,'c88858');
  if (!post) return;
  for (let j=0;j<76;j++) {
    const row = layers[99][26+Math.floor(j*51/76)];
    for (let i=-20;i<=20;i++) {
      const n = parseInt(row[86+i],12);
      if (n) b.p(sx+8+i,y+4+j,wood[n]);
    }
  }
}

export function paintStrata(b,g,biome,sx,x,y,front,back,at,lights,posts,cover=0) {
  // The camera margin is for lights and overhanging scenery. Background
  // cavities can emit crystals or posts, and ore casts light beyond its tile.
  if (front && front!=='ore' && front!=='rareOre') {
    const sy=y+b.offsetY;
    if (sx<=-16 || sx>=b.w || sy<=-16 || sy>=b.h+(front==='dirt'?4:0)) return;
  }
  const cx=x>>4, cy=y>>4;
  const n = hash(g.mapSpec?.seed || 0,cx,cy);
  if (biome==='crystal') biome = landscapeAt(g,x,y);
  let {gem,glow} = sheet(biome);
  const key = !front ? 'back' : front==='dirt' ? 'soil' : 'front';
  const blend = materials(g,x,y,biome);
  if (blend.length===1) section(b,blend[0][0][key],sx,y,x,1-cover);
  else transition(b,blend,key,sx,x,y,cover);
  if (!front) {
    if (!back || !gem || cy<26) return;
    const floor = at(x,y+16), roof = at(x,y-16);
    const support = g.map.tunnels?.(cx,cy);
    if (roof && support>=2) {
      const post = support===3 && at(x,y+80) && [1,2,3,4].every(i=>!at(x,y+i*16));
      posts.push([sx,y,post]);
      return;
    }
    const sandy = blend.length>1 && blend.some(([source])=>source.biome==='sandstone');
    if (roof) {
      if (sandy) for (const [source,weight] of blend) section(b,source.eaves,sx,y,x,weight);
      else section(b,sheet(biome).eaves,sx,y,x);
    }
    // Both sides use the same crystal silhouettes. Tint even the glow
    // through the transition so the lights do not form a hard dividing line.
    if (sandy) {
      const minerals = blend.filter(([source])=>source.gem);
      if (minerals.length===2) {
        const [[first,,wa],[second,,wb]] = minerals;
        const t = wb/(wa+wb);
        gem = first.gem.map((color,i)=>i ? mix(color,second.gem[i],t) : 0);
        glow = mix(first.glow,second.glow,t);
      }
    }
    if (floor && !roof && n%7===0 && g.map.baseAt(x,y+16,'front')) {
      const h = 8+(n>>>9)%20;
      cluster(b,sx,y+16,n,gem,h);
      lights.push([sx+8,y+13-(h>>1),36+h,glow,.34]);
      lights.push([sx+8,y+13-(h>>1),13,glow,.39]);
    } else if (roof && !floor && n%13===1) {
      b.stamp(sx,y,sprites.icicle,gem,!!(n&256));
      lights.push([sx+8,y+5,28,glow,.23]);
    }
    return;
  }
  const rim = blend[0][0].rim.slice();
  for (let i=1;i<blend.length;i++) for (let j=0;j<3;j++)
    rim[j] = mix(rim[j],blend[i][0].rim[j],blend[i][1]);
  if (!at(x,y-16)) {
    if (cover && front==='dirt') {
      rim[0] = mix(rim[0],'9db94b',cover);
      rim[1] = mix(rim[1],'547337',cover);
    }
    b.r(sx,y,16,4,rim[1]);
    b.r(sx,y,16,1,rim[0]);
    b.r(sx+(n%9),y+3,5,2,rim[1]);
    if (front==='dirt' && y===g.map.ground(x) && biome!=='desert' && biome!=='frost') {
      for (let i=0;i<6;i++) {
        const h = 1+((n>>>(i*3))&3);
        b.r(sx+((n>>>(i*4))%16),y-h,1,h+1,rim[i%2]);
      }
    }
  }
  if (!at(x-16,y)) b.r(sx,y,2,16,rim[1]);
  if (!at(x+16,y)) b.r(sx+14,y,2,16,rim[2]);
  if (!at(x,y+16)) b.r(sx,y+13,16,3,rim[2]);
  if (front==='ore' || front==='rareOre') {
    const rich = front==='rareOre';
    b.stamp(sx,y,sprites[front],rich?rare:normal,!!(n&128));
    if (!b.mineSight) lights.push([sx+8,y+8,10,rich?'ffbb34':'41dcff',.12]);
  }
}

export function finishStrata(b,lights,posts,at,cam=0) {
  for (const post of posts) timber(b,...post);
  if (at) caveLights(b,lights,at,cam);
  else for (const light of lights) b.glow(...light);
}
