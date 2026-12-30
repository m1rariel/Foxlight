import { huntGear } from './hunt-gear.js';

// The same 14 px stamps serve the pack, drops, displays and recipe previews.
// L/M/D are the three shades of the specimen. Gold and steel belong to its mount.
export const huntIcons = {};
export const huntPalettes = {};

const colors = {
  '#':'281f30', H:'fff9dc', g:'ffcd62', b:'b56736', t:'693c39',
  s:'b3cede', n:'596884', r:'cd4554', p:'ff9491',
};
const tones = {
  leaf:['d3f980','75ca64','388561'], amber:['ffe884','eea443','aa542f'],
  hide:['f2c99a','c58b61','794544'], bone:['fff0c1','e2c197','a5725a'],
  marsh:['aaffdf','44d5ae','217687'], wine:['ffadb3','d85574','823456'],
  iris:['efbcff','bd7cdf','674590'], ice:['d5ffff','74d9fa','467dc9'],
  dusk:['c6c5ff','8286d7','454479'], fire:['ffde72','ff7940','b03446'],
  cloud:['fcffff','bfdcf3','6d95be'], jade:['e7ffad','88de94','318686'],
};

// Each layer has a one-pixel ink border, including where the enamel meets metal.
function stamp(item, tone, layers) {
  const pixels = Array.from({length:14}, () => Array(14).fill('.'));
  for (const [left, top, rows] of layers) {
    // Mark all edges first so a border never covers an adjacent coloured pixel.
    const fill = [];
    for (const [j,row] of rows.entries()) {
      for (let i=0; i<row.length; i++) {
        if (row[i] === '.') continue;
        const x=left+i+1, y=top+j+1;
        pixels[y][x-1] = pixels[y][x+1] = '#';
        pixels[y-1][x] = pixels[y+1][x] = '#';
        fill.push([x,y,row[i]]);
      }
    }
    for (const [x,y,symbol] of fill) pixels[y][x] = symbol;
  }
  huntIcons[item] = pixels.map(row => row.join(''));
  const [L,M,D] = tones[tone];
  huntPalettes[item] = {...colors,L,M,D};
}

function leftEdge(rows) {
  const width = Math.max(...rows.map(row => row.length));
  return Math.floor((12-width)/2);
}

function material(item, tone, rows) {
  stamp(item,tone,[[leftEdge(rows),Math.floor((12-rows.length)/2),rows]]);
}

material('slimeGel','leaf',[
  '.......LL',
  '...LL.LHM',
  '..LHM..M',
  '..LMMLL',
  '.LHLLMMD',
  'LHLLMMMMD.L',
  'LLMMMLMMDMM',
  'MMLMMDDMMMD',
  '.DDDD..DDD',
]);
material('wildFur','hide',[
  '.L......L',
  '.LLL..LLM',
  '..MHLLLM',
  '.LHLMLLMD',
  'LMLMLMMMDM',
  '.MMLMMDMD',
  '..MMDMDD',
  '.LMLMMDMD',
  'LMMMDMMDDM',
  'MD.MDDM.DD',
  '...D..D',
]);
material('wingDown','cloud',[
  '.......L.L',
  '......LHLM',
  '....L.LHMM',
  '....LHHLMD',
  '..L.LHLMD',
  '..LLHLMMMD',
  '.MLHLMD',
  '.LHLMMD',
  '.LLMD',
  '.LM',
  'M',
]);
material('shellChip','wine',[
  '......LLM',
  '....LHLLMD',
  '..LLHLMMDM',
  'LLHLMMDDMM',
  'MLMMDDMMDD',
  'DMDMLMMD',
  '.DMLMMDD',
  '..DMD..D',
  '...D',
]);
material('spiritDust','iris',[
  '......H',
  '.....LHL',
  '..M...L',
  '........M',
  '....L.H',
  '..H.LLMML',
  '.LHLLMMMLM',
  'LLMLMMDDMMD',
  'MMDMDDDDDDM',
]);
material('boarTusk','bone',[
  '.....bbbtt',
  '....bggbbt',
  '.....LLMMD',
  '.....LHLMD',
  '.....LHLMD',
  '....LHLMM',
  '....LLMMD',
  '...LLMMD',
  'HLLLMM',
  '.MMD',
]);
material('marshPearl','marsh',[
  '....LLMM',
  '...LHLLMM',
  '...LLLMMD',
  '...MLMMMD',
  's...MDDD...s',
  'snn......nns',
  '.sHsssssssn',
  '..nsnssnsn',
  '....nnnn',
]);
material('spiralShell','iris',[
  '....LLL',
  '..LHLLLMM',
  '.LHMDDDDMM',
  '.LMDLLLMDM',
  'LMDLHMMMDMD',
  'LMDLMDMMDMD',
  'LMMDLMMDDMD',
  '.LMDDDDMMD',
  '..LMMMMMD',
  '....DDDDDDM',
]);
material('sunScute','amber',[
  '....LL',
  '...LHHM',
  '..LHLMMb',
  '.LHLMDMMb',
  '.LLDMMMMD',
  'LLMDMHHMMD',
  'MMDMMHLMDM',
  '.MDMMMMDM',
  '..DMMMDM',
  '...DMDM',
  '....DD',
]);
material('frostCore','ice',[
  '....LL',
  '...LHLM',
  '..LHHLLM',
  '.LHLMLLMD',
  'sLLMLMMMMD',
  'snMMHMMMnn',
  'nsnMLMDnsn',
  '.nsnMDnsn',
  '..nsnnnn',
  '....nn',
]);
material('geodeHeart','iris',[
  '..ss...ss',
  '.sLsn.sLsn',
  'sLHLMsLLLMn',
  'sMLMLMLMLMn',
  'nsMMLHLMMDn',
  '.nDMLLLDDn',
  '..nnMMDnn',
  '...nnDnn',
  '....nnn',
]);
material('emberSeal','fire',[
  '...bbbb',
  '.bgggbbbb',
  '.gtttLttb',
  'bgt.LLMttb',
  'bgtLHLMMtb',
  'bbtMLHMMtb',
  'bbtDMMLDtb',
  '.bttDDttb',
  '.tbbggbbb',
  '...tttt',
]);
material('skySpring','cloud',[
  '....gggbb',
  '..HHLLMLMD',
  '.LLMMDD.DD',
  '.D...bMMMD',
  '...LLLMM',
  '.LHLMDD.MD',
  '.D...bMMMD',
  '...LLLMM',
  '.LHLMDD.MD',
  '.D..gMMMDD',
  '..gggbb',
]);

// A raised setting on the ring, a fine chain behind the pendant and a pair
// of crossed ribbons on the pin. The motif has its own outline on top.
const mounts = {
  ring1: [1,3,[
    '...Hggg',
    '.HHgggggb',
    '.gb....bb',
    'Hg......gb',
    'gb......gb',
    'gb......bb',
    '.gb....bb',
    '.bgggbbbb',
    '...bbbb',
  ]],
  amulet: [0,0,[
    '.gg......gb',
    'Hb........gb',
    'g..........b',
    'b..........b',
    '.g........g',
    '..b......b',
    '...g....g',
    '....gbbg',
  ]],
  accessory1: [0,2,[
    'gg........gb',
    '.gg......gb',
    '..bb....bb',
    '...bb..bb',
    '....bbbb',
    '....gbbg',
    '...gg..bb',
    '..ggb..gbb',
    '.gbb....gbb',
    '.b........b',
  ]],
};

function jewel(item, tone, rows) {
  const slot = huntGear[item].slots[0];
  const top = slot==='ring1' ? 0 : slot==='amulet' ? 12-rows.length : 1;
  stamp(item,tone,[mounts[slot],[leftEdge(rows),top,rows]]);
}

jewel('trophy-slime','leaf',[
  '...L','..LHMM','.LHHHLM','..MHL','...D',
]);
jewel('trophy-hedgehog','wine',[
  '...L.gg','..gggg','.pM.DM','LHMMpMM','MDMpHMD','.LpMDM','..MMD',
]);
jewel('trophy-wasp','amber',[
  '...b','..ttt','.bggbbb','bgbtbtbt','.HLLMMD','.LLMMMD','..MMMD','...D',
]);
jewel('trophy-boar','bone',[
  '...gggb','...bbbD','...HLMD','...HLMD','..HLMD','.LLMD','HLM',
]);
jewel('trophy-magpie','dusk',[
  '......HH','....HLLM','...HLLMD','..HLMMD','.HLMMD','.LMD','LM','s',
]);
jewel('trophy-stump','hide',[
  'L..L..M','ML.H.LD','.MLMLD','..LMD','.MD.MD','M....D',
]);
jewel('hunt-valley','leaf',[
  '.gggggggb','gLLLLLLLMb','gLDLHLMDMb','gMMHMMDDMb','gDDMDMMDDb','.bbbbbbbb',
]);

jewel('trophy-frog','marsh',[
  '..LL..L','.LHMM.MD','LLMMD','.MDD.LM','....LHM','.....MD',
]);
jewel('trophy-leech','wine',[
  '...L','..HLM','.HLLMM','.LLrMM','LLrrrMD','LprrrMD','.MrrMD','..DDD',
]);
jewel('trophy-heron','cloud',[
  '....HL','...HLM.L','..HLM.LM','..HMLLM','.HLLMD','LHLMMD','.LMD','..D',
]);
jewel('trophy-crab','marsh',[
  '..LLMM','.LHMMMD','LMDDLLMD','LMLHMLMD','.MMLMMD','..MDDD',
]);
jewel('trophy-dragonfly','jade',[
  '...gg','HL.bb.LM','LMbHHbMD','..gHLb','.LbLLbM','LM.gb.MD','...bb',
]);
jewel('trophy-doll','hide',[
  'Lg....gM','MLLLLLMD','.M#LL#D','.MMLLDD','..MrrD','.LLggMD','..MDMD','..D..D',
]);
jewel('hunt-jungle','marsh',[
  '....L','...HLM','...LLM','..LHMMM','.LLMDLLM','.LMMLHMD','MLMMLMDMM','..DDDDD',
]);

jewel('trophy-amanita','wine',[
  '...ppp','..pHrMr','.prrMrMr','pHrrrHHrM','rMMMMMMMD','...HLM','...LMD','..LLMMD',
]);
jewel('trophy-snail','amber',[
  '..LLLM','.LHMMMD','LMDLLMDM','LMDHMDDM','LMMDDMMD','.MMLMMD','..DDDDD',
]);
jewel('trophy-jelly','iris',[
  '...LL','..HLM','.LLMMM','..DDM','..LM','.M',
]);
jewel('trophy-mantis','jade',[
  'LL.....LL','.HL...LM','.LM...MD','..LM.MD','...LMD','..MMDMD','.MD...MD','D.......D',
]);
jewel('trophy-mole','hide',[
  '..LLLLM','.LLMMMDD','.LMMDD','.LMD','LMD','LD','D',
]);
jewel('trophy-puffball','iris',[
  '....L','.L.LHL.L','..LHLMM','LLHHLMMMD','..LLMMD','.L.MMD.M','....M',
]);
jewel('hunt-mushroom','iris',[
  '..LLLM','.LHHMMM','LHMLMLMD','MMMDMDDD','..LLMD','.M.D.M',
]);

jewel('trophy-scorpion','amber',[
  '..LLMM','.HLMMMD','.LM..MD','..D..MD','....LMD','...LMD','..LMD','..D',
]);
jewel('trophy-cobra','amber',[
  'L..LL..M','.LLHLLM','..LHHM','.LMMLMD','M..DD..D',
]);
jewel('trophy-vulture','bone',[
  '.LLLMMM','LHHLLMMD','LMMLLDDD','D##LM##D','.DDLLDD','...LM','...MD','....D',
]);
jewel('trophy-scarab','jade',[
  '...gg','L.LHMM.M','.LLgMMD','LLLgMMMD','.LMgMDD','D.MbDD.D',
]);
jewel('trophy-hound','hide',[
  '.....LLM','....LHLMD','...LLM#MD','..LLMMMDD','LHL#MMMD','LLMMDD','MDD',
]);
jewel('hunt-desert','amber',[
  '..tttttt','tbggggggbt','bgtLLLLtgb','bgtLgggggb','bgtMMMDtgb','btbbbbbbtb','..tttttt',
]);

jewel('trophy-ibex','ice',[
  '......L','.....LL','....LHM','...LMM','..HLLD','.LLMM','LHMMMD','MMMDD',
]);
jewel('trophy-owl','ice',[
  '....H','...HLM','...LLM','...LLM','...LMD','gggLLMggg','...gb','...bb',
]);
jewel('trophy-golem','dusk',[
  '...ss','..sLLn','.sLHLMM','sLMMsMMD','nMMsHnDD','.nMDnDD','..nnnn',
]);
jewel('trophy-leopard','cloud',[
  '...gbgb','..b..bb','..LL..LL','.LHM.LHM','.LLM.MMD','LMMMDMMMD','LDMD.DMDM','D..D.D..D',
]);
jewel('trophy-bat','dusk',[
  'L......M','LL.LL.MM','LMLppMMD','.MLLLMD','..DMDM','...DD',
]);
jewel('trophy-centipede','ice',[
  '..LLLM','.LMHMLD','LMMLMMMD','D.LMMDDM','..DDMD',
]);
jewel('hunt-frost','ice',[
  '....H','...HLL','..HLLLM','.HMLHLMH','LLMMLMMLM','MMMMDMMMD','.DD...DD',
]);

jewel('trophy-crystal-crab','iris',[
  '..LL...L','.HLM..LM','LHMM..MM','LLLM.LMD','.MMMLMD','..MMMD','...DD',
]);
jewel('trophy-prism-moth','iris',[
  'LL.....LL','LHL...LLM','LMMLgLLMD','DMMgHgMMD','.MLLgMMD','LMM...MMD','DD.....DD',
]);
jewel('trophy-glass-spider','ice',[
  'L..L..M','.LLHLM','L.LML.M','LLMHMMD','M.LML.D','.LMLMD','M..M..D',
]);
jewel('trophy-floating-eye','marsh',[
  '..LLLM','.LH#HLM','LLH##LMD','.ML##MD','..MMMD',
]);
jewel('trophy-living-geode','iris',[
  '.LL..LL','LHLMHLLM','LLMLLMMD','MLLMLMMD','.MLMMDD','..MMDD','...DD',
]);
jewel('trophy-shadow-spirit','dusk',[
  '..LLM','.LH','LLM...M','MMM..MD','.MMMDM','..DDD',
]);
jewel('hunt-crystal','iris',[
  '...LL','..HLLM','.HMMMLM','HLMLLMLD','LMMLMMMD','.MDMDDD','..MDDD','...DD',
]);

jewel('trophy-ash-imp','fire',[
  '...L','..LM..M','..HLM.M','.LHLMM','MLLHLM','MMLHMD','.DMMD','..DD',
]);
jewel('trophy-abyss-eye','wine',[
  '....M','..MMDMM','.MLL#LMM','MLLH##LMD','.MLL#LMD','..MDMDD','....D',
]);
jewel('trophy-cursed-knight','dusk',[
  'LLggggLM','LHLLLLMD','LM#g##MD','.M#g#MD','..MgMD','...DD',
]);
jewel('trophy-weeping-soul','ice',[
  '....L','...LL','..HLLM','.HLLLMM','.LLMMMD','LLMMMMDD','.MMMDDD','..DDDD',
]);
jewel('trophy-hell-hound','fire',[
  'g......g','MLL..LLM','DMMLLMMD','.DggggD','..bHLb','..bMLb','...bb',
]);
jewel('trophy-ember-keeper','fire',[
  '..nnnn','.nsLsnD','nsMHLnDD','nMLLMLMD','nMMnMMDn','.nnMLDn','..nnnn',
]);
jewel('hunt-depths','fire',[
  '.L....M','.LL..LM','LLLggLMM','MMgHHgMD','.MDggDD','..DDDD',
]);

jewel('trophy-winged-guard','cloud',[
  'H........H','LLLg..gLLL','.LLggggLM','..MgbbgM','..LgHbgM','...gggb','....bb',
]);
jewel('trophy-storm-spirit','amber',[
  '...HLL','..HLM','.HLLMM','...LL','..LM','.M',
]);
jewel('trophy-cloud-drake','cloud',[
  '.L....L','.LHHLLM','LHLLMMLM','LLMLLMMD','.MMLMMD','..MMLD','...MD',
]);
jewel('trophy-sky-automaton','amber',[
  '....LLM','....LM','LLM.M','..MgHgM','...bgb.M','..M...MM','..ML','.LMM',
]);
jewel('trophy-star-deer','amber',[
  'H.M..M.H','L.L..L.M','.HL..LH','.LM..MM','..LHHM','...MM','...DD',
]);
jewel('trophy-moon-phantom','dusk',[
  '..gggg','.gHLLMgb','gHLLMMMgb','gLLMMDMgb','gLMMMDDgb','.gMMMDb','..bbbb',
]);
jewel('hunt-sky','cloud',[
  'H.......H','LLL...HLL','LMLHgHLLM','.MMgggMM','..MgbgM','....b',
]);
