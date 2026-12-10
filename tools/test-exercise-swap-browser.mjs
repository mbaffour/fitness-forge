/* Run against tools/devserver.py with FORGE_PLAYWRIGHT and FORGE_CHROMIUM set if needed. */
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.FORGE_PLAYWRIGHT||'playwright');
const base=process.argv[2]||'http://127.0.0.1:18916';
const engines=[['Chromium',chromium,{executablePath:process.env.FORGE_CHROMIUM,args:['--no-sandbox']}]];
if(process.env.FORGE_WEBKIT)engines.push(['WebKit',webkit,{executablePath:process.env.FORGE_WEBKIT}]);
for(const [name,engine,options] of engines){
  const b=await engine.launch(options);
  try{
    const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await c.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Skip setup',exact:true}).tap();
    await p.locator('#page-dashboard.active').waitFor();
    await p.evaluate(async()=>{
      const s=await import('/src/store.js');
      s.saveGymProfile('Test gym',['barbell']);
      window.startActiveWorkout('test-swap','Test swap',[{id:'squat_bb',sets:3,reps:'8–10',prescribed:{weight:135,reps:'8',sets:3}}]);
    });
    const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('fitness_forge_active_session')).session);
    const load=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('fitness_forge_v1')));
    await p.locator('#wi-0').fill('95'); await p.locator('#ri-0').fill('8');
    await p.locator('#ex-block-0').getByRole('button',{name:'Log set',exact:true}).tap();
    assert.equal((await draft()).exercises[0].sets.length,1);
    await p.getByRole('button',{name:'Swap Barbell Back Squat',exact:true}).tap();
    const picker=p.locator('#exercise-picker');
    assert.match(await picker.locator('#swap-picker-explainer').innerText(),/2 sets left/);
    const listed=()=>picker.locator('[data-exercise-id]').evaluateAll(ns=>ns.map(n=>n.dataset.exerciseId));
    assert.ok((await listed()).includes('squat_front'));
    assert.ok(!(await listed()).includes('squat_db'));
    await picker.getByRole('checkbox',{name:/Avoid gear.*Barbell/}).check();
    const choices=await listed();
    assert.ok(!choices.includes('squat_front') && !choices.includes('bss'));
    assert.ok(choices.includes('squat_bw'));
    const search=picker.getByRole('searchbox',{name:'Search exercises'});
    await search.fill('no matching exercise');
    await picker.getByText(/No matching alternatives/).waitFor();
    await search.fill('Bodyweight Squat');
    await picker.getByRole('button',{name:/Bodyweight Squat/}).first().tap();
    const swapped=await draft();
    assert.equal(swapped.exercises.length,2);
    assert.deepEqual({id:swapped.exercises[0].exId,sets:swapped.exercises[0].targetSets,reps:swapped.exercises[0].targetReps,load:swapped.exercises[0].prescribed?.weight},{id:'squat_bw',sets:2,reps:'8–10',load:undefined});
    assert.equal(swapped.exercises[1].exId,'squat_bb');
    assert.equal(swapped.exercises[1].sets[0].weight,95);
    assert.equal(swapped.exercises[1].sets[0].reps,8);
    assert.equal(swapped.exercises[1].swapRetired,true);
    assert.equal(await p.locator('#next-set-1').count(),0);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#active-session-overlay').waitFor();
    assert.equal((await draft()).exercises[1].sets[0].weight,95);
    await p.locator('#ri-0').fill('10');
    await p.locator('#ex-block-0').getByRole('button',{name:'Log set',exact:true}).tap();
    await p.evaluate(()=>window.finishActiveWorkout());
    await p.locator('#active-session-overlay').waitFor({state:'hidden'});
    const session=(await load()).sessions[0];
    assert.deepEqual(session.exercises.map(e=>[e.exId,e.sets[0].reps]),[['squat_bw',10],['squat_bb',8]]);
    // Stress: two substitutions during one session, including a warm-up,
    // followed by cancelling the picker and two independent reloads.
    await p.evaluate(()=>{
      window.startActiveWorkout('stress-swaps','Repeated swaps', [{id:'squat_bb',sets:4,reps:'8–10',prescribed:{weight:135,sets:4,reps:'8'}}]);
    });
    const perform=async (i,n,weight,warmup=false)=>{
      if(weight!=null)await p.locator('#wi-'+i).fill(String(weight));
      await p.locator('#ri-'+i).fill(String(n));
      if(warmup)await p.locator('#wu-'+i).tap();
      await p.locator('#ex-block-'+i).getByRole('button',{name:'Log set',exact:true}).tap();
    };
    await perform(0,5,65,true);
    await perform(0,8,95);
    const beforeCancel=await draft();
    await p.getByRole('button',{name:'Swap Barbell Back Squat',exact:true}).tap();
    await picker.getByRole('button',{name:'Close',exact:true}).tap();
    assert.deepEqual((await draft()).exercises,beforeCancel.exercises,'closing the picker never mutates the draft');
    for(const [from,to,sets] of [['Barbell Back Squat','squat_bw',3],['Bodyweight Squat','lunge_bw',2]]){
      await p.getByRole('button',{name:'Swap '+from,exact:true}).tap();
      await picker.locator('[data-exercise-id="'+to+'"]').tap();
      assert.equal((await draft()).exercises[0].targetSets,sets);
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('#active-session-overlay').waitFor();
      await perform(0,9);
    }
    await p.evaluate(()=>window.finishActiveWorkout());
    await p.locator('#active-session-overlay').waitFor({state:'hidden'});
    const stress=(await load()).sessions[0];
    assert.deepEqual(stress.exercises.filter(e=>e.exId==='squat_bb')[0].sets.map(s=>[s.reps,s.weight,Boolean(s.warmup)]),[[5,65,true],[8,95,false]]);
    assert.equal(stress.exercises.filter(e=>e.exId==='squat_bw')[0].sets[0].reps,9);
    assert.equal(stress.exercises.filter(e=>e.exId==='lunge_bw')[0].sets[0].reps,9);
    assert.deepEqual(errors,[]);
    console.log(name+' PASS: gear and busy-gear filters; two remaining sets on replacement; original load survives reload; two chained swaps preserve warm-ups and history.');
  } finally {await b.close();}
}
