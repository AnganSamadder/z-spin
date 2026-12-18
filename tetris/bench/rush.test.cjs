const test=require('node:test');
const assert=require('node:assert/strict');
const {record,run}=require('./play.cjs');
const {inspect}=require('./inspect.cjs');
const {Replay,Match}=require('../src/modules/logic/Match.ts');
const {solve,observe,strength}=require('../src/modules/wasm/Planner.ts');
const wasm=require('../test/wasm.cjs');

const base={mode:'rush',profile:'Tempo',opponent:'Spin',seed:207,quality:'quick',previews:5,
  pace:5,rivalPace:3,limit:50,budget:0};
test('fixed-frame Live duel schedules both players, preserves the clock and repeats the outcome',()=>{
  const one=record(base,5);
  const {left,right}=one.result;
  assert.equal(left.locks,50);
  assert.equal(right.locks,30);
  assert.equal(left.verified,50);
  assert.equal(right.verified,30);
  assert.equal(one.result.duration,10000);
  assert.equal(one.result.winner,'draw');
  const film=Replay.read(one.replay);
  assert.equal(film.locks.length,80);
  const end=film.seek(film.length);
  assert.equal(end.fingerprint(),one.result.digest);
  assert.ok(right.received>0);
  assert.equal(right.received,right.canceled+right.risen+right.waiting+right.flying);
  assert.equal(one.replay,record(base,5).replay);
  assert.equal(run(base).digest,one.result.digest);
});

test('the clock can end the slower game before its cap and handles missing previews',()=>{
  for(const previews of [0,1,5]){
    const result=run({...base,previews,pace:20,rivalPace:2,limit:270,seed:1});
    assert.ok(result.left.locks>result.right.locks*8);
    assert.equal(result.left.verified,result.left.locks);
    assert.equal(result.right.verified,result.right.locks);
    assert.equal(result.left.sent,result.right.received);
    if(previews===5)assert.equal(result.winner,'left');
  }
});

test('copied clock positions keep the arrival schedule and reject malformed packet timings',()=>{
  const game=new Match('rush',32).rounds[0];
  game.transit.send(3);
  const observation=observe(game,5,{at:250,interval:250});
  const profile='Tempo',search=strength(profile,'quick','rush');
  const expected=solve(wasm,observation,profile,search);
  const encode=()=>JSON.stringify({mode:'rush',observation,profile,search},(_,v)=>ArrayBuffer.isView(v)?[...v]:v);
  const r=inspect(encode());
  assert.deepEqual(r.target,expected.candidates[0]);
  assert.equal(r.expanded,expected.expanded);
  for(const malformed of [[0,1,3],[0,3,0,-1,0],[0,0,0,4294967296,0],null]){
    observation.deliveries=malformed;
    assert.throws(()=>inspect(encode()),/Invalid/);
  }
});
