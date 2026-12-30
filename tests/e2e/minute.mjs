import {withBrowser} from '../../tools/render/browser.mjs';
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

mkdirSync('work',{recursive:true});
mkdirSync('reports',{recursive:true});
await withBrowser(async(page,url,version)=>{
  const report={browser:version,runs:[]};
  await page.goto(url+'/scene/ring-flow-01');
  for(let n=0;n<2;n++) {
    await page.click('[data-sec="60"]');
    await page.click('#create');
    await page.waitForFunction(()=>!document.querySelector('#download').hidden ||
      document.querySelector('#status').textContent.startsWith('Ошибка'),null,{timeout:360000});
    assert.equal(await page.isVisible('#download'),true,await page.innerText('#status'));
    const stats=JSON.parse(await page.getAttribute('#download','data-stats'));
    const file=resolve('work/minute-'+n+'.mp4');
    const event=page.waitForEvent('download');
    await page.click('#download');
    await (await event).saveAs(file);
    await page.route('**/minute.mp4',r=>r.fulfill({path:file,contentType:'video/mp4'}));
    const measured=await page.evaluate(async()=>(await import('/tests/e2e/inspect.mjs')).inspect('/minute.mp4',60));
    await page.unroute('**/minute.mp4');
    assert.equal(measured.decodedFrames,1800);
    report.runs.push({stats,file:measured});
    console.log(stats);
    await page.click('#restore');
  }
  writeFileSync('reports/minute.json',JSON.stringify(report,null,2)+'\n');
});
