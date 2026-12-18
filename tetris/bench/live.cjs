#!/usr/bin/env node
// Time the delivered page in headless Chromium. Replay the downloaded file
// with the same public queue and solve each observed position again offline.
require('../test/register.cjs');
const {survivalMode}=require('../src/modules/logic/Pressure.ts');
const { readFileSync,writeFileSync }=require('node:fs');
const { parseArgs,isDeepStrictEqual }=require('node:util');
const { withGame }=require('../test/host.cjs');
const { Replay }=require('../src/modules/logic/Match.ts');
const { PROFILES, Recovery, observe, solve, strength }=require('../src/modules/wasm/Planner.ts');
const { prove }=require('../src/modules/wasm/Proof.ts');
const wasm=require('../test/wasm.cjs');

function parse(args){
  const {values}=parseArgs({args,options:{
    ...Object.fromEntries(['mode','seed','limit','pps','profile','quality','previews','replay','cpu','opponent','rival-pps'].map(k=>[k,{type:'string'}])),
    practice:{type:'boolean'},
  }});
  const number=(key, fallback, min,max)=>{
    const n=Number(values[key]??fallback);
    if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid --'+key);
    return n;
  };
  const {profile='Survival',mode='burst',quality='strong',replay,practice=false}=values;
  const sprint=mode==='sprint'&&profile==='Sprint';
  if((!sprint&&!Object.hasOwn(PROFILES,profile))||!['quick','strong','max'].includes(quality)||
     (mode!=='sprint'&&mode!=='zen'&&mode!=='rush'&&!survivalMode(mode))){
    throw Error('Expected Free play, 40 lines, a survival mode or Live duel with a valid style and quality');
  }
  if(mode!=='rush'&&(values.opponent!==undefined||values['rival-pps']!==undefined))throw Error('Opponent requires Live duel');
  if(values.opponent!==undefined&&!Object.hasOwn(PROFILES,values.opponent))throw Error('Unknown opponent');
  return {mode,profile,quality,practice,replay,
    ...(mode==='rush'?{opponent:values.opponent??'Tempo',rivalPps:number('rival-pps',2,1,30)}:{}),seed:number('seed',1309,0,4294967295),
    limit:number('limit',200,2,50000),pps:number('pps',24,1,30),previews:number('previews',5,0,5),
    cpu:number('cpu',1,1,16),budget:0};
}

function audit(text,opts){
  const film=Replay.read(text);
  if(film.seed!==opts.seed||film.mode!==opts.mode)throw Error('Wrong seed or mode');
  if(opts.mode==='rush'){
    const end=film.seek(film.length);
    const [left,right]=end.rounds;
    const exchanges=require('../test/oracle/rush.cjs').verify(text);
    return {verified:exchanges.locks,locks:left.state.totalPiecesPlaced,commands:exchanges.commands,
      status:left.status,lines:left.state.totalLinesCleared,digest:end.fingerprint(),winner:end.winner,
      exchanges,rival:{locks:right.state.totalPiecesPlaced,incoming:right.incoming,lines:right.state.totalLinesCleared,
      status:right.status,profile:opts.opponent,requested:opts.rivalPps}};
  }
  const match=film.seek(0);
  const g=match.rounds[0],controller=new Recovery();
  let agreed=0,sameRoute=0,commands=0;
  const finish={locks:0,sameRoute:0};
  for(const lock of film.locks){
    const cursor=match.actions.length;
    const policy=controller.select(g,opts.profile,opts.practice);
    const input=observe(g,opts.previews);
    const analysis=solve(wasm,input,policy,strength(policy,opts.quality,opts.mode,opts.profile,opts.previews));
    const full=prove(g,input,analysis);
    if(!full)throw Error('No verified offline decision');
    film.advance(match,lock);
    const actions=match.actions.slice(cursor);
    if(!actions.every(a=>a[2]==='engine'))throw Error('Unexpected non-engine command');
    const actual=g.last.lock;
    const expected=full.result.lock;
    if(expected.typeKey===actual.typeKey && expected.spin===actual.spin &&
       isDeepStrictEqual(expected.cells,actual.cells) &&
       actions.some(a=>a[3]==='hold')===full.target.hold)agreed++;
    const exact=isDeepStrictEqual(full.commands,actions.map(a=>a[3]));
    if(exact)sameRoute++;
    if(opts.mode==='sprint'&&g.state.totalPiecesPlaced>90){
      finish.locks++;
      if(exact)finish.sameRoute++;
    }
    commands+=actions.length;
  }
  if(match.actions.length!==film.length)throw Error('Partial turn after final lock');
  return {verified:film.locks.length,locks:g.state.totalPiecesPlaced,agreed,sameRoute,
    ...(opts.mode==='sprint'?{finish}:{}),
    commands,status:g.status,lines:g.state.totalLinesCleared,digest:match.fingerprint()};
}

const round=x=>Math.round(x*100)/100;
function quantiles(values){
  if(!values.length||values.some(x=>!Number.isFinite(x)))throw Error('Missing or invalid times');
  values.sort((a,b)=>a-b);
  const at=q=>round(values[Math.ceil(values.length*q)-1]);
  return {p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
}

function decisionStats(trial,skip){
  const warm=trial.slice(skip);
  const metric=k=>quantiles(warm.map(row=>row[k]));
  return {
    cold:trial[0],
    searchMs:metric('searchMs'),
    firstMs:metric('firstMs'),chosenMs:metric('chosenMs'),verificationMs:metric('verificationMs'),
    lockMs:metric('lockMs'),overrunMs:quantiles(warm.map(r=>Math.max(0,r.lockMs-r.targetMs))),
    late:trial.filter(r=>r.late).length,fallbacks:trial.filter(r=>r.fallback).length,
    interrupted:trial.filter(r=>r.interrupted).length,alternates:trial.filter(r=>r.alternate).length,
    extended:trial.filter(r=>r.extension>0).length,
    depths:trial.reduce((counts,r)=>{counts[r.depth]=(counts[r.depth]??0)+1;return counts;},{}),
  };
}

function summarize(times,frames,skip){
  const locks=times.slice(skip);
  const ticks=frames.filter(t=>t>=locks[0]&&t<=locks.at(-1));
  if(locks.length<2)throw Error('Need more locks');
  const rate=xs=>round((xs.length-1)*1000/(xs.at(-1)-xs[0]));
  const deltas=xs=>quantiles(xs.slice(1).map((t,i)=>t-xs[i]));
  const intervals=deltas(locks);
  const display=ticks.length>=2?deltas(ticks):null;
  return {pps:rate(locks),fps:display?rate(ticks):null,intervals:locks.length-1,
    intervalP95:intervals.p95,intervalP99:intervals.p99,
    frameP95:display?.p95??null,frameP99:display?.p99??null};
}

// Playwright removes downloads with the browser context. If verification
// fails, preserve the original bytes under a separate name for diagnosis.
function checkDownload(text,opts,{locks,rival,metrics,late,fallbacks}){
  let verified;
  try{
    verified=audit(text,opts);
    if(verified.rival){
      if(verified.rival.locks!==rival.length)throw Error('Missing rival timings');
      verified.rival.decisions=rival.length?decisionStats(rival,Math.min(12,Math.floor(rival.length/5))):null;
    }
    if(verified.locks!==locks)throw Error('Counter changed while paused');
    if(late!==Number(metrics['Late plans'])||fallbacks!==parseInt(metrics.Fallbacks,10)){
      throw Error('Timing counts disagree with Move analysis');
    }
  }catch(error){
    if(!opts.replay)throw error;
    const file=opts.replay.replace(/\.zspin$/i,'')+'.unverified.zspin';
    try{
      writeFileSync(file,text,{flag:'wx'});
    }catch(saveError){
      throw Error(error.message+'. Could not save the download. '+saveError.message,{cause:error});
    }
    throw Error(error.message+'. Saved the rejected download to '+file,{cause:error});
  }
  if(opts.replay)writeFileSync(opts.replay,text,{flag:'wx'});
  return verified;
}

async function play(page,opts){
  const click=id=>page.locator('#'+id).click();
  const range=(id,x)=>page.locator('#'+id).evaluate((e,x)=>{
    e.value=String(x);
    for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}));
  },x);
  await page.waitForSelector('body[data-state=demo]');
  await click('settings');
  await range('setting-nextQueueSize',opts.previews);
  await range('setting-gravityValue',0);
  await page.locator('#setting-practice').setChecked(opts.practice);
  await click('saveSettings');
  if(opts.profile!=='Sprint')await page.locator('#profile').selectOption(opts.profile);
  const quality=page.locator('input[name=quality][value='+opts.quality+']');
  if(!await quality.isDisabled())await quality.locator('..').click();
  await range('pace',opts.pps);
  await click('modes');
  await page.locator('.mode-tile[data-mode='+opts.mode+']').click();
  await page.locator('#seed').fill(String(opts.seed));
  if(opts.mode==='rush'){
    await page.locator('#opponent').selectOption(opts.opponent);
    await page.locator('#rivalRate').selectOption(String(opts.rivalPps));
  }
  await page.evaluate(({limit,sprint})=>{
    // Start and take control before the next frame, so both workers have
    // the same first turn even under aggressive CPU throttling.
    document.getElementById('chooseGame').click();
    // The Sprint option exists only after the player has entered 40 lines.
    if(sprint){
      const profile=document.getElementById('profile');
      profile.value='Sprint';
      if(profile.value!=='Sprint')throw Error('Missing Sprint option in 40 lines');
      for(const name of ['input','change'])profile.dispatchEvent(new Event(name,{bubbles:true}));
    }
    const field=document.getElementById('locks');
    const trial=window.trial={times:[],frames:[],decisions:[],rival:[],done:false};
    document.addEventListener('zspin:decision',({detail})=>{
      if(!trial.done)(detail.side===0?trial.decisions:trial.rival).push(detail.timing);
    });
    const frame=now=>{trial.frames.push(now);if(!trial.done)requestAnimationFrame(frame);};
    requestAnimationFrame(frame);
    const observer=new MutationObserver(()=>{
      const locks=Number(field.textContent);
      if(locks!==trial.times.length){
        if(locks!==trial.times.length+1)throw Error('Missed a rendered lock');
        trial.times.push(performance.now());
      }
      if(locks>=limit||document.body.dataset.state==='ended'){
        observer.disconnect();
        trial.done=true;
        if(document.body.dataset.state==='engine')document.getElementById('play').click();
      }
    });
    observer.observe(field,{childList:true});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-state']});
    document.getElementById('wasmToggleBtn').click();
  },{limit:opts.limit,sprint:opts.profile==='Sprint'});
  await page.waitForFunction(()=>window.trial.done||document.body.dataset.state==='paused',null,
    {timeout:20000+Math.ceil(3000*opts.limit/opts.pps)});
  const {times,frames,done,decisions,rival}=await page.evaluate(()=>window.trial);
  if(!done)throw Error('Unexpected pause. '+await page.locator('#notice').textContent());
  if(decisions.length!==times.length)throw Error('Missing timings for a live decision');
  const warmup=Math.min(12,Math.floor(times.length/5));
  const timing=times.length>1?summarize(times,frames,warmup):null;
  const performanceStats=decisionStats(decisions,warmup);
  await click('debugModeBtn');
  const metrics=await page.locator('#debugPanelRoot dt').evaluateAll(nodes=>
    Object.fromEntries(nodes.map(n=>[n.textContent,n.nextElementSibling.textContent])));
  await page.keyboard.press('Escape');
  await click('replays');
  const [download]=await Promise.all([page.waitForEvent('download'),click('exportGame')]);
  const text=readFileSync(await download.path(),'utf8');
  const verified=checkDownload(text,opts,{locks:times.length,rival,metrics,...performanceStats});
  return {mode:opts.mode,profile:opts.profile,quality:opts.quality,previews:opts.previews,
    seed:opts.seed,practice:opts.practice,limit:opts.limit,requested:opts.pps,
    warmup,timing,cpu:opts.cpu??1,decisions:performanceStats,late:performanceStats.late,fallbacks:performanceStats.fallbacks,
    ...verified};
}

async function measure(options){
  let result;
  await withGame(async(browser,url)=>{
    const page=await browser.newPage({viewport:{width:1320,height:830},reducedMotion:'reduce'});
    if(options.cpu>1){
      const session=await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate',{rate:options.cpu});
    }
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    result={chromium:browser.version(),...await play(page,options)};
    if(errors.length)throw Error(errors.join('\n'));
    await page.close();
  });
  return result;
}
if(require.main===module)measure(parse(process.argv.slice(2))).then(report=>console.log(JSON.stringify(report)))
  .catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={audit,parse,measure,summarize,decisionStats,checkDownload};
