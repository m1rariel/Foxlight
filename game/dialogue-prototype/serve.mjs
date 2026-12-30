import {createServer} from 'node:http';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
if(process.env.NODE_ENV==='production')throw Error('Только для прототипирования');
const dir='game/dialogue-prototype/';
const bundle=await build({entryPoints:[dir+'ui.js'],bundle:true,write:false,minify:true});
const html=readFileSync(dir+'index.html','utf8').replace('/*script*/',()=>bundle.outputFiles[0].text);
mkdirSync('work/manual',{recursive:true});
writeFileSync('work/manual/572-prototype.html',html);
createServer((req,res)=>{
 if(req.url.split('?')[0]!=='/')return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
}).listen(4189,'127.0.0.1',()=>console.log('http://127.0.0.1:4189/?variant=A'));
