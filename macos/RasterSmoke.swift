import JavaScriptCore

// Check accelerated paths against the pixel rules used by the replay renderer.
func checkCombatRaster() throws {
    guard let js = JSContext() else { throw GameError("Raster test context") }
    installRaster(js)
    let result = js.evaluateScript("""
    (() => {
      const blend = (a,b,k) => {
        let out = 0xff000000;
        for (let bit = 0; bit < 24; bit += 8) {
          const v = (a >>> bit) & 255, w = (b >>> bit) & 255;
          out |= Math.round(v + (w-v)*k) << bit;
        }
        return out >>> 0;
      };
      const base = 0xff390c67;
      const src = Uint32Array.from({length:320*180}, (_,i) => Math.imul(i, 0x91234567));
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
