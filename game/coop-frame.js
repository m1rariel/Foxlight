// Fixed 512×288 RGBA surface, differences in TCP order.
// Four printable digits per RGB value, '-' for unchanged and '~' for solid runs.
const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const codes=new Int16Array(128).fill(-1);
for(let i=0;i<64;i++) codes[digits.charCodeAt(i)]=i;
function triple(n) {
  return digits[n>>12]+digits[(n>>6)&63]+digits[n&63];
}
export function encodeFrame(pixels,previous) {
  let out='';
  for(let i=0;i<pixels.length;) {
    const color=pixels[i];
    let j=i+1;
    if(color===previous[i]) {
      while(j<pixels.length && pixels[j]===previous[j])j++;
      out+='-'+triple(j-i);
    } else {
      while(j<pixels.length && pixels[j]===color)j++;
      if(j-i>1)out+='~'+triple(j-i);
      out+=digits[(color>>>18)&63]+triple(color&262143);
    }
    i=j;
  }
  return out;
}
export function decodeFrame(line,pixels) {
  let i=0,p=0;
  function read(n) {
    let v=0;
    for(let k=0;k<n;k++) {
      const d=codes[line.charCodeAt(p++)];
      if(!(d>=0))throw Error('Invalid pixel');
      v=v*64+d;
    }
    return v;
  }
  while(p<line.length) {
    const tag=line[p];
    let n=1;
    if(tag==='-' || tag==='~') {
      p++;
      n=read(3);
      if(!n || i+n>pixels.length)throw Error('Invalid run');
    }
    if(tag!=='-') {
      const color=read(4)|0xff000000;
      if(n===1)pixels[i]=color;
      else pixels.fill(color,i,i+n);
    }
    i+=n;
  }
  if(i!==pixels.length)throw Error('Incomplete frame');
}
