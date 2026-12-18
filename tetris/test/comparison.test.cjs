const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {Comparison}=require('../src/modules/logic/Comparison.ts');
const example=name=>Replay.read(readFileSync(join(__dirname,'../public/runs',name+'.zspin'),'utf8'));

function run(commands,ms=100,seed=40,mode='zen',source='player'){
  const m=new Match(mode,seed);
  for(const c of commands){m.time+=ms;assert.notEqual(m.act(0,c,source),'stale');}
  return Replay.read(m.export());
}

test('piece 42 is the first different control in the two built-in survival games',()=>{
  const a=example('first'),b=example('second');
  const pair=new Comparison(a,b);
  assert.equal(pair.limit,86);
  assert.equal(pair.split,42);
  assert.equal(pair.at,41);
  assert.equal(pair.left.position.fingerprint(),pair.right.position.fingerprint());
  pair.step(1);
  assert.equal(pair.at,42);
  assert.notEqual(pair.left.position.fingerprint(),pair.right.position.fingerprint());
  assert.equal(pair.right.position.rounds[0].last.lock.typeKey,'J');
  pair.step(-1);
  assert.equal(pair.left.position.fingerprint(),pair.right.position.fingerprint());
  pair.seek(pair.limit);
  assert.equal(pair.left.position.export(),a.seek(a.length).export());
  assert.equal(pair.right.position.export(),b.seek(b.length).export());
  pair.toggle();
  assert.equal(pair.at,0);
  assert.equal(pair.playing,true);
  pair.update(999999,3);
  assert.equal(pair.playing,false);
  assert.equal(pair.at,86);
});

test('the comparison clock aligns by lock, interpolates commands and never mutates either replay',()=>{
  const a=run(['move_left','move_left','rotate','hard_drop','hold','hard_drop'],17);
  const b=run(['hard_drop'],7000);
  const pair=new Comparison(a,b);
  assert.equal(pair.split,1);
  pair.toggle();
  pair.update(125,4);
  assert.equal(pair.at,.5);
  assert.equal(pair.left.cursor,2);
  assert.equal(pair.right.cursor,0);
  pair.update(125,4);
  assert.equal(pair.at,1);
  assert.equal(pair.left.cursor,4);
  assert.equal(pair.right.cursor,1);
  pair.update(125,4);
  pair.step(-1);
  assert.equal(pair.playing,false);
  assert.equal(pair.at,1);
  pair.seek(2);
  assert.equal(pair.right.cursor,1);
  assert.equal(pair.left.position.fingerprint(),a.seek(6).fingerprint());
  pair.seek(0);
  assert.equal(pair.left.cursor,0);
  assert.equal(pair.right.cursor,0);
  assert.notEqual(pair.left.position, pair.right.position);
});

test('control comparison ignores speed and source, preserves a partial last piece and handles identical tapes',()=>{
  const first=run(['move_left','hard_drop','hold'],200);
  const second=run(['move_left','hard_drop'],133);
  const pair=new Comparison(first,second);
  assert.equal(pair.limit,2);
  assert.equal(pair.firstEnd,1);
  assert.equal(new Comparison(first,first).firstEnd,2);
  assert.equal(pair.split,2);
  assert.equal(pair.left.cursor,2);
  pair.step(1);
  assert.equal(pair.left.cursor,3);
  assert.equal(pair.right.cursor,2);
  const twin=new Comparison(second,run(['move_left','hard_drop'],0,40,'zen','engine'));
  assert.equal(twin.split,null);
  assert.equal(twin.at,0);
  twin.step(1);
  twin.step(1);
  assert.equal(twin.at,1);
});

test('unrelated seeds, modes, two-seat runs, empty recordings and bad positions fail cleanly',()=>{
  const a=run(['hard_drop']);
  assert.throws(()=>new Comparison(a,run(['hard_drop'],20,41)),/same mode and seed/);
  assert.throws(()=>new Comparison(a,run(['hard_drop'],20,40,'burst')),/same mode and seed/);
  const duel=run(['hard_drop'],20,40,'battle');
  assert.throws(()=>new Comparison(duel,duel),/single-player/);
  assert.throws(()=>new Comparison(run([]),a),/empty/i);
  const pair=new Comparison(a,a);
  for(const i of [-1,NaN,Infinity,2])assert.throws(()=>pair.seek(i),RangeError);
});

test('spending the held T on 93 and saving it for 99 finish one piece apart',()=>{
  const a=example('spend'), b=example('keep');
  assert.equal(a.mode,'sprint');
  assert.equal(a.seed,2140109);
  const pair=new Comparison(a,b);
  assert.equal(pair.split,93);
  assert.equal(pair.at,92);
  assert.equal(pair.left.position.export(),pair.right.position.export());
  const left=()=>pair.left.position.rounds[0];
  const right=()=>pair.right.position.rounds[0];
  assert.equal(left().state.totalLinesCleared,36);
  assert.equal(left().state.heldTetromino.typeKey,'T');
  assert.equal(left().state.currentTetromino.typeKey,'L');
  pair.step(1);
  assert.equal(left().last.lock.typeKey,'T');
  assert.equal(left().state.totalLinesCleared,37);
  assert.equal(right().last.lock.typeKey,'L');
  assert.equal(right().state.totalLinesCleared,36);
  for(let piece=93;piece<=98;piece++){
    pair.seek(piece);
    assert.equal(right().state.heldTetromino.typeKey,'T');
  }
  pair.seek(99);
  assert.equal(right().last.lock.typeKey,'T');
  assert.equal(right().last.lock.spin,true);
  assert.equal(right().last.lock.clearedRows.length,1);
  assert.equal(right().state.totalLinesCleared,38);
  pair.seek(100);
  assert.equal(left().state.totalLinesCleared,39);
  assert.equal(left().status,'playing');
  assert.equal(right().last.lock.typeKey,'O');
  assert.equal(right().last.lock.clearedRows.length,2);
  assert.equal(right().last.lock.perfectClear,true);
  assert.equal(right().status,'cleared');
  pair.seek(101);
  assert.equal(left().status,'cleared');
  assert.equal(a.timeToBeat,101000);
  assert.equal(b.timeToBeat,100000);
});

test('the two escapes reach the same wave with one row to spare, against the actual losing run',()=>{
  const turn=example('tuck55'),hold=example('hold55'),last=example('last');
  const pair=new Comparison(turn,hold,last);
  assert.equal(pair.ghost,last);
  assert.equal(pair.split,55);
  assert.equal(pair.at,54);
  const a=()=>pair.left.position.rounds[0],b=()=>pair.right.position.rounds[0];
  const fork=last.seek(last.locks[53]);
  for(const view of [pair.left,pair.right]){
    assert.equal(view.position.export(),fork.export());
    assert.equal(view.position.rounds[0].warning,null);
  }
  const keys=film=>film.seek(film.locks[54]).actions.slice(film.locks[53]).map(row=>row[3]);
  assert.deepEqual(keys(last),['rotate','move_to_right','hard_drop']);
  assert.deepEqual(keys(turn),['soft_drop','rotate','hard_drop']);
  assert.deepEqual(keys(hold),['hold','move_left','hard_drop']);
  assert.equal(last.seek(last.length).rounds[0].status,'overflow');
  pair.step(1);
  assert.equal(a().last.lock.clearedRows.length,1);
  assert.equal(b().last.lock.clearedRows.length,0);
  assert.equal(a().state.heldTetromino.typeKey,'O');
  assert.equal(b().state.heldTetromino.typeKey,'I');
  for(const room of [a(),b()]){
    assert.equal(room.last.rise,7);
    assert.equal(room.headroom,1);
    assert.equal(room.status,'playing');
  }
  pair.seek(57);
  assert.equal(a().headroom,3);
  assert.equal(b().headroom,2);
  pair.seek(63);
  assert.equal(a().headroom,3);
  assert.equal(b().headroom,6);
  assert.equal(a().status,'playing');
  assert.equal(b().status,'playing');
  assert.throws(()=>new Comparison(turn,hold,turn),/ghost/i);
  assert.throws(()=>new Comparison(turn,hold,example('first')),/ghost/i);
  assert.throws(()=>new Comparison(turn,last,last),/ghost/i);
  assert.equal(new Comparison(turn,hold).ghost,undefined);
});

test('the exchange clock walks both seats at lock boundaries including an unfinished last response',()=>{
  const {TurnClock}=require('../src/modules/logic/Comparison.ts');
  const {Playback}=require('../src/modules/logic/Playback.ts');
  for(const [game,turns,winner] of [
    ['cc1-left',53,'left'],['cc1-right',76,'left'],['cc2-left',66,'right'],['cc2-right',109,'right'],
  ]){
    const film=example(game);
    const view=new Playback(film);
    const clock=new TurnClock([view]);
    assert.equal(clock.limit,turns);
    // Non-integer times step to the next or previous pair of locks, not one player's lock.
    clock.toggle();
    clock.update(525,3);
    clock.step(-1);
    assert.equal(clock.at,1);
    assert.equal(view.completedTurns,1);
    for(let n=0;n<=turns;n++){
      clock.seek(n);
      const both=film.seek(n===0?0:film.locks[n-1]??film.length);
      assert.equal(view.position.fingerprint(),both.fingerprint());
      if(n!==turns){
        assert.ok(both.canAct(0));
        assert.ok(both.canAct(1));
      }
    }
    assert.equal(view.position.winner,winner);
    clock.toggle();
    assert.equal(clock.at,0);
    assert.equal(view.cursor,0);
  }
  const game=new Match('battle',22);
  game.act(1,'hard_drop','engine');
  game.act(0,'move_right','player');
  const half=new Playback(Replay.read(game.export()));
  const clock=new TurnClock([half]);
  assert.equal(clock.limit,1);
  clock.step(1);
  assert.equal(half.position.fingerprint(),game.fingerprint());
  assert.equal(half.position.canAct(1),false);
  assert.equal(half.position.canAct(0),true);
  assert.equal(half.completedTurns,0);
  clock.step(-1);
  assert.equal(half.cursor,0);
});
