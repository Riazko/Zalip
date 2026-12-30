import {withBrowser} from './browser.mjs';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cpus,totalmem,release,platform} from 'node:os';
import {resolve} from 'node:path';
const verify=process.argv.includes('--verify');
const durations=process.argv.slice(2).filter(x=>!x.startsWith('--')).map(Number);
if(!durations.length) durations.push(5,43);
if(!durations.every(x=>x===5||x===43)) throw Error('Use 5 or 43');
for(const folder of ['outputs','reports','work']) mkdirSync(folder,{recursive:true});
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
await withBrowser(async(page,url,version)=>{
  await page.goto(url+'/scene/ring-flow-01');
  await page.waitForSelector('#colors i',{state:'attached'});
  for(const seconds of durations) {
    const report={platform:platform()+' '+release(),cpu:cpus()[0].model.trim(),ramBytes:totalmem(),
      browserVersion:version,headless:true,recipeSha256:sha('content/ring-flow.json')};
    const name='zalip-ring-flow-'+seconds+'s-1080x960.mp4';
    const out=verify && !existsSync('outputs/'+name) ? 'samples/'+name : 'outputs/'+name;
    await page.click('[data-sec="'+seconds+'"]');
    if(!verify) {
      const runs=process.argv.includes('--repeat')?2:1;
      report.runs=[];
      for(let j=0;j<runs;j++) {
        if(j) {
          await page.click('[data-sec="'+(seconds===5?43:5)+'"]');
          await page.click('[data-sec="'+seconds+'"]');
        }
        await page.click('#create');
        await page.waitForFunction(()=>!document.querySelector('#download').hidden ||
          document.querySelector('#status').textContent.startsWith('Ошибка'),null,{timeout:360000});
        if(!await page.locator('#download').isVisible()) throw Error(await page.innerText('#status'));
        const stats=JSON.parse(await page.getAttribute('#download','data-stats'));
        const ready=page.waitForEvent('download',{timeout:60000});
        await page.click('#download');
        const download=await ready;
        const dest=j?'work/repeat-'+name:out;
        await download.saveAs(resolve(dest));
        const digest=sha(dest);
        if(stats.illegal!==0 || stats.frames!==seconds*30) throw Error('simulation or count');
        report.runs.push({...stats,sha256:digest});
        console.log(seconds+'s run '+(j+1),stats);
        if(j) {
          report.sameBytes=report.runs[0].sha256===digest;
          await page.route('**/repeat.mp4',route=>route.fulfill({path:resolve(dest),contentType:'video/mp4'}));
          report.repeatFile=await page.evaluate(async seconds=>{
            const {inspect}=await import('/tests/e2e/inspect.mjs');
            return inspect('/repeat.mp4',seconds);
          },seconds);
          await page.unroute('**/repeat.mp4');
        }
      }
    }
    report.sha256=sha(out);
    console.log('Checking '+name);
    report.file=await page.evaluate(async({out,seconds})=>{
      const {inspect}=await import('/tests/e2e/inspect.mjs');
      return inspect('/'+out,seconds);
    },{out,seconds});
    const result='reports/'+seconds+'s.json';
    if(verify && existsSync(result)) {
      const previous=JSON.parse(readFileSync(result,'utf8'));
      if(previous.sha256!==report.sha256) throw Error('Digest differs from recorded export');
    }
    writeFileSync(verify?'work/check-'+seconds+'s.json':result,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report.file));
  }
});
