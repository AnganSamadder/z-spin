const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Match,Replay,MAX_REPLAY_BYTES}=require('../src/modules/logic/Match.ts');
const {Book}=require('../src/modules/state/Records.ts');
const {sample}=require('../src/modules/logic/Sample.ts');

function local(){
  let data=new Map();
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
}
function run(seed,turns){
  const match=new Match('burst',seed);
  while(turns--){match.time+=500;match.act(0,'hard_drop','player');}
  return match;
}
test('the opening position comes from real moves and supports replay and takeover',()=>{
  const match=sample();
  assert.equal(match.seed,26);
  assert.equal(match.rounds[0].state.totalPiecesPlaced,27);
  assert.equal(match.rounds[0].state.score,6794);
  assert.equal(match.rounds[0].remaining,3);
  const f=Replay.read(match.export());
  assert.equal(f.seek(f.length).fingerprint(),match.fingerprint());
  assert.equal(match.act(0,'move_left','player'),'moved');
});
test('the local library keeps the three most recent distinct runs and separates assisted records',()=>{
  const store=local(),book=new Book(store);
  book.keep(run(1,2),false);
  book.keep(run(2,4),false);
  book.keep(run(3,5),true);
  const m=run(4,1);book.keep(m,false);book.keep(m,false);
  const restored=new Book(store);
  assert.equal(restored.best('burst'),4);
  assert.deepEqual(restored.recent.map(r=>r.seed),[4,3,2]);
  assert.equal(Replay.read(restored.recent[1].data).seed,3);
  assert.equal(restored.recent[1].assisted,true);
});
test('a run beyond the import cap leaves a playable, clearly partial, tab-only copy',()=>{
  const store=local(),book=new Book(store);
  for(const seed of [440411,440412,440413])book.keep(run(seed,1),false);
  const game=run(440414,3);
  const lastLock=game.export();
  game.act(0,'move_left','player');
  // Exercise the byte limit cheaply. The endurance check also crosses it with real inputs.
  const large=game.export()+' '.repeat(MAX_REPLAY_BYTES);
  game.export=()=>large;
  assert.equal(book.keep(game,false),false);
  const copy=book.recent[0];
  assert.equal(copy.seed,440414);
  assert.equal(copy.partial,true);
  assert.equal(copy.data,lastLock);
  assert.equal(Replay.read(copy.data).locks.length,3);
  assert.ok(book.temporary(copy));
  const restored=new Book(store);
  assert.deepEqual(restored.recent.map(r=>r.seed),[440413,440412,440411]);
  assert.equal(restored.best('burst'),3);
});

test('unfinished goals and engine-run solves stay out of manual personal bests',()=>{
  const book=new Book(local());
  const attempt=new Match('sprint',47);
  attempt.act(0,'hard_drop','player');
  book.keep(attempt,false);
  assert.equal(book.best('sprint'),null);
  const automated=sample();
  book.keep(automated,false);
  assert.equal(book.best('burst'),null);
  assert.equal(book.recent[0].assisted,true);
});
test('damaged or unavailable storage does not cost the current game or its in-memory replay',()=>{
  const store={getItem(){return '{}';},setItem(){throw Error('quota');}};
  const book=new Book(store);
  const match=run(15,3);
  assert.deepEqual(book.recent,[]);
  assert.equal(book.keep(match,false),false);
  assert.equal(book.recent[0].data,match.export());
  assert.equal(book.best('burst'),3);
});

test('Clear lab keeps solo solves separate from assisted clears and merges older tabs',()=>{
  const storage=local(),first=new Book(storage),stale=new Book(storage);
  const win=(seed,commands,source='player')=>{
    const m=new Match('clear',seed);
    for(const c of commands)m.act(0,c,source);
    assert.equal(m.rounds[0].status,'cleared');
    return m;
  };
  const a=win(337291,['hard_drop']);
  const b=win(337427,['hold','move_to_right','move_left','rotate_180','hard_drop'],'engine');
  const miss=new Match('clear',337427);
  miss.act(0,'hard_drop','player');
  first.keep(miss,false);
  assert.equal(first.puzzleStatus(337427),undefined);
  first.keep(a,true);
  assert.equal(first.puzzleStatus(337291),'assisted');
  first.keep(a,false);
  stale.keep(b,false);
  stale.keep(a,true);
  const latest=new Book(storage);
  assert.equal(latest.best('clear'),null);
  assert.equal(latest.puzzleStatus(337291),'solo');
  assert.equal(latest.puzzleStatus(337427),'assisted');
});

test('a tab keeps its oversized recording after another tab writes and preserves all three saved runs',()=>{
  const store=local(),book=new Book(store);
  const huge=run(981,2);
  const raw=huge.export()+' '.repeat(600001);
  huge.export=()=>raw;
  assert.equal(book.keep(huge,true),false);
  const other=new Book(store);
  other.keep(run(982,1),false);
  other.keep(run(983,5),false);
  assert.ok(book.keep(run(984,1),false));
  assert.deepEqual(book.recent.map(r=>r.seed),[984,981,983]);
  assert.equal(book.temporary(book.recent[1]),true);
  assert.equal(book.temporary(book.recent[0]),false);
  assert.equal(Replay.read(book.recent[1].data).locks.length,2);
  const latest=new Book(store);
  assert.deepEqual(latest.recent.map(r=>r.seed),[984,983,982]);
  assert.equal(latest.best('burst'),5);
});

test('a full store can recover pending small recordings alongside a newer tab',()=>{
  const store=local(),flaky={...store,setItem(){throw Error('quota');}};
  const book=new Book(flaky);
  assert.equal(book.keep(run(991,3),false),false);
  assert.equal(book.temporary(book.recent[0]),true);
  new Book(store).keep(run(992,1),false);
  flaky.setItem=store.setItem;
  assert.ok(book.keep(run(993,2),false));
  assert.ok(book.recent.every(r=>!book.temporary(r)));
  assert.deepEqual(new Book(store).recent.map(r=>r.seed),[993,991,992]);
});

test('retrying a failed write merges newer saves, then stops writing',()=>{
  const store=local(),tab={...store,setItem(){throw Error('quota');}};
  const first=new Book(tab);
  assert.equal(first.keep(run(440002,3),false),false);
  new Book(store).keep(run(440003,5),false);
  let writes=0;
  tab.setItem=(key,data)=>{writes++;store.setItem(key,data);};
  first.retry();
  first.retry();
  assert.equal(writes,1);
  assert.deepEqual(new Book(store).recent.map(r=>r.seed),[440002,440003]);
  assert.equal(new Book(store).best('burst'),5);
  assert.ok(first.recent.every(r=>!first.temporary(r)));
});

test('a long game fits in Recent runs after packing and returns to the same mid-piece pose',()=>{
  const store=local(),book=new Book(store);
  const m=run(440501,2);
  for(let i=0;i<24001;i++){
    m.time+=3;
    assert.equal(m.act(0,i%2?'move_left':'move_right','player'),'moved');
  }
  const original=m.export();
  assert.ok(original.length>600000);
  assert.equal(book.keep(m,false),true);
  const restored=new Book(store);
  const runData=restored.recent[0];
  assert.equal(restored.temporary(runData),false);
  assert.ok(runData.data.length<100000);
  assert.equal(JSON.parse(runData.data).actions.count,m.actions.length);
  const film=Replay.read(runData.data);
  const replay=film.seek(film.length);
  assert.ok(replay.export()===original);
  assert.equal(replay.act(0,'hard_drop','player'),'locked');
  assert.equal(restored.keep(replay,true),true);
  const latest=new Book(store);
  assert.deepEqual(latest.recent.map(r=>r.locks),[3,2]);
  assert.equal(latest.best('burst'),2);
  assert.equal(Replay.read(latest.recent[0].data).seek(film.length+1).fingerprint(),replay.fingerprint());
});

test('storing an old recording as compact preserves its rule prefix',()=>{
  const match=run(440502,1);
  for(let i=0;i<24001;i++)match.act(0,i%2?'move_left':'move_right','player');
  const data={...JSON.parse(match.export()),version:2};
  const v2=Replay.read(JSON.stringify(data)).seek(match.actions.length);
  const store=local();
  assert.equal(new Book(store).keep(v2,true),true);
  const saved=new Book(store).recent[0].data;
  assert.equal(JSON.parse(saved).legacyInputs,match.actions.length);
  const film=Replay.read(saved);
  assert.ok(film.seek(film.length).export()===JSON.stringify(data));
});
