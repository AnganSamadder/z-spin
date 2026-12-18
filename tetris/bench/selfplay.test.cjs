'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const wasm=require('../test/wasm.cjs');
const {run}=require('./play.cjs');
const base={quality:'quick',profile:'Tempo',opponent:'Tempo',seed:824,previews:5,budget:0,limit:25,pace:5,rivalPace:5};

for(const mode of ['battle','rush'])test(mode+' compares independent WASM seats and verifies every move on the same host',()=>{
  const count=[0,0];
  const planners=count.map((_,i)=>({plan(...args){count[i]++;return wasm.plan(...args);}}));
  const a=run({...base,mode,planners});
  const b=run({...base,mode});
  assert.equal(a.winner,b.winner);
  assert.deepEqual(count,[a.left.locks,a.right.locks]);
  for(const side of ['left','right']){
    for(const key of ['verified','commands','locks','lines','spins','attack','canceled','risen','digest'])
      assert.equal(a[side][key],b[side][key],side+' '+key);
  }
  assert.equal(a.digest,b.digest);
});

test('a paired experiment binds both builds and rejects missing, duplicate or altered games',async()=>{
  const {capture,analyze}=require('./selfplay.cjs');
  const rows=[];
  await capture({old:require.resolve('../wasm/z_spin_engine_bg.wasm'),mode:'rush',quality:'quick',
    pace:8,previews:4,profile:'Tempo',seed:51,games:3,limit:50},r=>rows.push(r));
  const report=analyze(rows);
  assert.equal(report.points,.5);
  assert.equal(report.pairs,3);
  assert.equal(report.newSha,report.oldSha);
  assert.deepEqual(report.interval95,[.5,.5]);
  assert.throws(()=>analyze(rows.slice(1)));
  assert.throws(()=>analyze([...rows,...rows]));
  for(const mutate of [r=>r.seed++,r=>r.profile='Survival',r=>r.previews=2,r=>r.oldSha='x',
    r=>r.left.verified--,r=>r.right.sent++,r=>r.winner='invalid',r=>r.left.attack++,
    r=>r.left.locks++,r=>r.left.status='blocked']){
    const copy=structuredClone(rows);
    mutate(copy[0]);
    assert.throws(()=>analyze(copy));
  }
});

test('hiding both meters removes pending rows from both searches and leaves the actual rises in play',()=>{
  const pending=[[],[]];
  const planners=pending.map(samples=>({plan(...args){
    samples.push(args[3][10]);
    return wasm.plan(...args);
  }}));
  const config={...base,mode:'battle',seed:332001,limit:120,planners};
  run(config);
  for(const side of pending){
    assert.ok(side.some(Boolean));
    side.length=0;
  }
  const game=run({...config,hideMeter:true});
  for(const side of pending)assert.ok(side.length&&!side.some(Boolean));
  assert.ok(game.left.risen+game.right.risen>0);
  assert.equal(game.left.received,game.right.sent);
  assert.equal(game.right.received,game.left.sent);
  assert.equal(game.left.verified,game.right.verified);
});

test('paired meter check resamples the same two seats on both builds', async () => {
  const { pairedChange } = require('./change.cjs');
  const { capture } = require('./selfplay.cjs');
  const games=[];
  await capture({old:require.resolve('../wasm/z_spin_engine_bg.wasm'),seed:81,games:2,limit:5}, g=>games.push(g));
  const hidden=games.map(row=>({...row,hideMeter:true})).reverse();
  const report=pairedChange(hidden,games);
  assert.equal(report.complete,2);
  assert.deepEqual(report.interval95,[0,0]);
  assert.throws(()=>pairedChange(games,games.map(row=>({...row,oldSha:'a'.repeat(64)}))));
  assert.throws(()=>pairedChange(games,games.map(row=>({...row,previews:0}))));
});

for(const mode of ['battle','rush'])test(mode+' applies each search width to its engine after switching seats',async()=>{
  const {capture,analyze}=require('./selfplay.cjs');
  const common={old:require.resolve('../wasm/z_spin_engine_bg.wasm'),mode,quality:'strong',
    profile:'Tempo',limit:4,seed:109,newWidth:32,oldWidth:48};
  const games=[];
  await capture(common,g=>games.push(g));
  const report=analyze(games);
  assert.equal(report.newWidth,32);
  assert.equal(report.oldWidth,48);
  for(const row of games){
    const control=run({...base,mode,quality:'strong',seed:109,limit:4,width:48});
    const candidate=run({...base,mode,quality:'strong',seed:109,limit:4,width:32});
    // Neither side receives an attack at the opening on this seed.
    assert.equal(control.left.received+control.right.received,0);
    for(const side of ['left','right']){
      const wide=(side==='left')===row.swapped;
      assert.equal(row[side].expanded,(wide?control:candidate)[side].expanded);
      assert.notEqual(row[side].expanded,(wide?candidate:control)[side].expanded);
    }
  }
  assert.throws(()=>analyze([games[0],{...games[1],newWidth:31}]));
  assert.throws(()=>analyze([games[0],{...games[1],oldWidth:32}]));
  for(const w of [0,-1,1.5,129])await assert.rejects(capture({...common,newWidth:w},()=>{}));
});

test('the last Live frame can arrive before either player reaches the lock target',()=>{
  const {analyze}=require('./selfplay.cjs');
  // Both players were interrupted by a delivery. The other assignment is a
  // legacy record with no clock and exactly 350 locks on each side.
  const pair=require('./fixtures/frame-draw.json');
  const report=analyze(pair);
  assert.equal(report.points,.5);
  assert.equal(report.draws,2);
  assert.equal(report.candidate.locks,698);
  assert.equal(report.control.locks,698);
  for(const corrupt of [
    g=>g.duration--,g=>g.duration++,g=>delete g.duration,
    g=>g.left.verified--,g=>g.right.received++,g=>g.left.flying++,
    g=>g.winner='right',g=>g.left.commands=0,g=>g.swapped=false,g=>g.pace=5,
  ]){
    const copy=structuredClone(pair);
    corrupt(copy[0]);
    assert.throws(()=>analyze(copy),{code:'ERR_ASSERTION'});
  }
});

test('a Live comparison records the last 60 Hz tick even for fractional frame counts',async()=>{
  const {capture,analyze}=require('./selfplay.cjs');
  const pair=[];
  await capture({old:require.resolve('../wasm/z_spin_engine_bg.wasm'),mode:'rush',quality:'quick',
    pace:7,seed:99,games:1,limit:8},r=>pair.push(r));
  assert.equal(pair.length,2);
  // Eight locks at 7 pps end on frame 69, not at the nominal 1143 ms.
  for(const g of pair)assert.equal(g.duration,1150);
  assert.equal(analyze(pair).draws,2);
  pair[0].duration=1143;
  assert.throws(()=>analyze(pair),{code:'ERR_ASSERTION'});
});
