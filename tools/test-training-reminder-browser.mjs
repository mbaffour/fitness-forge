/* PSV_CHROMIUM=/path/to/chromium node tools/test-training-reminder-browser.mjs */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PSV_PLAYWRIGHT || 'playwright');
const dir = fileURLToPath(new URL('../', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (request, response) => {
  try {
    const file = join(dir, new URL(request.url, 'http://127.0.0.1').pathname === '/' ? 'index.html' : new URL(request.url, 'http://127.0.0.1').pathname);
    response.writeHead(200,{ 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch { if (!response.headersSent) response.writeHead(404); response.end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({ executablePath:process.env.PSV_CHROMIUM, args:['--no-sandbox'] });
try {
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/Chicago',serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[], network=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/')) return route.continue(); network.push(route.request().url()); return route.abort();});
  await page.addInitScript(()=>{
    if (!localStorage.getItem('fitness_forge_v1')) localStorage.setItem('fitness_forge_v1',JSON.stringify({
      onboarded:true, profile:{name:'PRIVATE-SAMPLE', weight:111, daysPerWeek:3, goal:'strength'},program:{name:'Test program',phases:[]},settings:{tourDone:true}
    }));
  });
  await page.goto(base+'/#settings');
  await page.locator('#training-reminder-form').waitFor();
  assert.equal(await page.locator('#training-reminder-day').inputValue(),'1');
  assert.equal(await page.locator('#training-reminder-time').inputValue(),'18:00');
  await page.locator('#training-reminder-day').selectOption('3');
  await page.locator('#training-reminder-time').fill('19:30');
  if(process.env.FORGE_REMINDER_EVIDENCE){
    await page.locator('#training-reminder-form').scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.FORGE_REMINDER_EVIDENCE,animations:'disabled'});
  }
  const before=network.length;
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download calendar reminder (.ics)',exact:true}).click();
  const file=await pending;
  assert.equal(file.suggestedFilename(),'fitness-forge-training-reminder.ics');
  const ics=await readFile(await file.path(),'utf8');
  assert.match(ics,/DTSTART:\d{8}T193000\r\n/);
  assert.match(ics,/RRULE:FREQ=WEEKLY;BYDAY=WE\r\n/);
  assert.doesNotMatch(ics,/PRIVATE-SAMPLE|weight|TZID|ATTENDEE|ORGANIZER/i);
  assert.equal(network.length,before,'export starts no offsite requests');
  assert.match(await page.locator('#training-reminder-status').textContent(),/Import it into your calendar/);
  await page.reload();
  assert.equal(await page.locator('#training-reminder-day').inputValue(),'3');
  assert.equal(await page.locator('#training-reminder-time').inputValue(),'19:30');
  assert.deepEqual(errors,[]);
  if(process.env.FORGE_REMINDER_ICS) await file.saveAs(process.env.FORGE_REMINDER_ICS);
  console.log('PASS Settings 390px, valid calendar download, no profile string in calendar, persisted schedule on reload, no page errors.');
}finally{await browser.close();server.close();}
