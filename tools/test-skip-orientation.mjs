/* Run against tools/devserver.py: FORGE_PLAYWRIGHT=file:///.../playwright/index.mjs FORGE_CHROMIUM=/path/to/chromium [FORGE_WEBKIT=/path/to/pw_run.sh] node tools/test-skip-orientation.mjs */
import assert from 'node:assert/strict';
const { chromium, webkit } = await import(process.env.FORGE_PLAYWRIGHT || 'playwright');
const root=process.argv[2]||'http://127.0.0.1:18911';
const engines=[['Chromium',chromium,{executablePath:process.env.FORGE_CHROMIUM,args:['--no-sandbox']}]];
if(process.env.FORGE_WEBKIT)engines.push(['WebKit',webkit,{executablePath:process.env.FORGE_WEBKIT}]);
for(const [name,engine,options] of engines) {
  const browser=await engine.launch(options);
  try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===root?route.continue():route.abort());
    const page=await ctx.newPage(); const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
    await page.goto(root,{waitUntil:'domcontentloaded'});
    const skip=page.getByRole('button',{name:'Skip setup',exact:true});
    assert.ok((await skip.boundingBox()).height>=44);
    await skip.tap();
    await page.locator('#page-dashboard.active').waitFor();
    await page.waitForTimeout(650); // regression: previous tour appeared after 400 ms
    assert.equal(await page.locator('#coach-tour').count(),0);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#page-dashboard.active').waitFor();
    await page.waitForTimeout(650);
    assert.equal(await page.locator('#coach-tour').count(),0);
    await page.locator('#tabbar').getByRole('button',{name:/Profile/}).tap();
    await page.getByRole('button',{name:'Show walkthrough',exact:true}).tap();
    await page.locator('#coach-tour').waitFor();
    await page.locator('#coach-tour').getByRole('button',{name:'Skip',exact:true}).tap();
    assert.equal(await page.locator('#coach-tour').count(),0);
    assert.deepEqual(errors,[]);
    console.log(name+' PASS: one tap skips quiz and tour, reload stays quiet, Settings opens and dismisses the optional walkthrough.');
  } finally {await browser.close();}
}
