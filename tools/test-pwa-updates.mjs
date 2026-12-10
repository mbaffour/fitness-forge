/* Run: FORGE_PLAYWRIGHT=file:///.../playwright/index.mjs FORGE_CHROMIUM=/path/to/chromium node tools/test-pwa-updates.mjs */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
async function until(page, predicate, arg) {
  for (let i=0;i<120;i++){ if(await page.evaluate(predicate,arg)) return; await delay(100); }
  throw new Error('Timed out waiting for '+predicate.toString());
}
const { chromium } = await import(process.env.FORGE_PLAYWRIGHT || 'playwright');
const app = resolve(new URL('..',import.meta.url).pathname);
const baseSW = await readFile(resolve(app,'sw.js'),'utf8');
const version = Number(baseSW.match(/const CACHE = 'forge-v(\d+)'/)[1]);
let current = version, failFile = false;
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const server=createServer(async (req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  res.setHeader('Cache-Control','no-store');
  if(!pathname.startsWith('/forge/')) return res.writeHead(200,{'Content-Type':'text/html'}).end('<h1>Another app</h1>');
  const rel=pathname.slice('/forge/'.length)||'index.html';
  const path=resolve(app,rel);
  if(!path.startsWith(app+sep))return res.writeHead(404).end();
  if(rel==='sw.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(baseSW.replace("'forge-v"+version+"'", "'forge-v"+current+"'")+"\nself.addEventListener('message', event=>event.ports[0]?.postMessage(CACHE));");
  if(failFile && rel==='src/main.js')return res.writeHead(503).end('Synthetic unavailable file');
  try {
    const bytes=await readFile(path);
    const body=rel==='index.html' ? bytes.toString('utf8').replace('</head>', `<meta name="test-shell-version" content="${current}"></head>`) : bytes;
    return res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'}).end(body);
  }
  catch{return res.writeHead(404).end()}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const root='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.FORGE_CHROMIUM,args:['--no-sandbox']});
  const ctx=await browser.newContext();
  const other=await ctx.newPage();await other.goto(root+'/other-app/');
  await other.evaluate(async()=>{const c=await caches.open('other-app-content');await c.put('/other-app/sentinel',new Response('untouched'));});
  const first=await ctx.newPage();
  await first.goto(root+'/forge/',{waitUntil:'domcontentloaded'});
  await first.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const verifyVersion=async(page,v)=>until(page,async v=>(await caches.keys()).includes('forge-v'+v),v);
  await verifyVersion(first,version);
  await first.evaluate(()=>window.__testSessionStillHere='keep');
  const second=await ctx.newPage();await second.goto(root+'/forge/',{waitUntil:'domcontentloaded'});
  await second.waitForFunction(()=>!!navigator.serviceWorker.controller);

  current=version+1; failFile=true;
  const badState=await second.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    let getState;
    const state=new Promise(ok=>{getState=ok;});
    reg.addEventListener('updatefound',()=>{
      const sw=reg.installing;
      sw?.addEventListener('statechange',()=>{if(sw.state==='redundant'||sw.state==='installed')getState(sw.state);});
    },{once:true});
    await reg.update();return state;
  });
  assert.equal(badState,'redundant');
  assert.equal(await second.evaluate(async v=>(await caches.keys()).includes('forge-v'+v),current),false);
  assert.equal(await first.evaluate(()=>window.__testSessionStillHere),'keep');

  current=version+2;failFile=false;
  await second.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
  await until(second,async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.equal(await first.evaluate(()=>window.__testSessionStillHere),'keep','upgrade must not reload an open tab');
  assert.equal(await second.evaluate(async v=>(await caches.keys()).includes('forge-v'+v),version),true);
  await first.close();await second.close();
  await until(other,async v=>!(await caches.keys()).includes('forge-v'+v),version);
  // A new navigation can race activation itself. Wait on this exact registration's
  // active worker from the independent page before opening Forge again.
  await until(other,async ({ scope, v })=>{
    const reg=await navigator.serviceWorker.getRegistration(scope);
    if (reg?.active?.state!=='activated' || reg.waiting) return false;
    const channel=new MessageChannel();
    const reply=new Promise(ok=>{channel.port1.onmessage=event=>ok(event.data);setTimeout(()=>ok(''),250);});
    reg.active.postMessage('test version',[channel.port2]);
    return await reply==='forge-v'+v;
  },{scope:root+'/forge/',v:current});
  const shellMatrix=await other.evaluate(async ({ root, v })=>{
    const cache=await caches.open('forge-v'+v);
    return Promise.all(['/forge/','/forge/index.html'].map(async path=>{
      const cached=await cache.match(root+path);
      return (await cached?.text())?.match(/name="test-shell-version" content="(\d+)"/)?.[1];
    }));
  },{root,v:current});
  assert.deepEqual(shellMatrix,[String(current),String(current)],'new cache contains only the new shell');
  await ctx.setOffline(true);
  const reopened=await ctx.newPage();await reopened.goto(root+'/forge/',{waitUntil:'domcontentloaded'});
  await reopened.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await verifyVersion(reopened,current);
  assert.equal(await reopened.locator('meta[name="test-shell-version"]').getAttribute('content'),String(current),'offline reopen serves the newly activated shell');
  assert.equal(await other.evaluate(async()=>(await (await caches.open('other-app-content')).match('/other-app/sentinel')).text()),'untouched');
  console.log('PASS: incomplete updates rejected; a complete update waits without reloading open windows; unrelated cache preserved; new app cache active on reopen.');
} finally {await browser?.close();server.close();}
