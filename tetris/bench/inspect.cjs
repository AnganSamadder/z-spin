#!/usr/bin/env node
// Recheck a replay, a copied public position or a failed worker request.
require('../test/register.cjs');
const fs = require('node:fs');
const { isDeepStrictEqual } = require('node:util');
const { Replay, MAX_REPLAY_BYTES } = require('../src/modules/logic/Match.ts');
const { Snapshot } = require('../src/modules/wasm/Snapshot.ts');
const { MODES } = require('../src/modules/logic/Pressure.ts');
const { PROFILES, observe, solve } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const { reviewPressure, exercise } = require('../src/modules/wasm/PressureReview.ts');
const { isFinish } = require('../src/modules/logic/Finish.ts');
const { reviewFinishes } = require('../src/modules/wasm/Coach.ts');
const wasm = require('../test/wasm.cjs');

const between = (value, lo, hi) => Number.isInteger(value) && value >= lo && value <= hi;
const vector = (v,lo,hi,max) => Array.isArray(v) && between(v.length,lo,hi) && v.every(n=>between(n,0,max));
const counter = n => between(n,0,2147483647);

function valid(input,settings) {
  return input && settings && vector(input.queue,1,6,6) && vector(input.rows,40,40,1022)
    && vector(input.garbage,40,40,1022) && between(input.x,-1,9) && between(input.y,-1,39)
    && between(input.rotation,0,3) && between(input.held,-1,6) && between(input.bag,1,127)
    && counter(input.combo) && counter(input.incoming) && counter(input.lines)
    && [input.canHold,input.rotated,input.b2b,settings.forecast,settings.exact].every(v=>typeof v==='boolean')
    && [settings.reuse,settings.continuations,settings.adaptive].every(v=>v===undefined||typeof v==='boolean')
    && (input.warning===null || (between(input.warning?.in,1,15) && between(input.warning?.rows,1,7)))
    && between(settings.width,1,128) && between(settings.depth,1,6);
}

function pressure(film,previews){
  const scan=reviewPressure(film,previews,wasm);
  let next;
  do{next=scan.next();}while(!next.done);
  const {checked,danger,previous,point,last,recoveries,blockedHold}=next.value;
  const summary=p=>{
    const {turn,played,one,two}=p;
    const best=exercise(p,false);
    const pair=exercise(p,true);
    const move=({target,commands})=>({target,commands});
    return {turn,played,one,two,previousRise:p.previousRise,actualRise:p.actual.rise,
      single:best?move(best.steps[0]):null,
      pair:pair?pair.steps.map(move):null,
      ...(best?.trialSpawn?{singleSpawn:best.trialSpawn}:{}),
      ...(pair?.trialSpawn?{pairSpawn:pair.trialSpawn}:{})};
  };
  return {checked,...(previews<3?{horizon:previews?2:1}:{}),first:danger?point.turn:null,recoveries,blockedHold,before:previous&&summary(previous),point:summary(point),last:summary(last)};
}

function inspect(data,options={}){
  if(data.length>MAX_REPLAY_BYTES)throw Error('File exceeds 32 MB');
  const file=JSON.parse(data);
  if(file?.game==='z-spin'){
    const film=Replay.read(data);
    const end=film.seek(film.length);
    const game=end.rounds[0];
    let finishes;
    if(options.finishes){
      const scan=reviewFinishes(film,options.previews??5,wasm);
      let result;
      do{result=scan.next();}while(!result.done);
      finishes=result.value;
    }
    return {mode:end.mode,seed:end.seed,duration:end.time,actions:film.length,digest:end.fingerprint(),
      ...(finishes?{finishes}:{}),
      ...(options.pressure?{pressure:pressure(film,options.previews??5)}:{}),
      locks:game.state.totalPiecesPlaced,lines:game.state.totalLinesCleared,status:game.status,winner:end.winner};
  }
  const input=file?.input??file?.observation;
  const profile=file?.profile;
  const mode=file?.mode;
  const search=file?.search;
  const schedule=input?.deliveries!==undefined||input?.settleAt!==undefined;
  if(!valid(input,search) || (schedule && (mode!=='rush'||!Number.isSafeInteger(input.settleAt)
      ||input.settleAt<0||!vector(input.deliveries,5,5,2147483647)||input.warning!==null)) ||(mode==='clear'?!between(input.goal,1,6):input.goal!==undefined)
    ||(input.quietLocks!==undefined&&(mode!=='blind'||input.warning||!between(input.quietLocks,0,14)))
    ||(input.finish!==undefined&&(mode!=='lab'||!isFinish(input.finish)||input.warning||input.incoming||input.escape||input.dig))
    ||typeof mode!=='string'||!Object.hasOwn(MODES,mode)||typeof profile!=='string'
    ||(!Object.hasOwn(PROFILES,profile)&&profile!=='NineZeroRecovery'
      &&!(profile==='Sprint'&&mode==='sprint')))throw Error('Invalid position or search settings');
  const game=new Snapshot(mode,input);
  const view=observe(game,input.queue.length-1);
  // A snapshot has no history from which to reconstruct the bag.
  view.bag=input.bag;
  // Snapshot starts with all rows due at this lock in the ready queue.
  if(schedule){view.settleAt=input.settleAt;view.deliveries=input.deliveries;}
  const analysis=solve(wasm,view,profile,search);
  const selected=file.selected;
  if(selected!==undefined&&(!selected||typeof selected.type!=='string'||!(/^[IOTSZJL]$/).test(selected.type)
    ||!between(selected.x,-1,9)||!between(selected.y,-1,39)||!between(selected.rotation,0,3)
    ||!between(selected.lines,0,4)||typeof selected.hold!=='boolean'||typeof selected.spin!=='boolean'
    ||selected.requireSpin!==undefined))throw Error('Invalid selected landing');
  const proof=prove(game,view,selected?{...analysis,candidates:[selected]}:analysis);
  if(!proof)throw Error('No verified route for '+JSON.stringify(analysis.candidates));
  const {target,commands,result}=proof;
  return {mode,profile,width:analysis.width,depth:analysis.depth,expanded:analysis.expanded,
    target,commands,preferred:isDeepStrictEqual(target,analysis.candidates[0]),
    cells:result.lock.cells,cleared:result.lock.clearedRows,
    rise:result.rise,status:result.status,matches:file.commands?isDeepStrictEqual(file.commands,commands):null};
}

if(require.main===module){
  try{
    const {positionals,values}=require('node:util').parseArgs({allowPositionals:true,
      options:{pressure:{type:'boolean'},finishes:{type:'boolean'},previews:{type:'string'}}});
    const [path]=positionals;
    if(!path||positionals.length!==1)throw Error('Usage: node bench/inspect.cjs [--pressure] [--finishes] [--previews 5] <game.zspin or diagnostic.json>');
    if(values.previews!==undefined&&!between(Number(values.previews),0,5))throw Error('Invalid previews');
    if(fs.statSync(path).size>MAX_REPLAY_BYTES)throw Error('File exceeds 32 MB');
    console.log(JSON.stringify(inspect(fs.readFileSync(path,'utf8'),{pressure:values.pressure,finishes:values.finishes,previews:Number(values.previews??5)}),null,2));
  }catch(error){
    console.error(error.message);
    process.exitCode=1;
  }
}
module.exports={inspect};
