// Each catch lends its colours to the material and the setting of its jewel.
// L/M/D are the scales, l/m/d the fins. Light falls from the upper left.
export const anglerIcons = {};
export const anglerPalettes = {};

// Draw a one-pixel ink edge around the whole motif, including its openings.
// Leave the interior lines (eyes, gills, engraved metal, etc.) to the artist.
function outlined(rows) {
  const left = Math.floor((14 - Math.max(...rows.map(row => row.length))) / 2);
  const top = Math.floor((14 - rows.length) / 2);
  const tile = Array.from({length:14}, () => Array(14).fill('.'));
  for (const [j, row] of rows.entries()) {
    for (let i=0; i<row.length; i++) {
      if (row[i]==='.') continue;
      const x=left+i, y=top+j;
      tile[y][x]=row[i];
      if (tile[y-1][x]==='.') tile[y-1][x]='#';
      if (tile[y][x-1]==='.') tile[y][x-1]='#';
      tile[y+1][x]=tile[y][x+1]='#';
    }
  }
  return tile.map(row => row.join(''));
}

function catchSet(zone, tones, art) {
  const [L,M,D,l,m,d]=tones.split(' ');
  const colors={
    '#':'281f30', H:'fffbe5', L,M,D,l,m,d,
    g:'ffcf67', b:'b4683d', w:'714044', // brass and wood
    s:'d5e5e9', t:'8299ab', u:'505675', // silver and crockery
    p:'ffe4a8', o:'ed984c', r:'da494a', // crust, flesh and berries
    a:'b8ed77', v:'4d975a',               // herbs
  };
  for (const [kind, rows] of Object.entries(art)) {
    const item=kind+'-'+zone;
    anglerIcons[item]=outlined(rows);
    anglerPalettes[item]=colors;
  }
}

// Valley — round-backed carp, amber curl, reed bell and a split apple.
catchSet('valley','fff39e ffc64e d77932 ffa365 dd563c 943843',{
  shoal:[
    '....lmml',
    '...lmmmdm',
    'll.MMLLMMD',
    '.mLHLMLDMLM',
    '.dMLMLMDL#HL',
    '.mDMMDMLDMMm',
    'lm.DMlmMLLD',
    'd...DmmLLD',
    '.....d.dmm',
  ],
  lure:[
    '.....HLLM',
    '...LLMDDMM',
    '..LMd....M',
    '..M...LM.M',
    '..M...HMDM',
    '..M....DD',
    '.LM',
    'lLMm',
    'lHLM',
    'mMMd',
    '.dd',
  ],
  tackle:[
    '......Hg..a',
    '..a..g.bgav',
    '..va.bgba',
    '...vaggv',
    '...gHHMgb',
    '..gHLLMMb',
    '..gLLMMDbb',
    '..gLMMDDDb',
    '.gLMMmDDdbb',
    'gHgggggggggb',
    '.bbwmmmdwwb',
    '.....lm',
  ],
  plate:[
    '........w.a',
    '.......rvvr',
    'g.....rHppor',
    'og.pggropwpr',
    '.bHpgpbrrpr',
    'obgboooogpob',
    'b..bppgbbwb',
    'Hssstbbtttss',
    '.tssssttttu',
    '...uuuuuu',
  ],
});

// Jungle — the loach bends back on itself. The twisted tendon is woven
// into a ring with a jade pool under two crossing leaves.
catchSet('jungle','cffb8c 63ce76 237a60 ffe57e e39743 92503f',{
  shoal:[
    '.....l...lm',
    '....DLLLMmD',
    '...MLHLLLMM',
    '...MDMlML#HL',
    '...MLD.DMLLm',
    '....DLM..dd',
    'lL...DLM',
    '.Ml...MLM',
    'lDMMLMLMD',
    '...DDMDd',
  ],
  lure:[
    '..L...lm',
    '.HLM.lm',
    '.MMLlm',
    '..mlLM',
    '..m.MLM',
    '..mlLMD',
    '..LMld',
    '.LMDlm',
    '.MD.ml',
    '..Mlm',
    '.mlDM',
    'ld..D',
  ],
  tackle:[
    '...LL...MLM',
    '.LHLMM.MLM',
    '..MMLgggD',
    '...gHLLMgb',
    '.HgLMDDMMgg',
    'ggbMMMMMbbmg',
    'gb.bgggb..gb',
    'gb........gb',
    '.g.......gb',
    '.bg.....ggb',
    '..bgggggbb',
    '....bbbb',
  ],
  plate:[
    '.aa...a',
    '.aLv.aav..a',
    '..vMavv..av',
    '...vpgggbv',
    '..Hpgbboogb',
    'v.pob..bopoa',
    'aabboogoobvM',
    '.MabgggbwaaD',
    '..vMaavLLMD',
    '....vMMD',
  ],
});

// Mushroom forest — fluorescent spots, a luminous eye and a firefly
// pendant. A spotted cap shelters the pale fillet on its bed of gills.
catchSet('mushroom','edffae a5ee7d 45b889 e5a3ff 9753b8 573980',{
  shoal:[
    '.......HM',
    '....ll..D',
    '...lmmlmmD',
    '.l.mHlMmlmm',
    'llmMlmmmLMl',
    '.mdmmMLmL#HL',
    'lm.MDllLLLMD',
    'l..dMLHmMMD',
    '....ddmDdd',
    '......l',
  ],
  lure:[
    '...lHLLLm',
    '.llLHHMMLmm',
    'lLLHMddDMLlm',
    'mLLLD#H#DLMm',
    '.mMMD###DMM',
    '..mMDDDDMd',
    '...dMMLMd',
    '.....ddm',
    '....L..mM',
    '.......MH',
    '........D',
  ],
  tackle:[
    'Hg........gg',
    '.b........b',
    '..g.l..l.g',
    '...g.mm.g',
    '.ll.bggb.ll',
    'lHlm.gbmllHm',
    'lmmdgHLgdmmD',
    '.mdgLLLMgdd',
    '..bHLHLMMb',
    '...bLLMMb',
    '....gDDb',
    '.....gb',
  ],
  plate:[
    '....lllm',
    '...lHplmm',
    '..llmlmmHm',
    '.lHpmmHmmmd',
    'lmmmdmmmmdmd',
    'dpspppspppbd',
    '.wbbwbbwbww',
    '...pHLpMLb',
    '..HpgMopgob',
    '.sppboobbbt',
    '..ttssssut',
  ],
});

// Desert — a translucent sail and long barbels. A loop of fine gold
// carries the faceted glass drop, with the pin visible behind the loop.
catchSet('desert','e2fff0 7cdece 329696 ffe28a f49a50 b74d4a',{
  shoal:[
    '.....H',
    '....LLM',
    '...LMlML',
    'l..MLmLMm',
    'llLMHLMLLLM',
    '.mMDMMlML#HL',
    '.llDMMLLMMLm',
    'lm...mDLD.l',
    'l.....m..l.m',
    '........m..m',
  ],
  lure:[
    '.........H',
    '......H.LM',
    '....LL.LHM',
    '..L.LMLLM',
    '..LLMLMMD',
    '.HLLMLLD.L',
    '.LMMLMMLM',
    '.MLlMLMD',
    '.MlgDMD',
    '.gbDD',
    'gb',
  ],
  tackle:[
    '.......Hgg',
    '..pgggg...g',
    '.g...bg...g',
    'H..lg..b.gb',
    'g.gg...ggb',
    '.g...ggb',
    '...ggb..mg',
    '.ggb.HL..g',
    'gb..HLLM.g',
    '...gLMMMg',
    '....bDDb',
    '.....gg',
  ],
  plate:[
    '..........p',
    '.......rrog',
    '......rHrwb',
    '.....pgrrb',
    '....Hpgob',
    '...pgbogp',
    '..rroopb..v',
    '.rHrwbb..av',
    '.brwb..rra',
    '.gb...rHrw',
    'bw.....ww',
  ],
});

// Frost — silver char with a warm dotted flank, a crystal growing on
// the fin and a spoked reel. The fish hangs by its tail in the smoke.
catchSet('frost','efffff a2e1ff 568fc7 ffcca4 fe8467 b54e58',{
  shoal:[
    '....HL',
    '....MMD.L',
    'L..DDMDMDMM',
    'LMMLLHMHMMLL',
    '.DMMmMMmL#HM',
    'LMMllmlMLLLD',
    'LM.DDMLmlD',
    'L....D.m',
  ],
  lure:[
    '......H',
    '....L.L.L',
    '....MLLLM',
    '.LM..MLM..L',
    '..HLLLLLLM',
    'LMMDLHHLMMD',
    '..MLMHLMLM',
    '..MDLLMMD.M',
    '.MM.LMLD',
    '.D..MM.M',
    '...MD',
    '..D',
  ],
  tackle:[
    '....ssst..H',
    '..sHLLLMstL',
    '.sHDMMMDMMt',
    '.LDLutLMMDt',
    'sMMLHssLMMMs',
    'sMDtsgbtLDMt',
    'tMMsLbbstMMu',
    'tDLMsstMLDut',
    '.tDMDLLDutb',
    '..tuMMMuttbg',
    '...stttt.uub',
    '.........gu',
  ],
  plate:[
    '...st....t',
    '..s..t..s',
    '..t..u...t',
    '..gbg.....s',
    '.ogbbo...s',
    '...bw..s..t',
    '..Hgoo..s',
    '.pgbgoo..t',
    '.obbpggb',
    '.gpobobb',
    '..b#pbbw',
    '...wwb',
  ],
});

// Crystal — a deep diamond body echoed in the loose opal and its bezel.
// The soup is a wide handled bowl with three pieces above the liquid.
catchSet('crystal','ffe3ff d498ff 8058cb bdfdff 55d8ed 397db5',{
  shoal:[
    '......lL',
    '.....lHM',
    '....lHLLD',
    'M..lMLHlMD',
    'LMmMMLllMML',
    '.mDMMmllL#Hl',
    'MLdDDMmlLMm',
    'L..dDDMMmd',
    '....dDMmd',
    '.....dmD',
    '......d',
  ],
  lure:[
    '....HHl',
    '..LLLlllM',
    '.LMLHLLlmm',
    'LMMLLllMmd',
    'MLMMlllMmd',
    'mMMLllMMmd',
    '.dMLlMMMd',
    '..dMlMDd',
    '...dMDd',
    '....Dd',
  ],
  tackle:[
    '....HLLl',
    '...LLllmM',
    '..sHLMlMDs',
    '..gMLmDDbg',
    '.ggbMmdgbsg',
    'sHgbgggbbgtu',
    'sgb..bb..bgt',
    'gt........gt',
    'sgb......bgt',
    '.sgg....ggt',
    '..tggggggt',
    '....bbbb',
  ],
  plate:[
    '....l...M',
    '...s...L',
    '....t...m',
    '...pL..aa',
    '..sLLMlalps',
    '.sogMlmlogot',
    'sHsspppggsst',
    'tHsstssssstu',
    '.tLMMmMMttu',
    '..tssssttu',
    '...uuuuuu',
    '....sttt',
  ],
});

// Depths — a low head outlined by fiery whiskers. The basalt branch
// fractures along hot seams that reappear on the flukes of the anchor.
catchSet('depths','b7a3a5 665272 433350 fff090 ff8139 c63832',{
  shoal:[
    '...Mm....lm',
    'm.MMmHLLM..d',
    'lmMLLLLMMM',
    '.dMMmMMLMl#M',
    'mmDMdMMMDMMm',
    'm.DDMMDDdmlm',
    '...DmDDl.m.d',
    '...d..l..m.d',
    '.....m..d.d',
  ],
  lure:[
    '.......LLM',
    '......LHMMD',
    '....MLLlmMD',
    '...LMMmdDD',
    '...LlmMD..d',
    '..MlMD',
    '..LmDD',
    '.LMMD',
    '.lmD.M',
    '.MD',
    'mD',
    'D',
  ],
  tackle:[
    'gg...gg...gb',
    '.b..g..g..b',
    '..ggb..bgg',
    '....bggb',
    '..HLLLLLLM',
    '..MbglmbDM',
    '.....LMD',
    '.L...LmD..L',
    'LMm..LMD.lLM',
    'mDMD.LMD.MDd',
    '..mMMLMMDd',
    '....dMDd',
  ],
  plate:[
    '..m...t..m',
    '.g...u...g',
    '..r....gg',
    'pg..gpppgoo',
    '.obgobobobob',
    'boobogpbgp#b',
    'b.bwwwwwbbw',
    'stststststst',
    '.wmlwbmrwlw',
    'uMdrLmDMDmDu',
    '..uDDuuDDu',
  ],
});

// Sky — broad, upturned wings, a star-tipped ray and a feather sewn
// around a brass pin. The fried wings peek out from a cone of paper.
catchSet('sky','f6ffff a2eafb 5799d3 ffd9ee ed9ed7 966db7',{
  shoal:[
    'L..........L',
    'LL..L..L..LM',
    '.HLLHLLHLLM',
    '.LMMLLLLMMm',
    '..Mm#LL#Mm',
    '...DlMMlD',
    '....dMDd',
    '.....M',
    '.....M...l',
    '.....D..m',
    '......dm',
  ],
  lure:[
    '........L',
    '.......HLl',
    '.....LLHHLLM',
    '......lHLm',
    '.....lMLD',
    '....lML.M',
    '...lML..D',
    '..mML.m',
    '.mLM.d',
    'mMD',
    'D',
  ],
  tackle:[
    '.......LLLH',
    '....LLLHLMM',
    '...LLLMMgM',
    '..HLMMLgg',
    '.LLMMggLLM',
    '.LMgggMMm',
    'LgHglmm',
    'g.gLLllm',
    'g.bmmd...g',
    '.bg....ggb',
    '...ggggb',
  ],
  plate:[
    '.gp.....pg',
    'pHggoa.gHpg',
    '.gogpavggob',
    '.obbggpobogb',
    's.ogpgbogb.s',
    'Hssbgbogbstt',
    '.sHssoostss',
    '..sssttssu',
    '..tsttstu',
    '...tHsst',
    '....tst',
    '.....u',
  ],
});

export function anglerIcon(b,x,y,item) {
  if (typeof item!=='string' || !Object.hasOwn(anglerIcons,item)) return false;
  b.stamp(Math.floor(x-7),Math.floor(y-7),anglerIcons[item],anglerPalettes[item]);
  return true;
}
