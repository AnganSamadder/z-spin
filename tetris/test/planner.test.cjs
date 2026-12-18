const test = require('node:test');
const assert = require('node:assert/strict');
const wasm = require('./wasm.cjs');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, Recovery, PROFILES, FAST, strength } = require('../src/modules/wasm/Planner.ts');
const { prove, execute } = require('../src/modules/wasm/Proof.ts');

function select(round,style,config = strength(style,'strong'),previews = 5) {
  const input = observe(round,previews);
  const result = solve(wasm, input, style, config);
  return prove(round,input,result);
}

test('only public queue, masks and danger enter the worker', () => {
  const g = new Round('blind',42);
  const state = g.state;
  const initial = observe(g,2);
  assert.deepEqual([...initial.queue],[3,4,0]);
  assert.equal(initial.warning,null);
  assert.equal(initial.bag,127^8^16^1);
  assert.equal('seed' in initial,false);
  assert.equal('pieces' in initial,false);
  assert.equal('holes' in initial,false);
  Object.defineProperty(state, 'currentBag',{get(){assert.fail('private bag access');}});
  Object.defineProperty(state.nextTetrominoQueue, '2',{get(){assert.fail('hidden preview access');}});
  assert.deepEqual(observe(g,2),initial);
  assert.ok(prove(g,initial,solve(wasm,initial,'Survival',FAST)));
  const metered = new Round('burst',42);
  assert.deepEqual(observe(metered,2).warning,{in:14,rows:2});
});

test('the compiled engine finds the actual triple and verifies every intermediate pose', () => {
  const g = new Round('triple',7);
  const proof = select(g,'Spin');
  assert.ok(proof);
  assert.equal(proof.target.spin,true);
  assert.equal(proof.target.lines,3);
  assert.ok(proof.commands.at(-2).startsWith('rotate'));
  assert.equal(g.state.totalPiecesPlaced,0);
  for (let i=0;i<proof.commands.length;i++) assert.equal(execute(g,proof,i),i===proof.commands.length-1?'locked':'moved');
  assert.equal(g.last.lock.spin,true);
  assert.equal(g.status,'cleared');
  assert.equal(execute(g,proof,proof.commands.length-1),'stale');
});

test('full search survives the exact public seven-row wave through its real next spawn', () => {
  const g = new Round('rescue',1);
  const proof = select(g,'Survival');
  assert.ok(proof);
  // The old S at x=5 fails. A shifted S and a vertical I both save the T.
  assert.equal(proof.target.lines,1);
  assert.ok(proof.target.type==='I' || proof.target.type==='S');
  assert.ok(proof.analysis.rejected.pressure > 0);
  for (const index of proof.commands.keys()) assert.notEqual(execute(g,proof,index),'stale');
  assert.equal(g.status,'cleared');
  assert.equal(g.state.currentTetromino.typeKey,'T');
  assert.equal(g.headroom,1);
  assert.equal(g.stats.dug,1);
});

test('an intervening input or an identical reset leaves the old command powerless', () => {
  const g = new Round('zen',13);
  const proof = select(g,'Survival',FAST);
  assert.ok(proof);
  const replacement = new Round('zen',13);
  assert.equal(execute(replacement,proof,0),'stale');
  assert.equal(replacement.state.totalPiecesPlaced,0);
  assert.ok(g.apply('move_left'));
  assert.equal(execute(g,proof,0),'stale');
  assert.equal(g.state.totalPiecesPlaced,0);
});

test('survival switching counts real locks, not frames or replans', () => {
  const g = new Round('dig',7);
  const profile = new Recovery();
  assert.equal(profile.select(g,'Right'),'Survival');
  g.state.resetBoard();
  g.state.totalPiecesPlaced++;
  for(let i=0;i<5;i++) assert.equal(profile.select(g,'Right'),'Survival');
  g.state.totalPiecesPlaced++;
  assert.equal(profile.select(g,'Right'),'Right');
  assert.equal(profile.select(g,'Tempo'),'Tempo');
});

test('new, classic and recovery profiles can each finish executable turns with short previews', () => {
  for(const style of [...Object.keys(PROFILES),'NineZeroRecovery']){
    const g=new Round('zen',33);
    for(let i=0;i<24;i++){
      const proof=select(g,style,FAST,i%6);
      assert.ok(proof,style+' '+i);
      for(let j=0;j<proof.commands.length;j++){
        assert.equal(execute(g,proof,j),j===proof.commands.length-1?'locked':'moved');
      }
      assert.equal(g.state.totalPiecesPlaced,i+1);
    }
  }
});

test('a corrupted line prediction is rejected before it can touch the board', () => {
  const g = new Round('zen',1);
  const obs = observe(g,5);
  const analysis = solve(wasm,obs,'Survival',FAST);
  for(const candidate of analysis.candidates) candidate.lines = 4;
  assert.equal(prove(g,obs,analysis),null);
  assert.equal(g.state.totalPiecesPlaced,0);
});

test('invalid requests and worker replies fail closed', () => {
  const g = new Round('zen',9);
  const o = observe(g,5);
  assert.throws(()=>solve({plan:()=>new Int32Array()},o,'Spin',FAST), /response/i);
  assert.throws(()=>solve({plan:()=>Int32Array.of(1,2,3)},o,'Spin',FAST), /response/i);
  assert.throws(()=>observe(g,6),RangeError);
  assert.throws(()=>observe(g,-1),RangeError);
});

test('reused evaluations never replace the new draw, hold, counter or clear proof',()=>{
  for(const mode of ['zen','rescue','burst','deep','battle']){
    const game=new Round(mode,437);
    const config=strength('Survival','strong');
    if(mode==='battle')game.incoming=3;
    let hits=0;
    for(let t=0;t<12&&game.status==='playing';t++){
      const obs=observe(game,5);
      const first=solve(wasm,obs,'Survival',{...config,reuse:false});
      solve(wasm,obs,'Survival',config);
      const second=solve(wasm,obs,'Survival',config);
      assert.equal(first.reused,0);
      assert.ok(second.reused>=0&&second.reused<=second.expanded);
      hits+=second.reused;
      const strip=({ms,reused,search,...decision})=>decision;
      assert.deepEqual(strip(first),strip(second));
      const proof=prove(game,obs,second);
      assert.ok(proof);
      for(const i of proof.commands.keys())
        assert.equal(execute(game,proof,i),i+1===proof.commands.length?'locked':'moved');
    }
    if(mode!=='rescue')assert.ok(hits>0);
  }
});

test('hypothetical continuations use only a public bag and fully completed comparisons',()=>{
  const config={...strength('Survival','strong'),continuations:true};
  let extended=0;
  for(let seed=481;seed<=500;seed++){
    const game=new Round('deep',seed);
    const obs=observe(game,5);
    const plan=solve(wasm,obs,'Survival',config);
    if(plan.continuation){
      extended++;
      assert.ok(plan.forecast);
      assert.ok(!plan.interrupted);
      assert.ok([2,3].includes(plan.continuation.contenders));
      assert.equal(plan.continuation.depth,4);
      assert.equal(plan.continuation.scenarios,3);
      const cold=solve(wasm,obs,'Survival',{...config,reuse:false});
      assert.deepEqual(cold.candidates,plan.candidates);
      assert.equal(cold.expanded,plan.expanded);
      assert.ok(prove(game,obs,plan));
    }
    for(const input of [{...obs,incoming:1},{...obs,deliveries:[0,0,1,0,0]}]){
      assert.equal(solve(wasm,input,'Survival',config).continuation,undefined);
    }
    assert.equal(solve(wasm,obs,'Survival',{...config,continuations:false}).continuation,undefined);
  }
  assert.ok(extended>0);
});

test('adaptive Survival widens on the visible wave or high board, never on hidden schedules',()=>{
  const g=new Round('zen',35);
  const opts={...strength('Survival','strong'),adaptive:true,continuations:true};
  const input=observe(g,5);
  const rush={...input,warning:{rows:6,in:3}};
  const a=solve(wasm,rush,'Survival',opts);
  assert.equal(a.width,64);
  assert.equal(a.search.width,24);
  assert.equal(solve(wasm,{...input,warning:{rows:7,in:7}},'Survival',opts).width,24);
  assert.equal(solve(wasm,input,'Survival',opts).width,24);
  assert.equal(solve(wasm,rush,'Tempo',opts).width,24);
  assert.equal(solve(wasm,rush,'Survival',{...opts,adaptive:false}).width,24);
  const hidden=new Round('blind',42);
  Object.defineProperty(hidden,'seed',{get(){assert.fail('seed access');}});
  assert.equal(solve(wasm,observe(hidden,5),'Survival',opts).width,24);
  for(let y=30;y<40;y++)hidden.state.board[y][9]=1;
  const proof=select(hidden,'Survival',opts);
  assert.equal(proof.analysis.width,64);
  assert.equal(proof.analysis.search.width,24);
});

test('practice keeps a preferred formation through light mess but gives up a dangerous stack',()=>{
  const g=new Round('zen',1);
  g.state.addCheeseLines(3);
  const policy=new Recovery();
  for(const style of ['Right','Center','Spin']){
    assert.equal(policy.select(g,style),'Survival');
    assert.match(policy.reason,/3 garbage rows/);
    assert.equal(policy.select(g,style,true),style);
    assert.equal(policy.reason,null);
  }
  assert.equal(policy.select(g,'Right',true),'Right');
  g.state.addCheeseLines(2);
  g.state.totalPiecesPlaced++;
  assert.equal(policy.select(g,'Right',true),'Survival');
  assert.match(policy.reason,/5 garbage rows/);
  g.state.resetBoard();g.state.totalPiecesPlaced++;
  for(let i=0;i<5;i++)assert.equal(policy.select(g,'Right',true),'Survival');
  assert.match(policy.reason,/stable/i);
  g.state.totalPiecesPlaced++;
  assert.equal(policy.select(g,'Right',true),'Right');
  assert.equal(policy.reason,null);
  const high=new Round('zen',12);
  for(let y=26;y<40;y++)high.state.board[y][0]=1;
  assert.equal(policy.select(high,'Spin',true),'Survival');
  assert.match(policy.reason,/6 rows free/);
  assert.equal(policy.select(high,'Tempo',true),'Tempo');
  assert.equal(policy.reason,null);
});

test('practice retreats ahead of visible pressure without seeing the blind schedule',()=>{
  for(const mode of ['flood','blind','battle']){
    const g=new Round(mode,1);
    g.state.totalPiecesPlaced=5;
    for(let y=30;y<40;y++)g.state.board[y][8]=1;
    if(mode==='battle')g.incoming=4;
    const control=new Recovery();
    assert.equal(control.select(g,'Center',true),mode==='blind'?'Center':'Survival');
    if(mode!=='blind')assert.match(control.reason,/4 incoming/);
    else assert.equal(control.reason,null);
  }
});

test('an open three-row well can survive an imminent switch to digging',()=>{
  for(const [style,column] of [['Right',9],['Center',6]]){
    const g=new Round('zen',42),s=g.state;
    const policy=new Recovery();
    s.addCheeseLines(5);
    for(let y=32;y<35;y++)s.board[y]=Array.from({length:10},(_,x)=>x===column?null:1);
    assert.equal(policy.select(g,style,true),style);
    assert.equal(policy.reason,null);
    s.board[32].fill(null);
    s.totalPiecesPlaced++;
    s.heldTetromino={typeKey:'I'};
    assert.equal(policy.select(g,style,true),style);
    s.heldTetromino={typeKey:'J'};
    s.totalPiecesPlaced++;
    assert.equal(policy.select(g,style,true),'Survival');
    s.heldTetromino={typeKey:'I'};
    s.totalPiecesPlaced++;
    assert.equal(policy.select(g,style,true),style);
    s.totalPiecesPlaced++;
    s.board[32][column]=1;
    assert.equal(policy.select(g,style,true),'Survival');
    assert.ok(policy.reason);
  }
});

test('a well at risk of being buried by a public rise still triggers recovery',()=>{
  const g=new Round('zen',42),s=g.state;
  s.addCheeseLines(6);
  for(let y=31;y<34;y++)s.board[y]=Array.from({length:10},(_,x)=>x===9?null:1);
  Object.defineProperty(g,'warning',{value:{rows:7,in:4}});
  assert.equal(new Recovery().select(g,'Right',true),'Survival');
});

test('Finesse shortens recorded inputs on a clean board and digs under public pressure',()=>{
  const {record}=require('../bench/play.cjs');
  const run=profile=>{
    let descents=0;
    const {result}=record({profile,mode:'zen',seed:343001,limit:120,quality:'strong',previews:5,budget:0,
      trace:({commands})=>{if(commands.includes('soft_drop')||commands.includes('move_down'))descents++;}});
    assert.equal(result.verified,120);
    return {commands:result.commands,descents};
  };
  const simple=run('Finesse'),control=run('Survival');
  assert.ok(simple.commands<control.commands);
  assert.ok(simple.descents<control.descents);

  const game=new Round('burst',343001);
  game.state.addCheeseLines(5);
  const input=observe(game,5);
  const opts=strength('Finesse','strong',game.mode);
  const dig=solve(wasm,input,'Finesse',opts);
  assert.equal(dig.width,64);
  assert.deepEqual(dig.candidates,solve(wasm,input,'Survival',strength('Survival','strong',game.mode,'Finesse')).candidates);
  assert.ok(prove(game,input,dig));
});

test('Versus samples the same public bag after reaching the full duel frontier',()=>{
  const g=new Round('battle',226501);
  const input=observe(g,5);
  assert.equal(input.bag,2);
  for(const [width,n,depth,max]of [[32,1,3,2],[48,3,3,3],[80,3,4,4],[112,3,4,4]]){
    const options={...strength('Tempo','strong','battle'),width};
    const analysis=solve(wasm,input,'Tempo',options);
    assert.equal(analysis.depth,5);
    assert.equal(analysis.forecast,true);
    assert.equal(analysis.continuation?.depth,depth);
    assert.equal(analysis.continuation.scenarios,n);
    assert.ok(analysis.continuation.contenders<=max);
    assert.ok(prove(g,input,analysis));
    for(const altered of [{continuations:false},{forecast:false},{depth:4}]){
      assert.equal(solve(wasm,input,'Tempo',{...options,...altered}).continuation,undefined);
    }
    for(let i=0;i<=4;i++)
      assert.equal(solve(wasm,observe(g,i),'Tempo',options).continuation,undefined);
    const invalid={plan(...args){const answer=wasm.plan(...args);answer[11]=max+1;return answer;}};
    assert.throws(()=>solve(invalid,input,'Tempo',options),/response/);
  }
});

test('Versus exercises speculative rises while executing only the real announced packets',()=>{
  let samples=0;
  for(const waiting of [0,3,6,8,12,19,24]){
    for(let seed=1;seed<=8;seed++){
      const g=new Round('battle',seed);
      g.incoming=waiting;
      const selected=select(g,'Tempo',strength('Tempo','strong','battle'));
      assert.ok(selected);
      if(selected.analysis.continuation)samples++;
      for(const i of selected.commands.keys())assert.equal(execute(g,selected,i),i===selected.commands.length-1?'locked':'moved');
      assert.equal(g.incoming+g.stats.risen+g.stats.canceled,waiting);
      assert.ok(g.stats.risen<=6);
    }
  }
  assert.ok(samples>12);
});

test('spin practice leaves a seven-row margin for the stack and public arrivals',()=>{
  const policy=new Recovery();
  const g=new Round('battle',3);
  for(let y=28;y<40;y++)g.state.board[y][2]=1;
  assert.equal(policy.select(g,'Spin',true),'Spin');
  g.incoming=1;
  g.state.totalPiecesPlaced++;
  assert.equal(policy.select(g,'Spin',true),'Survival');
  assert.equal(policy.reason,'1 incoming row');
  g.state.board[27][2]=1;
  g.incoming=0;
  g.state.totalPiecesPlaced++;
  assert.equal(policy.select(g,'Spin',true),'Survival');
  assert.equal(policy.reason,'7 rows free');
  assert.equal(policy.select(g,'Center',true),'Center');
});

test('spin practice clears out three covered holes before starting another slot',()=>{
  const policy=new Recovery();
  const g=new Round('zen',99);
  g.state.board[38].fill(1,0,3);
  assert.equal(policy.select(g,'Spin',true),'Survival');
  assert.equal(policy.reason,'3 covered holes');
});

test('Spin practice digs one row sooner without wave warnings, leaving the other styles alone', () => {
  const blind = new Round('blind', 42);
  const visible = new Round('burst', 42);
  const player = new Recovery();
  blind.state.addCheeseLines(3);
  assert.equal(player.select(blind, 'Spin', true), 'Spin');
  assert.equal(new Recovery().select(blind, 'Spin', false), 'Survival');
  blind.state.addCheeseLines(1);
  assert.equal(player.select(blind, 'Spin', true), 'Survival');
  assert.equal(player.reason, '4 garbage rows');
  assert.equal(new Recovery().select(blind, 'Center', true), 'Center');
  visible.state.addCheeseLines(4);
  assert.equal(new Recovery().select(visible, 'Spin', true), 'Spin');
  visible.state.addCheeseLines(1);
  assert.equal(new Recovery().select(visible, 'Spin', true), 'Survival');
});

test('Survival Max compares whole bag cycles and can retain a smaller finished batch',()=>{
  const game=new Round('deep',481);
  const input=observe(game,5);
  const options=strength('Survival','max','torrent');
  const run=(bag,engine=wasm)=>solve(engine,{...input,bag},'Survival',options);
  for(let n=1;n<=7;n++){
    const analysis=run((1<<n)-1);
    assert.equal(analysis.continuation?.scenarios,n*Math.ceil(7/n));
    assert.equal(analysis.continuation.depth,6);
  }
  const response=(n,interrupted=0)=>({plan(...args){
    const out=wasm.plan(...args);
    out[7]=interrupted;
    out[10]=n;
    return out;
  }});
  assert.equal(run(3,response(4,1)).interrupted,true);
  assert.throws(()=>run(3,response(6,1)),/Invalid planner/);
  assert.throws(()=>run(3,response(8,1)),/Invalid planner/);
  assert.throws(()=>run(3,response(4,0)),/Invalid planner/);
  assert.throws(()=>run(3,response(7,0)),/Invalid planner/);
});
