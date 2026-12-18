import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {visitor,describe}=await import('./visitor.mjs');
const bytes=await readFile(new URL('../target/wasm32-unknown-unknown/release/z_spin_visitor.wasm',import.meta.url));
function opening() {
  const row=Array(57).fill(0);
  row.splice(40,17,0,7,1,0,0,0,0,0,0,0,1,2,3,4,5,64,0);
  return row;
}
test('a missing item cannot silently become a piece or an empty row', async()=>{
  const player=await visitor(bytes,'width=16');
  const row=opening();
  const old=player.play(row);
  assert.ok(old?.length>23);
  for(const name of ['play','review']){
    for(const at of [0,32,41,50,53,56]){
      const missing=row.slice();
      delete missing[at];
      assert.throws(()=>player[name](missing),TypeError);
    }
    for(const wrong of [null,{},'',[],[...row,0],row.map((v,i)=>i===55?Infinity:v)]){
      assert.throws(()=>player[name](wrong),TypeError);
    }
  }
  assert.deepEqual(player.play(Int32Array.from(row)),old);
  assert.deepEqual(player.review(Object.freeze(row)).moves[0].cells.flat(),Array.from(old.slice(15,23)));
});
test('configuration errors leave the last working settings active', async()=>{
  const player=await visitor(bytes,'@strong');
  const row=opening();
  const first=player.play(row);
  for(const settings of [false,null,3,['@strong'],'@never']){
    assert.throws(()=>player.reset(settings),TypeError);
    assert.deepEqual(player.play(row),first);
  }
});
function report(){
  return Int32Array.from([10,6,38,9,1,1, 0,0,0,0,0,0,0,0,0,0,0,0,6,20,10,
    0,0,1,0,2,0,3,0,9]);
}
test('the client decodes a complete example and rejects each truncated prefix',()=>{
  const data=report();
  const m=describe(data).moves[0];
  assert.equal(m.piece,'I');
  assert.deepEqual(m.commands,['hardDrop']);
  assert.deepEqual(m.roles,['selected','low']);
  for(let n=0;n<data.length;n++){
    assert.throws(()=>describe(data.subarray(0,n)),RangeError,'truncated at '+n);
  }
});
test('the client rejects impossible lengths, role flags, pieces, spins and keys',()=>{
  for(const [at,val]of [[3,0],[3,72],[5,-1],[5,2],[5,200],[6,7],[8,3],[29,11],[29,4]]){
    const a=report();
    a[at]=val;
    assert.throws(()=>describe(a),RangeError,'at '+at+' set '+val);
  }
});
