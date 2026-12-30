import {readFileSync as read, writeFileSync, mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
// Bundle the small, acyclic module graph into an offline page with no runtime fetches.
const modules=new Map();
function bundle(path) {
  if(modules.has(path)) return modules.get(path);
  const source=read(path,'utf8').replace(/from ['"]([.][^'"]+)['"]/g,
    (_,spec)=>"from '"+bundle(resolve(dirname(path),spec))+"'")
    .replace("await (await fetch('/content/ring-flow.json')).json()",read('content/ring-flow.json','utf8').trim());
  const uri='data:text/javascript;base64,'+Buffer.from(source).toString('base64');
  modules.set(path,uri);
  return uri;
}
const html=read('apps/web/index.html','utf8')
  .replace('<link rel="stylesheet" href="/apps/web/style.css">','<style>'+read('apps/web/style.css','utf8')+'</style>')
  .replace('/apps/web/app.mjs',bundle(resolve('apps/web/app.mjs')));
mkdirSync('outputs',{recursive:true});
writeFileSync('outputs/Zalip.html',html);
