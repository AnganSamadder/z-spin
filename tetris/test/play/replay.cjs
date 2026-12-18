const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scenario, begin, click, text, download } = require('./release.cjs');
const { Match, Replay } = require('../../src/modules/logic/Match.ts');
const { Playback } = require('../../src/modules/logic/Playback.ts');

scenario('Live duel replays and branches during the pause after the last input', async (page) => {
  // Reproduce the playtest without racing the opponent worker.
  const original = new Match('rush', 411001);
  original.time = 32;
  original.act(0, 'hard_drop', 'player');
  original.time = 128;
  await click(page, 'replays');
  await page.locator('#fileInput').setInputFiles({
    name: 'live.zspin',
    mimeType: 'application/json',
    buffer: Buffer.from(original.export()),
  });
  await page.locator('#replayDialog').waitFor({ state: 'hidden' });
  await page.clock.runFor(16);
  await click(page, 'replayPlay');
  await page.clock.runFor(64);
  assert.equal(await text(page, 'position'), '1 / 1');
  assert.equal(await page.locator('#replayPlay').getAttribute('aria-label'), 'Pause replay');
  await click(page, 'takeOver');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('p');
  const branch = await download(page);
  assert.deepEqual(branch.actions.slice(0, 1), original.actions);
  assert.equal(branch.actions[1][0], 64);
  assert.equal(Replay.read(JSON.stringify(branch)).locks.length, 2);
});

test('A packet sent by the last piece arrives only after one second of replay time', () => {
  const game = new Match('rush', 411037);
  for (const commands of [
    ['hold', 'move_to_left'],
    ['move_to_left', 'rotate_ccw'],
    ['hold', 'move_to_right'],
    [],
    ['move_left', 'soft_drop', 'rotate'],
  ]) {
    game.time += 50;
    for (const command of [...commands, 'hard_drop']) game.act(0, command, 'player');
  }
  assert.equal(game.rounds[1].transit.total, 2);
  game.time = 1500;
  const view = new Playback(Replay.read(game.export()));
  view.toggle();
  view.update(1249);
  assert.equal(view.position.rounds[1].incoming, 0);
  view.update(1);
  assert.equal(view.position.rounds[1].incoming, 2);
  view.update(250);
  assert.equal(view.position.export(), game.export());
});

scenario('A compact Duel resumes with the rival waiting and saves the completed turn', async page => {
  const { compact, pack } = require('../../src/modules/logic/Compact.ts');
  const m = new Match('battle', 445115, 1);
  m.time = 50;
  m.act(1, 'hard_drop', 'engine');
  const data = JSON.parse(m.export());
  data.version = 3;
  data.actions = compact(1, pack(m.actions, 0, 1).raw, m.mode, m.time);
  await click(page, 'replays');
  await page.locator('#fileInput').setInputFiles({
    name: 'duel.zspin', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.locator('#replayDialog').waitFor({ state: 'hidden' });
  await page.clock.runFor(16);
  await page.locator('#timeline').press('End');
  await page.clock.runFor(16);
  await click(page, 'takeOver');
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(16);
  const branch = await download(page);
  assert.equal(branch.version, 3);
  assert.deepEqual(branch.actions[0], m.actions[0]);
  assert.equal(Replay.read(JSON.stringify(branch)).seek(2).winner, 'draw');
});

scenario('a long run remains playable in Recent runs after reloading the page', async page => {
  const m = new Match('zen', 440503);
  for (let i=0;i<24000;i++) {
    m.time+=4;
    m.act(0,i%2?'move_right':'move_left','player');
  }
  m.act(0,'hard_drop','player');
  const data=m.export();
  assert.ok(data.length>600000);
  await click(page,'replays');
  await page.locator('#fileInput').setInputFiles({
    name:'long-run.zspin',mimeType:'application/json',buffer:Buffer.from(data),
  });
  await page.locator('body[data-state=replay]').waitFor();
  await page.locator('#timeline').press('End');
  await page.locator('#position').getByText('1 / 1',{exact:true}).waitFor();
  await click(page,'takeOver');
  await page.keyboard.press('r');
  await click(page,'replays');
  const row=page.locator('#recentRuns .replayRow').first();
  await row.waitFor();
  assert.doesNotMatch(await row.textContent(),/Only in this tab/);
  await page.reload();
  await page.locator('body[data-state=demo]').waitFor();
  await click(page,'replays');
  await row.getByRole('button',{name:'Review'}).click();
  await page.locator('body[data-state=replay]').waitFor();
  await page.locator('#timeline').press('End');
  await page.locator('#position').getByText('1 / 1',{exact:true}).waitFor();
  const recent=await page.evaluate(()=>JSON.parse(localStorage.getItem('zspin.runs.v2')).recent[0]);
  assert.ok(recent.data.length<100000);
  const film=Replay.read(recent.data);
  assert.deepEqual(film.seek(m.actions.length).actions,m.actions);
}, { clock:false });

scenario('Returning from a ghost race keeps the original piece’s remaining lock delay', async page => {
  await begin(page, 'zen', 1540010);
  await page.clock.runFor(16);
  await page.keyboard.press('r');
  await page.keyboard.press('ArrowDown');
  await page.clock.runFor(448);
  await page.keyboard.press('p');
  await click(page, 'replays');
  await click(page, 'tryRace');
  await page.locator('#screenAction').filter({hasText:'Start race'}).waitFor();
  await click(page, 'screenAction');
  await page.clock.runFor(176);
  await page.keyboard.press('p');
  await click(page, 'backToRecording');
  await page.clock.runFor(16);
  await click(page, 'exitReplay');
  await page.clock.runFor(16);
  assert.equal(await text(page, 'seedLabel'), 'Seed 1540010');
  assert.equal(await text(page, 'screenTitle'), 'Paused');
  await page.keyboard.press('p');
  await page.clock.runFor(48);
  assert.equal(await text(page, 'locks'), '0');
  await page.clock.runFor(16);
  assert.equal(await text(page, 'locks'), '1');
});

scenario('pressure review with short queues shows only public moves and a playable test spawn', async (page) => {
  const setNumber = async (id, value) => page.locator('#'+id).evaluate((e,n)=>{
    e.value=String(n);
    for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}));
  },value);
  await begin(page, 'burst', 6120);
  for(let i=0;i<11;i++)await page.keyboard.press('ArrowUp');
  await click(page,'screenReplay');
  for(const n of [0,1,2,5]){
    await click(page,'settings');
    await setNumber('setting-nextQueueSize',n);
    await click(page,'saveSettings');
    await click(page,'reviewPressure');
    await page.locator('#pressureResult').waitFor();
    assert.equal(await text(page,'pressureHorizon'),n?'Room after two moves':'Room after one move');
    assert.match(await page.locator('#pressureChart').getAttribute('aria-label'),n?/Two-move/:/One-move/);
    assert.equal(await page.locator('#twoCapacity').isVisible(),n>0);
    assert.equal(await page.locator('#reviewTwo').isVisible(),n>0);
    await setNumber('pressureTurn',11);
    assert.doesNotMatch(await text(page,'pressureResult'),/undefined|NaN/);
    await setNumber('pressureTurn',1);
    if(n)await click(page,'reviewTwo');
    assert.match(await text(page,'pressureReadout'),/1 \/ 11 · 7 rows/);
    assert.equal(await page.locator('#pressureFields canvas').count(),n?3:2);
    assert.ok(await page.locator('#practicePressure').isVisible());
    if(n<=1){
      assert.match(await text(page,'pressureRoute'),/Practice tests the [IOTSZJL] spawn/);
      await click(page,'practicePressure');
      await page.locator('body[data-mode=lab]').waitFor();
      assert.equal(await text(page,'waveAmount'),'+7 rows');
      await page.keyboard.press('p');
      await click(page,'backToRecording');
      await page.locator('body[data-state=replay]').waitFor();
      assert.equal(await text(page,'position'),'0 / 11');
    } else {
      if(n===5)assert.doesNotMatch(await text(page,'pressureRoute'),/Practice tests/);
      await page.keyboard.press('Escape');
    }
  }
}, {clock:false,viewport:{width:390,height:790}});

scenario('jump to a replay piece by number, inspect its result and take over before it', async page=>{
  await begin(page,'burst',6120);
  for(let i=0;i<11;i++)await page.keyboard.press('ArrowUp');
  await page.clock.runFor(32);
  await click(page,'screenReplay');
  await page.clock.runFor(32);
  await page.getByRole('button',{name:/Jump in replay.*0 \/ 11/}).click();
  const target=page.getByRole('textbox',{name:'Go to piece'});
  await target.waitFor();
  assert.ok(await target.evaluate(el=>el===document.activeElement&&el.selectionStart===0&&el.selectionEnd===1));
  assert.equal(await target.inputValue(),'1');
  for(const bad of ['','0','-2','7.2','1e1','12','1,1']){
    await target.fill(bad);
    await target.press('Enter');
    assert.equal(await target.getAttribute('aria-invalid'),'true');
    assert.match(await text(page,'jumpError'),/1.+11/);
    assert.equal(await text(page,'position'),'0 / 11');
  }
  await target.fill('11');
  await click(page,'jumpAfter');
  await page.clock.runFor(32);
  assert.equal(await text(page,'position'),'11 / 11');
  assert.ok(await page.locator('#takeOver').isDisabled());
  await page.keyboard.press('j');
  await target.waitFor();
  assert.ok(await target.evaluate(e=>e===document.activeElement));
  assert.equal(await target.inputValue(),'11');
  await target.fill('9');
  await target.press('Enter');
  await page.clock.runFor(32);
  assert.equal(await text(page,'position'),'8 / 11');
  assert.ok(await page.locator('#field').evaluate(e=>e===document.activeElement));
  await click(page,'takeOver');
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(32);
  assert.equal(await text(page,'locks'),'9');
},{viewport:{width:360,height:720}});
