/* Local browser sweep, no external fonts, media or maps. */
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.FORGE_PLAYWRIGHT||'playwright');
const base=process.argv[2]||'http://127.0.0.1:18943';
const b=await chromium.launch({executablePath:process.env.FORGE_CHROMIUM,args:['--no-sandbox']});
const routes=['dashboard','workout','project500','programs','overload','bodymap','stations','equipment','freestyle','calisthenics','hiit','timer','run','library','schedule','nutrition','fasting','sleep','activity','body','cardio','progress','analytics','achievements','settings'];
try {
  for(const width of [320,390,1440]){
    const c=await b.newContext({viewport:{width,height:900},hasTouch:width<600,isMobile:width<600});
    await c.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    const p=await c.newPage();const errors=[],overflow=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Skip setup',exact:true}).click();
    for(const route of routes){
      await p.evaluate(r=>window.navigate(r),route);
      const section=p.locator('#page-'+route+'.active');
      await section.waitFor({timeout:5000});
      assert.ok((await section.innerText()).trim().length>15, route+' should render meaningful content');
      const actual=await p.evaluate(()=>document.documentElement.scrollWidth);
      if(actual>width+1)overflow.push([route,actual]);
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({width,routeCount:routes.length,overflow}));
    await c.close();
  }
} finally{await b.close();}
