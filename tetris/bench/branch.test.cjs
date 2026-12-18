const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
require('../test/register.cjs');
const {Replay,Match}=require('../src/modules/logic/Match.ts');
const {branch}=require('./branch.cjs');
const original=join(__dirname,'../public/runs/first.zspin');

function recordedLoss(mode,seed){
  const m=new Match(mode,seed);
  while(!m.ended){m.time+=500;m.act(0,'hard_drop','player');}
  return Replay.read(m.export());
}

test('a lost game can preserve the original controls, replace one landing, and continue legally',()=>{
  const film=recordedLoss('burst',6120);
  const original=film.seek(film.length).export();
  const {report,replay}=branch(film,{back:1,through:12});
  assert.equal(report.original.locks,11);
  assert.equal(report.original.status,'hidden');
  assert.equal(report.turns.length,1);
  assert.equal(report.turns[0].turn,11);
  assert.ok(report.turns[0].tested>0);
  assert.ok(report.turns[0].survived>0);
  assert.equal(report.best.turn,11);
  assert.equal(report.best.locks,12);
  assert.equal(report.best.status,'playing');
  const fork=Replay.read(replay);
  const m=fork.seek(fork.length);
  assert.equal(m.mode,'burst');
  assert.equal(m.seed,6120);
  assert.equal(m.export(),replay);
  assert.deepEqual(m.actions.slice(0,10),film.seek(10).actions);
  assert.ok(m.actions.slice(10).every(a=>a[2]==='engine'));
  assert.deepEqual(m.actions.slice(10,fork.locks[10]).map(a=>a[3]),report.best.route);
  assert.equal(film.seek(film.length).export(),original);
});

test('the original branch is never replaced by the same occupied cells',()=>{
  const film=recordedLoss('blind',6120);
  const options={back:2,through:12};
  const first=branch(film,options);
  assert.deepEqual(branch(film,options),first);
  const {report,replay}=first;
  const turn=report.best.turn;
  const saved=Replay.read(replay);
  const cells=f=>f.seek(f.locks[turn-1]).rounds[0].last.lock.cells;
  assert.notDeepEqual(cells(saved),cells(film));
  assert.equal(report.turns.length,2);
});

test('a terminal wave with no alternative gives no replay or false escape',()=>{
  const film=Replay.read(readFileSync(original,'utf8'));
  const {report,replay}=branch(film,{back:1});
  assert.equal(report.original.locks,64);
  assert.equal(report.turns[0].tested,0);
  assert.equal(report.best,null);
  assert.equal(replay,null);
});

test('branch validates the game and requested horizon before searching',()=>{
  assert.throws(()=>branch(recordedLoss('zen',1)),/survival/i);
  const live=new Match('flood',41);
  live.act(0,'hard_drop','player');
  assert.throws(()=>branch(Replay.read(live.export())),/loss/i);
  const film=recordedLoss('surge',2);
  for(const options of [{back:0},{back:-1},{back:0.5},{through:1},{through:Infinity}]){
    assert.throws(()=>branch(film,options),RangeError);
  }
});

test('the CLI can save a playable branch without overwriting an existing file',t=>{
  const dir=mkdtempSync(join(tmpdir(),'zspin-branch-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const input=join(dir,'loss.zspin'),output=join(dir,'rescue.zspin');
  require('node:fs').writeFileSync(input,recordedLoss('pulse',6120).seek(11).export());
  const run=()=>spawnSync(process.execPath,[join(__dirname,'branch.cjs'),input,'--save',output,
    '--back','1','--through','12'],{encoding:'utf8',timeout:15000});
  const result=run();
  assert.equal(result.status,0,result.stderr);
  const replay=readFileSync(output,'utf8');
  assert.equal(Replay.read(replay).locks.length,JSON.parse(result.stdout).best.locks);
  assert.notEqual(run().status,0);
  assert.equal(readFileSync(output,'utf8'),replay);
});

test('after changing the landing, branch uses the same five-preview player as a live Strong hint', () => {
  const { observe, strength, solve } = require('../src/modules/wasm/Planner.ts');
  const { prove } = require('../src/modules/wasm/Proof.ts');
  const wasm = require('../test/wasm.cjs');
  const film = Replay.read(readFileSync(join(__dirname, '../public/runs/last.zspin'), 'utf8'));
  const { report, replay } = branch(film, { back: 1, through: film.locks.length + 1 });
  const continuation = Replay.read(replay);
  const after = continuation.locks[report.best.turn - 1];
  const game = continuation.seek(after).rounds[0];
  const input = observe(game, 5);
  const settings = strength('Survival', 'strong', game.mode, 'Survival', 5);
  const proof = prove(game, input, solve(wasm, input, 'Survival', settings));
  const actions = continuation.seek(continuation.length).actions;
  assert.deepEqual(actions.slice(after).map(a => a[3]), proof.commands);
});
