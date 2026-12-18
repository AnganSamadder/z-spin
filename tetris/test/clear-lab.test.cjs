const test=require('node:test');
const assert=require('node:assert/strict');
const wasm=require('./wasm.cjs');
const {Round}=require('../src/modules/logic/Round.ts');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {observe,solve,strength,Recovery,FAST}=require('../src/modules/wasm/Planner.ts');
const {prove}=require('../src/modules/wasm/Proof.ts');
const {Pilot}=require('../src/modules/wasm/Pilot.ts');
const {Book}=require('../src/modules/state/Records.ts');

const seeds=[337291,337427,337297,337759,337013,338037,337560,337242,337121,337961,337096,337001];

// Replay the recorded Free play openings independently of future changes to
// the stacking policy. This also catches any drift in the seven-bag generator.
function opening(g){
  for(const inputs of require('./fixtures/clear-openings.json')[g.seed]){
    for(const cmd of inputs.split(' '))assert.ok(g.apply(cmd));
  }
}

function plan(g,n=5) {
  const input=observe(g,n);
  const a=solve(wasm,input,'Perfect',strength('Perfect','strong',g.mode));
  return {input,a,proof:prove(g,input,a)};
}

test('every Clear lab problem is a real queue and can be replayed through the last lock',()=>{
  const policy=new Recovery();
  for(const [i,seed] of seeds.entries()){
    const match=new Match('clear',seed);
    const g=match.rounds[0],goal=1+Math.floor(i/2);
    assert.equal(g.puzzle?.pieces,goal);
    assert.equal(g.puzzle.number,i+1);
    assert.equal(g.seed,seed);
    assert.equal(g.remaining,0);
    assert.equal(policy.select(g,'Cheese'),'Perfect');
    const origin=new Round('zen',seed);
    opening(origin);
    assert.equal(origin.state.totalPiecesPlaced,10-goal);
    const from=observe(origin,5),at=observe(g,5);
    for(const key of ['rows','queue','held','bag','garbage'])assert.deepEqual(at[key],from[key]);
    assert.equal('seed' in at,false);
    for(let left=goal;left>0;left--){
      const {input,a,proof}=plan(g);
      assert.equal(input.goal,left);
      assert.equal(a.finish?.status,'solved',String(seed));
      assert.equal(a.finish.steps.length,left);
      assert.deepEqual(a.candidates,[a.finish.steps[0].target]);
      assert.deepEqual(proof.commands,a.finish.steps[0].commands);
      assert.equal(proof.result.status,left===1?'cleared':'playing');
      for(const [index,c] of proof.commands.entries()){
        match.time+=125;
        assert.equal(match.act(0,c,'engine',proof,index),c==='hard_drop'?'locked':'moved');
      }
      assert.equal(match.ended,left===1);
    }
    assert.equal(g.status,'cleared');
    assert.equal(g.state.currentTetromino,null);
    assert.equal(g.stats.perfect,1);
    const film=Replay.read(match.export());
    assert.equal(film.seek(film.length).export(),match.export());
    assert.equal(film.locks.length,goal);
  }
});

test('a miss cannot cash in an extra lock, claim a run record or trigger a losing hint',()=>{
  const match=new Match('clear',337297),g=match.rounds[0];
  assert.equal(match.act(0,'hard_drop','player'),'locked');
  assert.equal(g.status,'playing');
  const {a,proof}=plan(g);
  assert.equal(a.finish?.status,'impossible');
  assert.deepEqual(a.candidates,[]);
  assert.equal(proof,null);
  let request;
  const pilot=new Pilot(j=>request=j,()=>10);
  pilot.start(match,0,{quality:'quick',profile:'Spin',previews:5,pps:30},'play',0);
  pilot.receive({id:request.id,done:true,analysis:a},20);
  pilot.tick(1000);
  assert.equal(pilot.failure,'');
  assert.match(pilot.notice,/undo/i);
  assert.equal(pilot.busy,false);
  assert.equal(g.state.totalPiecesPlaced,1);
  assert.equal(match.act(0,'hard_drop','player'),'locked');
  assert.equal(g.status,'missed');
  assert.equal(match.act(0,'hard_drop','player'),'stale');
  const book=new Book({getItem(){},setItem(){}});
  book.keep(match,false);
  assert.equal(book.best('clear'),null);
  const film=Replay.read(match.export());
  assert.equal(film.seek(film.length).rounds[0].status,'missed');
});

test('a shorter verified finish takes priority over a deeper fallback, even with one preview',()=>{
  const match=new Match('zen',337297);
  const g=match.rounds[0];
  opening(g);
  const limited=plan(g,0);
  assert.equal(limited.a.finish?.status,'impossible');
  assert.ok(limited.proof);
  let job;
  const pilot=new Pilot(j=>job=j,()=>10);
  pilot.start(match,0,{quality:'strong',profile:'Perfect',previews:5,pps:6},'hint',0);
  const fallback=solve(wasm,job.input,'Survival',FAST);
  assert.equal(fallback.depth,3);
  pilot.receive({id:job.id,done:false,analysis:fallback},1);
  pilot.receive({id:job.id,done:true,analysis:solve(wasm,job.input,job.profile,job.search)},10);
  assert.equal(pilot.ready.analysis.depth,2);
  assert.equal(pilot.ready.analysis.finish?.steps.length,2);
  assert.deepEqual(pilot.ready.commands,plan(g,1).proof.commands);
  assert.equal(pilot.hintCount,1);
  const battle=new Round('battle',15);
  battle.incoming=3;
  const {a,proof}=plan(battle);
  assert.equal(a.finish.status,'pressure');
  assert.ok(proof);
});

test('static hints respect the remaining placement limit and never use a dummy draw',()=>{
  const match=new Match('clear',337001);
  const g=match.rounds[0];
  assert.equal(plan(g,4).proof,null);
  const {proof}=plan(g);
  assert.deepEqual(proof.commands,['soft_drop','move_right','rotate_180','hard_drop']);
  assert.equal(match.act(0,'hold','player'),'moved');
  assert.equal(plan(g).input.goal,6);
  assert.equal(g.state.canHold,false);
});
