/* FORGE_PLAYWRIGHT=file:///.../playwright/index.mjs FORGE_CHROMIUM=... FORGE_WEBKIT=... node tools/test-heatmap-browser.mjs */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
const {chromium,webkit}=await import(process.env.FORGE_PLAYWRIGHT || 'playwright');
const port=Number(process.env.FORGE_TEST_PORT) || 18836,url='http://127.0.0.1:'+port;
const server=spawn('python',['tools/devserver.py',String(port)],{stdio:'ignore'});
try {
  for(let i=0;i<40;i++){
    if(await fetch(url).then(r=>r.ok).catch(()=>false))break;
    if(i===39)throw new Error('Static server unavailable');
    await delay(100);
  }
  for(const [name, engine, executablePath, width] of [
    ['Chromium',chromium,process.env.FORGE_CHROMIUM,390],
    ...(process.env.FORGE_WEBKIT ? [['WebKit',webkit,process.env.FORGE_WEBKIT,320]] : []),
  ]){
    const browser=await engine.launch({executablePath,args:name==='Chromium'?['--no-sandbox']:[]});
    try {
      const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Chicago'});
      const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
      await p.clock.setFixedTime(new Date('2026-12-10T18:00:00Z'));
      await p.goto(url,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>!!window.__forge_store);
      await p.evaluate(()=>window.__forge_store.state.settings.tourDone=true);
      await p.getByRole('button',{name:/Skip setup/}).tap();
      await p.evaluate(()=>window.navigate('achievements'));
      const heat=p.getByRole('region',{name:'Workout heat map'});
      await heat.getByText('0 workout days',{exact:true}).waitFor();
      await p.evaluate(()=>{
        const {state,save}=window.__forge_store;
        state.workoutLog=[];
        const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const dates = new Date(2026,8,21,12);
        for(let w=0;w<11;w++){
          for(const i of (w%3===0 ? [0,2,5] : w%3===1 ? [1,4] : [0,3,4])){
            const d=new Date(dates);d.setDate(d.getDate()+w*7+i);
            state.workoutLog.push({date:iso(d),type:'strength',duration:35});
          }
        }
        state.workoutLog.push({date:'2026-12-07',type:'strength',duration:30},{date:'2026-12-07',type:'strength',duration:28},
          {date:'2026-11-25',type:'strength',duration:18},{date:'2026-12-08',type:'mobility',duration:12},{date:'2026-12-11',type:'strength',duration:20});
        state.cardioLog=[{date:'2026-12-07',durationMinutes:16},{date:'2026-12-08T03:00:00Z',durationMinutes:12}];
        state.hiitState={...state.hiitState,logs:[{date:'2026-12-10',mins:15}]};
        state.bodyLog=[{date:'2026-12-09',weight:160}];
        save();window.refreshCurrentPage();
      });
      await heat.getByText('31 workout days',{exact:true}).waitFor();
      const cell=(d)=>heat.locator(`[data-workout-day="${d}"]`);
      assert.equal(await cell('2026-12-07').getAttribute('aria-label'),'Monday, Dec 7, 2026 · 4 workouts');
      assert.match(await cell('2026-12-07').getAttribute('class'),/is-3/);
      assert.match(await cell('2026-12-08').getAttribute('aria-label'),/No workouts logged/);
      assert.match(await cell('2026-12-09').getAttribute('aria-label'),/No workouts logged/);
      assert.equal(await cell('2026-12-11').count(),0);
      assert.equal(await heat.locator('button[tabindex="0"]').count(),1);
      await cell('2026-12-07').tap();
      assert.match(await heat.getByRole('status').innerText(),/4 workouts/);
      await cell('2026-12-07').focus();
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.workoutDay),'2026-12-08');
      assert.match(await heat.getByRole('status').innerText(),/No workouts logged/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      const widths = await heat.locator('button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
      assert.ok(widths.every(n=>n>=24));
      await cell('2026-12-07').tap();
      if(name==='Chromium' && process.env.FORGE_HEAT_SCREENSHOT){
        await heat.screenshot({path:process.env.FORGE_HEAT_SCREENSHOT,animations:'disabled',style:'.mobile-topbar,.stats-strip{visibility:hidden!important}'});
      }
      await p.evaluate(async()=>{await navigator.serviceWorker.ready});
      await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
      assert.ok(await p.evaluate(async()=>Boolean(await caches.match('./src/forge-heatmap.css'))));
      if(name==='Chromium'){
        await context.setOffline(true);
        await p.reload({waitUntil:'domcontentloaded'});
        await heat.getByText('31 workout days',{exact:true}).waitFor();
        assert.match(await cell('2026-12-07').getAttribute('aria-label'),/4 workouts/);
      }
      assert.deepEqual(errors,[]);
      console.log(`PASS ${name} ${width}px: empty & filled history, tap and keyboard, local midnight, future hidden, and cached CSS.`);
    } finally { await browser.close(); }
  }
}finally{ if(server.exitCode==null){server.kill();await once(server,'exit');} }
