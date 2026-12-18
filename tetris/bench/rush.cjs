// Deterministic Live duel. Use the actual input scheduler on a synthetic
// 60 Hz clock. Search takes zero simulated time, even on a busy machine.
require('../test/register.cjs');
const wasm=require('../test/wasm.cjs');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const { checkLength, fullReplay } = require('./recording.cjs');
const {Pilot}=require('../src/modules/wasm/Pilot.ts');
const {solve,FAST}=require('../src/modules/wasm/Planner.ts');

const frameLimit=(locks,pps)=>Math.ceil(locks*60/pps);

function race(o){
  const {seed,profile,opponent,previews,quality,limit,pace=4,rivalPace=2}=o;
  if(o.budget)throw Error('Live duel uses fixed search work. Omit --budget.');
  for(const p of [pace,rivalPace])if(!Number.isInteger(p)||p<1||p>30)throw Error('Invalid duel speed');
  const m=new Match('rush',seed);
  const rates=[pace,rivalPace],profiles=[profile,opponent];
  const stick=[0,1].map(side=>({profile:profiles[side],quality,previews,pps:rates[side],practice:!side&&!!o.practice}));
  let now=0;
  const stats=[0,1].map(()=>({verified:0,expanded:0,holds:0,interruptions:0,forecasted:0}));
  const pilots=[0,1].map(side=>{
    const pilot=new Pilot(job=>{
      const search={...quality==='fast'?FAST:job.search,reuse:false};
      for(const k of ['width','depth','forecast','exact','adaptive','continuations']){
        if(o[k]!==undefined)search[k]=o[k];
      }
      if(o.widths?.[side]!==undefined)search.width=o.widths[side];
      // Optional ablation of future packets. Keep the actual rows due
      // on the pending lock. Both players face identical movement rules.
      const input=o.currentOnly===side?{...job.input,deliveries:undefined}:job.input;
      const analysis=solve(o.planners?.[side]??wasm,input,job.profile,search);
      stats[side].expanded+=analysis.expanded;
      if(input.deliveries?.some(Boolean))stats[side].forecasted++;
      pilot.receive({id:job.id,analysis,done:true},now);
    },()=>now);
    return pilot;
  });
  const fail=pilot=>{if(pilot.failure)throw Error(pilot.failure);};
  const maxFrames=frameLimit(limit,Math.max(...rates));
  for(let frame=0;frame<=maxFrames&&!m.ended;frame++){
    m.time=now=frame*1000/60;
    for(const [side,p] of pilots.entries()){
      const before=p.decisions,wasBusy=p.busy;
      p.tick(now);
      fail(p);
      if(p.decisions>before){
        const {last}=p;
        stats[side].verified++;
        stats[side].holds+=Number(last.target.hold);
        o.trace?.({at:Math.round(m.time),side,profile:profiles[side],turn:last.result.index,
          input:last.input,analysis:last.analysis,commands:last.commands,event:m.rounds[side].last});
      }else if(wasBusy&&!p.busy&&!m.ended)stats[side].interruptions++;
    }
    if(frame===maxFrames||m.ended)break;
    for(const [side,p] of pilots.entries()){
      if(m.canAct(side)&&!p.busy)p.start(m,side,stick[side],'play',now);
      fail(p);
    }
    checkLength(m);
  }
  const replay=fullReplay(m);
  const end=Replay.read(replay);
  if(end.locks.length!==m.lockCount)throw Error('Missing Live duel lock');
  const [left,right]=m.rounds.map((g,i)=>{
    const {attack,canceled,sent,received,risen}=g.stats;
    if(attack!==sent+canceled||received!==risen+canceled+g.incoming+g.transit.total
      ||g.state.totalPiecesPlaced!==stats[i].verified)throw Error('Live duel accounting mismatch');
    return {profile:profiles[i],pps:rates[i],status:g.status,locks:stats[i].verified,commands:g.state.totalKeyPresses,
      lines:g.state.totalLinesCleared,score:g.state.score,...stats[i],...g.stats,waiting:g.incoming,flying:g.transit.total};
  });
  if(left.sent!==right.received||right.sent!==left.received)throw Error('Live duel delivery mismatch');
  const result={mode:'rush',seed,previews,quality,limit,practice:!!o.practice,
    width:o.width,depth:o.depth,exact:o.exact,forecast:o.forecast,adaptive:o.adaptive,
    continuations:o.continuations,reuse:false,budget:0,framesPerSecond:60,
    duration:end.duration,digest:m.fingerprint(),currentOnly:o.currentOnly,
    left,right,winner:m.winner??'draw'};
  return {result,replay};
}
module.exports={race,frameLimit};
