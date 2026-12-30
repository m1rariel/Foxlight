// The pack uses a diagonal 14 px stamp. The hero needs a longer, upright
// master so the point follows the swing. Both share the portrait's colours.
// L/M/D are the primary material, l/m/d the contrasting inlay or trim.
export const regaliaIcons = {};
export const regaliaPalettes = {};
const weapons = new Map();

function outline(rows, width) {
  const pixels=Array.from({length:rows.length+2},()=>Array(width+2).fill('.'));
  for(const [j,row] of rows.entries()) {
    for(let i=0;i<row.length;i++) {
      if(row[i]==='.') continue;
      const x=i+1,y=j+1;
      if(pixels[y-1][x]==='.') pixels[y-1][x]='#';
      if(pixels[y][x-1]==='.') pixels[y][x-1]='#';
      pixels[y+1][x]=pixels[y][x+1]='#';
      pixels[y][x]=row[i];
    }
  }
  return pixels.map(row=>row.join(''));
}

const shaft=[
  '.....bgHgb','......lmd','......gbt','......gbt','......gbt','......gbt',
  '......gbt','......gbt','......gbt','......gbt','.....blLmb','......MDd',
  '......gbt','......gbt','......gbt','......gbt','......gbt','......gbt',
  '......gbt','......gbt','......gbt','......gbt','......lmd',
];
const grip=[
  '.....bgHgb','......mbt','......ttb','......btt','......tbt',
  '......btt','......tbt','......btt','......gbb','.....gLMDb',
  '......MDd','.......d',
];

function set(name, tones, weapon, armor, part, blade, pole=false) {
  const [L,M,D,l,m,d]=tones.split(' ');
  const colors={'#':'211b30',H:'fffbe2',g:'ffcc64',b:'b56639',t:'623846',L,M,D,l,m,d};
  for(const [kind,rows] of Object.entries({weapon,armor,part})) {
    const id=name+'-'+kind;
    const left=Math.floor((12-Math.max(...rows.map(row=>row.length)))/2);
    const top=Math.floor((12-rows.length)/2);
    const tile=Array(12).fill('');
    rows.forEach((row,i)=>tile[i+top]='.'.repeat(left)+row);
    regaliaIcons[id]=outline(tile,12);
    regaliaPalettes[id]=colors;
  }
  const head=pole?blade.concat(shaft):blade;
  weapons.set(name+'-weapon',{rows:outline(head.concat(grip),15),pivot:head.length+6});
}

// Forked ivory lance, bristled boar helm, broken tusk.
set('mini-valley','fff1cf ebc18b b97758 ffad4d c45530 692e38',[
  '..........LH','........LLM','......LHMM','.....LMM..L',
  '.....MDd.LM','....lgmMMM','....gbdD','...gbt',
  '..gbt','.gbt','lmb','d',
],[
  '...l.lm.l','..lmlmmlmd','.lmmmmlmmd','Llmddgddmd.L',
  'LMdg.Hg.gdLM','LMd..bb..dMM','.LMd.dd.dMD','.dMMmmmmMDd',
  '.md.dddd.dm','.d........d',
],[
  '........H','.......HL','......HLM','....LHLLM',
  '..LHLLLMD','.HLLLMMD','LMLMMMD','LDMMD',
  'MLDDM','.MD',
],[
  '.......H','......HL','......HLM','.....HLLM',
  '.....HLLM','....HLLMM','....HLMLD','....LLMMD',
  '..L.LMMDD..L','..MLLMMDD.LM','..MLMMDddLMD','...MMDd.LMD',
  '....DMmMMD','.....lglmd','.....mbgmd','......dmd',
],true);

// A split limb with sap in its fuller, bark cuirass and a freshly cut knot.
set('boss-valley','ffc16a b56b3d 623746 cefa68 78c649 34754b',[
  '...........l','........L.lm','........LlmD','......lLmMD',
  '..l...mLMMD','..ml.LlmD..L','..dmLLMD.LM','...LlgLMMD',
  '..LMDdmD','.LMD..d','mMD','d',
],[
  '..l......m','.lml....lmD','LlMml..lmMLM','LMMLMllMMMDM',
  'MDLMmlHmMMDM','D.MMDlmDMD.D','..LLMmDMLD','..MDLMDMMD',
  '..LMMdMLMD','..MDmmMMDD','...DdmDMD','....D..D',
],[
  '..m...lml','.lmM..md','..dLLLLM','..LMMMDMM',
  '.LMlllmDM','.LMmHlmDMD','.LMdmmdDM','..LMMDDMM',
  '.LDDMMMDDM','LM..DDD..D','D...mM','....d',
],[
  '..........l','.........lm','.........lmD','......L.LmD',
  '......MLLmD','......LLmMD','......LlmMD','.....LLmMMD',
  '.....LlmMMD','...l.LlmMD','...mlLmMMD','...mLlMMD',
  '....LlMMD..L','....LlmMD.LM','....LlmMD.LD','.l..LLmMDLM',
  '.ml.LLlmMMD','..mLLLlmMD','..dmLLmmMD.lm','...MLMglMMLmd',
  '....DgHlgbMD','.....MLmMD','.....DMDMD',
]);

// Serrated leaf with a curled vine guard, thorn glove and barb.
set('mini-jungle','dcff65 8aca3c 3c783b ffd779 d48035 7f3e34',[
  '.........LL','.......LHLM','......LLMM','.....LMLD',
  '...L.LMMD','.LlMLMMDL','.mLgMMD','..dmlgm','..lmD.dl',
  '.lmD..lm','mMD..md','D',
],[
  '...L..L','..LM.LM.L','.LMMLMLMM','LMmMmMmMD',
  'MmmmlmmdD.L','DlllglldMLM','.MLMlLMmMD','.DMLlmMMD',
  '..dmmmdD','..lllmmD','..MDLMMD','..D.D..D',
],[
  '........L','......LLM','....LHLM','...LLLMM',
  '..LMMLMD','.LMMLMMD','LMMlMMD.L','DMlmMDLM',
  '.lmgmMD','mlmddD','d',
],[
  '.........L','........HL','.......HLM','......HLLM',
  '.....LHLM','.....HLLMD','....HLLMMD.L','....LLMMDLM',
  '...LLMLMMD','..L.LLMMD','..MLLMMD.LL','..DmlMlLLMD',
  '...dlglMDD','....mllmd','.....dmmD',
]);

// The heart's petals cup the spear point, clasp the mantle and hold the stamen.
set('boss-jungle','ffbaa1 f35377 912655 dbf578 5dbc68 237352',[
  '.........HL','.......LLMM','.....lLHLMD','.....mLMLMD',
  '.....dmMMmlm','....lmmlmd','.l.lmd..d','..lmd',
  '..md','.lm','lg','d',
],[
  '...L....L','..LML..LMD','.lLMLLLMMDm','.mlLMHLMmmd',
  '.lmdMLMDmmd','.lmmdlDmlmd','lmmlmdmmlmmd','lmdlmdmmmdmd',
  'mdlmmdmdmmdd','d.lmdmdmmd.d','..md.d.dm','..d....d',
],[
  '...LHL','..LHLLM..LL','..LMLMD.LHM','LL.DMD.lLMD',
  'HLM.l.l.DD','MMD.lm...l','.Dmlml..lm','..mlglmlm',
  '...dgmmd','...lgm','...md','...d',
],[
  '.......H','.......HL','......HLL','......HLLM',
  '....L.HLMM.L','...LLHLLMMLL','...LMLLMMLLM','...LMLLMLLMD',
  '...LMMLLLMMD','..l.LMMLMMD.l','..ml.MMMMD.lm','...ml.DMD.lm',
  '....mllgllm','.....mlHlm','......mgm','......dmd',
],true);

// Scalloped crimson cap with dewdrops. Its gills also form the sword guard.
set('mini-mushroom','ffb59c e65280 852957 adffe0 58d9bb 477891',[
  '..........LL','.........HlM','........LLMD','.......LMLD',
  '......HlMD','..LL.LMMD','.LHlMMMD','.LMMLMD',
  '..DgMMM','..mDdDMD','.md..dMD','ld....m',
],[
  '....LLLM','...LHLLMM','..LHlMMLMD','.LmMMMLlmMD',
  '.MLLMMMLMMD','LMLMMLMMMLMD','DMMDDMMDDMMD','.LDllLDllLD',
  '.m.LD..DL.m','...m....m','...d....d',
],[
  '...l.m..l','..m..d','.d.LLMM.m','..LHlMMD',
  '.LHLMMMLD','.LMLMLMMD','.MlMMmMMD','..DMMMLD',
  '..lmDDmd','.lm.lm.dm','..d..m..d',
],[
  '.......H','......HLL','......HLM','.....HLLMD',
  '.....HLmMD','.....HLMMD','.....HLLMD','.....HLMMd',
  '.....HLlmD','.....HLmdD','.....HLLMD','.....HLMMD',
  '.....HLMMD','.....HLmMD','.....LlmMD','.....LLMMD',
  '....LLLMMM','...LHLllMMD','..LHLMLmMLMD','.LLMMLMMLlMMD',
  '.MMLMMLMMLMMD','..DLLDDDLDLD','..m..LggMD.m',
]);

// Branching mycelium, spore mantle over a fitted breastplate, living colony.
set('boss-mushroom','eac6ff a46adb 573776 ffe6bc fb92ac b8467c',[
  '..........l','.......L.lm','.......Llm','.....l.LmM',
  '.....mLlMD','..L.lLlMMd','..MLLlmD.m','...MLgMD',
  '..lmdDmMD','.lmd..d.L','Lmd','D',
],[
  '.LML....LML','LHLLM..LLLMD','LMmlLllLmlMD','DMMmLHlMmMMD',
  '.DMLmLmLMDd','..lmMlMMmd','..MLmllmMD','..MMmlmMMD',
  '..LlmlmmlD','.lmMLlMLMmd','.m.DMmMD.d','....DmD',
],[
  '....L....lm','.l.LHM.L.l','..mlMD.Llm','l..llmlMm.l',
  'ml.LHLLm.lm','.mlLLMLllm','..dmLMmmD','..lldmmdll',
  '.lm.lm..dm','md.lm.lm..m','...m...ml','..d.....d',
],[
  '........l','.......lm','.....L.lm','.....LMlM.l',
  '.....LmlMlm','.....LlmMD','....LLmMMD','...lLlmMD..l',
  '...mLlmMMDlm','...LLmlMMMmd','...LMmlmMD','..l.MllmD..L',
  '..mlLMlMMLLM','...mLLHlMMD','.....DMmMD',
]);

// Tooth blade and overlapping chitin plates with turquoise seams.
set('mini-desert','ffe19b e69544 a84634 a5fff3 43c9be 307682',[
  '.........LL','........HL','......LHL','.....LHLM',
  '....LHLMMD','..l.LLMDM','..mlLLMLD','..DglMMD',
  '..LmDdm','.LmD..D','mlD','D',
],[
  '.LLLgggLLLM','.MLMlHlMMMD','.DMDgmgDMDD','.lLMMMDMMmm',
  '.MLMDDMMMLD','.DMMD..DMMD','.lmmD..lmmd','.LLMD..LLMD',
  'LMMMD..MMMMD','DlmmD..lmmmD','LLMD....LLMD','DMD......DD',
],[
  '..lmm','LLLMMMD','LMMLMLMD','DLmdLLMMD',
  '.d..LHLMMD','.....HLLMD','.....HLLMD','.....HLMD',
  '.....LLMD','....LLMD','....LMD','....D',
],[
  '..........H','.........HL','.......LHLM','......LHLM',
  '.....LHLMM','....LHLMMMD','...LHLMMMD','...LLMLDDM',
  '...LMLMMMD','...DMMLDmm','....LLMMMD','..l.MLMDM',
  '..mlMLMMD..L','...mmlglMLMD','....DmmMMD',
]);

// Gold sun sickle, striped royal crest and a turquoise-centred solar disk.
set('boss-desert','ffec94 efaa34 a94831 90fff0 22b6aa 175578',[
  '...........L','........LLHM','......LHLMLD','......LM..MD',
  '...L..m..LMD','...MLmmMLMD','..LLmlMMMD','...MgMlMD',
  '..lmDDLM','.lmD..DM','LgD....L','D',
],[
  '.....LL','..L.LHML.L','L.MLMLMMLM.L','LMMLHllMLMML',
  'LllLMlmMLllM','DMMLMddMLMMD','.LLLMLMMLLD','.Mmd....dmD',
  '.Lld....lmD','.Mmd....mmD','.LLD....LMD','..D......D',
],[
  '.....L','.L...M...L','..MLLLLMM','..LHMMLMD',
  '.LHMlllmMD','LMLMlHlmMML','..LMmmmMD','..LMMDMMD',
  '..MDMMMDM','.L...M...D','.....D',
],[
  '...L','...HL','...LHL','....LHLL',
  '.....LHLMM','......LHLMMD','.......LMLLMD','.........LLMD',
  '.....l...LLMD','.....m...LLMD','....lm..LHLM','....dmmLHLMD',
  '.....LLHLMMD','.....LHLMMD','....LHLMMM','....HLMlMD',
  '....LLlmMD','..L.LLmmMD..L','..MLLMlMD..LM','..LMMlllMLLM',
  '..DMLlHlMMD','...DMMlmMD','.....DLLMD',
]);

// Three ice spires, ridged boots and a long tapered icicle.
set('mini-frost','d5ffff 7ccfff 4876c5 7ffeff 33bbeb 2b447e',[
  '...........H','.......L..HM','.......LLHM','.......LHMML',
  '.....LLHMMMD','....lLHMD','....mMMD','...lmD',
  '..lmD','.lmD','LMd','D',
],[
  '.L.L..L.L','.HLML.HLML','.LLMD.LLMD','.dMmd.dMmd',
  '.lmMD.lmMD','.MLMD.LMMD','.LHMM.LLMM','LHMMMDLLMMD',
  'MMmmddMMmmd','ddddd.ddddd',
],[
  '..L.H..L','.HLHLLLH','HLHLMMLMM','LMHLLMMMD',
  '.MHLMMMD','..HLMLMD','..LLMMD','..LLM.D',
  '...LM','...LM','...M','...D',
],[
  '.......H','.......HL','......HLM','......HLM',
  '......HLLM','...L..HLLM','...HL.HLMM.L','...HLMHLMLLL',
  '...LHLMHMLMM','...LHLLHMLMD','....LHLHLMD','....MHLLMMD',
  '.....MLMMD','.....dmLmd','.....mlHmd','......dmd',
],true);

// The upper jaw of the devourer becomes a saw. The pelt collar frames its teeth.
set('boss-frost','fffbec c8e4ee 789fc2 94ffff 4dcce3 343960',[
  '.........HL','........HLM','......LHLMD','.....LHL.DM',
  '....LHLMD.L','..LHHL..M','..MLLMMD','..dmlM.L',
  '..lmDDMD','.lmD..M','LMd','D',
],[
  'L.LL....LL.L','LLHLL..HLLLL','MLLHLMLLLLMD','DLMLMDMLMLMD',
  '.MLMdddMLMD','..MDlHlmMD','..DdmlmddD','..MldmdlmD',
  '.LLMldlmMMD','.MDMmlmmDMD','...DDmDD','....LDL',
],[
  '....L','L...HL...L','ML..LM..LM','.MMLmlLLM',
  '..LllHlmD','MLllHllmlLM','..MmlmmlD','.LLMmlMMLM',
  'LM..lm..MM','D...LM...D','....D',
],[
  '.........HH','.......HHLM','.....LHLLMD','....LHLLDM',
  '...LHLLD.M','...HLLMD','...HLLMML','...HLLDdML',
  '...LLMmd.M','...MLMLM','....LMLML..L','..L.LMmdMLLM',
  '..MLLmlmDLM','...MMlHlMMD','....Dmlmd',
]);

// A cut violet blade suspended between the two brass vanes of the prism.
set('mini-crystal','ebc5ff 9a71ef 553092 8efaff 5695ff ae5ae0',[
  '..........HL','........LLMl','.......HLMDm','......LLMDm',
  '.....lMLDM','..g..mMDM','.g.LgMDM','.b.Mlgb',
  '..gmb.bg','.gmb..g','lmb','D',
],[
  '....L..l','..l.HL.LM.l','.LLMHLMLMML','.MMMLMLMMMD',
  '.DgMLLMggD.l','.gLHLLMDgbLM','.gLLMMDmgbM','.bLMDMmdgb',
  '..gDMmgMb','..bgmggb','..LLMMLD','...DMDd',
],[
  '.....l','....gHg','.l...g...d','..g.LHL.g',
  '..gLLLMMg','lggLMLMDggm','..bMMMDMb','..b.DmD.b',
  '.m...b...l','....bmb','.....d',
],[
  '.......H','......HLM','......HLM','.....HLLMD',
  '.....HLLMD','....HLLMMMD','....HLLMMMD','...HLLLMMMMm',
  '...HLLLMMMDm','....LLLMMDm','....LLMMDmm','.....LMMDm',
  '.....LMDmm','.....LMDm','...g.MDmm..g','..lg.MDm...gl',
  '..gb.LmM..bg','..bg.LMmD.gb','...gLLlmMMg','...bgLHlMgb',
  '....bglmgd','.....bgmb','......DMD',
]);

// Twinned serpent jaws, finned circlet and an iridescent mirror scale.
set('boss-crystal','deffff 82e5e9 397fa0 ffc5ff 9583eb 44457f',[
  '...........l','.......L.LH','......LMHL.L','......MLM.LM',
  '......LldLM','....LLMmMD','...lmMLMD','...dMLD.l',
  '..mMD.dm','.lMD','mMD','D',
],[
  'L....l.....L','HL..lHm...HL','LML.lmm..LMM','MLMLLMLLLMMD',
  '.MMllHllMMD','..LmMlmLMD','.LMDdmdDMLM','LMld....dlMD',
  'D.MD....MM.D','..D......D',
],[
  '....LLL','..LHLLLMM','.HLLHHHMLM','HLLHLLLMMLM',
  'LLHLMMMDDMM','LMLMMDDmmMD','MLMDDmmlmMD','.MDmmlLmMD',
  '..MmlMmMD','...MmmMD','....DMD','.....D',
],[
  '.......l','.......lm','......HLM','......HLM',
  '...L..HLM..L','...HL.LLM.LM','...LMLLMMHLM','...MLMLMLMLD',
  '....LlmMlmM','..l.MmdDmmD.l','..mLLMLMMLMLm','...MLLHlMMD',
  '....dLMmMD','....LMMMD','.....lMLMD','......dmd',
],true);

// Slotted furnace knife, twin chimney pauldrons and a caged ember.
set('mini-depths','ffeb6b ff7531 bb3041 af7970 724050 36283e',[
  '.........LL','.......LLHM','......LHHMD','.....lMLMDm',
  '..M.lMLMDm','..DmlLLDmd','..lmlMDmd','...mglmd',
  '..mdmDlmd','.mDm..Dd','lmd','d',
],[
  '.LL......LM','.MD......MD','lmlm....lmlm','mDMDllllmDMd',
  'mlmlmddmlmmd','ddmlLLLMmddd','..mLMmMLmd','..lLmLmMmd',
  '..mMmMmDmd','..dDmmmdmd','..lmlmlmmd','...dDDddd',
],[
  '....L','...LM.L','..LLMLM','.lLHLMMm',
  'llmlmlmlm','mLHLLLMMd','mLmLmLmMd','mLmLmLmMd',
  'mMmMmMmDd','.dmDmDmd','..lmmmmd','....Dd',
],[
  '........LL','.......LHL','......LHHM','.....LHLMD',
  '....lHLLMDm','....mLMmMDm','....mLMmMDm','....mMLmLDm',
  '....mMLmLDm','....mMmLmDm','...MmlMLMmdM','...DllmlmllD',
  '...mlmdLdmmd','....dmlHlmD','.....dmDmd',
]);

// Massive basalt cleaver with a lava fault, armoured fist and stone digit.
set('boss-depths','c3978f 695268 372c49 ffee7e ff8132 bc3432',[
  '........LLLM','.......LHlmM','......LLlmMD','.....LLmlMMd',
  '....LLmlMMD','..l.LLlmMD','..mLLmlMD','..DMLmMD',
  '..lmmdMD','.mlD..md','lmD...D','D',
],[
  '.LL.LL.LL','LHMLHMLHMLLM','MMDMMDMMDMMD','mmldmmldmmlD',
  'LLLMLLMLLMD','MMLmllmMMD.L','MLmlHldMMLLM','DMMmldMMMMD',
  '.MDMmMMDMD','..llmmmmd','..MLMLMLMD','..DMDMDMDD',
],[
  '...LLL','..LHLLMM','..LMLMMD','..Dmmlmd',
  '..LMLLLM','..MLmMMD','..MDmMMD','..dmlmdD',
  '.LHLLLMM','LMLMLMMD','MMMLMMD','DDmDMD',
],[
  '.......LLLM','......LHLLM','.....LHLLlm','....LHLLlmMD',
  '...LHLMLmMMD','...LLMLlmMMD','...LLMlmMMD','...LLMlmMMD',
  '...LLMmlmMMD','...LLMMlmMMD','...LLMlmMMMD','...LLlmMMMD',
  '...LLlmMMMD','...LLMlmMMMD','...LLMlmMMMD','...LLMMlmMMD',
  '....LMMlmMD','....MMmlmMD','.l..MmlmMMD.l',
  '.mLMLMlmMLMLm','.dMLMmlHmMLMD','..DDMmlmMMD','....DDmmdD',
]);

// Lapis pinions sweep down from the socket. Paired wings fold into a cape.
set('mini-sky','f4ffff 9abbeb 465fa9 ffe19c e79a42 9a5240',[
  '..........HH','....L....HL','....LL..HLM','....MLLHLM',
  '....DMHLM..L','...LMLgMMLLM','....lgDMMMD','...lmD..DM',
  '..lmD','.lmD','LMd','D',
],[
  'L...l..l...L','HL..mgmm..HL','LHLMLllLMLHM','MLLMMlLMLLMM',
  'DMLLMDMLLLMD','LLMLMDDMLLMM','MLMLMDDMLMLD','DLLMD..DMLMD',
  '.MLMD..DMLD','.DMD....DMD','..D......D',
],[
  '.........LL','.......LHLM','.....LLHLMD','.....MLHLD',
  '...LMLHLMD','...LHHLMD','..LMHLMD','..LHLM.D',
  '..lMMD','.lmMD','.mD','d',
],[
  '.......H','.......HL','......HLM','......HLM',
  '......HLM','..L..HLLMD..L','..HL.HLMLD.LM','..LHLHLmLMLLM',
  '...LHLlglMLM','..L.MLlgmMD.L','..LHMLlgmMLLM','...MLMLgMLMD',
  '....MLMLMMD','.....MlgmD','.....DmgdD','......dmd',
],true);

// The gilt crescent cups a dark disk on the blade, cloak and eclipse crown.
set('boss-sky','d2bcff 8866bf 42316d fff1a6 ffc35b c1734a',[
  '..........Hl','.........HlM','........HlMD','.......HlMD',
  '......HlMD','..l..HlMD','.lMmlmMD','.mDlldD',
  '..mDDDlm','.lMlmml','lMD..d.l','D',
],[
  '....llll','...lLMMMl','..lMDddDMl','..mMDDDDMm',
  '.LMmlHllmMD','.LLMdmmdMMD','.LMllDDmMMD','LMLlDDDmDMMD',
  'LMLmDDmDMMMD','LMMDmmDDMMDd','MDmlDMDmmd.D','D..D.MD..d',
],[
  '.....l','..l..m..l','...lllll','..lHMDMDm',
  '.lLMD.DDMm','lmMD...DDml','.lMD...DDm','..lMD.DDm',
  '..mlmDmmD','.d..mmd..d','.....d',
],[
  '.......H','......Hl','......HlM','.....HllMD',
  '.....HlmMD','....HlmLMD','....HlmLMD','....HlmMMD',
  '....HlmMMD','....HlmDMD','....HlmDMD','....HlmDMD',
  '....HlmDMD','....HlmDMD','....HlmMMD','..l.LmlMMD..l',
  '.lM.LlllmD.Mm','.mMLlmDDDmLMm','.dmmlDDDDMmmD',
  '..dmlDDDDmmD','...DmlDDmmD','....DmmmmD','......dmD',
]);

// Inverse rotation keeps the bevel continuous at oblique angles. As with the
// ancient blades, the origin is the centre of the fist, before hero mirroring.
export function heldRegalia(b,x,y,ang,id) {
  const weapon=weapons.get(id);
  if(!weapon) return false;
  const {rows,pivot}=weapon;
  const colors=regaliaPalettes[id];
  const dx=Math.cos(ang),dy=Math.sin(ang);
  const end=pivot-rows.length+1;
  const left=Math.floor(Math.min(end*dx,pivot*dx)-Math.abs(8*dy))-1;
  const right=Math.ceil(Math.max(end*dx,pivot*dx)+Math.abs(8*dy))+1;
  const top=Math.floor(Math.min(end*dy,pivot*dy)-Math.abs(8*dx))-1;
  const bottom=Math.ceil(Math.max(end*dy,pivot*dy)+Math.abs(8*dx))+1;
  for(let v=top;v<=bottom;v++) {
    for(let u=left;u<=right;u++) {
      const row=rows[pivot-Math.round(u*dx+v*dy)];
      if(!row) continue;
      const color=colors[row[8+Math.round(v*dx-u*dy)]];
      if(color) b.p(x+u,y+v,color);
    }
  }
  return true;
}
