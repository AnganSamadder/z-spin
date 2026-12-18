const assert = require('node:assert/strict');
const {test} = require('node:test');
const {Match,Replay} = require('../src/modules/logic/Match.ts');
const {occupancy}=require('../src/modules/wasm/Protocol.ts');

function advice(m) {
  const before=m.export();
  const data=require('../src/modules/wasm/Finesse.ts').finesse(m);
  assert.equal(m.export(),before);
  return data;
}

test('commands count wall shifts, holds, descents and final drops only when accepted',()=>{
  const m=new Match('zen',23);
  const round=m.rounds[0];
  assert.equal(m.act(0,'move_to_left','player'),'moved');
  assert.equal(m.act(0,'move_to_left','player'),'stale');
  m.act(0,'hard_drop','player');
  const start=m.checkpoint();
  m.act(0,'hold','player');
  m.act(0,'move_left','player');
  m.act(0,'move_right','player');
  m.act(0,'soft_drop','player');
  m.act(0,'hard_drop','player');
  m.act(0,'move_right','player');
  const s=round.technique.inputs;
  assert.equal(s.total,7);
  assert.equal(s.short,1);
  assert.equal(s.long,1);
  assert.equal(s.descents,1);
  assert.equal(start.rounds[0].technique.inputs.total,2);
  const hint=advice(m);
  assert.deepEqual(hint.commands,['hold','hard_drop']);
  assert.deepEqual(hint.before,occupancy(start.rounds[0].state.board));
  assert.equal(hint.used,5);
  assert.equal(hint.clock,false);
  const film=Replay.read(m.export());
  assert.deepEqual(advice(film.seek(film.length)),hint);
  assert.deepEqual(film.seek(film.length).rounds[0].technique.inputs,s);
});

test('the original triple requires a final turn even when earlier turns were redundant',()=>{
  const m=new Match('triple',1);
  for(const c of ['move_left','move_right','move_to_right','soft_drop','move_to_left','rotate','hard_drop']){
    assert.notEqual(m.act(0,c,'player'),'stale');
  }
  const check=advice(m);
  assert.deepEqual(check.before,occupancy(new Match('triple',1).rounds[0].state.board));
  assert.equal(check.commands.length,5);
  const replay=new Match('triple',1);
  for(const c of check.commands)assert.notEqual(replay.act(0,c,'player'),'stale');
  assert.deepEqual(replay.rounds[0].last.lock.cells,m.rounds[0].last.lock.cells);
  assert.equal(replay.rounds[0].last.lock.spin,true);
  assert.equal(check.used,7);
  assert.equal(check.spin,true);
});

test('a timed lock earns no input, and hand-edited boards get no route grade',()=>{
  const m=new Match('zen',42);
  assert.equal(advice(m),null);
  while(m.act(0,'gravity','clock')==='moved'){}
  assert.equal(m.act(0,'lock','clock'),'locked');
  assert.equal(m.rounds[0].technique.inputs.total,0);
  const info=advice(m);
  assert.equal(info.used,0);
  assert.equal(info.clock,true);
  assert.deepEqual(info.commands,['hard_drop']);
  m.act(0,'cheese','player');
  assert.equal(advice(m),null);
  m.act(0,'hard_drop','player');
  assert.equal(advice(m),null);
  m.act(0,'hard_drop','player');
  assert.ok(advice(m));
});

test('reconstruct each left board across interleaved attacks, holds, line clears and rises',()=>{
  const {race}=require('../bench/rush.cjs');
  const {replay}=race({seed:262101,pace:5,rivalPace:5,limit:140,profile:'Tempo',opponent:'Survival',
    quality:'strong',previews:5});
  const m=new Match('rush',262101);
  let start=m.checkpoint();
  const totals={hold:0,rise:0,spin:0,clear:0};
  for(const [at,side,source,c]of JSON.parse(replay).actions){
    m.time=at;
    assert.notEqual(m.act(side,c,source),'stale');
    if(side===1||c!=='hard_drop')continue;
    const g=m.rounds[0];
    if(g.last.status==='hidden')break;
    const hint=advice(m);
    assert.deepEqual(hint.before,occupancy(start.rounds[0].state.board));
    assert.ok(hint.commands.length<=hint.used);
    totals.hold+=Number(hint.commands[0]==='hold');
    totals.rise+=g.last.rise;
    totals.clear+=g.last.lock.clearedRows.length;
    totals.spin+=Number(g.last.lock.spin);
    const copy=start.checkpoint();
    for(const input of hint.commands)assert.notEqual(copy.act(0,input,'player'),'stale');
    assert.deepEqual(copy.rounds[0].last.lock.cells,g.last.lock.cells);
    if(g.last.lock.spin)assert.equal(copy.rounds[0].last.lock.spin,true);
    start=m.checkpoint();
  }
  for(const [kind,n]of Object.entries(totals))assert.ok(n,kind);
});
