import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import {visitor} from "./visitor.mjs";
const bytes=await readFile(new URL("../target/wasm32-unknown-unknown/release/z_spin_visitor.wasm",import.meta.url));
const order='IOTSZJL';
function four(){
  const a=Array(57).fill(0);
  a.fill(511,0,4); // One I fits on the right edge, clearing all four gray rows.
  a.splice(40,9,4,2,1,0,0,0,0,0,0);
  a.splice(49,8,0,1,3,4,5,6,4,40);
  return a;
}
test('inspect the first decision without changing the player’s answer',async()=>{
  const engine=await visitor(bytes,'width=24,branches=3,continuation=8,span=2');
  const row=four();
  const before=engine.play(row);
  assert.ok(before&&before.length>23);
  const report=engine.review(row);
  const selected=report.moves[0];
  assert.equal(selected.piece,order[before[0]]);
  assert.equal(selected.useHold,Boolean(before[1]));
  assert.deepEqual(selected.cells.flat(),Array.from(before.slice(15,23)));
  assert.ok(report.positions>0);
  assert.ok(selected.roles.includes('selected'));
  assert.equal(selected.commands.at(-1),'hardDrop');
  assert.deepEqual(engine.play(row),before);
  assert.deepEqual(row,four());
});
test('label genuinely distinct continuations and immediate alternatives',async()=>{
  for(const opts of ['width=128','width=24,branches=3,continuation=8,span=2']) {
    const engine=await visitor(bytes,opts);
    const view=four();
    const {moves,candidates}=engine.review(view);
    assert.ok(candidates>10);
    const attack=moves.find(m=>m.roles.includes('send'));
    assert.ok(attack,'no best immediate attack');
    assert.equal(attack.lines,4);
    assert.equal(attack.piece,'I');
    assert.deepEqual(attack.cells.map(([x,y])=>[x,y]).sort(),[0,1,2,3].map(y=>[9,y]));
    assert.equal(attack.height,0);
    assert.ok(attack.roles.includes('low'));
    const empty=four().fill(0,0,41);
    const open=engine.review(empty).moves;
    assert.ok(open.length>=2);
    assert.ok(open.some(m=>m.roles.includes('alternative')));
    assert.equal(open.filter(m=>m.roles.includes('send')).length,0);
    assert.equal(new Set(open.map(m=>[m.useHold,m.piece,m.spin,...m.cells.map(([x,y])=>x+10*y).sort()].join())).size,open.length);
    for(const move of open)assert.equal(move.commands[0]==='hold',move.useHold);
    assert.equal(engine.review(Array(57).fill(0)),null);
    assert.throws(()=>engine.review([1]));
  }
});
