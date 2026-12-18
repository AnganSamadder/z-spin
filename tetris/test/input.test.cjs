const test = require('node:test');
const assert = require('node:assert/strict');
const { Round } = require('../src/modules/logic/Round.ts');
const { InputHandler, FallClock } = require('../src/modules/input/InputHandler.ts');
const { preferences, rebind, load, save, formatKey } = require('../src/modules/input/Settings.ts');

test('settings preserve legacy controls, instant soft drop and old strategy names',()=>{
  const p=preferences({sdf:null,aiStrategy:'NineZero',nextQueueSize:2,keybinds:{holdPiece:['KeyU','Space']}});
  assert.equal(p.sdf,0);
  assert.equal(p.profile,'NineZero');
  assert.equal(p.nextQueueSize,2);
  assert.deepEqual(p.keybinds.holdPiece,['KeyU','Space']);
  assert.deepEqual(p.keybinds.hardDrop,['ArrowUp','KeyW']);
  assert.equal(preferences({profile:'__proto__',das:-4,pps:999}).profile,'Survival');
  assert.equal(preferences({gravityValue:NaN}).gravityValue,500);
  assert.equal(preferences({masterVolume:Infinity}).masterVolume,.7);
  assert.ok(preferences({das:-4,pps:999}).pps<=30);
  assert.equal(formatKey('KeyX'),'X');
  assert.equal(formatKey('ArrowDown'),'↓');
});

test('rebinding avoids conflicts, keeps one control and round-trips through storage',()=>{
  const p=preferences();
  assert.ok(rebind(p,'moveLeft',0,'KeyX'));
  assert.ok(rebind(p,'moveLeft',0,'Escape'));
  assert.equal(rebind(p,'moveLeft',0,'KeyG'),null);
  assert.equal(rebind(p,'moveLeft',1,'-'),null);
  assert.ok(rebind(p,'moveLeft',0,'-'));
  const store = {setItem(_,s){this.value=s;},getItem(){return this.value;}};
  assert.ok(save(p,store));
  assert.deepEqual(load(store),p);
  store.value='{';
  assert.deepEqual(load(store),preferences());
  assert.equal(save(p,{setItem(){throw new Error('disabled');}}),false);
  assert.deepEqual(load({getItem(){throw new Error('unavailable');}}),preferences());
});

test('DAS repeats in the most recent direction and stops on release or blur',()=>{
  const p=preferences({das:90,arr:0});
  const events=[];
  const keys=new InputHandler(p,(cmd,repeat)=>events.push([cmd,repeat]));
  keys.press('ArrowLeft','moveLeft');
  keys.press('ArrowLeft','moveLeft');
  keys.update(89);
  assert.deepEqual(events,[['move_left',false]]);
  keys.update(1);
  assert.deepEqual(events.at(-1),['move_to_left',true]);
  keys.press('KeyD','moveRight');
  keys.update(91);
  assert.deepEqual(events.at(-1),['move_to_right',true]);
  keys.release('KeyD');
  keys.update(100);
  assert.deepEqual(events.at(-1),['move_to_left',true]);
  keys.releaseAll();
  const n=events.length;
  keys.update(100);
  assert.equal(events.length,n);
});

test('ARR, directional delay and soft drop use elapsed time, not key autorepeat',()=>{
  const p=preferences({das:70,arr:20,dcd:40,sdf:10,gravityValue:500});
  const out=[];
  const keys=new InputHandler(p,cmd=>out.push(cmd));
  keys.press('ArrowLeft','moveLeft');
  keys.update(110);
  assert.equal(out.length,4);
  keys.delay();
  keys.update(39);
  assert.equal(out.length,4);
  keys.releaseAll();
  keys.press('ArrowDown','softDrop');
  keys.update(100);
  assert.deepEqual(out.slice(-3),['soft_step','soft_step','soft_step']);
});

test('gravity, stationary lock delay and grounded resets share one clock',()=>{
  const round=new Round('zen',1);
  const clock=new FallClock();
  const issue=cmd=>round.apply(cmd,'clock');
  const start=round.state.currentTetromino.y;
  clock.update(round,300,500,false,issue);
  assert.equal(round.state.currentTetromino.y,start);
  clock.update(round,200,500,false,issue);
  assert.equal(round.state.currentTetromino.y,start+1);
  round.apply('soft_drop');
  clock.update(round,499,500,false,issue);
  assert.equal(round.state.totalPiecesPlaced,0);
  round.apply('move_left');
  clock.update(round,12,500,false,issue);
  assert.equal(round.state.totalPiecesPlaced,0);
  clock.update(round,488,500,false,issue);
  assert.equal(round.state.totalPiecesPlaced,1);
  assert.ok(round.last.lock);
  const y=round.state.currentTetromino.y;
  clock.update(round,400,500,false,issue);
  assert.equal(round.state.currentTetromino.y,y);
});

test('zero gravity stays still in flight, and grounded manipulation has a real limit',()=>{
  const round=new Round('zen',13);
  const clock=new FallClock();
  const issue=cmd=>round.apply(cmd,'clock');
  const start=round.state.currentTetromino.y;
  clock.update(round,10000,0,false,issue);
  assert.equal(round.state.currentTetromino.y,start);
  round.apply('soft_drop');
  for(let i=0;i<15;i++){
    round.apply(i%2?'move_right':'move_left');
    clock.update(round,1,0,false,issue);
  }
  assert.equal(round.state.totalPiecesPlaced,1);
});

test('horizontal and soft repeats start at their own presses, even across a late frame',()=>{
  const out=[];
  const take=()=>out.splice(0);
  const keys=new InputHandler(preferences({das:90,arr:20,dcd:40,sdf:10}),cmd=>out.push(cmd));
  keys.press('ArrowLeft','moveLeft',195);
  keys.press('ArrowDown','softDrop',198);
  keys.update(100,200);
  assert.deepEqual(take(),['move_left','soft_step']);
  keys.update(48,248);
  assert.deepEqual(take(),['soft_step']);
  keys.press('KeyX','rotateCW',262);
  keys.update(50,298);
  assert.deepEqual(take(),['rotate','soft_step']);
  keys.update(4,302);
  keys.update(20,322);
  assert.deepEqual(take(),['move_left','move_left']);
  keys.press('ArrowRight','moveRight',323);
  keys.release('ArrowDown',324);
  keys.release('ArrowRight',337);
  keys.update(100,422);
  assert.deepEqual(take(),['move_right']);
  keys.update(5,427);
  assert.deepEqual(take(),['move_left']);
});

test('after-turn delay retains the existing 100 ms movement cap when a display frame is missed',()=>{
  const out=[];
  const keys=new InputHandler(preferences({das:90,arr:20,dcd:200}),cmd=>out.push(cmd));
  keys.press('ArrowLeft','moveLeft',0);
  keys.update(90,90);
  keys.press('KeyX','rotateCW',90);
  out.length=0;
  keys.update(100,590); // 500 ms display gap with movement capped to 100 ms.
  assert.deepEqual(out,[]);
  keys.update(99,689);
  assert.deepEqual(out,[]);
  keys.update(1,690);
  assert.deepEqual(out,['move_left']);
});

test('a failed read never writes defaults over saved controls',()=>{
  const { saveChanges } = require('../src/modules/input/Settings.ts');
  let unreadable=true;
  let stored=JSON.stringify(preferences({keybinds:{hint:['KeyU','-']}}));
  const storage={getItem(){if(unreadable)throw Error('blocked');return stored;},setItem(k,v){stored=v;}};
  assert.equal(saveChanges({muted:true},storage),false);
  unreadable=false;
  assert.equal(load(storage).muted,false);
  assert.equal(saveChanges({muted:true},storage),true);
  assert.equal(load(storage).muted,true);
  assert.equal(load(storage).keybinds.hint[0],'KeyU');
});
