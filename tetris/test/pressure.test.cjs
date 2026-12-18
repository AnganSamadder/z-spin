const test = require('node:test');
const assert = require('node:assert/strict');
const { Pressure, offense, exchange } = require('../src/modules/logic/Pressure.ts');

test('the public meter warns about the same seven-row wave as blind seed 160048', () => {
  const known = new Pressure('burst', 160048);
  const blind = new Pressure('blind', 160048);
  const packets = [];
  for (let turn = 1; turn <= 589; turn++) {
    assert.equal(blind.warning(turn), null);
    const visible = known.warning(turn);
    if (turn === 588) assert.deepEqual(visible, {in:2, rows:7});
    const count = known.arrive(turn);
    assert.equal(count, blind.arrive(turn));
    if (count) {
      packets.push([turn, count]);
      assert.deepEqual(visible, {in:1, rows:count});
    }
  }
  assert.deepEqual(packets.slice(0,5), [[7,1],[16,2],[21,1],[31,3],[36,5]]);
  assert.deepEqual(packets.at(-1), [589,7]);
  assert.equal(packets.slice(0,-1).reduce((n,[,v])=>n+v,0),248);
});

test('steady schedules rise after the indicated lock', () => {
  for (const [mode, every, amount] of [['pulse',10,2],['surge',10,4],['flood',8,4]]) {
    const pressure = new Pressure(mode, 77);
    for (let t = 1; t <= 100; t++) {
      const v = pressure.warning(t);
      assert.equal(v.in, every - ((t - 1) % every));
      assert.equal(pressure.arrive(t), t%every===0 ? amount : 0);
    }
  }
  assert.equal(new Pressure('zen',1).warning(1), null);
});

test('battle score rewards difficult clears and limits combo attack', () => {
  assert.equal(offense(0, false, false, false, 0), 0);
  assert.equal(offense(4, false, false, true, 1), 5);
  assert.equal(offense(2, true, false, true, 3), 6);
  assert.equal(offense(3, true, false, false, 77), 10);
  assert.equal(offense(4, false, true, false, 1), 10);
});

test('a clear cancels waiting rows and blocks the rest, misses rise up to six', () => {
  assert.deepEqual(exchange(10, 4, true), { canceled:4, sent:0, rise:0, waiting:6 });
  assert.deepEqual(exchange(2, 4, true), { canceled:2, sent:2, rise:0, waiting:0 });
  assert.deepEqual(exchange(10, 0, false), { canceled:0, sent:0, rise:6, waiting:4 });
});

test('Torrent rises five every nine locks and the Climb warning advances at full five-wave boundaries',()=>{
  const {MODES,period,survivalMode}=require('../src/modules/logic/Pressure.ts');
  const {strength}=require('../src/modules/wasm/Planner.ts');
  const {reviewable}=require('../src/modules/wasm/PressureReview.ts');
  for(const [mode,cycle] of [['torrent',9],['climb',8]]){
    const source=new Pressure(mode,23);
    for(let t=1;t<=408;t++){
      const size=mode==='torrent'?5:Math.min(7,2+Math.floor((t-1)/40));
      const expected={in:cycle-(t-1)%cycle,rows:size};
      assert.deepEqual(source.warning(t),expected);
      if(t%cycle===0) {
        const branch=source.clone();
        assert.equal(branch.arrive(t),size);
        assert.deepEqual(source.warning(t),expected);
      }
      assert.equal(source.arrive(t),t%cycle===0?size:0);
    }
    assert.ok(Object.hasOwn(MODES,mode));
    assert.ok(survivalMode(mode)&&reviewable(mode));
    assert.equal(period(mode),cycle);
    assert.deepEqual(strength('Survival','strong',mode),{...strength('Survival','strong','flood'),priceTucks:true});
    assert.deepEqual(strength('Survival','max',mode),{...strength('Survival','max','flood'),width:112,priceTucks:true});
  }
});
