import {encode,checkPlayback,config} from './encode.mjs';
import {validateRecipe} from '../contracts/recipe.mjs';

export async function available() {
  try {return !!(await globalThis.VideoEncoder?.isConfigSupported(config))?.supported;}
  catch {return false;}
}
function run(recipe,progress,signal) {
  signal.throwIfAborted();
  if (location.protocol==='file:' || !globalThis.Worker || !globalThis.OffscreenCanvas)
    return encode(recipe,progress,signal);
  return new Promise((resolve,reject)=>{
    const worker=new Worker('/packages/export/worker.mjs',{type:'module'});
    function finish(fn,value) {
      signal.removeEventListener('abort',cancel);
      worker.terminate();
      fn(value);
    }
    const cancel=()=>finish(reject,signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=e=>finish(reject,Error(e.message||'Не удалось запустить кодировщик.'));
    worker.onmessage=({data})=>{
      if (data.error) finish(reject,Error(data.error));
      else if(data.blob) finish(resolve,{blob:data.blob,stats:{...data.stats,worker:true}});
      else progress(data.done,data.count);
    };
    worker.postMessage(recipe);
  });
}
let tested=false;
export async function exportVideo(input,progress,signal) {
  const recipe=structuredClone(validateRecipe(input));
  if(!tested && recipe.durationSec>5) {
    const probe={...recipe,durationSec:5};
    const sample=await run(probe,()=>{},signal);
    await checkPlayback(sample.blob,probe);
    tested=true;
  }
  signal.throwIfAborted();
  const result=await run(recipe,progress,signal);
  signal.throwIfAborted();
  await checkPlayback(result.blob,recipe);
  signal.throwIfAborted();
  tested=true;
  return result;
}
