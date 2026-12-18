#!/usr/bin/env node
// Compare two compatible engine binaries on one copy of the host rules.
// Both players see the public meter and use deterministic search work.
'use strict';
const fs=require('node:fs');
const {parseArgs}=require('node:util');
const {createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {run}=require('./play.cjs');
const {frameLimit}=require('./rush.cjs');
const {schedule,interval}=require('./timed.cjs');
const {PROFILES}=require('../src/modules/wasm/Planner.ts');
const sha=b=>createHash('sha256').update(b).digest('hex');
const current=require.resolve('../wasm/z_spin_engine_bg.wasm');
const source=pathToFileURL(require.resolve('../wasm/z_spin_engine.js'));

function check({mode,profile,quality,limit,previews,pace,newSha,oldSha,hideMeter,newWidth,oldWidth}){
  for(const w of [newWidth,oldWidth])if(w!==undefined)assert.ok(Number.isInteger(w)&&w>=1&&w<=128);
  assert.ok(['battle','rush'].includes(mode));
  assert.ok(typeof hideMeter==='boolean'&&(!hideMeter||mode==='battle'));
  assert.ok(Object.hasOwn(PROFILES,profile));
  assert.ok(['fast','quick','strong','max'].includes(quality));
  assert.ok(Number.isInteger(limit)&&limit>0&&limit<=100000);
  assert.ok(Number.isInteger(previews)&&previews>=0&&previews<=5);
  assert.ok(Number.isInteger(pace)&&pace>=1&&pace<=30);
  assert.match(newSha,/^[0-9a-f]{64}$/);
  assert.match(oldSha,/^[0-9a-f]{64}$/);
}

function verify(row){
  const {mode,seed,swapped,left,right,winner,profile,limit}=row;
  assert.equal(typeof swapped,'boolean');
  assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff);
  assert.equal(left.sent,right.received);
  assert.equal(right.sent,left.received);
  assert.ok(['left','right','draw'].includes(winner));
  const alive=s=>s.status==='playing'||s.status==='cap';
  for(const s of [left,right]){
    assert.equal(s.profile,profile);
    for(const field of ['locks','commands','attack','sent','received','canceled','risen','lines','spins','expanded'])
      assert.ok(Number.isSafeInteger(s[field])&&s[field]>=0,field);
    assert.ok(alive(s)||['overflow','hidden','blocked'].includes(s.status));
    assert.ok(!s.fault&&s.verified===s.locks&&s.commands>=s.locks&&s.locks<=limit);
    assert.equal(s.attack,s.sent+s.canceled);
    if(mode==='rush'){
      assert.equal(s.received,s.canceled+s.risen+s.waiting+s.flying);
      assert.equal(s.pps,row.pace);
      assert.notEqual(s.status,'cap');
    }else{
      assert.ok(s.received>=s.canceled+s.risen);
      assert.equal(s.status==='cap',alive(s)&&s.locks===limit);
    }
  }
  if(mode==='battle')assert.equal(left.locks,right.locks);
  assert.equal(winner,alive(left)===alive(right)?'draw':alive(left)?'left':'right');
  // A packet can interrupt both pilots before either reaches the lock cap.
  // Older rows omit the clock. They still need all the original lock evidence.
  if(mode==='rush' && row.duration!==undefined){
    const last=Math.round(frameLimit(limit,row.pace)*1000/60);
    assert.ok(Number.isSafeInteger(row.duration)&&row.duration>=0&&row.duration<=last);
    if(alive(left)&&alive(right))assert.equal(row.duration,last);
  }else if(alive(left)&&alive(right))assert.equal(Math.max(left.locks,right.locks),limit);
}

async function capture({old,mode='battle',quality='strong',limit=350,profile='Tempo',pace=5,
  previews=5,seed=1,games=1,hideMeter=false,newWidth,oldWidth},emit){
  const bytes=fs.readFileSync(old);
  const info={mode,profile,quality,limit,previews,pace,hideMeter,newWidth,oldWidth,newSha:sha(fs.readFileSync(current)),oldSha:sha(bytes)};
  check(info);
  // Load binary data only. A separate binding instance owns each WASM memory.
  const baseline=await import(source.href+'?control='+info.oldSha);
  baseline.initSync({module:bytes});
  const latest=require('../test/wasm.cjs');
  for(const [id,swapped]of schedule(seed,games)){
    const planners=swapped?[baseline,latest]:[latest,baseline];
    const widths=swapped?[oldWidth,newWidth]:[newWidth,oldWidth];
    const {winner,left,right,digest,duration}=run({mode,quality,profile,opponent:profile,previews,seed:id,
      budget:0,limit,pace,rivalPace:pace,hideMeter,reuse:false,planners,widths});
    const row={...info,seed:id,swapped,left,right,winner,digest};
    if(mode==='rush')row.duration=duration;
    verify(row);
    emit(row);
  }
}

function analyze(rows){
  assert.ok(rows.length&&rows.length%2===0);
  const {mode,profile,quality,limit,previews,pace,newSha,oldSha,hideMeter=false,newWidth,oldWidth}=rows[0];
  const config={mode,profile,quality,limit,previews,pace,newSha,oldSha,hideMeter,newWidth,oldWidth};
  check(config);
  const seeds=new Map(),outcomes={wins:0,draws:0,losses:0};
  const counters=()=>({locks:0,commands:0,lines:0,spins:0,attack:0,sent:0,canceled:0,risen:0,expanded:0});
  const candidate=counters(),control=counters();
  for(const row of rows){
    for(const [key,value]of Object.entries(config))assert.equal(key==='hideMeter'&&row[key]===undefined?false:row[key],value,key);
    verify(row);
    const {seed,swapped,winner}=row;
    const pair=seeds.get(seed)??[];
    const idx=Number(swapped);
    assert.equal(pair[idx],undefined,'Duplicate seed and seat');
    const outcome=winner==='draw'?'draws':winner===(swapped?'right':'left')?'wins':'losses';
    outcomes[outcome]++;
    pair[idx]=outcome==='draws'?.5:outcome==='wins'?1:0;
    seeds.set(seed,pair);
    for(const key of Object.keys(candidate)){
      candidate[key]+=row[swapped?'right':'left'][key];
      control[key]+=row[swapped?'left':'right'][key];
    }
  }
  const ordered=[...seeds].sort(([a],[b])=>a-b);
  const scores=ordered.map(([,pair],i)=>{
    assert.equal(ordered[i][0],ordered[0][0]+i,'Missing seed');
    assert.ok(Number.isFinite(pair[0])&&Number.isFinite(pair[1]),'Missing seat');
    return (pair[0]+pair[1])/2;
  });
  return {...config,first:ordered[0][0],pairs:seeds.size,...outcomes,points:(outcomes.wins+outcomes.draws*.5)/rows.length,
    interval95:interval(scores),candidate,control};
}

if(require.main===module){
  const {values:v,positionals}=parseArgs({allowPositionals:true,options:{
    'hide-meter':{type:'boolean'},
    ...Object.fromEntries(['mode','seed','profile','quality','previews','pace','games','limit','control','new-width','old-width'].map(k=>[k,{type:'string'}]))}});
  if(v.control&&positionals.length===0){
    for(const name of ['seed','limit','games','pace','previews'])if(name in v)v[name]=Number(v[name]);
    for(const k of ['new','old'])if(k+'-width'in v)v[k+'Width']=Number(v[k+'-width']);
    capture({...v,old:v.control,hideMeter:!!v['hide-meter']},row=>console.log(JSON.stringify(row))).catch(e=>{console.error(e);process.exitCode=1;});
  } else if(positionals.length&&!Object.keys(v).length){
    const rows=positionals.flatMap(file=>{
      const raw=fs.readFileSync(file);
      return (file.endsWith('.gz')?gunzipSync(raw):raw).toString().trim().split('\n').map(JSON.parse);
    });
    console.log(JSON.stringify(analyze(rows),null,2));
  } else throw Error('Use --control old.wasm [--mode battle|rush --seed 1 --games 2 --new-width 32 --old-width 48], or name one or more JSONL archives');
}
module.exports={analyze,capture};
