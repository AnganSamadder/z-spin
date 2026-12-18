const test = require('node:test');
const assert = require('node:assert/strict');
const { compare } = require('./compare.cjs');

function game(seed, locks, custom = {}) {
  return { mode: 'burst', seed, limit: 100, previews: 5, status: locks === 100 ? 'cap' : 'overflow',
    verified: locks, locks, decisions: locks, commands: 3 * locks, expanded: 40 * locks, ...custom };
}

test('pair before resampling and report survival through the cap separately from lifetime', () => {
  const a = [game(1, 50), game(2, 100), game(3, 40), game(4, 100, {status:'blocked'})];
  const b = [game(4, 100), game(2, 60), game(3, 100), game(1, 100)];
  const result = compare(a,b);
  assert.equal(result.games,4);
  assert.equal(result.control.survived,1);
  assert.equal(result.candidate.survived,3);
  assert.equal(result.control.mean,72.5);
  assert.equal(result.control.bottomQuarter,40);
  assert.equal(result.candidate.bottomQuarter,60);
  assert.equal(result.change.mean,17.5);
  assert.equal(result.change.points,50);
  assert.deepEqual(result.change.longerTiedShorter,[2,1,1]);
  assert.deepEqual(result.change.extraAndLostSurvivors,[3,1]);
  assert.deepEqual(result,compare(a.reverse(),b.reverse()));
});

test('a gain of exactly eight pieces on each seed has a point interval', () => {
  const a = [game(79, 64),game(22, 3),game(144, 92)];
  const b = a.map(row=>game(row.seed,row.locks+8));
  assert.deepEqual(compare(a,b).change.mean95,[8,8]);
  assert.deepEqual(compare(a,a).change.points95,[0,0]);
});

test('incomplete, unverified, non-survival and mismatched runs cannot become evidence', () => {
  const a = [game(3, 4),game(9, 6)];
  assert.throws(()=>compare([],[]));
  for (const custom of [
    {mode:'blind'}, {mode:'sprint'}, {limit:99}, {previews:4}, {seed:3}, {seed:7},
    {status:'fault'}, {status:'cap'}, {fault:'bad proof'}, {verified:5}, {decisions:5}, {locks:8},
  ]) assert.throws(()=>compare(a,[a[0],{...a[1],...custom}]),JSON.stringify(custom));
  assert.throws(()=>compare(a,a.slice(0,1)));
  const dig = [game(1, 14, {mode:'dig'})];
  assert.throws(()=>compare(dig,dig));
});

test('a race rewards finishing earlier and charges the limit for each failure',()=>{
  for(const [mode,goal] of [['dig',10],['deep',16],['sprint',40]]){
    const finish=(seed,n)=>game(seed,n,{mode,lines:goal,dug:mode==='sprint'?0:goal,status:'cleared'});
    const lost=game(3,1,{mode,status:'hidden',lines:0,dug:0});
    const first=[finish(1,30),finish(2,40),lost];
    const next=[finish(1,20),finish(2,40),finish(3,51)];
    const r=compare(first,next);
    assert.equal(r.control.finished,2);
    assert.equal(r.control.mean,56.67);
    assert.equal(r.control.slowestQuarter,100);
    assert.equal(r.candidate.mean,37);
    assert.equal(r.change.mean,19.67);
    assert.deepEqual(r.change.fasterTiedSlower,[2,1,0]);
    assert.equal(r.change.points,33.33);
    assert.deepEqual(r,compare(first.reverse(),next.reverse()));
    assert.throws(()=>compare(first,[finish(2,20),finish(3,50),{...lost,seed:1,status:'cleared'}]));
    assert.throws(()=>compare(first,[finish(2,20),finish(3,50),{...finish(1,30),status:'blocked'}]));
  }
});
