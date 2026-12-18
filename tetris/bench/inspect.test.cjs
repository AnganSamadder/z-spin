const test = require('node:test');
const assert = require('node:assert/strict');
require('../test/register.cjs');
const {Match} = require('../src/modules/logic/Match.ts');
const {sample} = require('../src/modules/logic/Sample.ts');
const {Pilot} = require('../src/modules/wasm/Pilot.ts');
const {observe, solve, strength} = require('../src/modules/wasm/Planner.ts');
const {prove} = require('../src/modules/wasm/Proof.ts');
const {inspect} = require('./inspect.cjs');
const wasm = require('../test/wasm.cjs');
const encode = v => JSON.stringify(v, (_,x) => ArrayBuffer.isView(x) ? Array.from(x) : x);

test('inspect confirms a complete film and refuses a damaged checkpoint',()=>{
  const game=sample();
  const report=inspect(game.export());
  assert.equal(report.locks,27);
  assert.equal(report.digest,game.fingerprint());
  const film=JSON.parse(game.export());
  film.actions.find(x=>x.length===5)[4]^=1;
  assert.throws(()=>inspect(encode(film)),/diverged/);
});

test('a failed job can be rerun without revealing future pieces or garbage',()=>{
  const m=new Match('blind',15);
  const worker=new Pilot(()=>{});
  worker.start(m,0,{pps:5,profile:'Survival',quality:'max',previews:1},'play',0);
  worker.fail('test worker unavailable');
  const result=inspect(encode(worker.fault));
  assert.equal(result.mode,'blind');
  assert.equal(result.status,null);
  assert.equal(result.rise,null);
  assert.equal(result.width,80);
  assert.equal(result.commands.at(-1),'hard_drop');
  assert.ok(!('seed' in result));
});

test('a copied move reproduces the route and spin on the public board, including held and partly played pieces',()=>{
  for(const mode of ['triple','rescue','battle','deep','burst','zen']){
    const m=new Match(mode,411);
    const g=m.rounds[0];
    if(mode==='burst'||mode==='battle')m.act(0,'hold','player');
    if(mode==='zen')m.act(0,'rotate_ccw','player');
    if(mode==='battle')g.incoming=4;
    const profile=mode==='triple'?'Spin':'Survival';
    const observation=observe(g,5);
    const search=strength(profile,'quick');
    const analysis=solve(wasm,observation,profile,search);
    const expected=prove(g,observation,analysis);
    const result=inspect(encode({mode,observation,profile,analysis,search,commands:expected.commands}));
    assert.deepEqual(result.target,expected.target);
    assert.deepEqual(result.commands,expected.commands);
    assert.equal(result.matches,true);
    assert.deepEqual(result.cells,expected.result.lock.cells);
    assert.equal(result.status,expected.result.status);
    assert.equal(result.rise,expected.result.rise);
  }
});

test('malformed diagnostic numbers and unknown profiles fail before typed array conversion',()=>{
  const g=new Match('zen',1).rounds[0];
  const file=JSON.parse(encode({mode:'zen',input:observe(g,5),profile:'Survival',search:strength('Survival','strong')}));
  for(const edit of [
    v=>v.input.queue[0]=256, v=>v.input.rows[39]=65536, v=>v.input.x+=4294967296,
    v=>v.input.rotation=.5, v=>v.search.width=-1, v=>v.profile='toString',
    v=>v.input.garbage=null, v=>v.input.canHold='true', v=>v.input.warning={in:0,rows:7},
  ]){
    const copy=structuredClone(file);edit(copy);
    assert.throws(()=>inspect(encode(copy)),/Invalid|Unsupported/);
  }
});

test('recorded engine games round-trip through the player including both seats and early wins',()=>{
  const {record}=require('./play.cjs');
  const {Replay}=require('../src/modules/logic/Match.ts');
  for(const [mode,seed] of [['rescue',1],['triple',12],['deep',3],['burst',1],['battle',46]]){
    const {result,replay}=record({mode,seed,profile:'Tempo',opponent:'Balanced',quality:'fast',previews:5,limit:48,budget:0},7);
    const film=Replay.read(replay);
    const end=film.seek(film.length);
    const left=result.left??result;
    assert.equal(film.locks.length,left.locks);
    assert.equal(film.duration,Math.round(left.locks*1000/7));
    assert.equal(end.rounds[0].state.score,left.score);
    if(result.right){
      assert.equal(end.rounds[1].state.score,result.right.score);
      assert.equal(end.rounds[1].incoming,result.left.sent-result.right.canceled-result.right.risen);
      assert.ok(end.actions.some(a=>a[1]===1));
    }
  }
});

test('the replay inspector reports the first pressure crossing without reading future gaps',()=>{
  const match=new Match('burst',6120);
  while(!match.ended)match.act(0,'hard_drop','player');
  const report=inspect(match.export(),{pressure:true,previews:3});
  assert.equal(report.pressure.first,9);
  assert.equal(report.pressure.before.turn,8);
  assert.equal(report.pressure.before.two,6);
  assert.equal(report.pressure.point.two,5);
  assert.equal(report.pressure.point.single.commands.at(-1),'hard_drop');
  for(const previews of [0,1,2]){
    const {pressure}=inspect(match.export(),{pressure:true,previews});
    assert.equal(pressure.checked,11);
    assert.equal(pressure.first,9);
    assert.equal(pressure.horizon,previews?2:1);
    assert.equal(pressure.point.one,5);
    assert.equal(pressure.point.two,previews?5:null);
    assert.equal(pressure.point.pair?.length??0,previews?2:0);
    if(previews===0)assert.equal(pressure.point.singleSpawn,'O');
    if(previews===1)assert.match(pressure.point.pairSpawn,/^[IOTSZJL]$/);
  }
  assert.throws(()=>inspect(match.export(),{pressure:true,previews:6}),/preview/i);
});

test('inspection checks a chosen alternative even when the engine prefers another route',()=>{
  const game=new Match('rescue',1).rounds[0];
  const observation=observe(game,5),profile='Survival',search=strength(profile,'strong');
  const analysis=solve(wasm,observation,profile,search);
  assert.ok(analysis.candidates.length>=2);
  const selected=analysis.candidates[1];
  const {commands}=prove(game,observation,{...analysis,candidates:[selected]});
  const data={mode:game.mode,observation,profile,search,commands,selected};
  const report=inspect(encode(data));
  assert.deepEqual(report.target,selected);
  assert.equal(report.matches,true);
  assert.equal(report.preferred,false);
  for(const bad of [{...selected,hold:'false'},{...selected,lines:9},{...selected,y:28.5},{...selected,rotation:4},{...selected,x:19}])
    assert.throws(()=>inspect(encode({...data,selected:bad})),/Invalid|verified/);
});

test('a copied Clear lab position retains the public move limit without the seed',()=>{
  const match=new Match('clear',337001);
  const g=match.rounds[0];
  const profile='Perfect',search=strength(profile,'strong',match.mode);
  for(let i=0;i<6;i++){
    const input=observe(g,5);
    const expected=prove(g,input,solve(wasm,input,profile,search));
    const file={mode:'clear',input,profile,search};
    const result=inspect(encode(file));
    assert.deepEqual(result.commands,expected.commands);
    assert.equal(result.status,i<5?'playing':'cleared');
    assert.equal(result.depth,6-i);
    for(const goal of [undefined,-1,0,1.2,7])
      assert.throws(()=>inspect(encode({...file,input:{...input,goal}})),/Invalid/);
    for(const c of expected.commands)match.act(0,c,'player');
  }
});

test('a saved practice board runs from its opening, including its exact wave and script',t=>{
  const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zspin-board-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const board=path.join(dir,'start.zspin'),replay=path.join(dir,'finish.zspin');
  const layout={rows:Array(20).fill(0),garbage:0,queue:'SZIT',hold:'I',task:'rescue',wave:{rows:5,in:2}};
  const game=new Match('lab',348,Infinity,layout);
  game.act(0,'hard_drop','player');
  fs.writeFileSync(board,game.export());
  const run=(...args)=>execFileSync(process.execPath,[require.resolve('./play.cjs'),...args],{encoding:'utf8',stdio:'pipe'});
  const row=JSON.parse(run('--board',board,'--replay',replay));
  assert.equal(row.status,'cleared');
  assert.equal(row.seed,348);
  assert.equal(row.verified,2);
  assert.equal(row.risen,5);
  const data=fs.readFileSync(replay,'utf8');
  assert.equal(inspect(data).locks,2);
  assert.ok(JSON.parse(data).actions.every(a=>a[2]==='engine'));
  assert.deepEqual(JSON.parse(data).layout,layout);
  assert.throws(()=>run('--mode','lab'),/--board/);
  assert.throws(()=>run('--board',board,'--mode','burst'),/--board/);
  fs.writeFileSync(board,new Match('zen',348).export());
  assert.throws(()=>run('--board',board),/Board lab/);
});

test('copied drills distinguish one incoming wave from the start of a repeating series',()=>{
  for(const task of ['rescue','waves','dig']){
    const layout={rows:Array(20).fill(0).fill(511,16),garbage:4,queue:'IOT',hold:null,task,
      wave:task==='dig'?undefined:{rows:3,in:1}};
    const match=new Match('lab',88,Infinity,layout),g=match.rounds[0];
    const observation=observe(g,5),profile='Survival',search=strength(profile,'strong','lab');
    const proof=prove(g,observation,solve(wasm,observation,profile,search));
    const report=inspect(encode({mode:'lab',observation,profile,search}));
    assert.equal(report.status,task==='waves'?'playing':'cleared');
    assert.equal(report.status,proof.result.status);
    assert.deepEqual(report.commands,proof.commands);
  }
});

test('inspect verifies the one-drop goal on a copied Board lab pose and scans a real solo film',()=>{
  const mode='lab',profile='Survival',search=strength(profile,'quick',mode);
  const layout={rows:[...Array(16).fill(0),511,511,511,511],garbage:0,queue:'J',hold:'I',task:'quad'};
  const g=new Match(mode,1,Infinity,layout).rounds[0];
  const input=observe(g,0);
  const data={mode,profile,search,input};
  const report=inspect(encode(data));
  assert.equal(report.status,'cleared');
  assert.equal(report.commands[0],'hold');
  for(const broken of [{mode:'zen'},{input:{...input,finish:'toString'}},{input:{...input,dig:true}},{input:{...input,warning:{in:1,rows:4}}}]){
    assert.throws(()=>inspect(encode({...data,...broken})),/Invalid/);
  }
  const example=require('node:fs').readFileSync(require.resolve('../public/runs/first.zspin'),'utf8');
  assert.deepEqual(inspect(example,{finishes:true,previews:0}).finishes.turns.spin1,[54,55]);
});

test('Sprint copies and failed requests round-trip only in 40 lines', () => {
  const match = new Match('sprint', 42);
  const game = match.rounds[0];
  const profile = 'Sprint';
  const search = strength(profile, 'strong', game.mode, profile, 5);
  const input = observe(game, 5);
  const solution = prove(game, input, solve(wasm, input, profile, search));
  assert.ok(solution);
  const data = { mode: game.mode, profile, search, input, selected: solution.target, commands: solution.commands };
  const check = inspect(encode(data));
  assert.ok(check.matches);
  assert.ok(check.preferred);
  assert.deepEqual(check.target, solution.target);
  for (const mode of ['zen', 'dig', 'blind', 'rush']) {
    assert.throws(() => inspect(encode({ ...data, mode })), /Invalid position/);
  }
  const pilot = new Pilot(() => {});
  pilot.start(match, 0, { pps: 5, profile, quality: 'strong', previews: 5 }, 'play', 0);
  pilot.fail('test worker unavailable');
  assert.equal(inspect(encode(pilot.fault)).profile, profile);
});
