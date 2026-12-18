const assert = require('node:assert/strict');
const {test}=require('node:test');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {Round}=require('../src/modules/logic/Round.ts');
const {well}=require('../src/modules/logic/Technique.ts');

function stack(g,column,depth=4){
  for(const row of g.state.board.slice(-depth))row.forEach((_,x)=>row[x]=x===column?null:0);
}
test('four aligned rows count only if the well has an open vertical path',()=>{
  for(const x of [9,6]){
    const g=new Round('zen',23);
    assert.deepEqual(well(g.state,x),{status:'empty',depth:0});
    stack(g,x);
    assert.deepEqual(well(g.state,x),{status:'open',depth:4});
    g.state.board[34][x]=0;
    assert.deepEqual(well(g.state,x),{status:'covered',depth:0});
    g.state.board[34][x]=null;
    g.state.board[37][2]=null;
    assert.deepEqual(well(g.state,x),{status:'open',depth:2});
    g.state.addCheeseLines(4);
    assert.deepEqual(well(g.state,x),{status:'open',depth:2});
  }
  const dig=new Round('dig',1);
  assert.deepEqual(well(dig.state,9),{status:'empty',depth:0});
});

test('a quad is credited to the column of the I cells, independent of the selected style',()=>{
  for(const x of [6,9]){
    const g = new Round('zen',23);
    stack(g,x);
    assert.ok(g.apply('rotate'));
    assert.ok(g.apply(x===9?'move_to_right':'move_right'));
    assert.ok(g.apply('hard_drop'));
    assert.equal(g.stats.quads,1);
    assert.equal(g.technique.right.quads,Number(x===9));
    assert.equal(g.technique.center.quads,Number(x===6));
    assert.equal(g.technique.right.open,0);
  }
});

test('a T-spin triple counts one T, one conversion and three cleared lines in a replay',()=>{
  const m=new Match('triple',1);
  for(const c of ['move_to_right','soft_drop','move_to_left','rotate','hard_drop'])m.act(0,c,'player');
  const g=m.rounds[0];
  assert.equal(g.technique.tees,1);
  assert.deepEqual(g.technique.spins,[0,0,1]);
  const film=Replay.read(m.export());
  assert.deepEqual(film.seek(film.length).rounds[0].technique,g.technique);
  const miss=new Round('triple',1);
  miss.apply('hard_drop');
  assert.equal(miss.technique.tees,1);
  assert.deepEqual(miss.technique.spins,[0,0,0]);
});

test('cloning a round and replaying a lock preserves independent style streaks',()=>{
  const m=new Match('zen',23);
  m.act(0,'move_to_left','player');m.act(0,'hard_drop','player');
  const view=m.rounds[0].technique;
  assert.equal(view.right.open,1);
  assert.equal(view.center.open,1);
  assert.equal(view.right.longest,1);
  const copy=m.checkpoint();
  copy.act(0,'move_to_left','player');copy.act(0,'hard_drop','player');
  assert.equal(copy.rounds[0].technique.right.longest,2);
  assert.equal(view.right.longest,1);
  m.act(0,'move_to_right','player');m.act(0,'hard_drop','player');
  assert.equal(view.right.open,1);
  assert.equal(view.right.streak,0);
});
