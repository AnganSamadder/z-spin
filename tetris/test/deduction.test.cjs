'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Round} = require('../src/modules/logic/Round.ts');
const {observe,solve,strength,FAST,requestArgs} = require('../src/modules/wasm/Planner.ts');
const {prove,execute} = require('../src/modules/wasm/Proof.ts');
const {TETROMINO_KEYS} = require('../src/constants.ts');
const wasm = require('./wasm.cjs');

function sixth(seed) {
  const game = new Round('zen',seed);
  for(let i=0;i<5;i++){
    game.apply(i%2?'move_to_left':'move_to_right','player');
    game.apply('hard_drop','player');
  }
  assert.equal(game.status,'playing');
  return game;
}

test('deducing a seventh piece can spend an empty hold with zero hidden reads',()=>{
  const game=sixth(2), s=game.state;
  const queue=s.nextTetrominoQueue;
  const first=Object.getOwnPropertyDescriptor(queue,'0');
  const bag=Object.getOwnPropertyDescriptor(s,'currentBag');
  Object.defineProperty(queue,'0',{get(){assert.fail('read hidden preview');},configurable:true});
  Object.defineProperty(s,'currentBag',{get(){assert.fail('read private bag');},configurable:true});
  const input=observe(game,0);
  const before=structuredClone(input);
  assert.equal(input.queue.length,1);
  assert.equal(input.bag,1);
  const result=solve(wasm,input,'Survival',strength('Survival','strong','zen'));
  assert.equal(result.deduced,'I');
  assert.equal(result.candidates[0].hold,true);
  const proof=prove(game,input,result);
  assert.ok(proof);
  assert.equal(proof.commands[0],'hold');
  assert.equal(proof.target.type,'I');
  assert.deepEqual(input,before);
  assert.equal(game.state.totalPiecesPlaced,5);
  Object.defineProperty(queue,'0',first);
  Object.defineProperty(s,'currentBag',bag);
  for(const i of proof.commands.keys()){
    assert.equal(execute(game,proof,i),i===proof.commands.length-1?'locked':'moved');
    if(i===0)assert.equal(observe(game,0).bag,127);
  }
  assert.equal(game.last.lock.typeKey,'I');
  assert.equal(s.heldTetromino.typeKey,'L');
  assert.equal(game.state.totalPiecesPlaced,6);
  // Locking the seventh piece has already exposed the first of the next bag.
  assert.equal(observe(game,0).bag,127^(1<<TETROMINO_KEYS.indexOf(s.currentTetromino.typeKey)));
});

test('all seven deductions derive only from visible history, with fresh bag odds afterward',()=>{
  const kinds=new Set();
  for(let i=1;i<=80;i++){
    const game=sixth(i);
    const input=observe(game,0);
    const known=game.state.nextTetrominoQueue[0].typeKey;
    kinds.add(known);
    const planner={plan(rows,gray,queue,args,ms){
      assert.deepEqual([...queue],[input.queue[0],TETROMINO_KEYS.indexOf(known)]);
      assert.equal(args[7],127);
      return wasm.plan(rows,gray,queue,args,ms);
    }};
    const result=solve(planner,input,'Tempo',FAST);
    assert.equal(result.deduced,known);
    const proof=prove(game,input,result);
    assert.ok(proof);
    for(const i of proof.commands.keys())
      assert.equal(execute(game,proof,i),i===proof.commands.length-1?'locked':'moved');
  }
  assert.equal(kinds.size,7);
});

test('ambiguous or untracked draws cannot supply an invisible piece for hold',()=>{
  for(const game of [new Round('zen',2),new Round('triple',2),sixth(2)]){
    if(game.state.totalPiecesPlaced===5)game.state.setCurrentBag(['I']);
    const input=observe(game,0);
    const plan=solve(wasm,input,'Tempo',FAST);
    assert.equal(plan.deduced,undefined);
    assert.ok(plan.candidates.every(c=>!c.hold));
    const forged={...plan,candidates:[{type:'I',hold:true,x:4,y:39,rotation:0,spin:false,lines:0}]};
    assert.equal(prove(game,input,forged),null);
    input.bag=1;
    assert.equal(prove(game,input,forged),null);
  }
});

test('zero and one visible previews compare full forecast groups without peeking',()=>{
  for(const count of [0,1]){
    const game=new Round('blind',323);
    const s=game.state;
    for(let i=count;i<5;i++)
      Object.defineProperty(s.nextTetrominoQueue,i,{get(){assert.fail('read a hidden piece');}});
    const input=observe(game,count);
    const options=strength('Survival','strong','blind');
    const plan=solve(wasm,input,'Survival',options);
    assert.equal(plan.depth,1);
    assert.equal(plan.forecast,true);
    assert.deepEqual(plan.continuation,{contenders:5,scenarios:6-count,depth:4});
    const proof=prove(game,input,plan);
    assert.ok(proof);
    if(count===0)assert.equal(proof.target.hold,false);
    const fixed=solve(wasm,input,'Survival',{...options,reuse:false});
    assert.deepEqual(fixed.candidates,plan.candidates);
    assert.equal(fixed.expanded,plan.expanded);
    const quick=solve(wasm,input,'Survival',FAST);
    assert.equal(quick.forecast,false);
    assert.equal(quick.continuation,undefined);
  }
});

test('two through four previews can compare forecasts without seeing the missing pieces',()=>{
  for(let n=2;n<=4;n++){
    let hits=0;
    for(let seed=25;seed<=44;seed++){
      const game=new Round('deep',seed);
      const s=game.state;
      for(let i=n;i<5;i++)Object.defineProperty(s.nextTetrominoQueue,i,{get(){assert.fail('read a hidden piece');}});
      const observation=observe(game,n);
      const options=strength('Survival','strong','burst');
      const result=solve(wasm,observation,'Survival',options);
      if(result.continuation){
        hits++;
        assert.equal(result.continuation.depth,4);
        assert.ok(result.depth<=n+1);
        assert.equal(result.width,24);
        assert.ok(prove(game,observation,result));
      }
      const quick=solve(wasm,observation,'Survival',{...options,continuations:false});
      assert.equal(quick.continuation,undefined);
    }
    assert.ok(hits>0,'expected complete forecasts at '+n+' previews');
  }
});

test('Max reserves the longest searches for sustained pressure',()=>{
  const game=new Round('deep',42);
  const input=observe(game,5);
  for(const [mode,width,depth,max]of [['torrent',112,6,5],['climb',112,6,5],['burst',112,6,5],['blind',80,4,3]]){
    const options=strength('Survival','max',mode);
    assert.equal(options.width,width);
    const result=solve(wasm,input,'Survival',options);
    assert.equal(result.width,width);
    assert.equal(result.continuation?.depth,depth);
    assert.ok(result.continuation.contenders<=max);
    assert.ok(prove(game,input,result));
    assert.equal(solve(wasm,input,'Survival',{...options,continuations:false}).continuation,undefined);
    const malformed={plan(...args){const answer=wasm.plan(...args);answer[12]++;return answer;}};
    assert.throws(()=>solve(malformed,input,'Survival',options),/response/);
  }
  assert.equal(strength('Tempo','max','battle').width,80);
  assert.equal(strength('Survival','strong','torrent').width,24);
});

test('the short search only applies to requested Survival with at most one preview',()=>{
  for(const mode of ['burst','blind']){
    const game=new Round(mode,323);
    for(const n of [0,1,2,5]){
      const input=observe(game,n);
      const policy=search=>requestArgs(input,'Survival',search)[13];
      const normal=strength('Survival','strong',mode);
      assert.equal(policy(normal),n<=1?16:18);
      assert.equal(policy({...normal,continuations:false}),n<=1?0:18);
      assert.equal(policy(strength('Survival','quick',mode)),0);
      assert.equal(policy(strength('Survival','strong','climb')),n<=1?0:18);
      for(const requested of ['Right','Finesse','Perfect']){
        assert.equal(policy(strength('Survival','strong',mode,requested,n)),0);
      }
    }
    const input=observe(game,1);
    const options=strength('Survival','strong',mode);
    const args=requestArgs(input,'Survival',options);
    const plan=(queue,args)=>wasm.plan(input.rows,input.garbage,queue,args,0);
    assert.equal(plan(observe(game,2).queue,args).length,0);
    args[19]=0;
    assert.equal(plan(input.queue,args).length,0);

    // Three pieces remain. A short forecast can sample all six orders.
    for(let i=0;i<3;i++)game.apply('hard_drop','player');
    const late=observe(game,0);
    const recovery=strength('Survival','strong',mode,'Right',0);
    assert.equal(solve(wasm,late,'Survival',options).continuation.scenarios,6);
    assert.equal(solve(wasm,late,'Survival',recovery).continuation.scenarios,3);
  }
});

test('accessible holes cost less only in longer public Survival queues, including Max backups',()=>{
  for(const mode of ['torrent','burst','blind','climb']){
    const game=new Round(mode,323);
    for(const quality of ['strong','max']){
      const search=strength('Survival',quality,mode);
      const request=(input,opts=search)=>requestArgs(input,'Survival',opts);
      const input=observe(game,5);
      const args=request(input);
      assert.equal(args[13],18);
      assert.equal(request(input,{...search,width:24,continuations:false})[13],18);
      for(const n of [0,1]){
        const short=observe(game,n);
        assert.notEqual(request(short)[13],18);
        assert.equal(wasm.plan(short.rows,short.garbage,short.queue,args,0).length,0);
      }
      for(const change of [{incoming:1},{dig:true},{deliveries:[1,0,0,0,0]}]){
        assert.notEqual(request({...input,...change})[13],18);
      }
      for(const other of ['battle','rush','lab','zen','surge','pulse','flood']){
        assert.equal(request(input,strength('Survival',quality,other))[13],0);
      }
      const waiting=args.slice();waiting[10]=1;
      assert.equal(wasm.plan(input.rows,input.garbage,input.queue,waiting,0).length,0);
    }
  }
});

test('repeated requests never reuse a field price from the other Survival policy',()=>{
  const game=new Round('torrent',1230157);
  const on=strength('Survival','strong',game.mode);
  const off={...on,priceTucks:false};
  for(let i=0;i<22;i++){
    const s=observe(game,5);
    for(const profile of i%2?[on,off]:[off,on]){
      const cached=solve(wasm,s,'Survival',profile);
      const fresh=solve(wasm,s,'Survival',{...profile,reuse:false});
      assert.deepEqual(cached.candidates,fresh.candidates);
      assert.equal(cached.cost,fresh.cost);
      assert.deepEqual(cached.continuation,fresh.continuation);
    }
    const proof=prove(game,s,solve(wasm,s,'Survival',on));
    assert.ok(proof);
    for(let i=0;i<proof.commands.length;i++){
      assert.equal(execute(game,proof,i),i===proof.commands.length-1?"locked":"moved");
    }
  }
});

test('Climb prices the approach to the next wave only once it reaches four rows',()=>{
  const field=observe(new Round('climb',1265001),5);
  const wave={...field,warning:{in:8,rows:4}};
  const config=strength('Survival','strong','climb','Survival',5);
  const ask=(state,options=config)=>requestArgs(state,'Survival',options);
  assert.equal(ask(field)[13],18);
  const request=ask(wave);
  assert.equal(request[13],17);
  for(const change of [
    {warning:null},{warning:{in:8,rows:3}},{warning:{in:9,rows:4}},
    {queue:field.queue.slice(0,5)},{incoming:2},{deliveries:[0,1,0,0,0]},{dig:true}
  ]) assert.notEqual(ask({...wave,...change})[13],17);
  for(const options of [
    strength('Survival','quick','climb','Survival',5),
    strength('Survival','max','climb','Survival',5),
    strength('Survival','strong','climb','Spin',5),
    strength('Survival','strong','torrent','Survival',5),
    {...config,priceTucks:false},{...config,adaptive:false},{...config,continuations:false}
  ]) assert.notEqual(ask(wave,options)[13],17);
  for(const [slot,value] of [[10,1],[11,9],[12,3],[16,0],[17,0],[19,0],[20,0]]){
    const testArgs=request.slice();testArgs[slot]=value;
    assert.equal(wasm.plan(field.rows,field.garbage,field.queue,testArgs,0).length,0);
  }
  assert.equal(wasm.plan(field.rows,field.garbage,field.queue.slice(0,5),request,0).length,0);
  const search=(input,reuse)=>solve(wasm,input,'Survival',{...config,reuse});
  const reset=search(wave,false);
  assert.equal(reset.width,64);
  assert.equal(search(field,true).width,24);
  for (const input of [field,wave,wave,field]) {
    const live=search(input,true), expected=search(input,false);
    assert.deepEqual(live.candidates,expected.candidates);
    assert.equal(live.cost,expected.cost);
  }
});

// A known seventh piece can be shown. The next draw cannot.
test('a zero-preview Blind hint includes the deduced seventh with a full hold', () => {
  const {projectLine} = require('../src/modules/wasm/Proof.ts');
  const seen = new Set();
  for (let seed = 1; seed <= 48 && seen.size < 7; seed++) {
    const game = new Round('blind', seed);
    const state = game.state;
    game.apply('hold', 'player');
    for (let i = 0; i < 4; i++) {
      game.apply(i%2 ? 'move_to_left' : 'move_to_right', 'player');
      game.apply('hard_drop', 'player');
    }
    const last = state.nextTetrominoQueue[0].typeKey;
    if (seen.has(last)) continue;
    seen.add(last);
    for (const key of ['0', '1']) {
      Object.defineProperty(state.nextTetrominoQueue, key, {
        get() { assert.fail('read hidden preview'); }, configurable:true,
      });
    }
    Object.defineProperty(state, 'currentBag', {
      get() { assert.fail('read private bag'); }, configurable:true,
    });
    const input = observe(game,0);
    const before = structuredClone(input);
    assert.equal(input.queue.length,1);
    assert.equal(input.bag,1 << TETROMINO_KEYS.indexOf(last));
    assert.ok(input.held>=0);
    for (const quality of ['strong','max']) {
      const config = strength('Survival',quality,'blind','Survival',0);
      const ordinary = solve(wasm,input,'Survival',config);
      const hint = solve(wasm,input,'Survival',{...config,showLine:true});
      assert.equal(hint.deduced,last);
      assert.equal(hint.line?.length,2);
      assert.deepEqual(hint.candidates,ordinary.candidates);
      const proof = prove(game,input,hint);
      assert.ok(proof);
      const steps = projectLine(proof);
      assert.equal(steps.length,2);
      assert.deepEqual(steps.map(s=>s.target),hint.line);
      assert.deepEqual(input,before);
      assert.equal(state.totalPiecesPlaced,4);
    }
  }
  assert.equal(seen.size,7);
});
