import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

if (process.env.NODE_ENV==='production') throw new Error('Только для прототипирования');
const dir='game/gear-prototype/';
const bundle=await build({entryPoints:[dir+'ui.js'],bundle:true,write:false});
const files=new Map([
  ['/', ['text/html; charset=utf-8',readFileSync(dir+'index.html')]],
  ['/style.css',['text/css',readFileSync(dir+'style.css')]],
  ['/ui.js',['text/javascript',bundle.outputFiles[0].contents]]
]);
createServer((req,res)=>{
  const file=files.get(req.url.split('?')[0]);
  if(!file) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':file[0],'Cache-Control':'no-store'}).end(file[1]);
}).listen(4188,'127.0.0.1',()=>console.log('http://127.0.0.1:4188/?variant=A1a'));
