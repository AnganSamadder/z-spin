const test = require('node:test');
const assert = require('node:assert/strict');
const wasm = require('./wasm.cjs');
const { Match,Replay } = require('../src/modules/logic/Match.ts');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe } = require('../src/modules/wasm/Planner.ts');
const { reviewPressure, pressureAt, probe, witness, capacity } = require('../src/modules/wasm/PressureReview.ts');

function report(film,previews=5) {
  const steps=reviewPressure(film,previews,wasm);
  let result;
  do { result=steps.next(); } while(!result.done);
  return result.value;
}

test('six free rows can still block the next piece',()=>{
  const board=new Uint16Array(40);
  board[26]=1<<4;
  assert.equal(capacity(board,'T'),5);
  assert.equal(capacity(board,'O'),5);
  board[26]=1;
  assert.equal(capacity(board,'I'),6);
  board[20]=1<<5;
  assert.equal(capacity(board,'L'),-1);
  assert.equal(capacity(board),null);
});

test('review uses only the visible queue even when double hold can consume three previews',()=>{
  const g=new Round('blind',100);
  const limited=probe(wasm,observe(g,2));
  assert.equal(limited.one,7);
  assert.equal(limited.two,null);
  assert.equal(limited.pair,null);
  Object.defineProperty(g.state,'currentBag',{get(){assert.fail('bag access');}});
  Object.defineProperty(g.state.nextTetrominoQueue,'3',{get(){assert.fail('fourth preview');}});
  const input=observe(g,3);
  const before=structuredClone(input);
  const result=probe(wasm,input);
  assert.equal(result.two,7);
  assert.equal(witness(input,result.pair,result.two).length,2);
  assert.deepEqual(input,before);
  assert.equal(g.state.totalPiecesPlaced,0);
});

test('a recorded loss in Last chance can be replayed with a legal alternative',()=>{
  const match=new Match('rescue',1);
  assert.equal(match.act(0,'hard_drop','player'),'locked');
  assert.equal(match.ended,true);
  const film=Replay.read(match.export());
  const info=report(film);
  assert.equal(info.checked,1);
  assert.equal(info.danger,false);
  const p=info.point;
  assert.ok(p.played<7);
  assert.equal(p.one,7);
  const path=witness(p.input,[p.single],p.one)[0];
  const copy=film.seek(p.cursor);
  for (const cmd of path.commands)assert.notEqual(copy.act(0,cmd,'player'),'stale');
  assert.equal(copy.rounds[0].status,'cleared');
  assert.notEqual(match.rounds[0].status,'cleared');
  assert.throws(()=>witness(p.input,[p.single],6),/verify/);
  assert.equal(report(film,1).checked,1);
});

test('the first weak position and the preceding safe checkpoint both survive a replay round trip',()=>{
  const match=new Match('burst',6120);
  while(!match.ended)match.act(0,'hard_drop','player');
  const film=Replay.read(match.export());
  const info=report(film);
  assert.equal(info.danger,true);
  assert.ok(info.previous.two>=6);
  assert.ok(info.point.two<6);
  assert.equal(info.previous.turn+1,info.point.turn);
  assert.equal(info.point.turn,9);
  assert.equal(info.checked,film.locks.length);
  assert.equal(info.last.turn,11);
  assert.equal(info.track.length,film.locks.length);
  assert.equal(info.track[7],6);
  assert.equal(info.track[8],5);
  for(let i=0;i<info.checked;i++){
    const choice=pressureAt(film,i+1,5,wasm);
    assert.equal(choice.turn,i+1);
    assert.equal(choice.two,info.track[i]);
  }
  for (const i of [-1,0,info.checked+1,1.5]) assert.throws(()=>pressureAt(film,i,5,wasm),/turn/);
  const copy=film.seek(info.point.cursor);
  assert.equal(copy.ended,false);
  assert.deepEqual(observe(copy.rounds[0],5),info.point.input);
  for(const p of [info.previous,info.point]){
    if(p.two>=0)assert.equal(witness(p.input,p.pair,p.two).length,2);
    if(p.one>=0)assert.equal(witness(p.input,[p.single],p.one).length,1);
  }
  assert.equal(film.seek(film.length).export(),match.export());
});

test('a successful dig is allowed to start below the threshold and regain room later',()=>{
  const {record}=require('../bench/play.cjs');
  const data=record({mode:'deep',seed:1,profile:'Survival',quality:'strong',limit:140,previews:5,budget:0});
  const film=Replay.read(data.replay);
  const info=report(film);
  assert.ok(info.danger);
  assert.equal(info.point.turn,1);
  assert.equal(info.previous,null);
  assert.ok(info.recoveries>0);
  assert.equal(info.last.actual.status,'cleared');
  assert.equal(info.last.turn,film.locks.length);
});

test('a blocked final hold is explained separately from the eleven pieces that locked',()=>{
  const game=new Match('burst',29);
  for(let i=0;i<11;i++)assert.equal(game.act(0,'hard_drop','player'),'locked');
  const before=game.export();
  game.act(0,'hold','player');
  assert.equal(game.ended,true);
  const film=Replay.read(game.export());
  assert.equal(film.locks.length,11);
  const analysis=report(film);
  assert.equal(analysis.checked,11);
  assert.equal(analysis.blockedHold,true);
  assert.equal(film.seek(film.locks.at(-1)).export(),before);
  assert.equal(film.seek(film.length).export(),game.export());
});

test('hint capacity counts the correct spawn after hold and covers every unseen draw',()=>{
  const {hintCapacity}=require('../src/modules/wasm/PressureReview.ts');
  const records=[];
  for(let x=0;x<10;x++){
    const rows=new Uint16Array(40);rows[26]=1<<x;
    const input={queue:Uint8Array.of(0),held:-1,bag:127};
    const proof={input,rows,target:{hold:false},result:{status:null}};
    const costs=[...'IOTSZJL'].map(kind=>capacity(rows,kind));
    const all=Math.min(...costs);
    assert.equal(hintCapacity(proof),all);
    input.bag=1;
    assert.equal(hintCapacity(proof),costs[0]);
    proof.target.hold=true;
    assert.equal(hintCapacity(proof),all);
    input.queue=Uint8Array.of(4,2,0);
    assert.equal(hintCapacity(proof),costs[0]);
    input.held=6;
    assert.equal(hintCapacity(proof),costs[2]);
    proof.result.status='hidden';
    assert.equal(hintCapacity(proof),-1);
    records.push(costs[0]-costs[2]);
  }
  assert.ok(records.some(Boolean));
});

test('a two-move pressure exercise includes only the visible draw and fits the actual spawn',()=>{
  const {exercise}=require('../src/modules/wasm/PressureReview.ts');
  for(const mode of ['burst','blind','dig','rescue']){
    const m=new Match(mode,6120);
    while(m.canAct(0))m.act(0,'hard_drop','player');
    const film=Replay.read(m.export());
    const p=pressureAt(film,Math.min(9,m.lockCount),3,wasm);
    const before=structuredClone(p);
    for(const two of [false,true]){
      const {steps,layout}=exercise(p,two);
      const expected=two?p.two:p.one;
      assert.equal(layout.task,'rescue');
      assert.equal(layout.queue.length,4);
      assert.deepEqual(layout.wave,{in:two?2:1,rows:expected});
      const trial=new Match('lab',9,Infinity,layout);
      const start=observe(trial.rounds[0],3);
      for(const key of ['queue','rows','garbage','held','x','y','rotation','canHold'])assert.deepEqual(start[key],p.input[key]);
      for(const step of steps)for(const cmd of step.commands)assert.notEqual(trial.act(0,cmd,'player'),'stale');
      assert.equal(trial.rounds[0].status,'cleared');
      assert.equal(trial.rounds[0].stats.risen,expected);
      assert.equal(Replay.read(trial.export()).seek(trial.actions.length).fingerprint(),trial.fingerprint());
    }
    assert.deepEqual(p,before);
    assert.equal(film.seek(film.length).fingerprint(),m.fingerprint());
    assert.equal(exercise({...p,one:-1,single:null},false),null);
    assert.throws(()=>exercise({...p,two:p.two-1},true),/verify/);
  }
});

test('review checks only visible moves and guarantees the final spawn even at zero previews',()=>{
  const {exercise} = require('../src/modules/wasm/PressureReview.ts');
  const m = new Match('burst',6120);
  while(!m.ended)m.act(0,'hard_drop','player');
  const film=Replay.read(m.export());
  for(const n of [0,1,2]){
    const r=report(film,n);
    assert.equal(r.checked,m.lockCount);
    for(let i=1;i<=r.checked;i++){
      const p=pressureAt(film,i,n,wasm);
      assert.equal(p.input.queue.length,n+1);
      assert.equal(p.two===null,n===0);
      assert.equal(r.track[i-1],p.two??p.one);
      for(const second of [false,true]){
        const value=second?p.two:p.one;
        const attempt=exercise(p,second);
        if(value===null||value<0){assert.equal(attempt,null); continue;}
        assert.equal(attempt.steps.length,second?2:1);
        const consumed=attempt.steps.length+Number(p.input.held<0&&attempt.steps.some(s=>s.target.hold));
        assert.ok(consumed<=n+1);
        assert.equal(!!attempt.trialSpawn,consumed===n+1);
        if(value===0)continue;
        assert.equal(attempt.layout.queue.length,n+1+Number(!!attempt.trialSpawn));
        const board=new Match('lab',17,Infinity,attempt.layout);
        for(const s of attempt.steps){
          for(const move of s.commands)assert.notEqual(board.act(0,move,'player'),'stale');
        }
        assert.equal(board.rounds[0].status,'cleared');
      }
    }
  }
  assert.equal(film.seek(film.length).export(),m.export());
});

test('short review ignores private bag order and never recommends an unseen replacement',()=>{
  const {guardedProbe,spawnLimit}=require('../src/modules/wasm/Escape.ts');
  const {TETROMINO_KEYS}=require('../src/constants.ts');
  for(const n of [0,1,2]){
    const g=new Round('blind',2224042);
    Object.defineProperty(g.state,'currentBag',{get(){assert.fail('private bag');}});
    Object.defineProperty(g.state.nextTetrominoQueue,n,{get(){assert.fail('private preview');}});
    const input=observe(g,n);
    const old=structuredClone(input);
    const p=guardedProbe(wasm,input);
    assert.equal(p.one,7);
    assert.equal(p.two,n?7:null);
    assert.equal(!!p.pair,!!n);
    if(!n)assert.equal(p.single.hold,false);
    assert.deepEqual(input,old);
    assert.deepEqual(guardedProbe(wasm,{...input,warning:{in:2,rows:6}}),p);
  }
  const rows=new Uint16Array(40);
  rows[26]=1<<6;
  const input=observe(new Round('blind',7),0);
  assert.equal(spawnLimit(rows,{...input,bag:127},1).capacity,5);
  const onlyO=1<<TETROMINO_KEYS.indexOf('O');
  assert.deepEqual(spawnLimit(rows,{...input,bag:onlyO},1),{capacity:6,piece:'O'});
  assert.equal(spawnLimit(rows,{...input,bag:onlyO},2).capacity,5);
});

test('an unpreviewed replacement is public only after the recorded hold',()=>{
  const game = new Match('burst',19);
  for(let i=0;i<7;i++)game.act(0,'hard_drop','player');
  const before=observe(game.rounds[0],0);
  const advice=require('../src/modules/wasm/Escape.ts').guardedProbe(wasm,before);
  game.act(0,'hold','player');
  const mask=game.rounds[0].state.bagMask(0);
  assert.equal(mask,62); // Neither the I nor the L may spawn again in this bag.
  game.act(0,'move_right','player');
  game.act(0,'hard_drop','player');
  const point=pressureAt(Replay.read(game.export()),8,0,wasm);
  assert.equal(point.actual.lock.typeKey,'L');
  assert.equal(point.played,7);
  assert.equal(point.next,undefined);
  assert.deepEqual(point.input,before);
  assert.deepEqual(point.single,advice.single);
  assert.equal(point.single.hold,false);
});

test('a long first turn draws one extra piece only on an empty hold',()=>{
  for(const emptyHold of [false,true]){
    const game=new Match('burst',445125);
    for(let i=0;i<33000;i++)game.act(0,i%2?'move_right':'move_left','player');
    const next=[];
    for(let i=0;i<2;i++){
      if(emptyHold||i)assert.equal(game.act(0,'hold','player'),'moved');
      assert.equal(game.act(0,'hard_drop','player'),'locked');
      next.push(game.rounds[0].state.currentTetromino.typeKey);
    }
    const film=Replay.read(game.recording(1).data);
    for(let i=0;i<2;i++)assert.equal(pressureAt(film,i+1,5,wasm).next,next[i]);
  }
});
