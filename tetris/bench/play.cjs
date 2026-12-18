#!/usr/bin/env node
// Offline benchmark. The shipping WASM and browser rules execute every input.
// Time budgets are disabled by default so a seed has a repeatable trajectory.
require('../test/register.cjs');
const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { checkLength, fullReplay } = require('./recording.cjs');
const { Round, reconcile } = require('../src/modules/logic/Round.ts');
const { MODES } = require('../src/modules/logic/Pressure.ts');
const { PROFILES, observe, Recovery, solve, strength, FAST } = require('../src/modules/wasm/Planner.ts');
const { execute, prove } = require('../src/modules/wasm/Proof.ts');
const wasm = require('../test/wasm.cjs');

const summarize = times => {
  times.sort((a,b) => a-b);
  const at = q => +(times[Math.min(times.length - 1, Math.floor(q*times.length))] || 0).toFixed(3);
  return {p50:at(.50),p95:at(.95),p99:at(.99),max:at(1)};
};

class Player {
  constructor(profile, options, away = false) {
    this.profile = profile;
    this.options = options.widths ? {...options,width:options.widths[Number(away)]} : options;
    this.planner = options.planners?.[Number(away)] ?? wasm;
    this.round = new Round(options.mode, options.seed, away ? (options.seed ^ 0x530b2173) : undefined,
      options.liveEnd ? Infinity : options.limit,options.layout);
    this.recovery = new Recovery();
    this.practice = !away && !!options.practice;
    this.hash = createHash('sha256');
    this.searchTimes = [];
    this.pathTimes = [];
    this.totals = {
      decisions:0,holds:0,recovering:0,switches:0,alternatives:0,forced:0,verified:0,forecasted:0,
      interrupted:0,extended:0,widened:0,scenarios:0,expanded:0,reused:0,rejected:0,commands:0,peak:0,
    };
  }

  play() {
    const r = this.round;
    const turn = r.state.totalPiecesPlaced + 1;
    const {previews,quality,width,depth,forecast,exact,budget,trace} = this.options;
    const active = this.recovery.select(r,this.profile,this.practice);
    const config = { ...(quality === 'fast' ? FAST : strength(active,quality,r.mode,this.profile,previews)) };
    if (width) config.width = width;
    if (depth) config.depth = depth;
    if (forecast !== undefined) config.forecast = forecast;
    if (exact !== undefined) config.exact = exact;
    if (this.options.reuse===false || r.mode==='battle') config.reuse=false;
    if (this.options.continuations!==undefined) config.continuations=this.options.continuations;
    if (this.options.adaptive!==undefined) config.adaptive=this.options.adaptive;
    const input = observe(r,previews);
    const hide=r.mode==='battle'&&this.options.hideMeter;
    const analysis = solve(this.planner,hide?{...input,incoming:0}:input,active,config,budget);
    const start = performance.now();
    // The verifier must not reject a legal landing based on rows
    // withheld from the solver. Replay still uses the real packet.
    const proof = prove(r,input,hide?{...analysis,depth:0}:analysis);
    this.pathTimes.push(performance.now()-start);
    this.searchTimes.push(analysis.ms);
    const t = this.totals;
    if (this.active && this.active!==active) t.switches++;
    this.active=active;
    t.decisions++;
    t.extended += Number(!!analysis.continuation);
    t.widened += Number(analysis.width>config.width);
    t.scenarios += analysis.continuation?.scenarios??0;
    t.expanded += analysis.expanded;
    t.reused += analysis.reused;
    t.rejected += Object.values(analysis.rejected).reduce((a,b)=>a+b,0);
    t.forced += Number(analysis.depth === 0);
    t.interrupted += Number(analysis.interrupted);
    t.forecasted += Number(analysis.forecast);
    t.recovering += Number(this.profile!==active && !['triple','rescue','clear'].includes(r.mode));
    const fail = reason => {
      this.fault = {reason,turn,input,analysis,commands:proof?.commands,last:r.last};
      return false;
    };
    if (!proof) return fail('no verified route');
    t.holds += Number(proof.target.hold);
    t.alternatives += Number(proof.target !== analysis.candidates[0]);
    t.commands += proof.commands.length;
    for (const i of proof.commands.keys()) {
      const result = execute(r,proof,i);
      if (result !== (i === proof.commands.length-1 ? 'locked' : 'moved')) return fail(result);
    }
    t.verified++;
    t.peak = Math.max(t.peak,20-r.headroom);
    this.hash.update(proof.commands.join(',')+';'+r.last.lock.clearedRows.join(',')+';'+r.last.rise+'|');
    if (trace) trace({turn,profile:this.profile,active,input,analysis,commands:proof.commands,event:r.last});
    return true;
  }

  result() {
    const r = this.round;
    return {
      profile:this.profile,status:this.fault?'fault':r.status==='playing'&&r.state.totalPiecesPlaced===this.options.limit?'cap':r.status,
      locks:r.state.totalPiecesPlaced,lines:r.state.totalLinesCleared,score:r.state.score,
      ...this.totals, ...r.stats,technique:r.technique,practice:this.practice,
      searchMs:summarize(this.searchTimes),routeMs:summarize(this.pathTimes),
      digest:this.hash.digest('hex').slice(0,24),fault:this.fault,
    };
  }
}

function run(options) {
  if(options.mode==='rush')return require('./rush.cjs').race(options).result;
  // No game should borrow an opening from an earlier seed. The CLI's
  // two local duel seats also share a WASM instance, so both skip reuse.
  if(options.reuse!==false&&options.mode!=='battle')(options.planners?.[0]??wasm).reset_planner_cache();
  const left = new Player(options.profile,options);
  const right = options.mode === 'battle' ? new Player(options.opponent,options,true) : null;
  for (let i=0; i<options.limit; i++) {
    if (!left.play()) break;
    if (right) {
      if (!right.play()) break;
      reconcile(left.round,right.round);
    }
    if (left.round.status !== 'playing' || (right && right.round.status !== 'playing')) break;
  }
  const a=left.result();
  const meta = { seed:left.round.seed,mode:options.mode,limit:options.limit,previews:options.previews,
    quality:options.quality,width:options.width,depth:options.depth,exact:options.exact,
    forecast:options.forecast,budget:options.budget,continuations:options.continuations,
    adaptive:options.adaptive,reuse:options.mode==='battle'?false:options.reuse };
  if (!right) return {...meta,...a};
  const b=right.result();
  if(a.sent!==b.received || b.sent!==a.received) throw new Error('Attack conservation failed');
  const alive=left.round.status==='playing', other=right.round.status==='playing';
  return {...meta,left:a,right:b,winner:a.fault || b.fault?'fault':alive===other?'draw':alive?'left':'right'};
}

// Give verified inputs a playback clock. The speed is a presentation
// choice. Search time is still reported separately. A live Duel applies
// the final packet even if the recording stops at the requested length.
function record(options, pps=options.pace??4) {
  if(options.mode==='rush')return require('./rush.cjs').race({...options,pace:pps});
  if(!Number.isInteger(pps)||pps<1||pps>30)throw Error('Invalid replay speed');
  const match=new Match(options.mode,options.seed,Infinity,options.layout);
  const pending=[];
  const result=run({...options,liveEnd:true,trace:event=>{
    options.trace?.(event);
    const {commands,turn}=event;
    const side=pending.length===0?0:1;
    commands.forEach((command,i)=>pending.push({side,command,at:((turn-1)+(i+1)/commands.length)*1000/pps}));
    if(!side&&match.rounds[1])return;
    pending.sort((a,b)=>a.at-b.at);
    for(const {side,command,at} of pending){
      match.time=at;
      if(match.act(side,command,'engine')==='stale')throw Error('Recording diverged at piece '+turn);
    }
    pending.length=0;
    checkLength(match);
  }});
  if(result.fault||result.winner==='fault'||pending.length)throw Error('Could not record an unverified game');
  const replay=fullReplay(match);
  const film=Replay.read(replay);
  const end=film.seek(film.length);
  for(const [side,round] of end.rounds.entries()){
    const r=side===1?result.right:result.left??result;
    if(round.state.score!==r.score||round.state.totalPiecesPlaced!==r.locks||
      r.status!==(round.status==='playing'&&r.locks===options.limit?'cap':round.status)||
      Object.entries(round.stats).some(([k,value])=>r[k]!==value))throw Error('Recording totals diverged');
  }
  return {result:{...result,playbackPps:pps,liveEnd:true},replay};
}

function main(){
  const {values:v}=parseArgs({ options:{
    ...Object.fromEntries(['profile','mode','opponent','quality','width','depth','previews','budget',
      'seed','games','limit','replay','board','pace','rival-pace','current-only'].map(k=>[k,{type:'string'}])),
    continuations:{type:'boolean'},'no-continuations':{type:'boolean'},
    practice:{type:'boolean'},adaptive:{type:'boolean'},'no-adaptive':{type:'boolean'},
    forecast:{type:'boolean'},'no-forecast':{type:'boolean'},
    exact:{type:'boolean'},'no-exact':{type:'boolean'},trace:{type:'boolean'},'no-reuse':{type:'boolean'},
  }});
  const number = (key,def,min,max) => {
    if(v[key]===undefined) return def;
    const n=Number(v[key]);
    if(!Number.isInteger(n)||n<min||n>max) throw new Error('Invalid --'+key);
    return n;
  };
  let board;
  if(v.board!==undefined){
    if(v.mode!==undefined&&v.mode!=='lab')throw Error('--board requires Board lab');
    board=Replay.read(require('node:fs').readFileSync(v.board,'utf8'));
    if(!board.layout)throw Error('Choose a Board lab recording');
  }else if(v.mode==='lab')throw Error('Provide a practice setup with --board');
  const seed=number('seed',board?.seed??1,0,4294967295);
  const games=number('games',1,1,1000000);
  const variant = k => v[k] ? true : v['no-'+k] ? false : undefined;
  const options = {
    mode:board?'lab':v.mode ?? 'burst',layout:board?.layout,profile:v.profile ?? 'Survival',opponent:v.opponent ?? 'Tempo',
    quality:v.quality ?? 'strong', limit:number('limit',350,1,10000000),
    previews:number('previews',5,0,5),width:number('width',undefined,1,128),
    depth:number('depth',undefined,1,6),budget:number('budget',0,0,500),
    practice:!!v.practice,continuations:variant('continuations'),adaptive:variant('adaptive'),
    exact:variant('exact'),forecast:variant('forecast'),reuse:!v['no-reuse'],
    trace:v.trace?record=>console.error(JSON.stringify(record)):null,
  };
  const sprint=options.mode==='sprint'&&options.profile==='Sprint';
  if(!Object.hasOwn(MODES,options.mode) || (!sprint&&!Object.hasOwn(PROFILES,options.profile))
    || !Object.hasOwn(PROFILES,options.opponent) || !['fast','quick','strong','max'].includes(options.quality)){
    throw new Error('Unknown mode, strategy or quality');
  }
  if(options.mode==='rush'){
    options.pace=number('pace',4,1,30);
    options.rivalPace=number('rival-pace',2,1,30);
    options.currentOnly=number('current-only',undefined,0,1);
  }else if(v['rival-pace']!==undefined||v['current-only']!==undefined)throw Error('Live duel options require --mode rush');
  if(v.replay!==undefined){
    if(!v.replay||games!==1)throw Error('Provide one replay path for a single game');
    const {result,replay}=record({...options,seed},number('pace',4,1,30));
    require('node:fs').writeFileSync(v.replay,replay,{flag:'wx'});
    console.log(JSON.stringify(result));
    return;
  }
  if(options.mode!=='rush'&&v.pace!==undefined)throw Error('--pace requires --replay');
  for (let i=0; i<games; i++) {
    const result=run({...options,seed:(seed+i)>>>0});
    console.log(JSON.stringify(result));
    if(result.fault || result.winner==='fault') process.exitCode=1;
  }
}

if(require.main===module) main();
module.exports={run,Player,record};
