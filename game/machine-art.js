// The last row of the inset belongs to the circuit status light.
// Lowercase accents appear only while powered.
const sprites = {
  pump: [
    '..GGGGG...',
    '....S.....',
    '..IISSSSS.',
    '..SBBBS.SS',
    '..SBWBS.aa',
    'SSSBBBS...',
    'S.SSSSS.a.',
    'S..G.G..bb',
    '..GGGGG...',
  ],
  water: [
    '....WW....',
    '...WABB...',
    '...WABB...',
    '..AWAABB..',
    '.AWAAABBB.',
    '.AWAAABBB.',
    '.BAAAABBB.',
    'b.BBBBBB.b',
    '.aa.ww.aa.',
  ],
  harvest: [
    '....GG....',
    '.GG.GG.GG.',
    '..GGSSGG..',
    'g...SS...g',
    '.GG.SS.GG.',
    '..GGSSGG..',
    '....SS..ww',
    '.LLLLLLLw.',
    '..DDDDDD..',
  ],
  sorter: [
    '...GGGG...',
    '...GIIG...',
    '...GGGG...',
    '....SS....',
    '..SSSSSS..',
    '.SS....SS.',
    'LLLL..AAAA',
    '.LL....AA.',
    'g..g..w..w',
  ],
  furnace: [
    '......SS..',
    '.IIIIISSS.',
    'SSSGGGGSSS',
    'SGG..r.GGS',
    'SG..rr..GS',
    'SG.rorr.GS',
    'SG.royr.GS',
    'SSGGrrGGSS',
    'GGSSSSSSGG',
  ],
};

const idle = {
  S:'a08a91', I:'ffeac4', G:'d99959', B:'426292', A:'679ec4', W:'c4ecff',
  L:'86ae78', D:'56765d',
};
const powered = {
  ...idle, S:'ccb5ac', G:'ffcf77', B:'1c76bc', A:'63caff', L:'91ffc0',
  a:'78ccf4', b:'36a2e0', w:'e5fbff', g:'ffe066', r:'ee502b', o:'ffae35', y:'fff8d6',
};

export function paintMachine(b,n,x,y) {
  if (!Object.hasOwn(sprites,n.kind)) return false;
  const rows = sprites[n.kind], palette = n.on ? powered : idle;
  for (let j=0;j<rows.length;j++) {
    const row = rows[j];
    for (let i=0;i<row.length;) {
      const start = i, key = row[i++];
      while (row[i] === key) i++;
      if (palette[key]) b.r(x+3+start,y+3+j,i-start,1,palette[key]);
    }
  }
  return true;
}
