import JavaScriptCore

// Check accelerated paths against the pixel rules used by the replay renderer.
func checkCombatRaster() throws {
    guard let js = JSContext() else { throw GameError("Raster test context") }
    installRaster(js)
    let result = js.evaluateScript("""
    (() => {
      // Small lights used by pollen and station details, including clipped halos.
      for (const r of [3,4,6,9]) for (const x of [-1,11,22]) {
        const w=23,h=19,y=7;
        const pixels=Uint32Array.from({length:w*h},(_,i)=>Math.imul(i,0x7432abcf));
        const before=pixels.slice();
        nativeLight(pixels,w,h,x,y,r,0xff36c6ff,.31);
        for(let i=0;i<pixels.length;i++){
          const v=1-((i%w-x)**2+(Math.floor(i/w)-y)**2)/(r*r);
          const p=before[i],f=v*v*v;
          const channel=(shift,c)=>Math.min(255,((p>>>shift)&255)+f*(c*.31))|0;
          const expected=v<=0?p:(0xff000000|channel(0,255)|(channel(8,198)<<8)|(channel(16,54)<<16))>>>0;
          if(pixels[i]!==expected)throw Error("small light "+[r,x,i]);
        }
      }
      // Check clipped rectangles immediately below and at the tint table threshold.
      for(const rows of [31,32,33])for(const amount of [0,.34,.5,.62,1]){
        const w=67,h=35,color=0x2178cf;
        const src=Uint32Array.from({length:w*h},(_,i)=>Math.imul(i,0x7432abcf));
        const output=src.slice();
        nativeShade(output,w,h,-2,2,66,rows,color,amount);
        for(let i=0;i<src.length;i++){
          const y=Math.floor(i/w);
          let expected=src[i];
          if(i%w<64 && y>=2 && y<2+rows){
            expected=0xff000000;
            for(const shift of [0,8,16]){
              const a=src[i]>>>shift & 255,b=color>>>shift & 255;
              expected|=Math.round(a+(b-a)*amount)<<shift;
            }
          }
          if(output[i]!== (expected>>>0))throw Error("shade "+[rows,amount,i]);
        }
      }
      for(const [w,h] of [[1,1],[57,31],[512,288],[513,291],[512,883]]) {
        const input=Uint32Array.from({length:w*h},(_,i)=>Math.imul(i,0x7432abcf));
        for(const scale of [80,90]) {
          const u=Math.round(w*100/scale),v=Math.round(h*100/scale);
          const enlarged=new Uint32Array(u*v),output=new Uint32Array(input.length);
          if(!nativeResize(input,w,h,enlarged,u,v))throw Error("enlarge failed");
          for(let y=0;y<v;y++)for(let x=0;x<u;x++) {
            const src=Math.floor((y+.5)*h/v)*w+Math.floor((x+.5)*w/u);
            if(enlarged[y*u+x]!==input[src])throw Error("resize sampling "+[w,h,scale,x,y]);
          }
          if(!nativeResize(enlarged,u,v,output,w,h)||!input.every((pixel,i)=>output[i]===pixel))
            throw Error("resize round trip "+[w,h,scale]);
          // Adjacent UI pixels can differ even when the enlarged scenery did not.
          for(let i=0;i<enlarged.length;i++)enlarged[i]=i;
          if(!nativeResize(enlarged,u,v,output,w,h))throw Error("reduce failed");
          for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
            const src=Math.floor((y+.5)*v/h)*u+Math.floor((x+.5)*u/w);
            if(output[y*w+x]!==src)throw Error("reduce sampling "+[w,h,scale,x,y]);
          }
        }
      }
      const one=Uint32Array.of(42),guarded=Uint32Array.of(17,19);
      for(const bad of [new Uint8Array(4),guarded,guarded.subarray(1)]) {
        if(nativeResize(bad,1,1,one,1,1)||nativeResize(one,1,1,bad,1,1))
          throw Error("invalid resize buffer");
      }
      if(nativeResize(one,0,1,one,1,1)||nativeResize(one,1,1,one,16384,16384)||
         one[0]!==42||guarded[0]!==17||guarded[1]!==19)throw Error("resize guard");
      const blend = (a,b,k) => {
        let out = 0xff000000;
        for (let bit = 0; bit < 24; bit += 8) {
          const v = (a >>> bit) & 255, w = (b >>> bit) & 255;
          out |= Math.round(v + (w-v)*k) << bit;
        }
        return out >>> 0;
      };
      const base = 0xff390c67;
      // PixelFX composite reference values for transparent, translucent
      // and opaque pixels. A failed call must leave the color plane intact.
      {
        const colors=new Uint32Array(320*180), light=new Uint32Array(colors.length);
        colors.set([0,0x10203,0xfffcfafa,0x33005533,0x1ffffff,0x2a000000,0x7f090807,0x10000ff,0x7f402060,0xffffffff]);
        light.set([0x1100ee,0,0x90d02,0xff7000,0x7f2010,0x231244,0x884433,0xff0000,0x10001,0]);
        const expected=[0xee1200ff,0x10203,0xfffffffc,0xffff810a,0x7fff4222,0x448344ff,0x88ff8766,0xffff0001,0x7f422062,0xffffffff];
        for(const bad of [one,new Uint8Array(colors.byteLength),new Uint32Array(colors.length+1).subarray(1)])
          if(nativeWeatherLight(colors,bad)||nativeWeatherLight(bad,light)||colors[0]!==0)
            throw Error("invalid weather light buffer");
        if(!nativeWeatherLight(colors,light)||!expected.every((v,i)=>colors[i]===v)||light[0]!==0x1100ee)
          throw Error("weather light blend");
      }
      const src = Uint32Array.from({length:320*180}, (_,i) => Math.imul(i, 0x91234567));
      // Include wholly underground and tall, uneven views. Oversized limits
      // clip at the bottom of the destination, never at the source height.
      for (const mask of [new Uint32Array(3),Uint32Array.of(0,291,0xffffffff),
          Uint32Array.of(190,291,0xffffffff),new Uint32Array(3).fill(0xffffffff)]) {
        const w=3,h=883,dst=new Uint32Array(w*h).fill(base);
        if(!nativeWeather(dst,w,h,src,mask))throw Error("weather clipping unavailable");
        for(let i=0;i<dst.length;i++){
          const x=i%w,y=Math.floor(i/w);
          const c=src[Math.floor((y+.5)*180/h)*320+Math.floor((x+.5)*320/w)];
          if(dst[i]!== (y<mask[x]?blend(base,c,(c>>>24)/255):base))throw Error("weather clip "+i);
        }
      }
      for (const [w,h] of [[1,1],[57,31],[512,288],[721,393]]) {
        const dst = new Uint32Array(w*h).fill(base);
        const mask = Uint32Array.from({length:w}, (_,x) => (x*7+1)%(h+1));
        if (!nativeWeather(dst,w,h,src,mask)) throw Error("weather unavailable");
        for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
          const c=src[Math.floor((y+.5)*180/h)*320+Math.floor((x+.5)*320/w)];
          const expected=y<mask[x] ? blend(base,c,(c>>>24)/255) : base;
          if (dst[y*w+x]!==expected) throw Error("weather "+[w,h,x,y]);
        }
      }
      // Cover every byte alpha with independent RGB values on both sides.
      const stripe=Uint32Array.from({length:256},(_,i)=>(i<<24)|(Math.imul(i,0x5639ab)&0xffffff));
      const stripes=nativeUpload(stripe,256,1);
      for(const flip of [true,false]) {
        const original=Uint32Array.from(stripe,(_,i)=>0xff000000|Math.imul(i+1,0x738a55));
        const pixels=original.slice();
        nativeBlit(pixels,256,1,stripes,0,0,flip);
        for(let i=0;i<256;i++) {
          const s=stripe[flip?255-i:i];
          if(pixels[i]!==blend(original[i],s,(s>>>24)/255))throw Error("alpha "+[i,flip]);
        }
      }
      const rows = Uint32Array.of(
        0x1234,0,0,0, 0xff112233,0xff445566,0xff778899,0xff00aabb,
        0,0x80607080,0xff334455,0, 0x80332211,0x80332211,0x80332211,0x80332211,
        0x1234,0,0xff223344,0, 0,0,0x30443322,0xff991100);
      const layer = nativeUpload(rows,4,6);
      for (const dx of [-4,-3,-2,-1,0,1,2,3,4,5]) for (const dy of [-6,-5,-4,-1,0,2,5]) for (const flip of [false,true]) {
        const dst = new Uint32Array(25).fill(base);
        nativeBlit(dst,5,5,layer,dx,dy,flip);
        for (let y=0;y<5;y++) for (let x=0;x<5;x++) {
          const u=x-dx,v=y-dy;
          const c=u>=0 && u<4 && v>=0 && v<6 ? rows[4*v+(flip?3-u:u)] : 0;
          if (dst[y*5+x]!==blend(base,c,(c>>>24)/255)) throw Error("blit "+[x,y,dx,dy,flip]);
        }
      }
      // The terrain sheets are 224×144. Test solid rows, transparent margins,
      // holes, partial alpha, cuts at all four edges and both sheet seams.
      const terrain=Uint32Array.from({length:224*144},(_,i)=>{
        const x=i%224,y=Math.floor(i/224);
        if(y%4===1 && (x<5 || x>=219) || y%4===2 && x%7===0)return 0;
        return (y%4===3 ? 0x80000000 : 0xff000000) | (Math.imul(i,73473)&0xffffff);
      });
      const plane=nativeUpload(terrain,224,144), tile=new Uint32Array(23*21);
      for(const [u,v] of [[0,0],[16,32],[208,128],[221,141]])
        for(const x of [-15,-5,0,7,17,22]) for(const y of [-15,-3,0,5,20])
          for(const weight of [1,.75,.5,.25,.37,0]) {
            tile.fill(base);
            if(!nativeStrata(tile,23,21,plane,x,y,u,v,weight))throw Error("terrain unavailable");
            for(let i=0;i<tile.length;i++) {
              const dx=i%23-x,dy=Math.floor(i/23)-y;
              const p=dx>=0 && dx<16 && dy>=0 && dy<16 ? terrain[(v+dy)%144*224+(u+dx)%224] : 0;
              const expected=!p ? base : weight===1 ? p : blend(base,p,weight);
              if(tile[i]!==expected)throw Error("terrain "+[u,v,x,y,weight,i]);
            }
          }
      const sheet = Uint32Array.of(0,0xff567890,0xfffedcba,0xff112233,0,0xff219b20);
      const id = nativeUpload(sheet,3,2);
      const offset = new Uint32Array(20).subarray(1);
      if (nativeStrata(offset,19,1,id,0,0,0,0,1) ||
          nativeWeather(new Uint8Array(4),1,1,src,Uint32Array.of(1))) throw Error("invalid buffer");
      const crop = new Uint32Array(19*19);
      if (!nativeStrata(crop,19,19,id,17,-1,0,0,1) ||
          !nativeStrata(crop,19,19,id,17,18,0,0,1)) throw Error("cropped strata");
      for (let y=0; y<19; y++) for (let x=0; x<19; x++) {
        const row = y===18 ? 0 : y+1;
        const c = x<17 || row>=16 ? 0 : sheet[row%2*3+x-17];
        if (crop[y*19+x]!==c) throw Error("cropped strata "+[x,y]);
      }
      for (const weight of [1,.5,.13]) {
        const dst = new Uint32Array(19*11).fill(base);
        if (!nativeStrata(dst,19,11,id,-3,2,2,1,weight)) throw Error("strata unavailable");
        for (let y=0; y<11; y++) for (let x=0; x<19; x++) {
          const c = y<2 || x>=13 ? 0 : sheet[(y-1)%2*3+(x+5)%3];
          if (dst[y*19+x] !== (c ? blend(base,c,weight) : base)) throw Error("strata "+[x,y]);
        }
      }
      return true;
    })()
    """)
    if let error = js.exception { throw GameError(error.toString()) }
    guard result?.toBool() == true else { throw GameError("Combat raster") }
}
