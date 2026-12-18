const { test }=require('node:test');
const assert=require('node:assert/strict');
const {newPage,withGame}=require('./host.cjs');

function monitor(page){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  return errors;
}
async function open(browser,url,options={}){
  const page=await newPage(browser,options);
  const errors=monitor(page);
  page.setDefaultTimeout(6000);
  await page.goto(url);
  await page.waitForSelector('body[data-state="demo"] #field');
  return {page,errors};
}
const waitForState=(page,phase)=>page.waitForSelector('body[data-state="'+phase+'"]');
const locks=async page=>Number(await page.locator('#locks').textContent());
const setRange=async(page,id,value)=>page.locator('#'+id).evaluate((e,val)=>{
  e.value=String(val);
  for(const event of ['input','change'])e.dispatchEvent(new Event(event,{bubbles:true}));
},value);

test('release boots, verifies 40 real locks in a worker, pauses, retries and hands back control',
  {timeout:45000},()=>withGame(async(browser,url)=>{
  const {page,errors}=await open(browser,url);
  assert.equal(await locks(page),27);
  await setRange(page,'pace',24);
  await page.locator('#wasmToggleBtn').click();
  await waitForState(page,'engine');
  await page.waitForFunction(()=>Number(document.querySelector('#locks').textContent)>=40,null,{timeout:20000});
  await page.keyboard.press('p');
  await waitForState(page,'paused');
  const at=await locks(page);
  await page.waitForTimeout(240);
  assert.equal(await locks(page),at);
  await page.locator('#screenAction').click();
  await page.waitForFunction(n=>Number(document.querySelector('#locks').textContent)>n,at);
  await page.keyboard.press('b');
  await waitForState(page,'playing');
  const seed=await page.locator('#seedLabel').textContent();
  await page.keyboard.press('r');
  assert.equal(await locks(page),0);
  assert.equal(await page.locator('#seedLabel').textContent(),seed);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(()=>document.querySelector('#locks').textContent==='1');
  await page.waitForTimeout(220);
  assert.equal(await locks(page),1);
  assert.deepEqual(errors,[]);
  await page.close();
}));

function app(name,check,options) {
  test(name,{timeout:45000},()=>withGame(async(browser,url)=>{
    const {page,errors}=await open(browser,url,options);
    await check(page);
    assert.deepEqual(errors,[]);
    await page.close();
  }));
}

async function mode(page,id,seed=42){
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode='+id+']').click();
  if(id!=='rescue')await page.locator('#seed').fill(String(seed));
  await page.locator('#chooseGame').click();
  await page.waitForSelector('body[data-mode='+id+'][data-state=playing]');
}
const atLocks=(page,n)=>page.waitForFunction(n=>+document.querySelector('#locks').textContent===n,n);
const expectText=(page,id,value)=>page.waitForFunction(
  ([id,value])=>document.getElementById(id).textContent===value,[id,value]);

app('mode picker keeps the selected tile and Start visible on short screens',async page=>{
  for(const [width,height] of [[320,568],[568,320],[390,844],[720,360],[1366,768]]){
    await page.setViewportSize({width,height});
    const check=async()=> {
      const layout=await page.locator('#modeDialog').evaluate(d=>{
        const list=d.querySelector('#modeList').getBoundingClientRect();
        const tile=d.querySelector('[aria-pressed=true]').getBoundingClientRect();
        const start=d.querySelector('#chooseGame').getBoundingClientRect();
        return {
          fits:d.scrollHeight<=d.clientHeight+1 && d.scrollWidth<=d.clientWidth+1,
          visible:tile.bottom<=list.bottom+1 && tile.top>=list.top-1,
          ready:start.bottom<=d.getBoundingClientRect().bottom && start.top>=0,
        };
      });
      assert.deepEqual(layout,{fits:true,visible:true,ready:true},width+'×'+height);
    };
    await page.locator('#modes').click();
    await check();
    for(const key of ['climb','battle','rush','triple','clear']){
      await page.locator('[data-mode='+key+'].mode-tile').click();
      await check();
    }
    await page.locator('#chooseGame').click();
    await page.waitForSelector('body[data-mode=clear]');
    await page.locator('#modes').click();
    await check();
    await page.keyboard.press('Escape');
  }
});

app('manual controls and the worker earn the Spin lab triple and survive the archived crisis',async page=>{
  await mode(page,'triple',1);
  for(const key of ['ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowDown','ArrowLeft','x','ArrowUp'])
    await page.keyboard.press(key);
  await waitForState(page,'ended');
  await expectText(page,'screenTitle','T-spin triple!');
  await expectText(page,'score','1,216');
  await page.keyboard.press('r');
  await page.keyboard.press('h');
  await page.locator('#hintBar').getByText(/Turn right/).waitFor();
  assert.equal(await locks(page),0);
  await page.locator('#debugModeBtn').click();
  assert.match(await page.locator('#debugPanelRoot').textContent(),/T-SPIN TRIPLE/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('n');
  await waitForState(page,'ended');
  await expectText(page,'score','1,216');
  await mode(page,'rescue');
  await expectText(page,'seedLabel','Seed 160048');
  await expectText(page,'waveAmount','+7 rows');
  await page.locator('#step').click();
  await expectText(page,'screenTitle','Escaped!');
  await expectText(page,'turnText','1 row free');
});

app('an exported replay checks its locks, rewinds, rejects damage and can start a new branch',async page=>{
  await page.locator('#trySample').click();
  await waitForState(page,'playing');
  await page.keyboard.press('ArrowUp');
  await atLocks(page,28);
  await page.locator('#replays').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exportGame').click()]);
  const fs=require('node:fs/promises');
  const data=await fs.readFile(await download.path());
  const record=JSON.parse(data);
  assert.equal(record.seed,26);
  assert.equal(record.actions.filter(r=>r.length===5).length,28);
  const file=page.locator('#fileInput');
  await file.setInputFiles({name:'broken.zspin',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...record,digest:0}))});
  await page.locator('#replayError').getByText(/Could not verify/).waitFor();
  await file.setInputFiles({name:'game.zspin',mimeType:'application/json',buffer:data});
  await waitForState(page,'replay');
  await page.locator('#forward').click(); await atLocks(page,1);
  await page.locator('#forward').click(); await atLocks(page,2);
  await page.locator('#back').click(); await atLocks(page,1);
  await setRange(page,'timeline',record.actions.length);await atLocks(page,28);
  await page.locator('#back').click();await atLocks(page,27);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await atLocks(page,28);
  await page.locator('#replays').click();
  assert.match(await page.locator('#recentRuns').textContent(),/Seed 26/);
});

app('seed validation, settings and keyboard bindings persist without a page reload during play',async page=>{
  await page.locator('#modes').click();
  await page.locator('#seed').fill('4294967296');
  await page.locator('#chooseGame').click();
  await page.locator('#modeError').getByText(/whole number/).waitFor();
  await page.locator('#seed').fill('0');
  await page.keyboard.press('Enter');
  await expectText(page,'seedLabel','Seed 0');
  await page.locator('#settings').click();
  await setRange(page,'setting-nextQueueSize',0);
  await setRange(page,'setting-gravityValue',0);
  await page.locator('#audioTab').click();
  await page.locator('#setting-patterns').check();
  await page.locator('#keyTab').click();
  const first=page.getByRole('button',{name:/Hard drop key,/});
  await first.click();
  await page.keyboard.press('x');
  await page.locator('#captureStatus').getByText(/Already used/).waitFor();
  await page.keyboard.press('f');
  await page.locator('#saveSettings').click();
  await page.locator('#queue').waitFor({state:'hidden'});
  await page.keyboard.press('ArrowUp');await page.keyboard.press('f');
  await atLocks(page,1);
  await page.reload();
  await waitForState(page,'demo');
  assert.equal(await page.locator('#queue').isHidden(),true);
  assert.match(await page.locator('#instructions').textContent(),/FDrop/);
  await page.keyboard.press('f');await atLocks(page,1);
  await page.keyboard.press('p'); await waitForState(page,'paused');
  await page.keyboard.press('p'); await waitForState(page,'playing');
});

app('the opponent must wait for the player and both workers can run together',async page=>{
  await setRange(page,'pace',20);
  await mode(page,'battle',123);
  await page.waitForTimeout(450);
  assert.equal(await locks(page),0);
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  await page.keyboard.press('b');
  await page.waitForFunction(()=>+document.querySelector('#locks').textContent>=12);
  await page.keyboard.press('p');
  await waitForState(page,'paused');
  await page.locator('#replays').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exportGame').click()]);
  const record=JSON.parse(await require('node:fs/promises').readFile(await download.path()));
  const counts=[0,0];
  for(const action of record.actions){
    if(action.length===5)counts[action[1]]++;
    assert.ok(Math.abs(counts[0]-counts[1])<=1);
  }
  assert.ok(counts.every(c=>c>=11));
  await page.locator('#reviewGame').click();
  await waitForState(page,'replay');
  await setRange(page,'timeline',record.actions.length);
  await atLocks(page,counts[0]);
});

app('every mode can be selected and every profile runs through the worker',async page=>{
  for(const key of ['burst','blind','sprint','dig','deep','pulse','surge','flood','zen']){
    await mode(page,key,47);
    if(key==='blind')await expectText(page,'waveDetail','Wave timing and size hidden');
    await page.locator('#step').click();await atLocks(page,1);
    if(key==='zen'){
      await page.locator('#debugModeBtn').click();
      await page.locator('#addRows').click();
      await expectText(page,'waveDetail','10 garbage rows left');
    }
  }
  await mode(page,'zen',21);
  const profiles=await page.locator('#profile option').evaluateAll(xs=>xs.map(x=>x.value));
  assert.ok(profiles.length>=10);
  for(const [i,profile] of profiles.entries()){
    await page.locator('#profile').selectOption(profile);
    await page.locator('#step').click();await atLocks(page,i+1);
  }
});

app('touch presses produce exactly one move and hold stops once spent',async page=>{
  await page.locator('#mobilePlay').tap();
  await waitForState(page,'playing');
  await page.locator('#reserve').tap();
  await page.locator('#reserve:disabled').waitFor();
  await page.locator('[data-input="rotateCCW"]').tap();
  await page.locator('[data-input="hardDrop"]').tap();await atLocks(page,1);
  assert.equal(await page.locator('#reserve').isDisabled(),false);
  await page.locator('#mobileHint').tap();
  await page.locator('#hintBar').getByText(/Drop/).waitFor();
  await page.locator('#hideHint').tap();
  await page.locator('#mobilePause').tap();
  await waitForState(page,'paused');assert.equal(await locks(page),1);
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});

app('page boundaries, keyboard names and high-impact accessibility rules hold across dialog states',async page=>{
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const audit=async()=>{
    const issues=await page.evaluate(async()=> (await window.axe.run({
      runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
    })).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(issues,[]);
  };
  for(const [width,height] of [[1440,900],[1280,720],[960,960],[768,1024],[412,915],[390,844],[375,667],[320,640],[812,375]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    const {root,overflow}=await page.evaluate(()=>{
      const overflow=['#reserve','#field','#queue','.touch','.mobile-actions','.bar'].filter(selector=>{
        const {width,left,top,right,bottom}=document.querySelector(selector).getBoundingClientRect();
        return width>0&&(left<0||top<0||right>innerWidth+.5||bottom>innerHeight+.5);
      });
      return {root:document.documentElement.scrollWidth,overflow};
    });
    assert.ok(root<=width,width+' layout needs '+root+' px');
    assert.deepEqual(overflow,[],width+' by '+height);
    if(width===390||width===1280) await audit();
  }
  await page.setViewportSize({width:360,height:740});
  for(const button of ['settings','modes','replays','debugModeBtn']){
    await page.locator('#'+button).click();
    await page.waitForSelector('dialog[open]');
    await audit();
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]',{state:'detached'});
  }
});

test('a missing engine module stops play and can be retried without a stray drop',
  {timeout:20000},()=>withGame(async(browser,url)=>{
    const page=await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/planner.worker.js',route=>route.abort(),{times:1});
    await page.goto(url);
    await page.locator('#wasmToggleBtn').click();
    await waitForState(page,'paused');
    assert.equal(await locks(page),0);
    assert.match(await page.locator('#notice').textContent(),/engine/i);
    await page.locator('#debugModeBtn').click();
    await page.getByRole('button',{name:'Save diagnostic'}).waitFor();
    const [diagnostic]=await Promise.all([
      page.waitForEvent('download'),page.getByRole('button',{name:'Save diagnostic'}).click(),
    ]);
    const fault=JSON.parse(await require('node:fs/promises').readFile(await diagnostic.path(),'utf8'));
    assert.match(fault.message,/engine/i);
    assert.equal(fault.command,0);
    assert.equal(fault.input.rows.length,40);
    assert.equal(fault.input.queue.length,6);
    assert.ok(!('seed' in fault));
    const result=require('node:child_process').execFileSync(process.execPath,[require.resolve('../bench/inspect.cjs'),await diagnostic.path()]);
    const checked=JSON.parse(result);
    assert.equal(checked.commands.at(-1),'hard_drop');
    assert.equal(checked.mode,'burst');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]',{state:'detached'});
    await page.locator('#screenAction').click();
    await page.keyboard.press('ArrowUp');await atLocks(page,1);
    await page.keyboard.press('n');await atLocks(page,2);
    assert.deepEqual(errors,[]);
    await page.close();
}));

app('pressure review can turn the saved seven-row loss into a win from its exact checkpoint',async page=>{
  await mode(page,'rescue');
  await page.keyboard.press('ArrowUp');
  await waitForState(page,'ended');
  await page.locator('#screenReplay').click();
  await waitForState(page,'replay');
  await page.locator('#reviewPressure').click();
  await page.locator('#pressureResult').getByText(/right wall/i).waitFor();
  await expectText(page,'recordedCapacity','5 rows');
  await expectText(page,'oneCapacity','7 rows');
  await page.locator('#reviewTwo').click();
  assert.equal(await page.locator('#pressureFields canvas').count(),3);
  await page.locator('#reviewOne').click();
  assert.equal(await page.locator('#pressureFields canvas').count(),2);
  await page.locator('#jumpToPressure').click();
  await atLocks(page,0);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(150);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('z');
  await page.keyboard.press('ArrowUp');
  await expectText(page,'screenTitle','Escaped!');
});

app('pressure review can rewind the earlier of two checkpoints on a narrow screen',async page=>{
  await mode(page,'burst',6120);
  for(let i=0;i<11;i++)await page.keyboard.press('ArrowUp');
  await waitForState(page,'ended');
  await page.locator('#screenReplay').click();
  await page.locator('#reviewPressure').click();
  await page.locator('#pressureResult').getByText(/piece 9/i).first().waitFor();
  await expectText(page,'twoCapacity','5 rows');
  await page.locator('#endPoint').click();
  await page.locator('#pressureStory').getByText(/Piece 11/).waitFor();
  await setRange(page,'pressureTurn',4);
  await page.locator('#pressureStory').getByText(/Piece 4/).waitFor();
  await page.locator('#safePoint').click();
  await expectText(page,'twoCapacity','6 rows');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    document.getElementById('pressureDialog').scrollWidth===document.getElementById('pressureDialog').clientWidth),true);
  await page.locator('#jumpToPressure').click();
  await atLocks(page,7);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await atLocks(page,7);
},{viewport:{width:360,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'});

app('a player can follow the triple input by input with no gravity drift or stale worker takeover',async page=>{
  await mode(page,'triple');
  await page.keyboard.press('h');
  await page.locator('#hintText').getByText(/Turn right/).waitFor();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(180);
  await page.keyboard.up('ArrowRight');
  await page.locator('#hintText').getByText(/^Soft drop/).waitFor();
  await page.locator('#followHint').click();
  await page.locator('#hintText').getByText(/^Left/).waitFor();
  await page.waitForTimeout(600);
  await atLocks(page,0);
  await page.locator('#debugModeBtn').click();
  await expectText(page,'analyseNow','Back to hint');
  await page.locator('#analyseNow').click();
  await page.locator('#hintText').getByText(/^Left/).waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('x');
  await expectText(page,'hintText','Drop');
  await page.locator('#followHint').click();
  await waitForState(page,'ended');
  await expectText(page,'score','1,216');
  await atLocks(page,1);
});

app('touch users can switch between two verified rescues and play the one they picked',async page=>{
  await mode(page,'rescue');
  await page.locator('#mobileHint').tap();
  await page.locator('#cycleHint').waitFor();
  if(!/^Hold/.test(await page.locator('#hintText').innerText()))await page.locator('#cycleHint').tap();
  await page.locator('#hintText').getByText(/^Hold/).waitFor();
  await page.locator('#followHint').tap();
  await page.locator('#hintText').getByText(/^Right/).waitFor();
  await page.locator('#step').tap();
  await expectText(page,'screenTitle','Escaped!');
  await atLocks(page,1);
  await page.locator('#debugModeBtn').tap();
  assert.match(await page.locator('#debugPanelRoot').textContent(),/Right → Right → Turn right → Drop/);
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

app('practice and auto digging explain decisions on the same board and remember the setting',async page=>{
  await page.locator('#profile').selectOption('Right');
  await page.locator('#trySample').click();
  await page.keyboard.press('h');
  await page.locator('#hintText').getByText(/Drop/).waitFor();
  await expectText(page,'engineState','Digging');
  assert.match(await page.locator('#profileDetail').innerText(),/3 garbage rows/);
  await page.locator('#debugModeBtn').click();
  const info=await page.locator('#debugPanelRoot').innerText();
  assert.match(info,/3 garbage rows/);
  assert.match(info,/Open well/);
  await page.keyboard.press('Escape');
  await page.locator('#stylePractice').click();
  await page.keyboard.press('h');
  await page.locator('#hintText').getByText(/Drop/).waitFor();
  assert.equal(await page.locator('#stylePractice').getAttribute('aria-pressed'),'true');
  await expectText(page,'engineState','Digging');
  await expectText(page,'profileDetail','4 covered holes.');
  await mode(page,'zen',42);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('h');
  await page.locator('#hintText').getByText(/Drop/).waitFor();
  await expectText(page,'engineState','Hint ready');
  await page.locator('#stylePractice').click();
  await page.keyboard.press('h');
  await page.locator('#hintText').getByText(/Drop/).waitFor();
  await expectText(page,'engineState','Digging');
  await expectText(page,'profileDetail','1 covered hole.');
  await page.locator('#stylePractice').click();
  await page.reload();
  await waitForState(page,'demo');
  assert.equal(await page.locator('#stylePractice').getAttribute('aria-pressed'),'true');
  await page.locator('#profile').selectOption('Survival');
  assert.equal(await page.locator('#stylePractice').isVisible(),false);
});

app('spin practice reports actual conversions from the replay',async page=>{
  await mode(page,'triple');
  await page.keyboard.press('n');
  await waitForState(page,'ended');
  await page.locator('#screenReplay').click();
  await waitForState(page,'replay');
  await page.locator('#forward').click();
  await atLocks(page,1);
  await page.locator('#debugModeBtn').click();
  const details=await page.locator('#debugPanelRoot').innerText();
  assert.match(details,/T pieces/i);
  assert.match(details,/Triples/i);
  assert.match(details,/100%/);
},{viewport:{width:360,height:740},reducedMotion:'reduce'});

app('a moving preview keeps its pixels without resizing the canvas or replacing the meter',async page=>{
  await mode(page,'pulse',42);
  const shapes=()=>page.evaluate(()=>Array.from({length:5},(_,i)=>{
    const canvas=document.getElementById('next'+i);
    return {name:canvas.getAttribute('aria-label'),pixels:canvas.toDataURL()};
  }));
  const first=await shapes();
  await page.evaluate(()=>{
    const meter=document.getElementById('meter');
    const firstTick=meter.firstElementChild;
    const observer=new MutationObserver(changes=>window.trial.resizes+=changes.length);
    window.trial={resizes:0,firstTick,decisions:[]};
    for(let i=0;i<5;i++)observer.observe(document.getElementById('next'+i),{attributeFilter:['width','height']});
    document.addEventListener('zspin:decision',event=>window.trial.decisions.push(event.detail));
  });
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  const next=await shapes();
  assert.deepEqual(next.slice(0,4),first.slice(1));
  await page.keyboard.press('n');
  await atLocks(page,2);
  const metrics=await page.evaluate(()=>({
    retained:window.trial.firstTick===document.getElementById('meter').firstElementChild,
    active:document.querySelectorAll('#meter .on').length,
    resizes:window.trial.resizes,decisions:window.trial.decisions,
  }));
  assert.equal(metrics.decisions.length,1);
  assert.equal(metrics.decisions[0].side,0);
  assert.ok(metrics.decisions[0].timing.lockMs>0);
  assert.equal(metrics.active,3);
  assert.equal(metrics.resizes,0);
  assert.ok(metrics.retained);
  const normal=await shapes();
  await page.locator('#settings').click();
  await page.locator('#audioTab').click();
  await page.locator('#setting-patterns').check();
  await page.locator('#saveSettings').click();
  await page.waitForFunction(()=>document.getElementById('next0').dataset.shape.endsWith('true'));
  const marked=await shapes();
  assert.deepEqual(marked.map(s=>s.name),normal.map(s=>s.name));
  for(let i=0;i<5;i++)assert.notEqual(marked[i].pixels,normal[i].pixels);
},{reducedMotion:'reduce'});

async function clearLab(page,seed){
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=clear]').click();
  await page.locator('#puzzle').selectOption(String(seed));
  assert.ok(await page.locator('#seed').isHidden());
  await page.locator('#chooseGame').click();
  await page.waitForSelector('body[data-mode=clear][data-state=playing]');
}

app('the guided six-piece all clear shows the whole line and verifies it again after every drop',async page=>{
  await clearLab(page,337001);
  await expectText(page,'waveAmount','6 left');
  assert.equal(await page.locator('#profile').inputValue(),'Perfect');
  assert.ok(await page.locator('#profile').isDisabled());
  await page.keyboard.press('h');
  await expectText(page,'hintLabel','Clear in 6');
  await page.locator('#debugModeBtn').click();
  assert.equal(await page.locator('.clear-line figure').count(),6);
  await page.locator('#analyseNow').click();
  await page.locator('#followHint').click();
  await page.waitForTimeout(620);
  await atLocks(page,0);
  await expectText(page,'hintText','Right → Turn 180° → Drop');
  for(let i=0;i<19;i++){
    await page.locator('#followHint:enabled').click();
    if(i===2){
      await atLocks(page,1);
      await expectText(page,'hintLabel','Clear in 5');
    }
  }
  await expectText(page,'screenTitle','All clear!');
  await atLocks(page,6);
  await page.locator('#screenReplay').click();
  await waitForState(page,'replay');
  await page.locator('#timeline').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input'));});
  await atLocks(page,6);
  await page.locator('#exitReplay').click();
  await waitForState(page,'ended');
  await page.locator('#screenAction').click();
  await expectText(page,'waveAmount','1 left');
  await page.keyboard.press('ArrowUp');
  await expectText(page,'screenTitle','All clear!');
  await page.reload();
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=clear]').click();
  await expectText(page,'puzzleProgress','2 / 12 solved · 1 solo · New puzzle');
  await page.locator('#puzzle').selectOption('337001');
  await expectText(page,'puzzleProgress','2 / 12 solved · 1 solo · Solved with help');
});

app('an unsolved puzzle keeps its turn, undo resets a hold, and a new run restores normal play',async page=>{
  await clearLab(page,337297);
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  await page.locator('#mobileHint').tap();
  await page.locator('#notice').getByText(/No clear/).waitFor();
  await page.waitForTimeout(200);
  await waitForState(page,'playing');
  await atLocks(page,1);
  await page.locator('#undoPiece').tap();
  await atLocks(page,0);
  await page.locator('#reserve').tap();
  await page.locator('#undoPiece').tap();
  assert.ok(await page.locator('#reserve').isEnabled());
  await page.locator('#mobileBot').tap();
  await expectText(page,'screenTitle','All clear!');
  await atLocks(page,2);
  await page.locator('#undoPiece').tap();
  await atLocks(page,1);
  await waitForState(page,'playing');
  await page.keyboard.press('ArrowUp');
  await expectText(page,'screenTitle','Try again');
  await mode(page,'zen',123);
  assert.ok(await page.locator('#undoPiece').isHidden());
  assert.ok(await page.locator('#profile').isEnabled());
},{viewport:{width:360,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'});

app('the bundled survival comparison stays in sync, exposes piece 42, and branches at the selected lock',async page=>{
  await page.locator('#replays').click();
  await page.locator('#exampleCompare').click();
  await expectText(page,'pairCount','41 / 86');
  await page.locator('#pairNext').click();
  await expectText(page,'pairCount','42 / 86');
  assert.notEqual(...await page.locator('.pair-fields canvas').evaluateAll(els=>els.map(el=>el.toDataURL())));
  await page.locator('#pairFinish').click();
  await expectText(page,'pairCount','64 / 86');
  await expectText(page,'pairAResult','Out at 64');
  assert.ok(await page.locator('#pairBResult').isHidden());
  await page.locator('#pairSplit').click();
  await page.locator('#pairPlay').click();
  await page.waitForFunction(()=>Number(document.getElementById('pairTimeline').value)>=43);
  await page.locator('#pairPlay').click();
  await page.locator('#pairSplit').click();
  await page.locator('#pairOpenB').click();
  await waitForState(page,'replay');
  await atLocks(page,41);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await atLocks(page,41);
  await page.keyboard.press('h');
  await page.waitForSelector('#followHint:enabled');
});

app('the comparison importer explains incorrect pairs and keeps the original run on exit',async page=>{
  await mode(page,'zen',97);
  await page.keyboard.press('ArrowUp');
  await page.locator('#replays').click();
  const files=['first','second'].map(name=>require('node:path').join(__dirname,'../public/runs',name+'.zspin'));
  const select=names=>page.locator('#pairFiles').setInputFiles(names);
  await select([files[1]]);
  await page.locator('#replayError').getByText(/two replay files/).waitFor();
  const different=require('node:path').join(__dirname,'../../docs/validation/clear/last-twist.zspin');
  await select([files[1],different]);
  await page.locator('#replayError').getByText(/same mode and seed/).waitFor();
  await select(files);
  await expectText(page,'pairCount','41 / 86');
  await page.keyboard.press('ArrowRight');
  await expectText(page,'pairCount','42 / 86');
  await page.keyboard.press('Escape');
  await page.locator('#comparisonDialog').waitFor({state:'hidden'});
  await waitForState(page,'playing');
  await atLocks(page,1);
},{viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});

app('comparison keeps both boards, exits, and transport on compact screens, and detaches old controls',async page=>{
  await page.locator('#replays').click();
  await page.locator('#exampleCompare').click();
  const panel=page.locator('#comparisonDialog');
  await panel.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  for (const [width,height] of [[320,568],[720,360],[568,320],[1280,720],[1440,900]]) {
    await page.setViewportSize({width,height});
    const fits=await panel.evaluate(d=>d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1);
    assert.ok(fits,'controls fit at '+width+' × '+height);
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.waitForTimeout(70);
  await page.locator('#pairNext').evaluate(node=>node.click());
  await expectText(page,'pairCount','41 / 86');
  await page.locator('#replays').click();
  await page.locator('#exampleCompare').click();
  await page.locator('#pairNext').click();
  await expectText(page,'pairCount','42 / 86');
});

app('a capped arena recording shows the right opponent panel, steps a whole turn and preserves a branch limit',async page=>{
  const {match,options}=require('../bench/arena.cjs');
  const {recording}=require('../bench/replay.cjs');
  const controls=[];
  const result=await match(options(['--seed','419','--quality','fast','--limit','4']),false,t=>controls.push(t.commands));
  const turns=Array.from({length:4},(_,i)=>controls.slice(i*2,i*2+2));
  await page.locator('#replays').click();
  await page.locator('#fileInput').setInputFiles({
    name:'draw.zspin',mimeType:'application/json',buffer:Buffer.from(recording(result,turns)),
  });
  await waitForState(page,'replay');
  await expectText(page,'opponentName','Right side');
  await expectText(page,'position','0 / 4');
  await page.locator('#forward').click();
  await expectText(page,'position','1 / 4');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expectText(page,'position','4 / 4');
  await expectText(page,'stateText','Draw');
  assert.ok(await page.locator('#takeOver').isDisabled());
  await page.locator('#back').click();
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.keyboard.press('ArrowUp');
  await waitForState(page,'ended');
  await expectText(page,'screenTitle','Draw');
  await expectText(page,'screenDetail','Both players reached the round limit.');
});

app('a new Climb level changes the public warning and Torrent shows all nine turns',async page=>{
  await mode(page,'torrent',70);
  await expectText(page,'waveAmount','+5 rows');
  await expectText(page,'waveDetail','In 9 pieces');
  assert.equal(await page.locator('#meter > *').count(),9);
  await mode(page,'climb',70);
  await expectText(page,'waveAmount','+2 rows');
  await expectText(page,'waveTitle','Level 1');
  await setRange(page,'pace',24);
  await page.keyboard.press('b');
  await page.waitForFunction(()=>Number(document.getElementById('locks').textContent)>=40);
  await page.keyboard.press('p');
  await expectText(page,'waveTitle','Level 2');
  assert.ok(await page.locator('#miniLevel').isVisible());
  await expectText(page,'miniLevel','Lv 2');
  await expectText(page,'waveAmount','+3 rows');
  await page.locator('#replays').click();
  await page.locator('#reviewGame').click();
  await waitForState(page,'replay');
  assert.ok(await page.locator('#reviewPressure').isVisible());
  await page.locator('#forward').click();
  await expectText(page,'waveTitle','Level 1');
  await expectText(page,'miniLevel','Lv 1');
},{viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});

app('Finesse finds a shorter route to an actual landing and remembers it in a replay',async page=>{
  await page.locator('#profile').selectOption('Finesse');
  await page.locator('#settings').click();
  await setRange(page,'setting-gravityValue',0);
  await page.locator('#saveSettings').click();
  await mode(page,'zen',23);
  for(const key of ['ArrowLeft','ArrowRight','ArrowUp'])await page.keyboard.press(key);
  await atLocks(page,1);
  const see=async()=>{
    await page.locator('#debugModeBtn').click();
    const card=page.locator('.turn-guide');
    await card.waitFor({timeout:1200});
    assert.match(await card.innerText(),/Save 2 commands/);
    await card.getByText('Drop',{exact:true}).waitFor();
    await card.getByRole('img',{name:/I cells/}).waitFor();
    assert.ok(await page.locator('#analysisDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await page.keyboard.press('Escape');
  };
  await see();
  await page.locator('#replays').click();
  await page.locator('#reviewGame').click();
  await waitForState(page,'replay');
  await page.locator('#forward').click();
  await see();
  await page.locator('#exitReplay').click();
  await page.keyboard.press('b');
  await page.waitForFunction(()=>+document.getElementById('locks').textContent>=5);
},{viewport:{width:390,height:844},reducedMotion:'reduce'});

app('All clear shows the preparation separately from a proven finish in Free play',async page=>{
  await page.locator('#profile').selectOption('Perfect');
  await mode(page,'zen',342501);
  await page.keyboard.press('h');
  await page.waitForFunction(()=>!document.querySelector('#followHint').disabled);
  await page.locator('#debugModeBtn').click();
  await page.locator('#debugPanelRoot').getByText(/All clear is setting up a compact field/).waitFor();
  assert.equal(await page.locator('.clear-line').count(),0);
  await page.locator('#analyseNow').click();
  for(let n=1;n<=10;n++){
    await page.keyboard.press('n');
    await atLocks(page,n);
    await page.keyboard.press('h');
    await page.waitForFunction(()=>!document.querySelector('#followHint').disabled);
    if(n===4)await expectText(page,'hintLabel','Clear in 6');
  }
  await page.locator('#debugModeBtn').click();
  await page.locator('#debugPanelRoot dl div').filter({hasText:'All clears'}).locator('dd').getByText('1',{exact:true}).waitFor();
});

app('Live duel has independent speeds, a public travel countdown and a single paused game clock',async page=>{
  await setRange(page,'pace',20);
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=rush]').click({timeout:1200});
  await page.getByLabel('Opponent speed').selectOption('8');
  await page.locator('#seed').fill('1');
  await page.locator('#chooseGame').click();
  await waitForState(page,'playing');
  await expectText(page,'modeName','Live duel');
  await page.waitForFunction(()=>document.querySelectorAll('#riser i.travel').length>0);
  assert.equal(await locks(page),0);
  assert.match(await page.locator('#waveDetail').textContent(),/in (0\.\d|1\.0) s/);
  await page.keyboard.press('h');
  await page.locator('#hintBar').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#followHint').disabled);
  const sample=()=>page.evaluate(()=>['time','rivalCount','waveDetail','locks'].map(id=>document.getElementById(id).textContent));
  const guide=await sample();
  await page.waitForTimeout(1150);
  assert.deepEqual(await sample(),guide);
  await page.keyboard.press('h');
  await page.waitForFunction(()=>document.querySelector('#riser.hot') && document.querySelector('#riser.hot i.on'));
  assert.equal(await locks(page),0);
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  await page.keyboard.press('b');
  await page.waitForFunction(()=>+document.getElementById('locks').textContent>=9);
  await page.keyboard.press('p');
  await waitForState(page,'paused');
  const paused=await sample();
  await page.waitForTimeout(300);
  assert.deepEqual(await sample(),paused);
  await page.locator('#replays').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exportGame').click()]);
  const raw=await require('node:fs/promises').readFile(await download.path(),'utf8');
  require('./register.cjs');
  const film=require('../src/modules/logic/Match.ts').Replay.read(raw);
  const end=film.seek(film.length);
  const [left,right]=end.rounds;
  assert.ok(left.stats.risen>0);
  assert.ok(right.state.totalPiecesPlaced>=10);
  assert.equal(film.locks.length,left.state.totalPiecesPlaced+right.state.totalPiecesPlaced);
  await page.locator('#reviewGame').click();
  await waitForState(page,'replay');
  await page.locator('#forward').click();
  await expectText(page,'position','1 / '+film.locks.length);
  await setRange(page,'timeline',film.length);
  await expectText(page,'position',film.locks.length+' / '+film.locks.length);
  await page.locator('#debugModeBtn').click();
  const table=page.getByRole('table',{name:'Duel exchange'});
  await table.waitFor({timeout:1500});
  const snapshot=await table.locator('tbody tr').evaluateAll(rows=>Object.fromEntries(
    rows.map(row=>[row.cells[0].textContent,Array.from(row.cells).slice(1).map(c=>c.textContent)])));
  for(const k of ['attack','sent','received','canceled','risen']){
    assert.deepEqual(snapshot[k[0].toUpperCase()+k.slice(1)],[left,right].map(g=>String(g.stats[k])));
  }
  assert.deepEqual(snapshot['In flight'],[left,right].map(g=>String(g.transit.total)));
  assert.deepEqual(snapshot.Ready,[left,right].map(g=>String(g.incoming)));
  assert.deepEqual(snapshot['Next arrival'],[left,right].map(g=>g.transit.next?
    (g.transit.next.at-g.transit.now)+' ms':'—'));
  await page.keyboard.press('Escape');
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.waitForFunction(n=>+document.getElementById('rivalCount').textContent>n,right.state.totalPiecesPlaced);
  await page.locator('#modes').click();
  assert.equal(await page.getByLabel('Opponent speed').inputValue(),'8');
});

app('replay controls stay beside the two boards on a short screen without page scrolling',async page=>{
  await mode(page,'battle',1);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(450);
  await page.keyboard.press('p');
  await page.locator('#replays').click();
  await page.locator('#reviewGame').click();
  await waitForState(page,'replay');
  for(const [width,height]of [[1280,720],[1366,768],[1024,600],[951,570],[568,320],[320,568],[390,844]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    const hidden=await page.evaluate(()=>{
      const outside=id=>{
        const b=document.getElementById(id).getBoundingClientRect();
        return !b.width||!b.height||b.left<0||b.top<0||b.right>innerWidth+1||b.bottom>innerHeight+1;
      };
      return ['takeOver','debugModeBtn','exitReplay','timeline','playbackRate','rival','field'].filter(outside);
    });
    assert.deepEqual(hidden,[],width+'×'+height);
  }
  await page.locator('#debugModeBtn').click();
  await page.locator('#analysisDialog').waitFor();
  await page.getByRole('table',{name:'Duel exchange'}).waitFor({timeout:1500});
  assert.equal(await page.getByRole('rowheader',{name:'In flight'}).count(),0);
  assert.ok(await page.locator('#analysisDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await page.keyboard.press('Escape');
  await page.locator('#exitReplay').click();
  await waitForState(page,'paused');
  assert.equal(await page.locator('#engine #debugModeBtn').count(),1);
});

app('move analysis previews verified landings and lets a player choose a rescue on a small screen',async page=>{
  await mode(page,'rescue');
  await page.keyboard.press('h');
  await page.locator('#cycleHint').waitFor();
  await page.locator('#debugModeBtn').click();
  const choices=page.locator('#hintLandings figure');
  assert.equal(await choices.count(),2);
  assert.equal(await choices.locator('canvas[role=img]').count(),2);
  assert.equal(await choices.getByText('7 rows safe',{exact:true}).count(),2);
  assert.notEqual(...await choices.locator('canvas').evaluateAll(cs=>cs.map(c=>c.toDataURL())));
  assert.ok(await page.locator('#analysisDialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  const select=choices.filter({hasText:'Hold S'}).getByRole('button');
  await select.tap();
  await page.locator('#analysisDialog').waitFor({state:'hidden'});
  await atLocks(page,0);
  await page.locator('#hintText').getByText(/^Hold/).waitFor();
  await page.locator('#step').tap();
  await atLocks(page,1);
  await expectText(page,'screenTitle','Escaped!');
},{viewport:{width:320,height:640},hasTouch:true,isMobile:true});

app('dig review shows elapsed pieces to open a gap and rewinds to the exact board',async page=>{
  require('./register.cjs');
  const dig=require('./fixtures/dig.cjs');
  await page.locator('#replays').click();
  await page.locator('#fileInput').setInputFiles({name:'dig.zspin',mimeType:'application/json',buffer:Buffer.from(dig().export())});
  await waitForState(page,'replay');
  await expectText(page,'waveDetail','Column 1 · open');
  await page.locator('#debugModeBtn').click();
  const trail=page.locator('#digTrail');
  assert.equal(await trail.locator('button').count(),8);
  const third=trail.locator('button').nth(2);
  assert.match(await third.innerText(),/3 pieces/);
  await third.click();
  await atLocks(page,4);
  await expectText(page,'waveDetail','Column 6 · 1 block above');
  for(let i=5;i<=7;i++){
    await page.locator('#forward').click();
    await atLocks(page,i);
  }
  await expectText(page,'waveDetail','Column 6 · 2 rows open');
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.locator('#debugModeBtn').click();
  assert.equal(await trail.locator('button').count(),0);
  assert.doesNotMatch(await trail.innerText(),/Column 8/);
});

app('a Dig hint takes the win on the last gray row of seed 3',async page=>{
  await page.locator('#replays').click();
  await page.locator('#fileInput').setInputFiles(require('node:path').join(__dirname,'fixtures/dig-last.zspin'));
  await waitForState(page,'replay');
  await page.locator('#timeline').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input'));});
  await atLocks(page,17);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await page.keyboard.press('h');
  await page.locator('#followHint:enabled').waitFor();
  await expectText(page,'hintLabel','Finish · T');
  await page.locator('#step').click();
  await waitForState(page,'ended');
  await atLocks(page,18);
  await expectText(page,'waveDetail','Complete');
  await expectText(page,'waveAmount','10 / 10');
});

app('Last chance remembers its own selection and shows both tucks before I commit',async page=>{
  const choose=async mode=>page.locator('.mode-tile[data-mode='+mode+']').click();
  await page.locator('#modes').click();
  await choose('rescue');
  await expectText(page,'puzzleProgress','0 / 16 solved · 0 solo · New puzzle');
  const puzzle=page.locator('#puzzle');
  assert.equal(await puzzle.inputValue(),'160048');
  await puzzle.selectOption('277015');
  await choose('clear');
  assert.equal(await puzzle.inputValue(),'337291');
  await choose('rescue');
  assert.equal(await puzzle.inputValue(),'277015');
  await page.locator('#chooseGame').click();
  await expectText(page,'turnText','Puzzle 12');
  await expectText(page,'waveDetail','In 2 pieces');
  await page.keyboard.press('h');
  await expectText(page,'hintLabel','Escape in 2');
  await page.locator('#debugModeBtn').click();
  assert.equal(await page.locator('.clear-line figure').count(),2);
  await page.locator('#analysisDialog').getByText('Escape in 2 pieces').waitFor();
  await page.setViewportSize({width:360,height:780});
  const diagrams=await page.locator('.clear-line canvas').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
  assert.equal(diagrams[0].top,diagrams[1].top);
  assert.ok(diagrams[0].right<diagrams[1].left&&diagrams[1].right<360);
  await page.setViewportSize({width:1280,height:720});
  await page.locator('#analyseNow').click();
  await atLocks(page,0);
  await page.keyboard.press('n');
  await atLocks(page,1);
  await expectText(page,'waveDetail','After this piece');
  await page.keyboard.press('n');
  await expectText(page,'screenTitle','Escaped!');
  await expectText(page,'screenAction','Next puzzle');
  await page.locator('#screenAction').click();
  await expectText(page,'turnText','Puzzle 13');
  await page.reload();
  await page.locator('#modes').click();
  await choose('rescue');
  await puzzle.selectOption('277015');
  await expectText(page,'puzzleProgress','1 / 16 solved · 0 solo · Solved with help');
  await choose('clear');
  await expectText(page,'puzzleProgress','0 / 12 solved · 0 solo · New puzzle');
});

app('an impossible second rescue gives advice without spending the last lock',async page=>{
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=rescue]').click();
  await page.locator('#puzzle').selectOption('277307');
  await page.locator('#chooseGame').click();
  await expectText(page,'turnText','Puzzle 8');
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  await page.keyboard.press('h');
  await expectText(page,'notice','No escape from here. Undo a piece or try again.');
  await atLocks(page,1);
  await page.locator('#undoPiece').click();
  await atLocks(page,0);
  await expectText(page,'waveDetail','In 2 pieces');
  await page.locator('#wasmToggleBtn').click();
  await expectText(page,'screenTitle','Escaped!');
  await atLocks(page,2);
  await page.locator('#screenAction').click();
  await expectText(page,'turnText','Puzzle 9');
});

app('a loss and its rescue tip stay inside even the shortest portrait field',async page=>{
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=rescue]').click();
  await page.locator('#puzzle').selectOption('277015');
  await page.locator('#chooseGame').click();
  await expectText(page,'turnText','Puzzle 12');
  await page.keyboard.press('ArrowUp');
  await atLocks(page,1);
  await page.keyboard.press('ArrowUp');
  await waitForState(page,'ended');
  assert.match(await page.locator('#screenDetail').textContent(),/touch down/);
  for(const [width,height]of [[320,568],[360,640],[740,360],[600,760],[990,560]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>document.fonts.ready);
    const outside=await page.locator('#screen').evaluate(e=>{
      const bounds=e.getBoundingClientRect();
      return Array.from(e.children).filter(node=>{
        if(node.hidden)return false;
        const r=node.getBoundingClientRect();
        return r.top<bounds.top-1||r.bottom>bounds.bottom+1||r.left<bounds.left-1||r.right>bounds.right+1;
      }).map(node=>node.id);
    });
    assert.deepEqual(outside,[],width+'×'+height);
  }
  await page.locator('#screenAction').click();
  await atLocks(page,0);
},{viewport:{width:320,height:568},hasTouch:true,isMobile:true});

app('pressure practice keeps the recording, the selected turn and the original game through retries',async page=>{
  await mode(page,'burst',6120);
  for(let i=0;i<11;i++)await page.keyboard.press('ArrowUp');
  await waitForState(page,'ended');
  await page.locator('#screenReplay').click();
  await page.locator('#reviewPressure').click();
  await page.locator('#reviewTwo').click();
  await expectText(page,'practicePressure','Try 5 rows');
  await page.locator('#practicePressure').click();
  await waitForState(page,'playing');
  await page.locator('body[data-mode=lab]').waitFor();
  await atLocks(page,0);
  await expectText(page,'waveAmount','+5 rows');
  await expectText(page,'waveDetail','In 2 pieces');
  await page.keyboard.press('n');
  await atLocks(page,1);
  await page.locator('#undoPiece').click();
  await atLocks(page,0);
  await page.keyboard.press('r');
  await page.keyboard.press('n');
  await atLocks(page,1);
  await page.keyboard.press('n');
  await expectText(page,'screenTitle','Escaped!');
  await page.locator('#backToRecording').click();
  await waitForState(page,'replay');
  await expectText(page,'position','8 / 11');
  await page.locator('#reviewPressure').click();
  await page.locator('#reviewOne').click();
  await page.locator('#practicePressure').click();
  await waitForState(page,'playing');
  await expectText(page,'waveDetail','After this piece');
  await page.keyboard.press('Escape');
  await waitForState(page,'paused');
  await page.locator('#backToRecording').click();
  await waitForState(page,'replay');
  await page.locator('#exitReplay').click();
  await waitForState(page,'ended');
  await expectText(page,'seedLabel','Seed 6120');
  await atLocks(page,11);
  await page.locator('#screenReplay').click();
  await waitForState(page,'replay');
}, {viewport:{width:360,height:780}});

app('replay coach finds two wall spins, preserves the original turn and proves a practice solution',async page=>{
  const click=id=>page.locator('#'+id).click();
  await click('replays');
  await click('tryCoach');
  await expectText(page,'coachTurn','Piece 54 · 1 of 2');
  assert.equal(await page.locator('#coachGoal').inputValue(),'spin1');
  assert.match(await page.locator('#coachGoal option:checked').textContent(),/T-spin single/);
  assert.equal(await page.locator('#coachFields canvas').count(),2);
  await click('coachNext');
  await expectText(page,'coachTurn','Piece 55 · 2 of 2');
  await click('coachPrev');
  await page.locator('#coachDetails summary').click();
  assert.match(await page.locator('#coachRoute').innerText(),/^Hold.*Drop$/);
  await click('coachTry');
  await waitForState(page,'playing');
  await expectText(page,'turnText','T-spin single');
  await page.keyboard.press('ArrowUp');
  await expectText(page,'screenTitle','Try again');
  await click('screenAction');
  await atLocks(page,0);
  await page.keyboard.press('n');
  await expectText(page,'screenTitle','T-spin single!');
  await click('backToRecording');
  await expectText(page,'position','53 / 64');
  await click('debugModeBtn');
  await click('reviewFinishes');
  await expectText(page,'coachTurn','Piece 54 · 1 of 2');
  await click('coachNext');
  await click('coachJump');
  await expectText(page,'position','54 / 64');
  await click('exitReplay');
  await waitForState(page,'demo');
  await atLocks(page,27);
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

app('a one-turn exercise can be learned input by input and undo restores its target',async page=>{
  await page.locator('#replays').click();
  await page.locator('#tryCoach').click();
  await page.locator('#coachTry').click();
  await page.keyboard.press('h');
  for(let i=0;i<4;i++)await page.locator('#followHint').click();
  await expectText(page,'screenTitle','T-spin single!');
  await page.locator('#undoPiece').click();
  await atLocks(page,0);
  await expectText(page,'turnText','T-spin single');
  await page.keyboard.press('Escape');
  await page.locator('#backToRecording').click();
  await expectText(page,'position','53 / 64');
});

app('a queued close cannot resume the engine or release the new key capture',async page=>{
  await setRange(page,'pace',24);
  await page.locator('#wasmToggleBtn').click();
  await waitForState(page,'engine');
  await page.waitForFunction(()=>Number(document.querySelector('#locks').textContent)>=4);
  await page.locator('#settings').click();
  const before=await locks(page);
  await page.evaluate(()=>{
    const panel=document.getElementById('settingsDialog');
    panel.close();
    document.getElementById('controls').click();
    const key=panel.querySelector('button[aria-label^="Hard drop key,"]');
    key.focus();
    key.click();
  });
  await page.waitForTimeout(380);
  assert.ok(await page.locator('#settingsDialog').isVisible());
  assert.equal(await locks(page),before);
  await page.keyboard.press('f');
  assert.match(await page.getByRole('button',{name:/Hard drop key,/}).innerText(),/F/i);
  await page.locator('#saveSettings').click();
  await page.waitForFunction(n=>Number(document.querySelector('#locks').textContent)>n,before);
});

app('closing and reopening a replay scan in one frame keeps the new lesson interactive',async page=>{
  await page.locator('#replays').click();
  await page.locator('#tryCoach').click();
  await expectText(page,'coachTurn','Piece 54 · 1 of 2');
  await page.evaluate(()=>{
    document.getElementById('coachDialog').close();
    document.getElementById('debugModeBtn').click();
    document.getElementById('reviewFinishes').click();
  });
  await page.waitForFunction(()=>document.getElementById('coachDialog').open);
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#coachFields canvas').count(),2);
  await page.locator('#coachNext').click();
  await expectText(page,'coachTurn','Piece 55 · 2 of 2');
  await page.keyboard.press('Escape');
  await page.locator('#reviewPressure').click();
  await page.locator('#pressureResult').waitFor();
  await page.evaluate(()=>{
    document.getElementById('pressureDialog').close();
    document.getElementById('reviewPressure').click();
  });
  await page.locator('#pressureResult').waitFor();
  await setRange(page,'pressureTurn',3);
  await page.locator('#pressureStory').getByText(/Piece 3\b/).waitFor();
});

app('Sprint is restricted to 40 lines and preserves the ordinary style',async page=>{
  const style=page.locator('#profile');
  await style.selectOption('Finesse');
  await mode(page,'sprint',380008);
  assert.equal(await style.inputValue(),'Finesse');
  assert.equal(await style.locator('option[value=Sprint]').count(),1);
  await style.selectOption('Sprint');
  assert.match(await page.locator('#profileDetail').innerText(),/100 pieces/);
  await setRange(page,'pace',24);
  await page.locator('#wasmToggleBtn').click();
  await waitForState(page,'ended');
  const count=await locks(page);
  assert.ok(count>=100&&count<140,'Sprint finished in '+count+' pieces');
  await page.locator('#debugModeBtn').click();
  assert.match(await page.locator('#debugPanelRoot').innerText(),/Sprint pace/);
  await page.keyboard.press('Escape');
  await mode(page,'zen',42);
  assert.equal(await style.inputValue(),'Finesse');
  assert.equal(await style.locator('option[value=Sprint]').count(),0);
  await mode(page,'sprint',43);
  assert.equal(await style.inputValue(),'Sprint');
  await style.selectOption('Survival');
  await mode(page,'sprint',45);
  assert.equal(await style.inputValue(),'Survival');
  assert.equal(await style.locator('option[value=Sprint]').count(),1);
});

app('Combo records consecutive clears in a worker game',async page=>{
  await mode(page,'zen',42);
  const style=page.locator('#profile');
  assert.equal(await style.locator('option[value=Combo]').count(),1);
  await style.selectOption('Combo');
  await setRange(page,'pace',24);
  await page.locator('#wasmToggleBtn').click();
  await page.waitForFunction(()=>Number(document.querySelector('#locks').textContent)>=54,null,{timeout:18000});
  await page.keyboard.press('p');
  await waitForState(page,'paused');
  assert.match(await page.locator('#profileDetail').innerText(),/Best streak/);
  await page.locator('#debugModeBtn').click();
  assert.match(await page.locator('#debugPanelRoot').innerText(),/Clear streaks/);
});

app('a replay highlight opens before the triple, steps one input and stops exactly on the clear',async page=>{
  await page.locator('#replays').click();
  await page.locator('#showExample').click();
  await waitForState(page,'replay');
  await expectText(page,'position','31 / 40');
  assert.equal(await page.locator('#engine .engine-main').isVisible(),false);
  await expectText(page,'nextMove','Hold');
  await page.locator('#nextInput').click();
  await expectText(page,'nextMove','Soft drop');
  await page.locator('#prevInput').click();
  await expectText(page,'nextMove','Hold');
  await page.locator('#field').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expectText(page,'nextMove','Soft drop');
  await page.keyboard.press('Shift+ArrowLeft');
  await expectText(page,'nextMove','Hold');
  await page.locator('#playbackRate').selectOption('4');
  await page.locator('#replayPlay').click();
  await atLocks(page,32);
  await page.waitForSelector('#replayPlay[aria-label="Play replay"]');
  await page.waitForTimeout(350);
  await expectText(page,'position','32 / 40');
  await page.locator('#highlights button').filter({hasText:'T-spin triple'}).click();
  await atLocks(page,31);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
  await atLocks(page,31);
  assert.ok(await page.locator('#engine .engine-main').isVisible());
  assert.ok(!await page.locator('#replayStudy').isVisible());
});

app('the mobile replay picker covers a 16-piece streak and a race without moving the board off screen',async page=>{
  await page.locator('#replays').click();
  await page.locator('#highlightExample').selectOption('combo');
  await page.locator('#showExample').click();
  await waitForState(page,'replay');
  await expectText(page,'position','24 / 46');
  await page.locator('#position').click();
  const dialog=page.locator('#analysisDialog');
  await dialog.getByRole('button',{name:/16 in a row/}).click();
  await dialog.waitFor({state:'hidden'});
  assert.ok(await page.locator('#field').evaluate(e=>e.getBoundingClientRect().top>=-1));
  assert.ok(await page.locator('#replayPlay').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));
  await page.locator('#playbackRate').selectOption('4');
  await page.locator('#replayPlay').click();
  await expectText(page,'position','40 / 46');
  await page.waitForSelector('#replayPlay[aria-label="Play replay"]');
  await page.locator('#replays').click();
  await page.locator('#highlightExample').selectOption('sprint');
  await page.locator('#showExample').click();
  await expectText(page,'position','99 / 100');
  assert.ok(await page.locator('#raceReplay').isVisible());
  assert.equal(await page.locator('#highlights button').filter({hasText:'16 in a row'}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
},{viewport:{width:390,height:844},isMobile:true,hasTouch:true});

app('a duel highlight jumps before the full exchange from either seat',async page=>{
  const {record}=require('../bench/play.cjs');
  const {replay}=record({mode:'battle',profile:'Tempo',opponent:'Tempo',previews:5,quality:'quick',
    seed:1,limit:64,budget:0},4);
  await page.locator('#replays').click();
  await page.locator('#fileInput').setInputFiles({name:'pair.zspin',mimeType:'application/json',buffer:Buffer.from(replay)});
  await waitForState(page,'replay');
  await page.locator('#position').click();
  const group=page.locator('#analysisDialog .clip-list');
  assert.ok(await group.getByRole('button',{name:/Left/}).count()>0);
  const clip=group.getByRole('button',{name:/Right/}).first();
  const start=Number(await clip.getAttribute('data-from'));
  assert.ok(start>0);
  await clip.click();
  await page.waitForFunction(n=>document.querySelector('#timeline').valueAsNumber===n,start);
  await page.locator('#takeOver').click();
  await waitForState(page,'playing');
});

app('Duel coach explains the last trade, drills either board and returns to its own spawn',async page=>{
  const click=id=>page.locator('#'+id).click();
  await click('replays');
  await page.locator('#highlightExample').selectOption('defense');
  await click('showExample');
  await expectText(page,'coachTurn','Left · Piece 23 · 1 of 1');
  assert.match(await page.locator('#coachStatus').innerText(),/46 pieces across both boards/);
  assert.match(await page.locator('#coachTip').innerText(),/3 rows rose\. This move cancels 3 and sends 1/);
  await page.locator('#coachDetails summary').click();
  assert.match(await page.locator('#coachRoute').innerText(),/^Hold.*Drop$/);
  await click('coachTry');
  await waitForState(page,'playing');
  await expectText(page,'turnText','T-spin double');
  await page.keyboard.press('n');
  await expectText(page,'screenTitle','T-spin double!');
  await click('backToRecording');
  await expectText(page,'position','22 / 23');
  await click('debugModeBtn');
  await click('reviewFinishes');
  const menu=page.locator('#coachGoal');
  await menu.selectOption('spin1');
  await expectText(page,'coachTurn','Left · Piece 23 · 2 of 2');
  assert.match(await page.locator('#coachTip').innerText(),/cancels 2 rows/);
  await menu.selectOption('right-spin1');
  await expectText(page,'coachTurn','Right · Piece 9 · 1 of 1');
  assert.match(await page.locator('#coachTip').innerText(),/sends 3 rows/);
  await click('coachTry');
  await waitForState(page,'playing');
  await page.keyboard.press('n');
  await expectText(page,'screenTitle','T-spin single!');
  await click('backToRecording');
  await expectText(page,'position','8 / 23');
  await click('debugModeBtn');
  await click('reviewFinishes');
  await click('coachJump');
  await expectText(page,'position','22 / 23');
  await click('exitReplay');
  await waitForState(page,'demo');
  await atLocks(page,27);
},{viewport:{width:360,height:780},hasTouch:true,isMobile:true});

app('Twist shows the confirmed kicks in a live worker game and Move analysis',async page=>{
  await mode(page,'zen',1510002);
  await page.locator('#profile').selectOption('Twist');
  await setRange(page,'pace',16);
  await page.locator('#wasmToggleBtn').click();
  await page.waitForFunction(()=>Number(document.querySelector('#locks').textContent)>=44,null,{timeout:18000});
  await page.keyboard.press('p');
  await waitForState(page,'paused');
  assert.match(await page.locator('#profileDetail').innerText(),/[1-9]\d* twists? · .*Z-spin/);
  await page.locator('#debugModeBtn').click();
  assert.match(await page.locator('#debugPanelRoot').innerText(),/Twist clears/);
});

app('the roof lesson leads with the T and the five triples open and pause on the right inputs',async page=>{
  const load=async name=>{
    await page.locator('#replays').click();
    await page.locator('#highlightExample').selectOption(name);
    await page.locator('#showExample').click();
    await waitForState(page,'replay');
    await page.locator('#playbackRate').selectOption('4');
  };
  const play=async position=>{
    await page.locator('#replayPlay').click();
    await expectText(page,'position',position);
    await page.waitForSelector('#replayPlay[aria-label="Play replay"]');
  };
  await load('roof');
  await expectText(page,'position','9 / 11');
  await expectText(page,'nextMove','Right wall');
  await play('11 / 11');
  await load('five');
  await expectText(page,'position','78 / 1894');
  const setup=page.locator('#highlights button');
  assert.equal(await setup.count(),5);
  for(const [piece,turn] of [['I',1894],['S',813],['Z',79],['J',992],['L',101]]){
    await setup.filter({hasText:piece+'-spin triple'}).click();
    await expectText(page,'position',(turn-1)+' / 1894');
    await play(turn+' / 1894');
    assert.match(await page.locator('#insight').textContent(),new RegExp(piece+'-spin triple'));
  }
});

app('Blind shows next-lock risk for each hint and respects the quiet interval', async page => {
  await mode(page, 'blind', 42);
  const show = async () => {
    await page.keyboard.press('h');
    await page.locator('#cycleHint').waitFor();
    await page.locator('#debugModeBtn').click();
    await page.locator('#analysisDialog #blindOutlook').waitFor();
    assert.ok(await page.locator('#analysisDialog').evaluate(e => e.scrollWidth <= e.clientWidth + 1));
  };
  await show();
  const text = page.locator('#blindOutlook');
  assert.match(await text.textContent(),/no wave/i);
  const choices=page.locator('#hintLandings figure');
  assert.ok((await choices.count())>=2);
  const labels=choices.locator('.blind-odds');
  assert.equal(await labels.count(),await choices.count());
  for(const label of await labels.allTextContents()) assert.equal(label,'Loss risk 0%');
  assert.equal(await choices.getByRole('button',{name:/loss risk 0%/i}).count(),await choices.count());
  await choices.nth(1).getByRole('button').tap();
  await page.locator('#analysisDialog').waitFor({state:'hidden'});
  await atLocks(page,0);
  for(let i=1;i<=4;i++) {
    await page.locator('#step').tap();
    await atLocks(page,i);
  }
  await show();
  assert.match(await text.textContent(),/1 in 11/);
  await page.keyboard.press('Escape');
  await page.locator('#analysisDialog').waitFor({state:'hidden'});
  await atLocks(page,4);
},{viewport:{width:320,height:640},hasTouch:true,isMobile:true});

app('Blind risk explains a tall landing and stays out of announced modes',async page=>{
  await mode(page,'blind',18);
  for(let i=1;i<=8;i++){
    await page.keyboard.press('ArrowUp');
    await atLocks(page,i);
  }
  const openHint=async()=>{
    await page.keyboard.press('h');
    await page.locator('#cycleHint').waitFor();
    await page.locator('#debugModeBtn').click();
    await page.locator('#hintLandings').waitFor();
  };
  await openHint();
  const summary=page.locator('#blindOutlook');
  assert.match(await summary.textContent(),/1 in 7/);
  const buttons=page.locator('#hintLandings button');
  const first=buttons.first();
  assert.match(await first.getAttribute('aria-label'), /loss risk 2%.*1 of 49/i);
  await first.press('Enter');
  await page.locator('#analysisDialog').waitFor({state:'hidden'});
  await atLocks(page,8);
  await mode(page,'burst',18);
  await openHint();
  assert.equal(await summary.count(),0);
  assert.equal(await page.locator('.blind-odds').count(),0);
  assert.doesNotMatch(await first.getAttribute('aria-label'), /loss risk/i);
},{viewport:{width:1140,height:890}});
