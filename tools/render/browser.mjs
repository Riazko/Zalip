import {createRequire} from 'node:module';
import {serve} from '../server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
export async function withBrowser(fn) {
  const {server,url}=await serve();
  let browser;
  try {
    browser=await chromium.launch({
      ...(process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'}),
      headless:true,timeout:90000,
      args:['--disable-crashpad-for-testing','--disable-crash-reporter','--disable-gpu','--noerrdialogs','--enable-precise-memory-info']
    });
    const page=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'});
    page.on('pageerror',e=>console.error(e.message));
    page.on('console',m=>{ if(m.type()!=='debug') console.log(m.text()); });
    await fn(page,url,browser.version());
  } finally {await browser?.close();server.close();}
}
