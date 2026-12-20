import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
if(process.env.NODE_ENV==='production') throw new Error('Прототип доступен только для разработки');
const bundle=await build({entryPoints:['game/craft-prototype/ui.js'],bundle:true,write:false});
const files=new Map([['/','game/craft-prototype/index.html'],['/style.css','game/craft-prototype/style.css'],['/valley.png','work/tickets/trees/tree-valley.png']]);
for(const id of ['wood','stone','crop']) files.set('/'+id+'.png','assets/foxlight/items/'+id+'.png');
createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/ui.js') return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bundle.outputFiles[0].contents);
  if(!files.has(path)) return res.writeHead(404).end();
  res.setHeader('Content-Type',path==='/'?'text/html':path.endsWith('.css')?'text/css':'image/png');
  res.end(readFileSync(files.get(path)));
}).listen(4187,'127.0.0.1',()=>console.log('http://127.0.0.1:4187/?variant=A13'));
