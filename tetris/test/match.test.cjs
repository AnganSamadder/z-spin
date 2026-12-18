const test = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');

function run(mode, seed, turns) {
  const m = new Match(mode,seed);
  for(let i=0;i<turns&&!m.ended;i++) {
    m.time+=120;
    if(i%2===0) m.act(0,'hold','player');
    if(m.canAct(0)) m.act(0,'hard_drop','player');
    if(m.canAct(1)) m.act(1,'hard_drop','engine');
  }
  return m;
}

test('equal-turn duels stall the faster player, then release both boards', () => {
  const m = new Match('battle',13);
  assert.equal(m.act(1,'hard_drop','engine'),'locked');
  assert.equal(m.canAct(1),false);
  assert.equal(m.act(1,'hard_drop','engine'),'stale');
  assert.equal(m.act(0,'hard_drop','player'),'locked');
  assert.equal(m.canAct(1),true);
  assert.equal(m.canAct(0),true);
  assert.equal(m.rounds[0].state.totalPiecesPlaced,1);
  assert.equal(m.rounds[1].state.totalPiecesPlaced,1);
  assert.equal(m.actions.length,2);
});

test('simultaneous top-outs draw, and a completed game accepts no more inputs', () => {
  const m = new Match('battle',8);
  while (!m.ended) {
    m.act(0,'hard_drop','player');
    m.act(1,'hard_drop','engine');
  }
  assert.equal(m.winner,'draw');
  const before = m.actions.length;
  assert.equal(m.act(0,'hard_drop','engine'),'stale');
  assert.equal(m.actions.length,before);
});

test('a replay restores a mid-piece pose, advances and rewinds without inventing inputs', () => {
  const m = run('burst',49,5);
  m.time+=321;
  m.act(0,'move_right','player');
  m.time+=180;
  const film=Replay.read(m.export());
  assert.equal(film.duration,m.time);
  assert.equal(film.locks.length,5);
  const first = film.seek(film.locks[0]);
  assert.equal(first.rounds[0].state.totalPiecesPlaced,1);
  const end = film.seek(film.length);
  assert.equal(end.fingerprint(),m.fingerprint());
  assert.equal(end.export(),m.export());
  const fresh = film.seek(0);
  assert.equal(fresh.actions.length,0);
  assert.equal(fresh.rounds[0].state.totalPiecesPlaced,0);
  assert.equal(film.positionAt(119),0);
  assert.equal(film.positionAt(120),film.locks[0]);
  assert.equal(film.positionAt(1e9),film.length);
  const original = film.seek(film.length).fingerprint();
  const fork = film.seek(film.locks[1]);
  assert.equal(fork.act(0,'move_left','player'),'moved');
  assert.equal(film.seek(film.length).fingerprint(),original);
});

test('duel, spin, garbage and loss checkpoints restore the same boards and inputs', () => {
  for(const mode of ['battle','triple','rescue','pulse','zen','deep','dig','blind']){
    const m = run(mode,777,50);
    const replay = Replay.read(m.export());
    const copy = replay.seek(replay.length);
    assert.equal(copy.fingerprint(),m.fingerprint(),mode);
    assert.equal(copy.ended,m.ended);
    assert.deepEqual(copy.actions,m.actions);
    assert.equal(copy.winner,m.winner);
    assert.deepEqual(copy.rounds.map(r=>r.stats), m.rounds.map(r=>r.stats));
  }
});

test('unknown versions, invalid inputs, divergent seeds and tampered locks fail import',()=>{
  const m=run('zen',42,6);
  const input = m.export();
  for(const mutate of [
    x=>x.version=9000, x=>x.mode='__proto__', x=>x.seed=-1,
    x=>x.seed=40, x=>x.actions[0][0]=2**54,
    x=>x.actions[0][3]='mystery', x=>x.actions[0][1]=1,
    x=>x.actions[1][0]=0, x=>x.actions[1][4]=0,
    x=>x.actions.push([720,0,'player','lock']),x=>x.digest='changed',
    x=>x.actions=null,
  ]){
    const copy = JSON.parse(input);
    mutate(copy);
    assert.throws(()=> Replay.read(JSON.stringify(copy)));
  }
  assert.throws(()=>Replay.read('null'));
  assert.throws(()=>Replay.read('{'));
});

test('review steps by lock, plays at recorded times, rewinds, then branches without changing the original',()=>{
  const {Playback}=require('../src/modules/logic/Playback.ts');
  const source=run('burst',42,6);
  const data=source.export(),film=Replay.read(data);
  const review=new Playback(film);
  review.step(1);
  assert.equal(review.cursor,film.locks[0]);
  review.step(1);
  assert.equal(review.position.rounds[0].state.totalPiecesPlaced,2);
  review.step(-1);
  assert.equal(review.cursor,film.locks[0]);
  review.toggle();
  review.update(119);
  assert.equal(review.cursor,film.locks[0]);
  review.update(2);
  assert.equal(review.cursor,film.locks[1]);
  review.update(70000);
  assert.equal(review.position.export(),data);
  assert.equal(review.playing,false);
  review.toggle();
  assert.equal(review.cursor,0);
  review.seek(film.locks[2]);
  review.position.act(0,'hard_drop','player');
  assert.equal(film.seek(film.length).export(),data);
});

test('a long replay seeks from bounded checkpoints without sharing a bag, clock or board with a later branch',()=>{
  const {record}=require('../bench/play.cjs');
  for(const [mode,seed] of [['burst',26],['blind',32],['battle',35]]){
    const {replay}=record({mode,seed,quality:'quick',profile:'Survival',opponent:'Survival',limit:250,previews:5,budget:0},7);
    const film=Replay.read(replay);
    assert.ok(film.length>480);
    const act=Match.prototype.act;
    let calls=0,branch;
    try{
      Match.prototype.act=function(...args){calls++;return act.apply(this,args);};
      branch=film.seek(film.length-3);
    }finally{Match.prototype.act=act;}
    assert.ok(calls<256,'Unexpected replayed inputs '+calls);
    branch.rounds[0].state.addCheeseLines(1);
    branch.rounds[0].state.getNextTetromino();
    branch.rounds[0].state.nextTetrominoQueue[0].typeKey='J';
    branch.rounds[0].stats.dug=1234;
    branch.time=100000;
    for(const i of [177,film.length-1,Math.floor(film.length*.61),309,0]){
      const fresh=film.seek(i);
      const linear=new Match(mode,seed);
      film.advance(linear,i);
      assert.equal(fresh.export(),linear.export());
      film.advance(fresh,film.length);
      assert.equal(fresh.export(),replay);
    }
  }
});

test('a capped duel waits for both placements, preserves its rule on a branch and stops at the limit',()=>{
  for (const first of [0,1]) {
    const m=new Match('battle',319,2);
    for (let i=1;i<=2;i++) {
      m.time+=100;
      assert.equal(m.act(first,'hard_drop','engine'),'locked');
      assert.equal(m.ended,false);
      assert.equal(m.act(1-first,'hard_drop','engine'),'locked');
      assert.equal(m.ended,i===2);
    }
    assert.equal(m.winner,'draw');
    assert.ok(!m.canAct(0)&&!m.canAct(1));
    const data=m.export();
    const film=Replay.read(data);
    assert.deepEqual(film.locks,[2,4]);
    assert.equal(film.duelCap,2);
    assert.equal(film.seek(4).export(),data);
    const branch=film.seek(2).checkpoint();
    assert.ok(branch.canAct(0)&&branch.canAct(1));
    assert.equal(branch.rounds[0].duelCap,2);
    assert.equal(branch.rounds[1].duelCap,2);
    assert.equal(branch.act(0,'hard_drop','player'),'locked');
    assert.equal(branch.act(1,'hard_drop','engine'),'locked');
    assert.equal(branch.winner,'draw');
    const uncapped=new Match('battle',319);
    assert.throws(()=>film.advance(uncapped,2),/cursor/);
  }
});

test('an uncapped duel also steps over both placements, including the trailing seat',()=>{
  const m=run('battle',140,5);
  const film=Replay.read(m.export());
  for(const [i,index] of film.locks.entries()){
    const step=film.seek(index);
    assert.equal(step.rounds[0].state.totalPiecesPlaced,i+1);
    assert.equal(step.rounds[1].state.totalPiecesPlaced,i+1);
    assert.ok(step.canAct(0)&&step.canAct(1));
  }
  assert.equal(film.locks.at(-1),film.length);
  assert.equal(Object.hasOwn(JSON.parse(m.export()),'duelCap'),false);
});

test('a forged round limit cannot silently change replay rules',()=>{
  const duel=JSON.parse(run('battle',13,4).export());
  const solo=JSON.parse(run('burst',13,4).export());
  for(const duelCap of [0,-1,null,[],true,5.6,2**32,'4',4,20]){
    assert.throws(()=>Replay.read(JSON.stringify({...duel,duelCap})));
    assert.throws(()=>Replay.read(JSON.stringify({...solo,duelCap})));
  }
  const limited=new Match('battle',13,5);
  const data=JSON.parse(limited.export());
  delete data.duelCap;
  assert.throws(()=>Replay.read(JSON.stringify(data)));
  for (const bad of [0,-1,NaN,0.5,1000001]) assert.throws(()=>new Match('battle',1,bad));
  assert.throws(()=>new Match('burst',1,5));
});

test('a replay preserves pressure through a climb level and a torrent packet',()=>{
  const {record}=require('../bench/play.cjs');
  for(const mode of ['torrent','climb']){
    const {replay}=record({mode,profile:'Survival',quality:'quick',previews:5,budget:0,seed:70,limit:51},6);
    const film=Replay.read(replay);
    assert.equal(film.locks.length,51);
    const fork=film.seek(film.locks[39]);
    assert.deepEqual(fork.rounds[0].warning,mode==='climb'?{rows:3,in:8}:{rows:5,in:5});
    film.advance(fork,film.length);
    assert.equal(fork.rounds[0].stats.risen,mode==='climb'?13:25);
    assert.equal(fork.export(),replay);
  }
});
