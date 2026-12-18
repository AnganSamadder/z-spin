#!/usr/bin/env node
// Pair by seed before resampling. A death on the last lock reaches the length
// limit but does not count as surviving the run.
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const goals = new Map([['dig',10],['deep',16],['sprint',40]]);

function ordered(rows, settings) {
  const sorted = [...rows].sort((a,b) => a.seed - b.seed);
  for (const [i, r] of sorted.entries()) {
    if (!Number.isInteger(r.seed) || r.seed<0 || r.seed>0xffffffff || sorted[i-1]?.seed===r.seed) {
      throw Error('Invalid or duplicate seed ' + r.seed);
    }
    const goal=goals.get(r.mode);
    if ((!goal&&!['zen','pulse','surge','flood','burst','blind','climb','torrent'].includes(r.mode)) ||
        r.mode!==settings.mode || r.limit!==settings.limit || r.previews!==settings.previews ||
        !Number.isInteger(r.previews) || r.previews<0 || r.previews>5 || !Number.isSafeInteger(r.limit)) {
      throw Error('Expected a matching single-player mode, cap and preview count');
    }
    const progress=r.mode==='sprint'?r.lines:r.dug;
    if (goal&&(!Number.isSafeInteger(progress)||progress<0||progress>goal+(r.mode==='sprint'?3:0)||
        (progress>=goal)!==(r.status==='cleared')))throw Error('Invalid result on seed '+r.seed);
    if (r.fault || (!['blocked','overflow','hidden','cap'].includes(r.status)&&!(goal&&r.status==='cleared')) ||
        !Number.isSafeInteger(r.locks) || r.locks<1 || r.locks>r.limit ||
        (r.status==='cap' && r.locks!==r.limit) || r.verified!==r.locks || r.decisions!==r.locks ||
        !Number.isSafeInteger(r.commands) || r.commands<r.locks ||
        !Number.isSafeInteger(r.expanded) || r.expanded<r.locks) {
      throw Error('Invalid or unverified game on seed ' + r.seed);
    }
  }
  return sorted;
}

const sum = values => values.reduce((a,b)=>a+b,0);
const mean = values => sum(values)/values.length;
const round = x => Math.round(x*100)/100;

// In a race, an early loss must not look like a fast time.
const raceCost=r=>r.status==='cleared'?r.locks:r.limit;
function summarize(rows,race) {
  const locks = rows.map(r=>race?raceCost(r):r.locks).sort((a,b)=>a-b);
  const total = sum(rows.map(r=>r.locks));
  const quarter=Math.ceil(rows.length/4);
  return {
    [race?'finished':'survived']: rows.filter(r=>r.status===(race?'cleared':'cap')).length,
    mean: round(mean(locks)),
    [race?'slowestQuarter':'bottomQuarter']: round(mean(race?locks.slice(-quarter):locks.slice(0,quarter))),
    verified: total, commands: sum(rows.map(r=>r.commands)),
    expandedPerLock: round(sum(rows.map(r=>r.expanded))/total),
  };
}

function bootstrap(deltas) {
  let state = 0x13dec202;
  const means=[], percents=[];
  const n=deltas.length;
  for (let trial=0;trial<10000;trial++) {
    let locks=0, survival=0;
    for(let i=0;i<n;i++) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const pair=deltas[Math.floor((state>>>0)/4294967296*n)];
      locks+=pair.locks;
      survival+=pair.survived;
    }
    means.push(locks/n);
    percents.push(survival*100/n);
  }
  const interval=a=>{
    a.sort((x,y)=>x-y);
    return [round(a[249]),round(a[9749])];
  };
  return {mean95:interval(means),points95:interval(percents)};
}

function compare(control,candidate) {
  if(!control.length||control.length!==candidate.length) throw Error('Two complete sets of games are required');
  const {mode,limit,previews}=control[0];
  const race=goals.has(mode);
  const a=ordered(control,control[0]), b=ordered(candidate,control[0]);
  const deltas=b.map((r,i)=>{
    if(r.seed!==a[i].seed)throw Error('Seeds differ at '+r.seed);
    if(race)return {locks:raceCost(a[i])-raceCost(r),survived:Number(r.status==='cleared')-Number(a[i].status==='cleared')};
    return {locks:r.locks-a[i].locks,survived:Number(r.status==='cap')-Number(a[i].status==='cap')};
  });
  const count=(key,d)=>deltas.filter(value=>Math.sign(value[key])===d).length;
  return {
    mode,limit,previews,games:a.length,control:summarize(a,race),candidate:summarize(b,race),
    ...(race&&{metric:'Pieces saved. Unfinished runs cost the limit.'}),
    change:{
      mean:round(mean(deltas.map(d=>d.locks))),points:round(100*mean(deltas.map(d=>d.survived))),
      [race?'fasterTiedSlower':'longerTiedShorter']:[1,0,-1].map(d=>count('locks',d)),
      [race?'extraAndLostFinishes':'extraAndLostSurvivors']:[1,-1].map(d=>count('survived',d)),...bootstrap(deltas),
    },
  };
}

function read(filename) {
  const bytes=readFileSync(filename);
  const data=filename.endsWith('.gz')?gunzipSync(bytes):bytes;
  return data.toString().trim().split(/\r?\n/).map(row=>JSON.parse(row));
}

if(require.main===module) {
  if(process.argv.length!==4)throw Error('Run node bench/compare.cjs control.jsonl candidate.jsonl');
  console.log(JSON.stringify(compare(...process.argv.slice(2).map(read)),null,2));
}
module.exports={compare};
