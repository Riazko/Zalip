import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=new URL('../',import.meta.url);
export async function serve(port=0) {
  const server=createServer(async(req,res)=>{
    try{
      let path=new URL(req.url,'http://localhost').pathname;
      if (path==='/'||path==='/scene/ring-flow-01') path='/apps/web/index.html';
      if(!/^\/(apps\/web|packages|content|tests\/e2e|outputs|samples)\/[\w./-]+$/.test(path) || path.includes('..')) throw Error();
      const type={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.mp4':'video/mp4'}[extname(path)];
      if(!type) throw Error();
      const data=await readFile(new URL(path.slice(1),root));
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Content-Length':data.length});
      res.end(data);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  return {server,url:'http://127.0.0.1:'+server.address().port};
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) console.log((await serve(4173)).url);
