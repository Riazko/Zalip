import {withBrowser} from '../../tools/render/browser.mjs';
import {trajectory} from './trajectory.mjs';
import base from '../../content/ring-flow.json' with {type:'json'};
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
await withBrowser(async(page,url,version)=>{
  await page.goto(url);
  const checks=[];
  for(const n of [88,128]) {
    const input={...base,params:{...base.params,ballCount:n}};
    const node=await trajectory(input);
    const chrome=await page.evaluate(async r=>(await import('/tests/e2e/trajectory.mjs')).trajectory(r),input);
    console.log({node,chrome});assert.deepEqual(node,chrome);
    checks.push({node,chrome});
  }
  mkdirSync('reports',{recursive:true});
  writeFileSync('reports/trajectory.json',JSON.stringify({node:process.version,browser:version,checks},null,2)+'\n');
});
