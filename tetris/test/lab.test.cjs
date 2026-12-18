'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {Comparison}=require('../src/modules/logic/Comparison.ts');
const {Book}=require('../src/modules/state/Records.ts');
const {observe,solve,strength}=require('../src/modules/wasm/Planner.ts');
const {prove}=require('../src/modules/wasm/Proof.ts');
const {TETROMINO_KEYS}=require('../src/constants.ts');
const wasm=require('./wasm.cjs');
const spec=(rows=[],changes={})=>({
  rows:[...Array(20-rows.length).fill(0),...rows],garbage:0,queue:'T',hold:null,task:'free',...changes
});
const begin=(layout,seed=44)=>new Match('lab',seed,Infinity,layout);
const command=(m,c)=>assert.notEqual(m.act(0,c,'player'),'stale');
function move(m){
  const g=m.rounds[0];
  const o=observe(g,5);
  const a=solve(wasm,o,'Survival',strength('Survival','strong',g.mode));
  const proof=prove(g,o,a);
  assert.ok(proof);
  for(const [i,c]of proof.commands.entries()){
    assert.equal(m.act(0,c,'engine',proof,i),i===proof.commands.length-1?'locked':'moved');
  }
  return proof;
}

test('lab scripts a hold and six pieces, then starts a fresh public seven-bag',()=>{
  const match=begin(spec([511],{queue:'TTOIZL',hold:'J'}));
  const r=match.rounds[0],s=r.state;
  const names=n=>Array.from(observe(r,n).queue,id=>TETROMINO_KEYS[id]).join('');
  assert.equal(names(5),'TTOIZL');
  assert.equal(names(0),'T');
  assert.equal(observe(r,0).bag,127);
  assert.equal(observe(r,5).bag,127);
  assert.equal(s.heldTetromino.typeKey,'J');
  command(match,'hold');
  assert.equal(names(5),'JTOIZL');
  command(match,'hard_drop');
  const fresh=new Match('zen',44).rounds[0].state.currentTetromino.typeKey;
  assert.equal(names(5),'TOIZL'+fresh);
  assert.equal(observe(r,4).bag,127);
  assert.equal(observe(r,5).bag,127^(1<<TETROMINO_KEYS.indexOf(fresh)));
  assert.equal(Replay.read(match.export()).seek(match.actions.length).fingerprint(),match.fingerprint());
});

test('one wave tests the next spawn, endless waves repeat at the chosen interval',()=>{
  const wave={in:2,rows:4};
  for(const task of ['rescue','waves']){
    const m=begin(spec([],{task,wave,queue:'OI'}));
    const g=m.rounds[0];
    assert.deepEqual(g.warning,wave);
    move(m);
    assert.deepEqual(g.warning,{in:1,rows:4});
    const chosen=move(m);
    assert.equal(g.last.rise,4);
    assert.equal(g.remaining,4);
    assert.equal(chosen.result.status,g.status);
    if(task==='rescue'){
      assert.equal(m.ended,true);
      assert.equal(g.status,'cleared');
    }else{
      assert.equal(m.ended,false);
      assert.deepEqual(g.warning,wave);
      move(m);move(m);
      assert.equal(g.stats.risen,8);
    }
    const film=Replay.read(m.export());
    assert.deepEqual(film.seek(0).rounds[0].warning,wave);
    assert.equal(film.seek(film.length).export(),m.export());
  }
});

test('a failed escape still loses and a dig ends on the last gray row',()=>{
  const tall=begin(spec(Array(15).fill(1),{task:'rescue',wave:{in:1,rows:7}}));
  command(tall,'hard_drop');
  assert.equal(tall.rounds[0].status,'overflow');
  const m=begin(spec(Array(4).fill(511),{queue:'I',task:'dig',garbage:4}));
  const g=m.rounds[0];
  assert.equal(g.dig.gap.depth,4);
  assert.equal(observe(g,5).dig,true);
  assert.equal(move(m).result.status,'cleared');
  assert.equal(g.stats.dug,4);
  assert.equal(g.status,'cleared');
  assert.equal(g.state.currentTetromino,null);
});

test('custom positions are unranked and preserved across checkpoint seeks, retries and forks',()=>{
  const input=spec([1,3,7],{queue:'JSZ',hold:'T'});
  const m=begin(input);
  input.rows.fill(0);input.queue='I';
  assert.equal(m.layout.rows[19],7);
  assert.equal(m.layout.queue,'JSZ');
  assert.ok(Object.isFrozen(m.layout)&&Object.isFrozen(m.layout.rows));
  command(m,'move_left');command(m,'move_right');
  for(let i=0;i<100;i++){command(m,'move_left');command(m,'move_right');}
  command(m,'hard_drop');
  const film=Replay.read(m.export());
  assert.deepEqual(film.seek(196).layout,m.layout);
  assert.equal(film.seek(film.length).export(),m.export());
  const other=begin(spec([7],{queue:'JSZ',hold:'T'}));
  assert.throws(()=>film.advance(other,1),/cursor/);
  command(other,'hard_drop');
  assert.throws(()=>new Comparison(film,Replay.read(other.export())),/board/);
  const branch=film.seek(0);command(branch,'hard_drop');
  assert.equal(new Comparison(film,Replay.read(branch.export())).split,1);
  const data=new Map();
  const book=new Book({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)});
  assert.equal(book.keep(m,false),true);
  assert.equal(book.best('lab'),null);
  assert.equal(book.recent[0].assisted,true);
});

test('replay validation rejects inconsistent boards and never treats a lab as a normal run',()=>{
  const start=spec([15],{queue:'IOT'});
  for(const input of [null,undefined,{},spec([1023]),spec([-1]),spec([1.5]),spec([16384]),
    {...start,rows:Array(21).fill(1)},spec([1],{garbage:1}),spec([],{garbage:-1}),spec([],{task:'dig'}),
    spec([],{task:'unknown'}),spec([],{queue:''}),spec([],{queue:'JSTZTII'}),spec([],{queue:'<svg>'}),
    spec([],{hold:1}),spec([],{hold:'X'}),spec([],{task:'rescue',wave:{in:0,rows:1}}),
    spec([],{task:'waves',wave:{in:16,rows:1}}),spec([],{task:'waves',wave:{in:2,rows:8}}),
    spec([],{task:'waves',wave:{in:3.1,rows:2}}),spec([16,...Array(19).fill(0)])]){
    assert.throws(()=>begin(input),/board|wave|piece|lab|row|stack|spawn|task|hold|garbage|opening/i,JSON.stringify(input));
  }
  const m=begin(start);
  assert.throws(()=>new Match('zen',44,Infinity,start));
  const payload=JSON.parse(m.export());
  assert.throws(()=>Replay.read(JSON.stringify({...payload,mode:'zen'})));
  assert.throws(()=>Replay.read(JSON.stringify({...payload,layout:undefined})));
  assert.throws(()=>Replay.read(JSON.stringify({...payload,layout:{...start,task:'waves',wave:{in:3,rows:1}}})));
  assert.throws(()=>Replay.read(JSON.stringify({...JSON.parse(new Match('zen',44).export()),layout:start})));
});

test('loading a copied position uses visible pieces only and checks garbage masks before conversion',()=>{
  const {fromPosition}=require('../src/modules/logic/Layout.ts');
  const r=new Match('rescue',160048).rounds[0];
  const pos=observe(r,1);
  const fromLive=fromPosition(pos);
  assert.equal(fromLive.task,'rescue');
  assert.deepEqual(fromLive.wave,{in:1,rows:7});
  assert.equal(fromLive.garbage,10);
  assert.equal(fromLive.queue.length,2);
  assert.equal(fromLive.hold,'S');
  const copy=JSON.parse(JSON.stringify(pos,(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v));
  assert.deepEqual(fromPosition(copy),fromLive);
  assert.equal(fromPosition(observe(r,0)).queue.length,1);
  assert.equal(fromPosition(observe(new Match('deep',42).rounds[0],5)).task,'dig');
  const patch=(k,i,v)=>{const modified=structuredClone(copy);modified[k][i]=v;return modified;};
  for(const bad of [null,{}, {...copy,held:12}, {...copy,queue:[]}, patch('rows',33,65537),
    patch('rows',4,1),patch('garbage',32,0),patch('garbage',39,1),patch('queue',0,7),
    {...copy,warning:{in:1,rows:8}}]){
    assert.throws(()=>fromPosition(bad));
  }
});
