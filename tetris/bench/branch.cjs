#!/usr/bin/env node
'use strict';
// Post-game experiment. Future draws settle each attempt, but the planner
// sees only what a player could see at the start of that particular turn.
const fs=require('node:fs');
const {parseArgs}=require('node:util');
require('../test/register.cjs');
const {survivalMode}=require('../src/modules/logic/Pressure.ts');
const {Replay,MAX_REPLAY_BYTES}=require('../src/modules/logic/Match.ts');
const {observe,solve,strength}=require('../src/modules/wasm/Planner.ts');
const {prove}=require('../src/modules/wasm/Proof.ts');
const {enumerate}=require('../test/oracle/reference.cjs');
const wasm=require('../test/wasm.cjs');

function play(match,settings,first){
  const g=match.rounds[0];
  const input=observe(g,5);
  const analysis=first?{depth:0,candidates:[first]}:solve(wasm,input,'Survival',settings);
  const proof=prove(g,input,analysis);
  if(!proof){
    if(first)return null;
    throw Error('No verified continuation at piece '+(g.state.totalPiecesPlaced+1));
  }
  // Match timestamps are for playback only. The proof checks the same
  // movement, pressure and next spawn as the real-time player.
  const start=match.time;
  for(const [i,c] of proof.commands.entries()){
    match.time=start+(i+1)*250/proof.commands.length;
    const result=match.act(0,c,'engine',proof,i);
    if(result!==(i+1===proof.commands.length?'locked':'moved'))throw Error('Failed proof: '+result);
  }
  return proof.commands;
}

function result(m){
  const g=m.rounds[0];
  return {locks:g.state.totalPiecesPlaced,status:g.status,dug:g.stats.dug,headroom:g.headroom};
}

function branch(film,{back=5,through=film.locks.length+8}={}){
  const {mode,seed,locks}=film;
  if(!survivalMode(mode))throw Error('Choose a survival replay.');
  const original=film.seek(film.length);
  if(!original.ended||!locks.length)throw Error('Choose a loss with at least one placement.');
  const count=locks.length;
  if(!Number.isSafeInteger(back)||back<1||!Number.isSafeInteger(through)||through<=count){
    throw RangeError('Use positive whole numbers and stop later than the recorded loss.');
  }
  const settings=strength('Survival','strong',mode,'Survival',5);
  const report={mode,seed,original:result(original),through,turns:[],best:null};
  const ahead=game=>game.rounds[0].state.totalPiecesPlaced>count;
  const continuePlay=m=>{
    while(!m.ended&&m.rounds[0].state.totalPiecesPlaced<through)play(m,settings);
  };
  let replay=null;
  for(let i=count-1;i>=Math.max(0,count-back);i--){
    const m=film.seek(locks[i-1]??0);
    const input=observe(m.rounds[0],5);
    const control=film.seek(locks[i]);
    const footprint=control.rounds[0].last.lock.cells.map(c=>c.y*10+c.x).join(',');
    // An original played by a human may already be salvageable with
    // the same first move. Show what the same continuation policy does.
    continuePlay(control);
    const row={turn:i+1,control:result(control),tested:0,survived:0,finished:0,best:null};
    report.turns.push(row);
    const seen=new Set();
    for(const {p,squares,hold,lines,spin,guaranteed} of enumerate(input)){
      if(!guaranteed)continue;
      const cells=squares.join(',');
      if(cells===footprint)continue;
      const key=hold+'-'+cells;
      if(seen.has(key))continue;
      const attempt=m.checkpoint();
      const target={...p,hold,lines,spin};
      const route=play(attempt,settings,target);
      if(!route)continue;
      seen.add(key);
      row.tested++;
      continuePlay(attempt);
      if(ahead(attempt))row.survived++;
      if(!attempt.ended)row.finished++;
      const candidate={turn:row.turn,target,route,...result(attempt)};
      // Prefer a live board to a top-out on the final piece. Otherwise
      // keep the first tie, so later changes win equal-length comparisons.
      const beats=best=>!best||candidate.locks>best.locks||
        (candidate.locks===best.locks&&!attempt.ended&&best.status!=='playing');
      if(beats(row.best))row.best=candidate;
      if(ahead(attempt)&&beats(report.best)){
        report.best=candidate;
        // Keep the verified prefix packed. Replay only the alternative controls.
        const alternative=film.seek(locks[i-1]??0);
        for(const action of attempt.actions)alternative.playRecorded(action);
        const run=alternative.recording();
        if(run.partial)throw Error('Alternative exceeds the replay limit.');
        replay=run.data;
      }
    }
  }
  if(replay){
    const saved=Replay.read(replay);
    const end=saved.seek(saved.length);
    if(end.recording().data!==replay)throw Error('Could not verify the alternative.');
  }
  return {report,replay};
}

if(require.main===module){
  try{
    const {values,positionals}=parseArgs({allowPositionals:true,options:{
      back:{type:'string'},through:{type:'string'},save:{type:'string'},
    }});
    if(positionals.length!==1)throw Error('Usage: node bench/branch.cjs loss.zspin [--back 5] [--through 80] [--save attempt.zspin]');
    const [file]=positionals;
    if(fs.statSync(file).size>MAX_REPLAY_BYTES)throw Error('File exceeds 32 MB');
    const film=Replay.read(fs.readFileSync(file,'utf8'));
    const {report,replay}=branch(film,{
      back:values.back===undefined?undefined:Number(values.back),
      through:values.through===undefined?undefined:Number(values.through),
    });
    if(replay&&values.save!==undefined)fs.writeFileSync(values.save,replay,{flag:'wx'});
    console.log(JSON.stringify(report));
  }catch(error){
    console.error(error.message);
    process.exitCode=1;
  }
}
module.exports={branch};
