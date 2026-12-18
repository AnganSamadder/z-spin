const test = require('node:test');
const assert = require('node:assert/strict');
const { Match } = require('../src/modules/logic/Match.ts');
const { Pilot } = require('../src/modules/wasm/Pilot.ts');
const { solve, FAST } = require('../src/modules/wasm/Planner.ts');
const wasm = require('./wasm.cjs');

const settings={profile:'Survival',quality:'strong',previews:5,pps:5};
function lab(clock=()=>0){
  const sent = [];
  const pilot = new Pilot(job=>sent.push(job),clock);
  function answer(i,at=6,partial=false){
    const job=sent[i];
    pilot.receive({id:job.id,done:!partial,analysis:solve(wasm,job.input,job.profile,partial?FAST:job.search)},at);
  }
  return {sent,pilot,answer};
}

test('one worker owns one request plus its newest replacement across resets',()=>{
  const {sent,pilot,answer}=lab();
  const old=new Match('zen',30), mid=new Match('zen',31), current=new Match('zen',32);
  pilot.start(old,0,settings,'play',0);
  pilot.start(mid,0,settings,'play',1);
  pilot.start(current,0,settings,'play',2);
  assert.equal(sent.length,1);
  answer(0,4,true);
  assert.equal(pilot.ready,null);
  answer(0);
  assert.equal(sent.length,2);
  assert.equal(sent[1].input.queue[0], require('../src/constants.ts').TETROMINO_KEYS.indexOf(current.rounds[0].state.currentTetromino.typeKey));
  answer(1,12);
  assert.ok(pilot.ready);
  pilot.tick(302);
  assert.equal(current.actions.at(-1)[3],'hard_drop');
  assert.equal(old.actions.length+mid.actions.length,0);
  assert.equal(pilot.busy,false);
});

test('late refinement can never restart a committed fallback or lock another piece',()=>{
  const {pilot,answer}=lab();
  const m = new Match('triple',1);
  pilot.start(m,0,settings,'play',0);
  answer(0,2,true);
  const fast = pilot.ready;
  pilot.tick(140);
  const n=m.actions.length;
  assert.ok(n>0);
  answer(0,142);
  assert.equal(pilot.ready,fast);
  pilot.tick(201);
  pilot.tick(500);
  assert.equal(m.rounds[0].state.totalPiecesPlaced,1);
  assert.equal(m.actions.filter(a=>a[3]==='hard_drop').length,1);
  assert.equal(m.ended,true);
});

test('suspending between a hold and drop revokes all remaining steps',()=>{
  const {pilot,sent,answer}=lab();
  const m = new Match('rescue',0);
  pilot.start(m,0,settings,'play',0);
  const job=sent[0], analysis=solve(wasm,job.input,job.profile,job.search);
  // Fix the legal S escape so this still exercises the pause after hold
  // if a future search prefers the other escape using the vertical I.
  analysis.candidates=[{type:'S',x:6,y:29,rotation:1,hold:true,spin:false,lines:1}];
  pilot.receive({id:job.id,done:true,analysis},3);
  assert.equal(pilot.ready.commands[0],'hold');
  pilot.tick(4);
  assert.equal(m.actions.length,1);
  pilot.cancel();
  pilot.tick(1000);
  answer(0,1001);
  assert.equal(m.actions.length,1);
  assert.equal(m.rounds[0].state.totalPiecesPlaced,0);
});

test('a manual command pending a worker answer invalidates the plan',()=>{
  const {pilot,answer}=lab();
  const m = new Match('zen',42);
  pilot.start(m,0,settings,'play',0);
  m.act(0,'move_left','player');
  answer(0);
  pilot.tick(402);
  assert.equal(m.actions.length,1);
  assert.equal(pilot.busy,false);
});

test('hints are non-mutating and stepping consumes one confirmed lock',()=>{
  const {pilot,answer,sent}=lab();
  const m = new Match('zen',11);
  pilot.start(m,0,settings,'hint',0);
  answer(0);
  pilot.tick(200);
  assert.ok(pilot.ready);
  assert.equal(m.actions.length,0);
  pilot.start(m,0,settings,'step',300);
  assert.equal(sent.length,1);
  pilot.tick(600);
  assert.equal(m.rounds[0].state.totalPiecesPlaced,1);
  assert.equal(pilot.last.target.type,m.rounds[0].last.lock.typeKey);
  assert.equal(pilot.busy,false);
});

test('a failed worker releases the game without hard-dropping blind',()=>{
  const {pilot,sent}=lab();
  const m = new Match('zen',4);
  pilot.start(m,0,settings,'play',0);
  pilot.receive({id:sent[0].id,done:true,error:'engine unavailable'},5);
  pilot.tick(200);
  assert.match(pilot.failure,/unavailable/);
  assert.equal(m.actions.length,0);
  assert.equal(pilot.busy,false);
});

test('auto play carries fractional frames at every supported pace',()=>{
  for(const [hz,pps] of [[60,30],[60,24],[60,17],[60,12],[60,4],[75,23],[144,29],[30,19]]){
    const {pilot,sent,answer}=lab();
    const m=new Match('zen',1309);
    const rate={...settings,quality:'quick',pps};
    const locks=[];
    let last=0;
    for(let frame=0;frame<=hz*4;frame++){
      const now=Math.round(frame*10000/hz)/10;
      pilot.tick(now);
      if(m.rounds[0].state.totalPiecesPlaced!==last){
        assert.equal(m.rounds[0].state.totalPiecesPlaced,++last);
        locks.push(now);
      }
      if(!pilot.busy){
        pilot.start(m,0,rate,'play',now);
        answer(sent.length-1,now+3);
      }
    }
    assert.ok(locks.length>=pps*4-1 && locks.length<=pps*4, hz+'Hz, '+pps+' PPS ran '+locks.length+' locks in four seconds');
    for(const [i,at] of locks.entries()){
      const target=(i+1)*1000/pps;
      assert.ok(at>=target-.2 && at<=target+1000/hz+.2,'lock '+i+' at '+at+' expected '+target);
    }
  }
});

test('a stall settles one live piece, with no late burst, and pause and pace changes restart timing',()=>{
  const {pilot,answer}=lab();
  const m=new Match('zen',903);
  const count=()=>m.rounds[0].state.totalPiecesPlaced;
  pilot.start(m,0,settings,'play',0);
  answer(0);
  pilot.tick(3500);
  assert.equal(count(),1);
  pilot.start(m,0,settings,'play',3500);
  answer(1,3501);
  pilot.tick(3699);
  assert.equal(count(),1);
  pilot.tick(3708);
  assert.equal(count(),2);
  pilot.cancel();
  pilot.start(m,0,settings,'play',3720);
  answer(2,3725);
  pilot.tick(3919);
  assert.equal(count(),2);
  pilot.tick(3930);
  assert.equal(count(),3);
  pilot.start(m,0,{...settings,pps:10},'play',3930);
  answer(3,3932);
  pilot.tick(4029);
  assert.equal(count(),3);
  pilot.tick(4035);
  assert.equal(count(),4);
});

test('timings distinguish an initial proof, a refinement and a deadline fallback',()=>{
  const {pilot,answer}=lab();
  const game=new Match('zen',444);
  pilot.start(game,0,settings,'play',0);
  answer(0,3,true);
  answer(0,33);
  pilot.tick(203);
  const a=pilot.timing;
  assert.equal(a.fallback,false);
  assert.equal(a.late,false);
  assert.equal(a.interrupted,false);
  assert.equal(a.depth,pilot.last.analysis.depth);
  assert.equal(a.searchMs,pilot.last.analysis.ms);
  assert.equal(a.alternate,false);
  assert.equal(a.extension,0);
  assert.ok(a.firstMs>=3 && a.chosenMs>=33 && a.verificationMs>=0);
  assert.equal(a.lockMs,203);
  assert.equal(a.targetMs,200);
  pilot.start(game,0,settings,'play',203);
  answer(1,210,true);
  pilot.tick(325);
  answer(1,330);
  pilot.tick(401);
  assert.equal(pilot.timing.fallback,true);
  assert.equal(pilot.timing.late,true);
  assert.equal(pilot.timing.depth,FAST.depth);
  assert.equal(pilot.timing.targetMs,197);
  assert.equal(pilot.timing.lockMs,198);
  assert.equal(pilot.fallbacks,1);
  assert.equal(pilot.late,1);
  assert.equal(pilot.decisions,2);
  pilot.reset();
  assert.equal(pilot.timing,null);
  assert.equal(pilot.decisions+pilot.late+pilot.fallbacks,0);
});

test('worker failure captures only the public position and is cleared on reset',()=>{
  const {pilot,sent}=lab();
  const game=new Match('blind',39000);
  pilot.start(game,0,{...settings,previews:1},'play',0);
  pilot.receive({id:sent[0].id,done:true,error:'missing wasm'},4);
  assert.equal(pilot.fault.message,'missing wasm');
  assert.equal(pilot.fault.input.queue.length,2);
  assert.equal(pilot.fault.input.warning,null);
  assert.doesNotMatch(JSON.stringify(pilot.fault),/39000|nextTetrominoQueue|rng|gapSeed/);
  assert.equal(pilot.fault.command,0);
  pilot.reset();
  assert.equal(pilot.fault,null);
});

test('a refinement that misses its deadline during verification cannot replace the first proof',()=>{
  const times=[0,1,10,19];
  const {pilot,answer}=lab(()=>times.shift());
  const game=new Match('zen',890);
  pilot.start(game,0,settings,'play',0);
  answer(0,4,true);
  const first=pilot.ready;
  answer(0,100);
  assert.equal(pilot.ready,first);
  pilot.tick(200);
  assert.equal(pilot.last,first);
  assert.equal(pilot.timing.verificationMs,10);
  assert.equal(pilot.timing.firstMs,5);
  assert.equal(pilot.timing.chosenMs,5);
  assert.equal(pilot.timing.fallback,true);
  assert.equal(pilot.timing.late,true);
});

test('the error from a canceled worker job cannot pause a manual turn',()=>{
  const {pilot}=lab();
  const game=new Match('zen',8);
  pilot.start(game,0,settings,'play',0);
  pilot.cancel();
  pilot.fail('old worker failed');
  assert.equal(pilot.fault,null);
  assert.equal(pilot.failure,'');
  assert.equal(game.act(0,'hard_drop','player'),'locked');
});

test('a selected hint survives the hold, a manual tap and Step without silently re-solving',()=>{
  const {pilot,sent,answer}=lab();
  const m=new Match('rescue',1);
  pilot.start(m,0,settings,'hint',0);
  answer(0);
  assert.equal(pilot.hintCount,2);
  const initial=pilot.ready.target;
  assert.equal(pilot.cycleHint(),true);
  assert.notDeepEqual(pilot.ready.target,initial);
  if(!pilot.ready.target.hold)pilot.cycleHint();
  const before=m.fingerprint();
  assert.equal(pilot.ready.target.type,'S');
  assert.equal(m.fingerprint(),before);
  assert.equal(pilot.ready.commands[0],'hold');
  for(const cmd of ['hold','move_right']){
    const result=m.act(0,cmd,'player');
    assert.equal(result,'moved');
    pilot.follow(cmd,result);
    assert.equal(pilot.purpose,'hint');
    assert.equal(pilot.ready.target.hold,false);
    assert.equal(pilot.ready.target.type,'S');
    assert.equal(pilot.ready.revision,m.rounds[0].revision);
  }
  assert.equal(pilot.hintCount,1);
  assert.equal(pilot.ready.commands.includes('hold'),false);
  const cmds=[...pilot.ready.commands];
  pilot.start(m,0,settings,'step',10000);
  assert.equal(sent.length,1);
  pilot.tick(10181);
  assert.deepEqual(m.actions.slice(2).map(a=>a[3]),cmds);
  assert.equal(m.rounds[0].status,'cleared');
  assert.equal(m.rounds[0].last.lock.typeKey,'S');
  assert.equal(m.rounds[0].state.totalPiecesPlaced,1);
});

test('a blocked tap leaves the guide alone, a different hold or lock retires the old hint',()=>{
  const {pilot,answer}=lab();
  const m=new Match('triple',1);
  pilot.start(m,0,settings,'hint',0);
  answer(0);
  const cmd='move_to_right';
  pilot.follow(cmd,m.act(0,cmd,'player'));
  const wall=pilot.ready;
  assert.ok(wall);
  pilot.follow(cmd,m.act(0,cmd,'player'));
  assert.equal(pilot.ready,wall);
  pilot.follow('hold',m.act(0,'hold','player'));
  assert.equal(pilot.ready,null);
  const other=new Match('zen',1);
  pilot.start(other,0,settings,'hint',500);
  answer(1,508);
  pilot.follow('hard_drop',other.act(0,'hard_drop','player'));
  assert.equal(pilot.ready,null);
  assert.equal(other.rounds[0].state.totalPiecesPlaced,1);
});

test('a late worker cannot replace a hint after the player starts following it',()=>{
  const {pilot,answer}=lab();
  const m=new Match('zen',1);
  pilot.start(m,0,settings,'hint',0);
  answer(0,2,true);
  const cmd=pilot.ready.commands[0];
  assert.notEqual(cmd,'hard_drop');
  pilot.follow(cmd,m.act(0,cmd,'player'));
  const partial=pilot.ready;
  assert.ok(partial);
  answer(0,3);
  assert.equal(pilot.ready,partial);
  pilot.tick(9000);
  assert.equal(m.actions.length,1);
});

test('style hints report why they switched, and a practice change gets a fresh plan',()=>{
  const {pilot,sent,answer}=lab();
  const m=new Match('zen',32);
  m.rounds[0].state.addCheeseLines(3);
  pilot.start(m,0,{...settings,profile:'Right'},'hint',0);
  assert.equal(sent[0].profile,'Survival');
  assert.match(pilot.recoveryReason,/3 garbage rows/);
  answer(0);
  assert.match(pilot.recoveryReason,/3 garbage rows/);
  pilot.start(m,0,{...settings,profile:'Right',practice:true},'hint',30);
  assert.equal(sent[1].profile,'Right');
  assert.equal(pilot.recoveryReason,null);
  pilot.cancel();
  assert.equal(pilot.recoveryReason,null);
});

test('the actual worker request uses extended search only for the intended modes and strengths',()=>{
  for(const [mode,quality,profile,continuations,adaptive]of [
    ['burst','strong','Survival',true,true],['blind','max','Survival',true,true],
    ['flood','strong','Survival',true,true],['pulse','strong','Survival',true,false],
    ['flood','max','Survival',true,true],['flood','quick','Survival',false,false],
    ['burst','quick','Survival',false,false],['battle','strong','Survival',false,false],
    ['zen','strong','Survival',false,false],['blind','strong','Tempo',false,false],
    ['battle','strong','Tempo',true,false],['rush','max','Tempo',true,false],
    ['battle','quick','Tempo',false,false],['lab','strong','Survival',true,true],
    ['dig','strong','Survival',true,false],['deep','max','Survival',true,false],
    ['dig','quick','Survival',false,false],['deep','strong','Finesse',false,false],
  ]){
    const {pilot,sent}=lab();
    const layout=mode==='lab'?{rows:Array(20).fill(0),garbage:0,queue:'T',hold:null,task:'free'}:undefined;
    pilot.start(new Match(mode,1,Infinity,layout),0,{...settings,quality,profile},'hint',0);
    const job=sent[0];
    assert.equal(!!job.search.continuations,continuations,mode+' '+profile);
    assert.equal(!!job.search.adaptive,adaptive,mode+' '+profile);
    if(mode==='blind')assert.equal(job.input.warning,null);
  }
});

test('a short turn can use a stronger verified move after the first frame without missing the lock',()=>{
  const {pilot,answer,sent}=lab();
  const game=new Match('zen',42);
  pilot.start(game,0,{...settings,pps:30},'play',0);
  answer(0,3,true);
  pilot.tick(16.7);
  assert.equal(game.actions.length,0);
  answer(0,25);
  pilot.tick(33.4);
  assert.equal(game.rounds[0].state.totalPiecesPlaced,1);
  assert.equal(pilot.timing.fallback,false);
  assert.equal(pilot.timing.chosenMs,25);
  assert.ok(pilot.last.analysis.depth>FAST.depth);
  assert.equal(sent.length,1);
});

test('the live clock must confirm a due input between the frame timestamp and the callback',()=>{
  let wall=0;
  const {pilot,answer}=lab(()=>wall);
  const game=new Match('zen',912);
  pilot.start(game,0,{...settings,pps:30},'play',0);
  answer(0,3,true);
  answer(0,29);
  pilot.tick(30);
  wall=33.25;
  pilot.tick(33);
  assert.equal(game.rounds[0].state.totalPiecesPlaced,0);
  wall=34;
  pilot.tick(33);
  assert.equal(game.rounds[0].state.totalPiecesPlaced,1);
  assert.equal(pilot.timing.chosenMs,29);
  assert.equal(pilot.timing.fallback,false);
  assert.ok(pilot.timing.lockMs>=1000/30);
});

test('clocks close to a multiple of the placement rate do not change the requested pace',()=>{
  for(const hz of [59.85,60.4,120.8]){
    let wall=0;
    const {pilot,sent,answer}=lab(()=>wall);
    const game=new Match('zen',1202);
    let seen=0;
    for(let f=0;f<=hz*8;f++){
      const t=Math.round(f*10000/hz)/10;
      wall=t+.8;
      pilot.tick(t);
      const locks=game.rounds[0].state.totalPiecesPlaced;
      if(locks!==seen){
        assert.equal(locks,++seen);
        const target=locks*1000/30;
        assert.ok(wall>=target && t<target+1000/hz+.2,'drift at '+locks+' on '+hz+' Hz');
      }
      if(!pilot.busy){
        pilot.start(game,0,{...settings,quality:'quick',pps:30},'play',t);
        answer(sent.length-1,t+2);
      }
    }
    assert.ok(seen>=239&&seen<=240);
  }
});

test('only the first request actually sent after a reset clears the worker cache',()=>{
  const {sent,pilot,answer}=lab();
  const first=new Match('zen',13);
  const second=new Match('zen',13);
  pilot.start(first,0,settings,'hint',0);
  assert.equal(sent[0].fresh,true);
  pilot.reset();
  pilot.start(first,0,settings,'hint',1);
  pilot.start(second,0,settings,'step',2);
  answer(0,20);
  assert.equal(sent[1].fresh,true);
  answer(1,30);
  pilot.tick(200);
  pilot.start(second,0,settings,'step',201);
  assert.ok(!sent[2].fresh);
});

test('only a current verified guide can be selected from analysis',()=>{
  const {pilot,answer}=lab();
  const game=new Match('rescue',1);
  pilot.start(game,0,settings,'hint',0);
  answer(0);
  const guides=pilot.hints;
  assert.equal(guides.length,2);
  const before=game.fingerprint();
  assert.equal(pilot.selectHint({...guides[1]}),false);
  assert.equal(pilot.selectHint(guides[1]),true);
  assert.equal(pilot.ready,guides[1]);
  assert.equal(game.fingerprint(),before);
  pilot.start(game,0,settings,'hint',110);
  answer(1,112);
  assert.equal(pilot.selectHint(guides[1]),false);
  const current=pilot.hints[0];
  game.act(0,'move_right','player');
  assert.equal(pilot.selectHint(current),false);
  pilot.cancel();
  assert.deepEqual(pilot.hints,[]);
  assert.equal(pilot.selectHint(current),false);
});

test('a refined two-piece Dig finish beats a deeper provisional estimate',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const film=require('../src/modules/logic/Match.ts').Replay.read(readFileSync(join(__dirname,'fixtures/dig-two.zspin'),'utf8'));
  const match=film.seek(film.length);
  const {pilot,answer}=lab();
  pilot.start(match,0,settings,'step',0);
  answer(0,3,true);
  assert.equal(pilot.ready.analysis.depth,3);
  assert.equal(pilot.ready.target.hold,true);
  answer(0,8);
  assert.equal(pilot.ready.analysis.depth,2);
  assert.equal(pilot.ready.target.hold,false);
  pilot.tick(300);
  pilot.start(match,0,settings,'step',301);
  answer(1,307);
  pilot.tick(600);
  assert.equal(match.rounds[0].status,'cleared');
  assert.equal(match.lockCount,20);
});

test('a J tuck under a roof can end Dig earlier than the provisional three-piece plan',()=>{
  const match=new Match('dig',3),g=match.rounds[0],s=g.state;
  s.garbage.fill(0);
  for(const row of s.board)row.fill(null);
  s.board[39].fill(0x808080);
  s.board[39][0]=null;
  s.garbage[39]=1022;
  s.board[36][0]=0x808080;
  const {pilot,answer}=lab();
  pilot.start(match,0,settings,'step',0);
  answer(0,4,true);
  assert.equal(pilot.ready.analysis.depth,3);
  answer(0,9);
  assert.equal(pilot.ready.result.status,'cleared');
  assert.equal(pilot.ready.analysis.depth,1);
  pilot.tick(300);
  assert.equal(g.status,'cleared');
  assert.equal(g.state.totalPiecesPlaced,1);
});

test('a verified late proof need not wait another frame once the lock is due',()=>{
  let wall=0;
  const {pilot,answer}=lab(()=>wall);
  const game=new Match('zen',305);
  const speed={...settings,pps:30};
  pilot.start(game,0,speed,'play',0);
  // The response was delivered between the frame timestamp and its callback.
  wall=37;
  answer(0,wall,true);
  assert.equal(game.actions.length,0);
  wall=38;
  pilot.tick(33.4);
  assert.equal(pilot.decisions,1);
  assert.equal(pilot.timing.fallback,true);
  assert.equal(pilot.timing.late,true);
  assert.ok(pilot.timing.lockMs>=pilot.timing.chosenMs);
  assert.equal(game.actions.at(-1)[3],'hard_drop');
  answer(0,39);
  pilot.tick(50);
  assert.equal(pilot.decisions,1);
});

test('a complete answer queued behind an already late first proof can win before the first input',()=>{
  let wall=0;
  const {pilot,answer}=lab(()=>wall);
  const game=new Match('zen',42);
  pilot.start(game,0,{...settings,pps:30},'play',0);
  wall=36;
  answer(0,wall,true);
  assert.equal(pilot.ready.analysis.depth,FAST.depth);
  wall=37;
  answer(0,wall);
  assert.equal(game.actions.length,0);
  wall=38;
  pilot.tick(33.4);
  assert.equal(pilot.decisions,1);
  assert.ok(pilot.last.analysis.depth>FAST.depth);
  assert.equal(pilot.timing.firstMs,36);
  assert.equal(pilot.timing.chosenMs,37);
  assert.equal(pilot.timing.late,true);
  assert.equal(pilot.timing.fallback,false);
  assert.equal(pilot.late,1);
  assert.equal(pilot.fallbacks,0);
});

test('late refinement respects manual takeover and keeps the fallback on interruption',()=>{
  for(const manual of [false,true]){
    const {pilot,answer,sent}=lab();
    const game=new Match('zen',42);
    pilot.start(game,0,{...settings,pps:30},'play',0);
    answer(0,35,true);
    const fast=pilot.ready;
    const {id,input,profile,search}=sent[0];
    const analysis=solve(wasm,input,profile,search);
    if(manual)assert.equal(game.act(0,'move_left','player'),'moved');
    pilot.receive({id,done:true,analysis:{...analysis,interrupted:!manual}},36);
    pilot.tick(50);
    if(manual){
      assert.equal(pilot.decisions,0);
      assert.equal(game.actions.length,1);
      assert.equal(game.actions[0][2],'player');
    }else{
      assert.equal(pilot.last,fast);
      assert.equal(pilot.timing.fallback,true);
      assert.equal(pilot.timing.late,true);
    }
  }
});

test('a queued reply cannot displace a timely first proof or bypass proof on a late turn',()=>{
  for(const timely of [true,false]){
    const {pilot,answer,sent}=lab();
    const game=new Match('zen',42);
    pilot.start(game,0,{...settings,pps:30},'play',0);
    answer(0,timely?29:31,true);
    const first=pilot.ready;
    assert.ok(first);
    const {id,input,profile,search}=sent[0];
    const analysis=solve(wasm,input,profile,search);
    if(!timely)analysis.candidates=[];
    pilot.receive({id,done:true,analysis},32);
    assert.equal(pilot.ready,first);
    assert.equal(game.actions.length,0);
    pilot.tick(40);
    assert.equal(pilot.last,first);
    assert.equal(pilot.timing.fallback,true);
    assert.equal(pilot.timing.late,true);
  }
});

test('a late last-stand candidate cannot be hinted or committed in an impossible rescue',()=>{
  const {RESCUES}=require('../src/modules/logic/Puzzles.ts');
  for(const purpose of ['hint','step','play']){
    const {pilot,sent}=lab();
    const game=new Match('rescue',RESCUES[7].seed);
    assert.equal(game.act(0,'hard_drop','player'),'locked');
    pilot.start(game,0,settings,purpose,0);
    const [job]=sent;
    const analysis=solve(wasm,job.input,job.profile,FAST);
    assert.equal(analysis.depth,0);
    assert.ok(analysis.candidates.length);
    pilot.receive({id:job.id,done:false,analysis},250);
    // A display frame can land between a late answer and its empty completion.
    pilot.tick(300);
    assert.equal(game.lockCount,1);
    assert.ok(!pilot.ready);
    pilot.receive({id:job.id,done:true},310);
    pilot.tick(500);
    assert.equal(pilot.notice,'No escape from here. Undo a piece or try again.');
    assert.equal(pilot.busy,false);
    assert.equal(game.lockCount,1);
  }
});
