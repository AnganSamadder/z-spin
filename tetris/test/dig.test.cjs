const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const dig=require('./fixtures/dig.cjs');

test('dig tracks the first reachable column, openings and simultaneous clears',()=>{
  const start=dig(0).rounds[0];
  assert.deepEqual(start.dig?.gap,{row:30,column:0,cover:0,depth:1});
  assert.equal(start.dig.trail[0].opened,0);
  const four=dig(4).rounds[0].dig;
  assert.deepEqual(four.gap,{row:33,column:5,cover:1,depth:2});
  assert.deepEqual(four.trail.at(-1),{column:5,start:4,opened:null,end:null,dug:0});
  assert.equal(dig(6).rounds[0].dig.trail.at(-1).opened,null);
  const seven=dig(7).rounds[0].dig;
  assert.equal(seven.gap.cover,0);
  assert.equal(seven.trail.at(-1).opened,7);
  const eight=dig(8).rounds[0].dig;
  assert.deepEqual(eight.trail.at(-2),{column:5,start:4,opened:7,end:8,dug:2});
  assert.equal(eight.gap.column,7);
  const g=dig().rounds[0];
  assert.equal(g.status,'cleared');
  assert.equal(g.dig.gap,null);
  assert.equal(g.dig.trail.reduce((sum,t)=>sum+t.dug,0),10);
  assert.equal(g.dig.trail.length,8);
});

test('dig replay history is independent across branches, without reading future draws',()=>{
  const m=dig(), film=Replay.read(m.export());
  assert.equal(m.fingerprint(),1926296802);
  const earlier=film.seek(film.locks[3]), state=earlier.rounds[0].dig;
  assert.deepEqual(state,dig(4).rounds[0].dig);
  const branch=earlier.checkpoint();
  for(const key of ['move_to_left','hard_drop'])branch.act(0,key,'player');
  assert.notEqual(branch.rounds[0].dig,state);
  film.advance(earlier,film.length);
  assert.deepEqual(earlier.rounds[0].dig,m.rounds[0].dig);
  assert.equal(branch.rounds[0].dig.trail.length,3);
  assert.deepEqual(film.seek(film.locks[3]).rounds[0].dig,dig(4).rounds[0].dig);
  assert.equal(new Match('deep',4).rounds[0].dig.gap.row,24);
  for(const mode of ['surge','blind','zen','rescue','battle']){
    assert.equal(new Match(mode,4).rounds[0].dig,undefined);
  }
});

test('the displayed gap agrees with a verified landing before and after lock',()=>{
  const {digGap}=require('../src/modules/logic/Dig.ts');
  const {observe,solve,FAST}=require('../src/modules/wasm/Planner.ts');
  const {prove}=require('../src/modules/wasm/Proof.ts');
  const wasm=require('./wasm.cjs');
  for(const mode of ['deep','dig']){
    const m=new Match(mode,1), g=m.rounds[0];
    while(!m.ended && m.lockCount<100){
      const input=observe(g,2);
      const proof=prove(g,input,solve(wasm,input,'Survival',FAST));
      assert.deepEqual(digGap(input),g.dig.gap);
      for(const key of proof.commands)m.act(0,key,'engine');
      assert.deepEqual(digGap(proof),g.dig.gap);
    }
    assert.ok(m.ended);
  }
});

test('seed 3 wins Dig now instead of holding the T to build a safer field',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {Snapshot}=require('../src/modules/wasm/Snapshot.ts');
  const {observe,solve,strength}=require('../src/modules/wasm/Planner.ts');
  const {prove}=require('../src/modules/wasm/Proof.ts');
  const wasm=require('./wasm.cjs');
  const film=Replay.read(readFileSync(join(__dirname,'fixtures/dig-last.zspin'),'utf8'));
  for(const quality of ['strong','quick','max']){
    const match=film.seek(film.length),g=match.rounds[0],input=observe(g,5);
    const plan=solve(wasm,input,'Survival',strength('Survival',quality,'dig'));
    const proof=prove(g,input,plan);
    assert.equal(g.remaining,1);
    assert.equal(proof.result.status,'cleared',quality);
    assert.equal(proof.target.type,'T');
    assert.equal(proof.target.hold,false);
    assert.equal(plan.depth,1);
    assert.equal(plan.forecast,false);
    assert.deepEqual(new Snapshot('dig',input).dig.gap,g.dig.gap);
    assert.equal(input.dig,true);
    assert.equal(observe(new Match('blind',3).rounds[0],5).dig,undefined);
    for(const [i,key] of proof.commands.entries())match.act(0,key,'engine',proof,i);
    assert.ok(match.ended);
    assert.equal(g.status,'cleared');
    assert.equal(g.state.totalPiecesPlaced,18);
    assert.equal(g.stats.dug,10);
    assert.equal(g.dig.gap,null);
    const replay=Replay.read(match.export());
    assert.deepEqual(replay.seek(replay.length).rounds[0].dig,g.dig);
  }
});

const {wasm,observe,solve,strength,prove,Round}=require('./oracle/imports.cjs');
const {path:oracle}=require('./oracle/reference.cjs');
const {requestArgs}=require('../src/modules/wasm/Protocol.ts');
const config=(mode,pv=5)=>strength('Survival','strong',mode,'Survival',pv);

// Replay a public prefix, independent of which moves the current release chooses.
test('Dig 10 can plan an L followed by an S under the ledge', () => {
  const m = new Match('dig',877812);
  const prefix = [
    'rotate_ccw', 'move_to_right rotate_ccw', 'hold move_left rotate_ccw',
    'rotate_ccw move_to_right', 'hold move_right', 'move_to_left rotate',
    'rotate move_to_left', 'hold move_to_right move_left rotate_180',
    'hold move_right rotate', 'move_left move_left', 'hold rotate move_to_left',
    'hold rotate_ccw', 'hold move_to_right',
  ];
  for (const moves of prefix) {
    for (const c of moves.split(' ')) assert.equal(m.act(0,c,'player'),'moved');
    assert.equal(m.act(0,'hard_drop','player'),'locked');
  }
  const round = m.rounds[0];
  assert.deepEqual([...observe(round,5).rows.slice(-3)],[553,767,895]);
  assert.equal(round.remaining,2);
  for (const [depth,type] of [[2,'L'],[1,'S']]) {
    const obs = observe(round,5);
    const options = config('dig');
    const a = solve(wasm,obs,'Survival',options);
    assert.equal(a.depth,depth);
    assert.equal(a.digFinish,true);
    assert.equal(a.forecast,false);
    const fresh = solve(wasm,obs,'Survival',{...options,reuse:false});
    assert.deepEqual(fresh.candidates,a.candidates);
    assert.equal(fresh.expanded,a.expanded);
    const proof = prove(round,obs,a);
    assert.ok(proof && proof.target === a.candidates[0]);
    assert.equal(proof.target.type,type);
    const expected = oracle(obs,proof.commands);
    assert.equal(expected.hidden,false);
    for (const [i,c] of proof.commands.entries()) {
      m.time += 50;
      assert.equal(m.act(0,c,'engine',proof,i), i+1 === proof.commands.length ? 'locked':'moved');
    }
    assert.deepEqual(round.last.lock.clearedRows,expected.clears);
    assert.equal(round.remaining,depth-1);
  }
  assert.equal(m.ended,true);
  assert.equal(round.status,'cleared');
  assert.equal(round.state.currentTetromino,null);
  const film = Replay.read(m.export());
  assert.equal(film.seek(film.length).lockCount,15);
});

test('the solver and proof need no private draws, seed or generator state', () => {
  for (const mode of ['dig','deep']) for (let pv=0;pv<=5;pv++) {
    const round = new Round(mode,878601);
    const deny = (obj,k) => Object.defineProperty(obj,k,{get(){assert.fail('private read '+k);}});
    for (let i=pv;i<5;i++) deny(round.state.nextTetrominoQueue,i);
    for (const key of ['pieces','holes','currentBag']) deny(round.state,key);
    deny(round,'seed');
    const obs = observe(round,pv);
    const options = config(mode,pv);
    assert.equal(obs.queue.length,pv+1);
    assert.equal(requestArgs(obs,'Survival',options)[13],7);
    const a = solve(wasm,obs,'Survival',options);
    assert.ok(prove(round,obs,a));
    assert.equal(a.width,24);
    if (!pv) assert.ok(a.candidates.every(c=>!c.hold));
    const uncached = solve(wasm,obs,'Survival',{...options,reuse:false});
    assert.deepEqual(a.candidates,uncached.candidates);
    assert.equal(a.depth,uncached.depth);
    assert.equal(a.cost,uncached.cost);
  }
});

test('Dig 16 gets through the seed 1204265 ceiling with the preview hidden',()=>{
  const {record}=require('../bench/play.cjs');
  const {result,replay}=record({
    mode:'deep',seed:1204265,previews:0,quality:'strong',profile:'Survival',budget:0,limit:100,
    trace({input,commands,analysis,event}){
      assert.equal(input.queue.length,1);
      const {continuation}=analysis;
      if(continuation){
        // After six distinct draws the seventh is certain. The forecast
        // then starts at a fresh bag. Every other draw has equal weight.
        const n=input.bag.toString(2).replaceAll('0','').length;
        assert.equal(continuation.scenarios%(n===1?7:n),0);
        assert.equal(continuation.depth,4);
      }
      const step=oracle(input,commands);
      assert.equal(step.hidden,false);
      assert.deepEqual(event.lock.clearedRows,step.clears);
    },
  });
  assert.equal(result.status,'cleared');
  assert.ok(result.extended>0);
  assert.equal(result.dug,16);
  assert.equal(result.verified,result.locks);
  const film=Replay.read(replay);
  assert.equal(film.seek(film.length).rounds[0].remaining,0);
  for(const panel of ['dig','deep']){
    assert.equal(strength('Survival','quick',panel).continuations,undefined);
    assert.equal(strength('Survival','strong',panel,'Finesse',0).continuations,false);
    assert.equal(strength('Survival','strong',panel,'Survival',0).continuations,true);
    assert.equal(strength('Survival','max',panel,'Survival',5).continuations,true);
  }
});
