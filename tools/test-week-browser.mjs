/* Run with Playwright installed outside the app: FORGE_PLAYWRIGHT=file:///.../playwright/index.mjs FORGE_CHROMIUM=/path/to/chromium node tools/test-week-browser.mjs */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
const { chromium } = await import(process.env.FORGE_PLAYWRIGHT || 'playwright');
const port = Number(process.env.FORGE_TEST_PORT) || 18814;
const url = 'http://127.0.0.1:'+port;
const server = spawn('python', ['tools/devserver.py', String(port)], { stdio:'ignore' });
let browser;
try {
  for(let i=0;i<40;i++){
    if(await fetch(url).then(r=>r.ok).catch(()=>false))break;
    if(i===39)throw new Error('Static server unavailable');
    await delay(100);
  }
  browser=await chromium.launch({executablePath:process.env.FORGE_CHROMIUM,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true, timezoneId:'America/Chicago'});
  const p=await context.newPage(); const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-10T18:00:00Z'));
  await p.goto(url, { waitUntil:'domcontentloaded' });
  await p.waitForFunction(()=>!!window.__forge_store);
  await p.evaluate(()=>{window.__forge_store.state.settings.tourDone=true;});
  await p.getByRole('button',{name:/Skip setup/}).click();
  await p.waitForFunction(()=>Boolean(window.__forge_store?.state.onboarded));
  await p.evaluate(()=>{
    const {state,save}=window.__forge_store;
    state.settings.weeklyGoal=2;
    state.workoutLog=[
      {id:'work-1',date:'2026-12-07',type:'strength',duration:30},
      {id:'work-2',date:'2026-12-07',type:'strength',duration:32},
      {id:'work-3',date:'2026-12-08',type:'mobility',duration:12},
      {id:'work-4',date:'2026-12-10',type:'strength',duration:22},
      {id:'work-5',date:'2026-12-01',type:'strength',duration:20}
    ];
    state.bodyLog=[{id:'checkin-1',date:'2026-12-09',weight:160}];
    save();
    window.refreshCurrentPage();
  });
  await p.getByRole('button',{name:'Open training week: 2 of 2 training days'}).tap();
  const card=p.getByRole('region',{name:'Your training week'});
  await card.waitFor();
  assert.match(await card.innerText(),/Goal met/);
  assert.match(await card.innerText(),/1 more than by this point last week/);
  assert.match(await card.innerText(),/No extra session needed/);
  for(const [day,type] of [['Monday','Training'],['Tuesday','Mobility'],['Wednesday','Check-in'],['Friday','Upcoming']])
    assert.equal(await card.getByLabel(day+': '+type, {exact:true}).count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await p.getByRole('button',{name:'Raise weekly goal'}).tap();
  assert.match(await card.innerText(),/2 \/ 3 training days/);
  await p.getByRole('button',{name:'Lower weekly goal'}).tap();
  if(process.env.FORGE_WEEK_SCREENSHOT)await card.screenshot({path:process.env.FORGE_WEEK_SCREENSHOT,animations:'disabled'});
  await p.evaluate(async()=>{await navigator.serviceWorker.ready});
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await p.reload({waitUntil:'domcontentloaded'});
  await card.waitFor();
  assert.match(await card.innerText(),/Goal met/);
  assert.deepEqual(errors,[]);
  console.log('PASS Chromium 390×844: mobile dashboard link, rank week calendar, adjustable goal, same-weekday comparison, and offline reload after service worker ready.');
} finally {
  await browser?.close();
  if(server.exitCode==null){server.kill();await once(server,'exit');}
}
