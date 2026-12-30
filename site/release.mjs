// Stage only the public site. Neither the repository nor outputs/ is a web root.
import './build.mjs';
import {checkLinks} from './github.mjs';
import {constants,copyFileSync,lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const site=fileURLToPath(new URL('.',import.meta.url));
const outputs=join(site,'../outputs');
const root=join(outputs,'Foxlight-Site');
const assets=[
  'style.css','reader.css','mobile.css','experience.css',
  'catalog.js','home.js','wiki.js','info.js','motion.js','navigation.js','map.js',
  'art/fox.svg','art/valley.jpg','art/lake.jpg','art/forest.jpg',
  'art/beacon.jpg','art/portal.jpg','art/fishing.jpg',
  'fonts/serif.ttf','fonts/sans.ttf','fonts/cormorantgaramond-OFL.txt','fonts/manrope-OFL.txt'
];
const files=new Map(assets.map(name=>[name,join(site,name)]));
for(const source of files.values()){
  const stat=lstatSync(source);
  assert(stat.isFile()&&stat.size>0,'Ожидается файл '+source);
}
const html=readFileSync(join(site,'index.html'),'utf8');
checkLinks(html);

// Never include stray files in a release or follow links out of the staging area.
const directories=['art','fonts'];
for(const dir of ['',...directories]){
  const folder=join(root,dir);
  mkdirSync(folder,{recursive:true});
  assert(lstatSync(folder).isDirectory(),folder);
  for(const entry of readdirSync(folder,{withFileTypes:true})){
    const name=dir?dir+'/'+entry.name:entry.name;
    assert(entry.isDirectory()?directories.includes(name):
      entry.isFile()&&(files.has(name)||name==='index.html'),'Проверьте посторонний файл '+name);
  }
}
for(const [name,source] of files)copyFileSync(source,join(root,name),constants.COPYFILE_FICLONE);
writeFileSync(join(root,'index.html'),html);
console.log('Сайт подготовлен в outputs/Foxlight-Site. Ничего не опубликовано.');
