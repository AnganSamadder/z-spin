const {test}=require('node:test');
const assert=require('node:assert/strict');
const wasm=require('./wasm.cjs');
const {Round}=require('../src/modules/logic/Round.ts');
const {Match}=require('../src/modules/logic/Match.ts');
const {Snapshot}=require('../src/modules/wasm/Snapshot.ts');
const {Pilot}=require('../src/modules/wasm/Pilot.ts');
const {PROFILES,Recovery,observe,solve,strength,requestArgs,FAST}=require('../src/modules/wasm/Planner.ts');
const {prove,execute}=require('../src/modules/wasm/Proof.ts');
const {record}=require('../bench/play.cjs');

const strong=strength('Sprint','strong','sprint');

function position(locks,lines,rows,held,queue) {
  const view=observe(new Round('sprint',380002),5);
  view.lines=lines;
  view.rows.set(rows,40-rows.length);
  view.queue=Uint8Array.from(queue);
  view.y=queue[0]===0?20:19;
  view.held=held;
  const g=new Snapshot('sprint',view);
  g.state.totalPiecesPlaced=locks;
  return g;
}

function play(g,input,a) {
  const proof=prove(g,input,a);
  assert.ok(proof);
  for(const i of proof.commands.keys())assert.equal(execute(g,proof,i),i+1===proof.commands.length?'locked':'moved');
  return proof;
}

test('Sprint takes the fortieth line through hold and stops before another spawn',()=>{
  for(const options of [FAST,strength('Sprint','quick','sprint'),strong]){
    const g=position(100,39,[512,1022],0,[1,2,3,4,5,6]);
    const input=observe(g,5);
    const a=solve(wasm,input,'Sprint',options);
    assert.equal(a.depth,1);
    assert.equal(a.sprintFinish,true);
    assert.equal(play(g,input,a).commands[0],'hold');
    assert.equal(g.status,'cleared');
    assert.equal(g.state.totalLinesCleared,40);
    assert.equal(g.last.lock.perfectClear,false);
    assert.equal(g.state.currentTetromino,null);
  }
});

test('Sprint allows overshooting 40 lines and respects an unavailable hold',()=>{
  const g=position(103,39,[252,1020,1020],-1,[1,2,3,4,5,6]);
  const input=observe(g,0);
  const a=solve(wasm,input,'Sprint',strong);
  assert.equal(a.sprintFinish,true);
  play(g,input,a);
  assert.equal(g.status,'cleared');
  assert.equal(g.state.totalLinesCleared,41);
  const blocked=position(100,39,[512,1022],0,[1,2,3,4,5,6]);
  blocked.state.canHold=false;
  const b=solve(wasm,observe(blocked,0),'Sprint',strong);
  assert.equal(b.candidates[0].hold,false);
  assert.equal(b.sprintFinish,false);
});

test('an early all-clear at lock 95 must not hide a six-piece finish on 100',()=>{
  const g=position(94,37,[1008],5,[0,4,1,6,3,2]);
  const early=solve(wasm,observe(g,5),'Perfect',strength('Perfect','strong','sprint'));
  assert.equal(early.finish.steps.length,1);
  for(let left=6;left>0;left--){
    const input=observe(g,left-1);
    const choice=solve(wasm,input,'Sprint',strong);
    assert.equal(choice.depth,left);
    assert.equal(choice.sprintFinish,true);
    play(g,input,choice);
    assert.equal(g.last.lock.perfectClear,left===1);
  }
  assert.equal(g.status,'cleared');
  assert.equal(g.state.totalPiecesPlaced,100);
});

test('Pilot keeps a proved two-lock finish over a deeper provisional search',()=>{
  for(const firstWins of [false,true]){
    const match=new Match('sprint',380008);
    match.rounds[0]=position(98,37,[831,823,1009],3,[1,6,0,5,4,3]);
    let job;
    const pilot=new Pilot(input=>{job=input;},()=>0);
    pilot.start(match,0,{profile:'Sprint',quality:'strong',previews:5,pps:10},'play',0);
    assert.equal(job.profile,'Sprint');
    const fast=solve(wasm,job.input,job.profile,FAST);
    const full=solve(wasm,job.input,job.profile,job.search);
    assert.equal(fast.depth,3);
    assert.equal(fast.sprintFinish,false);
    assert.equal(full.depth,2);
    assert.equal(full.sprintFinish,true);
    pilot.receive({id:job.id,done:false,analysis:firstWins?full:fast},1);
    pilot.receive({id:job.id,done:true,analysis:firstWins?fast:full},2);
    assert.equal(pilot.ready?.analysis,full);
    pilot.tick(100);
    assert.equal(pilot.last?.analysis,full);
  }
});

test('Sprint is opt-in on static, internally consistent 40-line fields',()=>{
  assert.ok(!Object.hasOwn(PROFILES,'Sprint'));
  assert.throws(()=>new Recovery().select(new Round('zen',380001),'Sprint'),/Sprint/);
  const s=observe(new Round('sprint',380001),5);
  const args=requestArgs(s,'Sprint',strong);
  assert.deepEqual([args.length,args[0],args[13],args[21]],[22,6,8,0]);
  for(const patch of [{dig:true},{goal:2},{incoming:1},{warning:{in:1,rows:2}},
    {deliveries:[0,0,0,0,0]},{lines:2.5},{lines:-1},{lines:40}]){
    assert.throws(()=>requestArgs({...s,...patch},'Sprint',strong),/Sprint/);
  }
  const plan=(a,rows=s.rows,gray=s.garbage)=>wasm.plan(rows,gray,s.queue,a,0);
  for(const patch of [{0:5},{10:1},{11:1,12:1},{13:5},{21:-1},{21:40},{21:1}]){
    assert.equal(plan(Object.assign(args.slice(),patch)).length,0);
  }
  assert.equal(plan(Object.assign(args.slice(0,21),{0:4})).length,0);
  const gray=s.rows.slice();
  gray.set([1022,1022,1022,1022],36);
  assert.equal(plan(args,gray,gray).length,0);
  assert.equal(requestArgs(s,'Finesse',strong)[0],4);
});

test('seeded Sprint replays use only public observations at both preview limits',()=>{
  for(const previews of [0,5]){
    const {result}=record({mode:'sprint',seed:380008,profile:'Sprint',quality:'strong',previews,limit:160,
      trace({input,analysis,turn}){
        assert.equal(input.queue.length,previews+1);
        if(analysis.sprintFinish)assert.ok(turn+analysis.depth-1>=100);
        if(previews===5 && turn===94){
          assert.equal(analysis.forecast,true);
          assert.equal(analysis.sprintFinish,false);
        }
      }});
    assert.equal(result.status,'cleared');
    assert.equal(result.verified,result.locks);
    assert.ok(result.locks>=100);
    if(previews===5)assert.equal(result.locks,100);
  }
});
