import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {demux} from '../../tests/e2e/inspect.mjs';
import {mp4} from '../../packages/export/mp4.mjs';
import {validateRecipe} from '../../packages/contracts/recipe.mjs';

const readJson=name=>JSON.parse(readFileSync(name,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const recipe=validateRecipe(readJson('content/ring-flow.json'));
const report=readJson('reports/43s.json');
const src=readFileSync('samples/zalip-ring-flow-43s-1080x960.mp4');
if(sha(src)!==report.sha256 || sha(readFileSync('content/ring-flow.json'))!==report.recipeSha256)
  throw Error('Expected the verified 43s video and recipe from stage 0.');
const {samples,config}=demux(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength),recipe.durationSec);

async function clip(file,duration) {
  const count=duration*recipe.fps;
  const blob=mp4(recipe,config,samples.slice(0,count).map(s=>({
    key:s.type==='key',timestamp:s.timestamp,bytes:s.data
  })));
  const buffer=await blob.arrayBuffer();
  const actual=demux(buffer,duration);
  if(actual.samples.some((s,i)=>!Buffer.from(s.data).equals(samples[i].data))) throw Error('Changed video samples');
  writeFileSync('samples/'+file,new Uint8Array(buffer));
  return {file,bytes:blob.size,sha256:sha(new Uint8Array(buffer)),duration,frames:count};
}
const ready=await clip('zalip-ring-flow-30s-1080x960.mp4',30);
const preview=await clip('ring-flow-preview.mp4',5);
const card={title:'Через прорезь',ending:'flow',source:'ring-flow-01',license:null,
  recipe:{...recipe,durationSec:ready.duration},ready,preview};
writeFileSync('content/ready.json',JSON.stringify(card,null,2)+'\n');
console.log(ready,preview);
