import { Screen } from './art.js';

// Sample at pixel centres in both directions so the scenery survives a round
// trip exactly. World-space input always stays in the original coordinates.
function indices(from,to) {
  return Int32Array.from({length:to},(_,i)=>Math.floor((i+.5)*from/to));
}
function resize(src,dst,xs,ys) {
  if(globalThis.nativeResize?.(src.data,src.w,src.h,dst.data,dst.w,dst.h))return;
  let i=0;
  for(let y=0;y<dst.h;y++) {
    const row=ys[y]*src.w;
    for(let x=0;x<dst.w;x++) dst.data[i++]=src.data[row+xs[x]];
  }
}

export function interfaceLayer() {
  let layer, upX,upY,downX,downY;
  return (b,app,paint,background=true)=>{
    const fontHeight=app.fontHeight??7;
    if(!app.scale || app.scale===100 || ['blueprint','circuit'].includes(app.mode)) {
      const previous=b.fontHeight;
      b.fontHeight=fontHeight;
      try {return paint(b,1,1);} finally {b.fontHeight=previous;}
    }
    const w=Math.round(b.w*100/app.scale),h=Math.round(b.h*100/app.scale);
    if(layer?.w!==w || layer.h!==h || downX.length!==b.w || downY.length!==b.h) {
      layer=new Screen(w,h);
      upX=indices(b.w,w); upY=indices(b.h,h);
      downX=indices(w,b.w); downY=indices(h,b.h);
      // A one-pixel stroke may fall between samples. Project it onto the
      // source pixel actually read for its destination, only for small text.
      layer.textX=upX.map(x=>downX[x]);
      layer.textY=upY.map(y=>downY[y]);
    }
    layer.fontHeight=fontHeight;
    const {px,py}=app;
    app.px=downX[Math.floor(px)]??-1;
    app.py=downY[Math.floor(py)]??-1;
    if(background)resize(b,layer,upX,upY);
    try { paint(layer,w/b.w,h/b.h); }
    finally { app.px=px; app.py=py; }
    resize(layer,b,downX,downY);
    // Multiply before dividing, as in indices(). Pre-rounding the ratio
    // can push an exact pixel-centre boundary into the next cell.
    const edge=(x,to,from)=>Math.ceil(Math.ceil(x)*to/from-.5);
    app.hits=app.hits.map(hit=>{
      const x=edge(hit.x,b.w,w),y=edge(hit.y,b.h,h);
      return {...hit,x,y,w:edge(hit.x+hit.w,b.w,w)-x,h:edge(hit.y+hit.h,b.h,h)-y};
    });
  };
}
