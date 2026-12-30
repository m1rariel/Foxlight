// The clasp on a cache carries the same relief as the jewel inside.
// L/M/D are enamel, l/m/d the contrasting metal or stone.
export const treasureIcons = {};
export const treasurePalettes = {};
const chests = new Map();

const ring = [
  '...Hggg',
  '.HHgggggb',
  '.gl....gb',
  'Hg......gb',
  'gl......gb',
  'gb......mb',
  '.gb....bg',
  '.bgggbbbb',
  '...bbbb',
];
const chain = [
  '.gg......gb',
  'Hb........gb',
  'g..........b',
  'b..........g',
  '.g........b',
  '..b......g',
  '...gb..gb',
  '....gggb',
];
const brooch = [
  '.........Hgg',
  '..lg....gg.b',
  '.lg....gg.bb',
  '..g...gg.b',
  '...b.gg.b',
  '....gggb',
  '...gg.bb',
  '..gg...gb',
  '.gl....mbb',
  'l.......dd',
];

function outlined(width, height, layers) {
  const tile = Array.from({length:height},()=>Array(width).fill('.'));
  for (const [top,rows] of layers) {
    const left = Math.floor((width-Math.max(...rows.map(row=>row.length)))/2);
    // Ink the whole layer before filling so adjacent facets share an edge.
    for (const ink of [true,false]) {
      for (const [j,row] of rows.entries()) {
        for (let i=0;i<row.length;i++) {
          if (row[i]==='.') continue;
          const x=left+i, y=top+j;
          if (ink) {
            tile[y][x-1]=tile[y][x+1]=tile[y-1][x]=tile[y+1][x]='#';
          } else tile[y][x]=row[i];
        }
      }
    }
  }
  return tile.map(row=>row.join(''));
}

// Half of the front, from the left edge up to and including the centre.
// The two runners end in turned feet, under three recessed panels.
const front = [
  'llllllllllllll',
  'mdddmmdddddddd',
  '.dDMlmMMMMMMMM',
  '.mMDlmDLLMMMMM',
  '.mMDHmDMMMMMDD',
  '.dDDmmDDDDDDDD',
  '.mMDlmDMMMMMMM',
  '.mMDlmDMMLLMMM',
  '.dDDmmDDDDDDDD',
  '.llmmmlmmmmmmm',
  '.mddmmdddddddd',
  '..dmmmd',
  '..mllmm',
];
const hollow = [
  '.dmmmmmmmmmmmm',
  'dmd###########',
  'dm############',
  'dlm###########',
  'mllllllmmmmmmm',
];
function mirror(row) {
  const half=row.padEnd(14,'.');
  return half+[...half.slice(0,13)].reverse().join('').replaceAll('l','m').replaceAll('H','l');
}
const base=front.map(mirror), opening=hollow.map(mirror);

// Profiles give the height of each column of the lid, centre to edge.
// A raised lid shows its dark lining and the empty well behind the front lip.
function chest(profile, face, opened) {
  const lid=[];
  for (let h=10;h>0;h--) {
    let line='';
    for (let dx=-13;dx<=13;dx++) {
      const col=Math.abs(dx), depth=parseInt(profile[col],11)-h;
      const strap=col===8 || col===9;
      let pixel;
      if (depth<0) pixel='.';
      else if (!depth) pixel=dx<0?'l':'m';
      else if (depth===1) pixel=strap?'H':opened?'d':'L';
      else if (strap) pixel=opened?'d':col===8?'m':'l';
      else if (opened) pixel=col>=12?'m':h===1?'d':'t';
      else if (col===13 || col===10 || h===1) pixel='d';
      else if (h===2) pixel='D';
      else pixel=depth===2 && dx<2?'L':'M';
      line+=pixel;
    }
    lid.push(line);
  }
  const layers=[[15,base],[opened?1:6,lid]];
  if (opened) {
    layers.push([11,opening],[17,['.ddd','d###d','.ddd']]);
  } else {
    layers.push([15-Math.floor(face.length/2),face]);
  }
  return outlined(29,29,layers);
}

function treasure(id, mount, tones, profile, face, fragment) {
  const [L,M,D,l,m,d]=tones.split(' ');
  const colors={'#':'241d31',H:'fffbe5',g:'ffcc64',b:'b56639',t:'483045',L,M,D,l,m,d};
  const item='find-'+id, shard='shard-'+id;
  const top=mount===ring?1:mount===chain?13-face.length:Math.floor((14-face.length)/2);
  const mountTop=mount===ring?4:mount===chain?1:2;
  treasureIcons[item]=outlined(14,14,[[mountTop,mount],[top,face]]);
  treasureIcons[shard]=outlined(14,14,[[Math.floor((14-fragment.length)/2),fragment]]);
  treasurePalettes[item]=treasurePalettes[shard]=colors;
  chests.set(id,{colors,closed:chest(profile,face,false),open:chest(profile,face,true)});
}

export function treasureIcon(b,x,y,item) {
  if (!Object.hasOwn(treasureIcons,item)) return false;
  b.stamp(Math.floor(x-7),Math.floor(y-7),treasureIcons[item],treasurePalettes[item]);
  return true;
}

export function drawTreasure(b,x,y,id,opened) {
  const box=chests.get(String(id));
  if (box) b.stamp(Math.round(x)-14,Math.round(y)-29,opened?box.open:box.closed,box.colors);
}

// Valley dew pin. A droplet hangs under two leaves.
treasure('valley',brooch,'cdfff7 68d6d3 397897 d5f48b 80bd5c 405f49','a9888877776542',[
  'll......ll','lHlm..llmm','.lmmbglmd','..ddggdd','....LM','...LHLM','..LHLMMM','..LMMMDM','...MMLD','....DD',
],[
  '.....L','....LL','...LHLM','..LHHLM','..LHLMMM','.LHLMMMMD','.LLMMMMMD','.LMMMDMLD','..MMLLMD','...DDDD',
]);

// Jungle serpent. The lower coil forms the bezel.
treasure('jungle',ring,'daff98 6ed069 277762 ffe881 d08444 803c43','98877899988764',[
  '....LLLM','.LLLHMLgM','LHMMDMMMDb','LM..DD.D','.MLLD..M','..MMLLMD','...DDDD',
],[
  '...LLLMM','..LHHMMLM','.LHMMDMDM','.LMD...MD','.LML..DD','..MLLMM','L..DMLLMD','MLL..DMMMD','.MMMLLMMD','..DDDDD',
]);

// Mushroom wood. A crescent of ivory gills under a spotted cap.
treasure('mushroom',chain,'f9c2ff cb70d8 763870 a3ffef 4ba8ac 3c536f','99999998876543',[
  '....LLL','..LHHMMLM','.LHMMMLHMD','LMLHMMMMMMD','DMllmlmlmDD','..ddHldd','....lm','...llmm','..lm..md',
],[
  '.....LLL','...LHHMLM','..LHMMMMMD','.LLMMMLHMD','LHMLHMMMMD','MMLMMDD.D','Dllmlmd','..ddm',
]);

// Dune needle. An amber point set between two sweeping dunes.
treasure('desert',brooch,'fff29b e6a444 b05a32 b5fbe4 479b9a 304366','a9876655666654',[
  '.....H','....LLM','....LHM','...LHLMD','...LMLMD','l..LMMD..l','ml.LMMD.lm','.mlmMDlmm','..ddMDdd','....D',
],[
  '.......H','......LL','.....LHM','....LHLM','...LHLMM','..LHLMLD','.LHLMLMD','LLMLMMD','MMLMDD','D.DMD','...D',
]);

// Hoarfrost ring. Icicles project down past the bright rim.
treasure('frost',ring,'ebffff 8cdff9 5487d9 b4baff 7580ca 465082','89a87898a87765',[
  '..L..L..L','.LHLLHLLHL','LHLMMMLMLMM','MMLLMLMMMLD','.DLMDLMD.M','..MD.MD..D','..D..M',
],[
  '.L...LL','.HL.LHLM','LHLMLHLMM','LLMMMLMLMD','MMMLMLMMDD','.LMDLMD.D','.MD.LMD','.D..MD','....D',
]);

// Crystal caves. Nested facets bend around a hollow centre.
treasure('crystal',chain,'ffdcff c283ef 7948b2 b3f9ff 6ec7d4 407399','a9876897669a74',[
  '...LLLM','..LHHMML','.LHLDDMMM','LHM..lLMD','LM..lmLMD','ML.lmLMD','.MLmLMD','..MMLD','...DD',
],[
  '....LL','...LHLM','.L.LHMM','LHLLMMD.l','LMLLMMllm','LMLMMMLmD','.MDMMLMD','..DMMMD','...D.D',
]);

// Fire depths. A spark in a split piece of basalt.
treasure('depths',chain,'ffdf77 ff703a b52e3e 9784a4 534763 352b47','89887767788897',[
  '....M...l','.ll.LM.llm','lml.LLMlmd','mmMLHLMmmd','dlMLHLMmd','.mDMLMDmd','.mmdMDmd','..dmMmd','...ddd',
],[
  '....lllm','..llmMLD','..lmMLD.l','.llmMLMlm','lmmdDLMmmd','lmmMLDmmmd','.mMLDmdmd','.dMDmmmd','..d.md',
]);

// Sky islands. Forked tail and sharply swept wings.
treasure('sky',brooch,'f2fcff a7dafa 527ec3 fff6b4 f3bd6a 975249','877667899a9864',[
  'H..........L','LLL......LLM','.LHLL..LLMM','..LMLllLMD','...MMLMLMlg','....MLMMD','....LMD','...LM.MD','..LD...D',
],[
  '........LL','......LHLM','....LLHLMD','...LHLHMD','..LHLLMMD','.LHLMLD','.LLMLMD','..MMD','.lMD','mD',
]);

// Five portal caves.
treasure('green',ring,'c2ff9f 66c47b 29615d fff1a6 f2b54e 894440','99988888887764',[
  '.LLL','LHMLM..l','LM.LMlllmml','LMMLMmmmdml','.MMD...d.dg','..D',
],[
  '.......llm','......lHmm','.....lHmd','....lHmdg','...lHmdgg','..lHmd.b','.llmdg','mlmdgg','dm..b',
]);
treasure('blue',chain,'abebff 519fe9 3d479d fcf8bc d1a26d 885271','98999877799985',[
  '..llllll','.lMMMMMMm','lMLHHHLMMm','lMLMDMLMDm','lMLMLMLMDm','lMLMDDMMDm','mMLLLLLLDm','.mDDDDDDd','..mmmmmd',
],[
  '.LLHLLLLL','LMMMMMMMD','LMLLLLMD','LMLMMLMD','LMLM.DMD','LMLMD.MD','MMDMD..D','DD.MMD','....D',
]);
treasure('purple',ring,'f6b9ff ce63e5 713aa8 ffbd9d de4f82 612755','a99877677899a7',[
  'L...l...L','LH.MlM.HM','LMMLlLMMM','.MLHLHMD','..MDlMD','...MlD','....d',
],[
  'L','HL','LLM','LMLM','MMLLM','.MMLLLM','.DMMLHLL','..DMMMLM','...DDMD','.....D',
]);
treasure('gold',brooch,'fff8a0 ffc453 b96932 fff8ea 9fdee1 5e869c','99998899888864',[
  '.ll.l..l.ll','lHmlm..mlHml','lHllLggLlllm','.mmLHLLLMmm','..mDttttDm','.lmMLLLLMml','.mmDttttDmd','....MLLM','.....DD',
],[
  '....llll','..llHHllm','.lHHllmlm','lHllmllmd','lllmllmmd','lmlmlmmd','mmllmmd','mmlmd','dmd',
]);
treasure('black',chain,'c6a9ed 7958b7 3b2b62 ffdd8f ef8a55 953853','a98766788a8653',[
  '....l','..l.l.l','.llgggll','..gMMDg','lgLMDMDgl','..gDDDg','.mmgggmm','..m.m.m','....m',
],[
  '...l..l','...lllm..l','..lLMMmlmm','.lLMMMDmm','lgMMDMDDM','.mMDDDDD','..dDD.D','...dD',
]);

// Mine lantern and the broken pane with one surviving brass corner.
treasure('126',brooch,'fff599 ffa944 c15530 c3deeb 738497 473951','88888888888876',[
  '...ll','..l..m','.lHlllm','lmmmmmmd','.mLHLMm','.mLHLMm','.mLLMMm','.mMMMDm','lHlllmmd','.mddddm',
],[
  '.llllllm','lHLHLMMm','mLHLMMMD','mLHLLMD','mLMLMD','mMMLMMD','mMLMD','dMD',
]);

// Village hearth. Glowing embers between two crossed logs.
treasure('127',brooch,'ffe390 ff8555 c34346 f7c079 bc6946 703745','a9988776655543',[
  '....M','...MLM','...LLM.M','.MMLHLMM','MLLHHLMLM','MLHLLLMMD','.DMMMDDD','lmmllmmlm','.ddmmmmdd','ldd....md',
],[
  '..L....M','...M..L','..LHMLM..L','.LMMMLMMLMD','MLDMLHLMMMD','MDmMLMMMDd','.mmDMDmmd','..mmdmdd',
]);

// Library. An open codex, a crescent on the left page and a silk bookmark.
treasure('128',ring,'c1dfff 7b88dc 434688 fff5d0 dcb07e 91566a','98888899988765',[
  '.lll...lll','lHLMl.lHllm','lMLllMLmmld','lMLMlMlmlld','mlmmmMmmmlm','DMMMDMDDMMD','....DL',
],[
  'llHHlllll','mlmmllmlm','mlHllllm','mlmmlld','mllllm.D','mLLllMMD','mMMLMMD','dDDMD',
]);

// Tomb. Kohl liner, lapis iris and the hooked tail of the eye.
treasure('129',chain,'9dfff2 30b6cb 2c4788 fff4a7 e3a342 983d38','99999998765443',[
  '...lllll','..lmmmmmlm','mlLLM#MLLlm','.mLM##MLmd','..mMLLMm','...dmmd.m','....m...m','...m..mm','...d',
],[
  '..LLLML','..LHLLMM','.LHLM#MMD','lLLM##MMD','mMLM##LMD','dMLLMMLM','..MLLLMD','...DMD',
]);

// Flooded temple. Gills splay out from a nacreous hinge.
treasure('130',brooch,'d5fff2 5cd8c7 277f93 ffb6ad db6479 803e64','a9886778898753',[
  '....LL..L','...LHL.LM.L','.L.LML.LMLM','LHLMLMLMLMD','LMLMLMLMLD','.MLMLMLMD','..MLLLMD','...lHlm','...mmd',
],[
  '....LLL','..LLHLM..L','.LHLLMD.LM','LHLMM..LMD','LLMD.LLMD','LMD.LMMD','MLLLMD','DMMMD',
]);

// Spore colony. A luminous bell on a hooked stem with hanging seeds.
treasure('131',brooch,'f3ffac accd54 498c65 f1c4fa aa65b0 604175','a9999998876432',[
  '....lllm','...lm..d','...m','..llmm','.lHllmm','lHlMLllm','lMLHLMLm','mmLLLmmm','.M.M.M','L..M..M','...L',
],[
  '....lll','...lHllmm','..lHllMmlm','.lHllMLlmmm','lHlMLHHLMmd','mmmdLLMdmmd','..M..M...L','.....L','..L',
]);

// Ice keep. The broken parapet keeps its pale cap of snow.
treasure('132',ring,'f8ffff 9cdafb 557ab3 cbdaee 8692ae 475773','aa77888777aaa7',[
  'LLL.LLL.LLL','LHMLLHMLLHM','LMMMMMMMMMM','.MLLMMLLMD','.MLLDMDLMD','..MMdmdMD',
],[
  '..LLLL','..LHLLM','.LHMMMD','..LMLMD','LLMMLMDLL','HLLMMMLMD','MLMMMLMMD','.DMDMMD','..D.D',
]);

// Den. A trio of claws lashed together.
treasure('133',chain,'fff4d9 e6bb88 a96752 ff9b76 c94a45 792740','88a988776679a6',[
  'lmmllmmlmm','dmmmlmmmmd','LMDLHLMLMD','LMDLLLMLMD','LM.LMLM.LM','.M.LMLM.M','.L..MLD.L','.....LM','......M',
],[
  '.LLLMM','LHLLMMD','LHLMMMD','LLMLMMD','.LMLMMD','.MLLMMD','..MLMMD','...MLLM','....MLLM','......MLM','........M',
]);

// Observatory. An oblique alidade across two graduated arcs.
treasure('134',brooch,'d3ccff 8b7ee0 473c8a fff3ac e9a650 9b544c','aa999888876542',[
  '.....l...H','...llglllm','..l.LLMLm.l','.l.LM.lLD.m','.g.MlHL.M.g','.l.LDl.MD.m','..m.MLLD.m','.lmmlgmmd','lm...m','.....d',
],[
  '....lllllm','..llHmmmml','.lHmm.L..d','.lm.LLM','lHm.MD','lm.LM','mlm.D','mm','ld',
]);

// Sky city. Curling wind flows through a silver ring.
treasure('135',ring,'e6fcff 92e7f2 4b95c1 fff1be e7b86f a46950','99888768899a86',[
  '.....LLL','....LHLLM','LL...D.LM','.LHLLLLMD','..MMLMMDLLM','LLMMMMMLMD','..DD....D',
],[
  '....LLL','...LHLLM','..LHM..LM','..MD..LLM','L....LLMD','LHLLLMLD','.MLLLMD','..MDMMMLM','......MD',
]);

// Smithy. Pivoted jaws grip a white-hot billet.
treasure('136',brooch,'e4f2ff 98adc9 55516d ffff9e ff9b3d b84236','99887777788876',[
  '..LL..LL','.LM.ll.MD','.LMlHHmMD','..MLmmMD','...MLMD','...LgMD','..LM.DMD','.LM...DMD','LM.....DMD','D........D',
],[
  '...LLLLM','..LHMLMD','.LHMMDD','LHLM..m','LMLM..lmm','LMLLMMmmd','.MMLMMD','..DLMMMD','....DMMD','......DD',
]);

// Volcano. An incandescent fissure runs down the heart.
treasure('137',ring,'ffda66 ff6735 bd2443 b797a0 694359 3b2338','987677889a9887',[
  '.llm..llm','lLHMLLMLMm','mMLLMLLMMd','dMMMLLMMDd','.dDMHMDdd','..dMLDdd','...dMD','....d',
],[
  '...MML','..MLHLM.m','.LMMLLMMmd','mLLMLMMLmd','mMDMHLLMd','.dMLLMMD','.dMLMDM','..dMDd','...d',
]);
