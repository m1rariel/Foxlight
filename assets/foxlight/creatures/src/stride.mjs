// One 12-frame cycle covers 14 pixels in the viewer. During stance subtract
// exactly the same rounded distance the root travels, including across wraps.
export const stridePixels=14;
const travel=i=>Math.round(i*stridePixels/12);

export function stride(s,offset,lift) {
  if(!s.walk) return {dx:0,up:0};
  const phase=(s.i+offset)%12;
  const swing=Math.max(0,(phase-6)/6);
  const dx=4+travel(s.i-phase)-travel(s.i)+Math.round(stridePixels*swing);
  return {dx,up:Math.round(lift*Math.sin(Math.PI*swing))};
}
