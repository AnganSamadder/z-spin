'use strict';
// Compare the replay tool's two-step maximum to an independent explicit
// queue, kick and occupancy traversal. Never feed the solver a replay seed.
const assert=require('node:assert/strict');
const { Round, observe, wasm }=require('./imports.cjs');
const { probe, witness }=require('../../src/modules/wasm/PressureReview.ts');
const { guardedProbe, verifyPressure }=require('../../src/modules/wasm/Escape.ts');
const guarded=process.argv[3]==='guard';
const { enumerate, spawn, fits }=require('./reference.cjs');
const totals={positions:0,locks:0,paths:0,pairs:0,firstMax:-1,secondMax:-1,blocked:0,exposed:0};
let state=0x35c46a19;
function pick(n) {
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return Math.floor((state/2**32)*n);
}
function capacity(p) {
  if(p.hidden)return -1;
  for(let rise=7;rise>=0;rise--){
    const after=p.after.slice(rise);
    if(after.slice(0,20).every(n=>n===0)&&[...p.upcoming].every(type=>fits(after,spawn(type))))return rise;
  }
  return -1;
}
function verify(input) {
  const found=(guarded?guardedProbe:probe)(wasm,input);
  const validate=guarded?verifyPressure:witness;
  const visible=(obs,landing)=>!(landing.hold&&obs.held<0&&obs.queue.length===1);
  const obs={...input,warning:null,incoming:0};
  let one=-1,two=-1;
  for(const first of enumerate(obs)){
    if(!visible(obs,first))continue;
    totals.locks++;
    one=Math.max(one,capacity(first));
    if(!first.guaranteed||two===7)continue;
    const queue=obs.queue.slice(first.hold&&obs.held<0?2:1);
    if(!queue.length)continue;
    const held=first.hold?obs.queue[0]:obs.held;
    const follow={...obs, ...spawn(first.upcoming),rows:first.after,queue,held,canHold:true,rotated:false};
    for(const second of enumerate(follow)){
      if(!visible(follow,second))continue;
      totals.locks++;
      two=Math.max(two,capacity(second));
    }
  }
  assert.deepEqual([found.one,found.two],[one,input.queue.length===1?null:two],JSON.stringify(input));
  totals.positions++;
  if(one>=0){validate(input,[found.single],one);totals.paths++;}
  if(two>=0){validate(input,found.pair,two);totals.paths+=2;totals.pairs++;}
  totals.firstMax=Math.max(one,totals.firstMax);
  totals.secondMax=Math.max(two,totals.secondMax);
  const best=found.two??found.one;
  totals.blocked+=Number(best<0);
  totals.exposed+=Number(best<6);
}
const count=Number(process.argv[2]??250);
for(let index=0;index<count;index++){
  const g=new Round('zen',85001+index);
  g.state.addCheeseLines(9+pick(11));
  for(let i=0;i<8&&g.status==='playing';i++){
    g.apply(['rotate','rotate_180','hold','move_to_right','move_left','move_to_left','rotate_ccw','gravity','soft_drop'][pick(9)]);
    if(g.status==='playing'&&pick(9)===0)g.apply('hard_drop');
  }
  if(g.status==='playing')verify(observe(g,guarded?index%3:3+pick(3)));
}
console.log(JSON.stringify(totals));
