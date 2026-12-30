import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {pipeline} from 'node:stream/promises';

const root=new URL('../',import.meta.url);
const routes=['/','/scene/ring-flow-01','/license','/favorites'];
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.mp4':'video/mp4'};

export function rangeFor(value,size) {
  const match=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!match || (!match[1]&&!match[2])) return null;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
  return start<=end && start<size ? {start,end} : null;
}

export async function serve(port=0) {
  const server=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method)) {res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
      const url=new URL(req.url,'http://localhost');
      const path=routes.includes(url.pathname)?'/apps/web/index.html':url.pathname;
      if(!/^\/(apps\/web|packages|content|tests\/e2e|outputs|samples)\/[\w./-]+$/.test(path) || path.includes('..')) throw Error();
      const type=mime[extname(path)];
      if(!type) throw Error();
      const file=new URL(path.slice(1),root);
      const {size}=await stat(file);
      const headers={'Content-Type':type,'Cache-Control':'no-store','Content-Length':size};
      let range;
      if(type==='video/mp4'){
        headers['Accept-Ranges']='bytes';
        if(url.searchParams.has('download')) headers['Content-Disposition']='attachment; filename="'+path.split('/').pop()+'"';
        if(req.headers.range) {
          range=rangeFor(req.headers.range,size);
          if(!range){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return;}
          headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+size;
          headers['Content-Length']=range.end-range.start+1;
        }
      }
      res.writeHead(range?206:200,headers);
      if(req.method==='HEAD') res.end();
      else await pipeline(createReadStream(file,range),res);
    }catch{
      if(!res.headersSent) {res.writeHead(404);res.end('Not found');}
      else res.destroy();
    }
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  return {server,url:'http://127.0.0.1:'+server.address().port};
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) console.log((await serve(4173)).url);
