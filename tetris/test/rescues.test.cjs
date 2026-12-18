'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {RESCUES,PUZZLES}=require('../src/modules/logic/Puzzles.ts');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {Book}=require('../src/modules/state/Records.ts');
const {observe,solve,strength,occupancy}=require('../src/modules/wasm/Planner.ts');
const {prove}=require('../src/modules/wasm/Proof.ts');
const {enumerate,spawn,kinds}=require('./oracle/reference.cjs');
const wasm=require('./wasm.cjs');
const archive=require('./fixtures/rescue-openings.json');
function play(m,sequence){
  for(const code of sequence)assert.notEqual(m.act(0,archive.commands[code],'player'),'stale',m.seed+' '+code);
}
function positions(m){
  const {state:s,warning}=m.rounds[0];
  const {typeKey,x,y,rotation}=s.currentTetromino;
  return {rows:occupancy(s.board),garbage:s.garbage,queue:s.nextTetrominoQueue,held:s.heldTetromino,
    bag:s.bagMask(5),typeKey,x,y,rotation,warning};
}
test('each original Last chance field, bag, reserve and rise come from a replayed Survival opening',()=>{
  assert.equal(RESCUES.filter(c=>!c.queue).length,12);
  assert.equal(RESCUES[0].seed,160048);
  assert.equal(new Set([...RESCUES,...PUZZLES].map(c=>c.seed)).size,RESCUES.length+PUZZLES.length);
  for(const [i,{seed,turn,opening,solution}]of archive.games.entries()){
    const live=new Match('burst',seed),drill=new Match('rescue',seed);
    play(live,opening);
    assert.equal(live.lockCount,turn-1);
    assert.equal(drill.seed,seed);
    const g=drill.rounds[0];
    assert.equal(g.untimed,true);
    assert.equal(g.challenge.number,i+2);
    assert.deepEqual(positions(drill),positions(live),String(seed));
    assert.equal(g.challenge.pieces,g.warning.in);
    play(live,solution);
    play(drill,solution);
    assert.equal(g.status,'cleared');
    assert.equal(drill.lockCount,g.challenge.pieces);
    assert.equal(g.stats.risen,g.challenge.amount);
    assert.equal(live.rounds[0].status,'playing');
    assert.deepEqual({...positions(drill),warning:null},{...positions(live),warning:null},String(seed));
    const film=Replay.read(drill.export());
    assert.equal(film.seek(film.length).fingerprint(),drill.fingerprint());
  }
});
// Independent pose walk. Count hold plus occupied cells, ignoring equivalent rotations.
function landings(input){
  const rows=enumerate(input);
  return [...new Map(rows.map(r=>[r.hold+':'+r.squares.join(','),r])).values()];
}
test('there is exactly one saving first footprint in each new drill, including the spawn after the wave',()=>{
  for(const {seed,choices,branches} of archive.games){
    const input=observe(new Match('rescue',seed).rounds[0],5);
    const first=landings(input);
    assert.equal(first.length,choices,String(seed));
    let second=0;
    const wins=first.filter(r=>{
      if(!r.guaranteed||input.warning.in===1)return r.guaranteed;
      const queue=input.queue.slice(1);
      const children=landings({...input,...spawn(kinds[queue[0]]),queue,rows:Uint16Array.from(r.after),
        held:r.hold?input.queue[0]:input.held,warning:{...input.warning,in:1}});
      second+=children.length;
      return children.some(c=>c.guaranteed);
    });
    assert.equal(second,branches,String(seed));
    assert.equal(wins.length,1,String(seed));
  }
});
test('both steps of a rescue are proven at Quick, Strong and Max and checked again after the lock',()=>{
  for(const q of ['quick','strong','max'])for(const {seed} of archive.games){
    const m=new Match('rescue',seed);
    const g=m.rounds[0];
    while(m.canAct(0)){
      const input=observe(g,5);
      assert.equal(input.escape,true);
      const a=solve(wasm,input,'Survival',strength('Survival',q,m.mode));
      const proof=prove(g,input,a);
      assert.ok(proof);
      if(g.warning.in===2){
        assert.equal(a.escape.steps.length,2);
        assert.ok(a.escape.capacity>=g.warning.rows);
        assert.deepEqual(proof.commands,a.escape.steps[0].commands);
      }
      for(const c of proof.commands)assert.notEqual(m.act(0,c,'engine'),'stale');
    }
    assert.equal(g.status,'cleared',seed+' '+q);
    assert.equal(Replay.read(m.export()).seek(m.actions.length).fingerprint(),m.fingerprint());
  }
});
test('rescue progress survives reloads, keeps solo credit and leaves Clear lab independent',()=>{
  let data=null;
  const store={getItem:()=>data,setItem:(_,v)=>{data=v;}};
  const {seed,solution}=archive.games[0];
  const m=new Match('rescue',seed);
  new Book(store).keep(m,false);
  assert.equal(new Book(store).puzzleStatus(seed),undefined);
  play(m,solution);
  for(const [assisted,expect] of [[true,'assisted'],[false,'solo'],[true,'solo']]){
    new Book(store).keep(m,assisted);
    const reloaded=new Book(store);
    assert.equal(reloaded.puzzleStatus(seed),expect);
    assert.equal(reloaded.puzzleStatus(PUZZLES[0].seed),undefined);
    assert.equal(reloaded.best('rescue'),null);
  }
});

function customRescue(hold=null){
  return new Match('lab',1,Infinity,{
    rows:Array(20).fill(0),garbage:0,queue:'ZJIOSL',hold,task:'rescue',wave:{rows:5,in:2},
  });
}

test('two-move proof waits for the public spawn, even if the second turn can consume empty hold',()=>{
  const {rescueLine}=require('../src/modules/wasm/Escape.ts');
  for(const hold of ['T',null]){
    const game=customRescue(hold).rounds[0];
    const required=hold?2:3;
    for(let count=0;count<required;count++){
      const input=observe(game,count),before=structuredClone(input);
      assert.equal(rescueLine({pressure_probe:()=>assert.fail('missing preview')},input),undefined);
      const choice=solve(wasm,input,'Survival',strength('Survival','strong','lab'));
      assert.equal(choice.escape,undefined);
      assert.ok(prove(game,input,choice));
      assert.deepEqual(input,before);
    }
    const input=observe(game,required);
    const exact=rescueLine(wasm,input);
    assert.equal(exact.steps.length,2);
    assert.equal(exact.capacity,7);
    assert.equal(game.state.totalPiecesPlaced,0);
    const wrong={pressure_probe(...args){
      const out=wasm.pressure_probe(...args);
      out[2]--;
      return out;
    }};
    assert.throws(()=>rescueLine(wrong,input),/Could not verify/);
  }
});

function worker(t){
  const assets=require('../src/modules/wasm/Assets.ts');
  t.mock.method(assets,'loadEngine',async()=>wasm);
  const emit=[];
  const previous=global.self;
  const entry=require.resolve('../src/planner.worker.ts');
  t.after(()=>{
    delete require.cache[entry];
    if(previous===undefined)delete global.self;
    else global.self=previous;
  });
  global.self={postMessage:reply=>emit.push(reply)};
  require(entry);
  return emit;
}

test('the Board lab worker keeps the normal deadline until it can prove a rescue',async t=>{
  const emit=worker(t);
  const game=customRescue().rounds[0];
  for(const id of [0,1,2,3]){
    emit.length=0;
    const input=observe(game,id);
    await self.onmessage({data:{id,input,profile:'Survival',deadline:0,search:strength('Survival','strong','lab')}});
    assert.ok(emit.every(r=>r.id===id&&!r.error));
    if(id<3){
      assert.deepEqual(emit.map(r=>r.done),[false,true]);
      assert.equal(emit[0].analysis.search.exact,false);
      assert.equal(emit[1].analysis,undefined);
    }else{
      assert.deepEqual(emit.map(r=>r.done),[true]);
      assert.equal(emit[0].analysis.escape.steps.length,2);
    }
  }
});

test('a late Max survival worker still supplies a playable six-layer move on heavy schedules',async t=>{
  const emit=worker(t);
  const cases=[
    ['torrent','max','Survival',5,24],
    ['climb','max','Survival',2,24],
    ['burst','max','Survival',3,24],
    ['torrent','strong','Survival',5,6],
    ['torrent','quick','Survival',5,6],
    ['burst','max','Survival',1,24],
    ['burst','max','Survival',0,24],
    ['blind','max','Survival',1,24],
    ['blind','max','Survival',0,24],
    ['blind','max','Survival',2,6],
    ['blind','strong','Survival',1,6],
    ['zen','max','Survival',5,6],
    ['torrent','max','Spin',5,6],
  ];
  for(const [id,[mode,quality,profile,n,width]] of cases.entries()){
    emit.length=0;
    const game=new Match(mode,245501+id).rounds[0];
    const input=observe(game,n);
    const search=strength(profile,quality,mode,profile,n);
    await self.onmessage({data:{id,input,profile,deadline:0,search}});
    assert.deepEqual(emit.map(r=>[r.id,r.done,r.error]),[[id,false,undefined],[id,true,undefined]]);
    assert.equal(emit[1].analysis,undefined);
    const first=emit[0].analysis;
    assert.equal(first.search.width,width,mode+' '+quality+' previews '+n);
    assert.equal(first.search.depth,width===24?6:3);
    assert.equal(first.search.exact,width===24||profile==='Spin');
    assert.equal(first.search.forecast,width===24);
    if(n<=1&&width===24){
      assert.ok(first.search.shortForecast);
      assert.ok(first.search.continuations);
      const oracle=solve(wasm,input,profile,{...search,width});
      assert.deepEqual(first.candidates,oracle.candidates);
    }
    assert.ok(prove(game,input,first));
  }
});
