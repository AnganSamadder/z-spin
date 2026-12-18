'use strict';
const assert = require('node:assert/strict');
const { scenario, click, saved, text, begin } = require('./release.cjs');

function newTab(page) {
  const origin = page.url();
  return async hash => {
    await page.goto('about:blank');
    await page.goto(origin + hash);
  };
}

scenario('Open a shared position at the lost piece, then explore three paired endings', async page => {
  const open = newTab(page);
  await open('#last-drop');
  await page.locator('body[data-state=paused] #screenAction').waitFor();
  assert.equal(await text(page, 'screenAction'), 'Play piece 55');
  assert.equal(await text(page, 'locks'), '54');
  await click(page, 'screenAction');
  // An in-page link must not restart play or interrupt a run.
  await page.evaluate(() => { location.hash = 'save-the-t'; });
  await page.locator('body[data-state=playing]').waitFor();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('x');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => document.querySelector('#locks').textContent === '55');
  assert.ok(await page.locator('#screen').isHidden());
  assert.ok(await page.locator('#comparisonDialog').isHidden());
  for (const [hash, turn] of [['#save-the-t', 92], ['#hold-on-42', 41], ['#turn-on-94', 93]]) {
    await open(hash);
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(Number((await text(page, 'pairCount')).split(' ')[0]), turn);
  }
}, { clock: false });

scenario('Play the million-piece escape from its link and from the highlights', async page => {
  const open = newTab(page);
  await open('#piece-614696');
  await page.locator('body[data-state=replay] #takeOver').waitFor();
  assert.equal(await text(page, 'position'), '0 / 1');
  await click(page, 'takeOver');
  await page.locator('body[data-state=playing]').waitFor();
  for (const key of ['ArrowLeft', 'z', 'ArrowUp']) await page.keyboard.press(key);
  await page.locator('body[data-state=ended]').waitFor();
  assert.equal(await text(page, 'screenTitle'), 'Escaped!');
  await click(page, 'replays');
  await page.selectOption('#highlightExample', 'flood');
  await click(page, 'showExample');
  await page.locator('body[data-state=replay] #takeOver').waitFor();
  assert.equal(await text(page, 'position'), '0 / 1');
  await click(page, 'forward');
  await page.waitForFunction(() => document.querySelector('#position').textContent === '1 / 1');
}, { clock: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

scenario('A shared highlight only opens a named built-in recording', async page => {
  const open = newTab(page);
  const original = await saved(page);
  for (const hash of ['#z-spin', '#twists', '#t-spin']) {
    await open(hash);
    await page.locator('body[data-state=replay] #takeOver').waitFor();
    assert.equal(await page.locator('#takeOver').isEnabled(), true);
  }
  for (const hash of ['#last-drop/other', '#heading', '#my-blind', '#__proto__']) {
    await open(hash);
    await page.locator('body[data-state=demo]').waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.deepEqual(await saved(page), original);
  }
}, { clock: false });

scenario('A shared recording yields to changing the selection or closing the menu', async page => {
  const open = newTab(page);
  // Hold the first response until after the user has done something else.
  // Intercept both the site's HTTP resource and the offline copy's data URL.
  await page.addInitScript(() => {
    const read = window.fetch;
    window.fetch = async function (...args) {
      const response = await read.apply(this, args);
      if (!document.querySelector('#replayDialog[open]') || window.finishRead) return response;
      const body = await response.text();
      const gate = new Promise(resolve => { window.finishRead = resolve; });
      await gate;
      return new Response(body);
    };
  });
  for (const dismiss of [false, true]) {
    await open('#z-spin');
    await page.waitForFunction(() => !!window.finishRead);
    assert.equal(await page.inputValue('#highlightExample'), 'zspin');
    if (dismiss) {
      await page.keyboard.press('Escape');
      await page.locator('#replayDialog').waitFor({ state: 'hidden' });
      await click(page, 'replays');
    }
    await page.selectOption('#highlightExample', 'triple');
    await page.evaluate(async () => {
      window.finishRead();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.ok(await page.locator('#replayDialog[open]').isVisible());
    assert.equal(await text(page, 'replayError'), '');
    await click(page, 'showExample');
    await page.locator('body[data-state=replay]').waitFor();
  }
}, { clock: false });

scenario('A shared position takes precedence over a personal ghost without replacing it', async page => {
  const open = newTab(page);
  await begin(page, 'burst', 2);
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowUp');
  await page.locator('body[data-state=ended]').waitFor();
  const original = await saved(page);
  assert.ok(original.finishes.length);
  await open('#last-drop');
  await page.locator('body[data-state=paused] #screenAction').waitFor();
  assert.equal(await text(page, 'screenAction'), 'Play piece 55');
  assert.equal(await text(page, 'locks'), '54');
  assert.deepEqual(await saved(page), original);
}, { clock: false });

scenario('Study both escapes on 55 and retry against the losing move, even at the end of the lesson', async page => {
  const old=await saved(page);
  const frame=()=>page.clock.runFor(32);
  const tap=async id=>{await click(page,id);await frame();};
  await tap('replays');
  await page.selectOption('#comparisonExample','exits');
  assert.match(await text(page,'comparisonGoal'),/55/);
  await tap('exampleCompare');
  await page.locator('#comparisonDialog[open]').waitFor();
  assert.equal(await text(page,'pairCount'),'54 / 63');
  assert.equal(await text(page,'pairTitle'),'Two ways out');
  assert.match(await page.locator('#pairA').getAttribute('aria-label'),/I outline/);
  assert.match(await page.locator('#pairB').getAttribute('aria-label'),/O outline/);
  await tap('pairNext');
  for(const id of ['pairAStats','pairBStats'])assert.match(await text(page,id),/1 free/);
  assert.match(await text(page,'pairNote'),/seven/i);
  await tap('pairFinish');
  assert.equal(await text(page,'pairCount'),'63 / 63');
  for(const id of ['pairAResult','pairBResult'])assert.equal(await text(page,id),'Alive at 63');
  assert.equal(await text(page,'pairGuide'),'Try piece 55');
  await tap('pairGuide');
  assert.equal(await text(page,'screenAction'),'Play piece 55');
  assert.equal(await text(page,'rivalPending'),'Out on piece 55');
  assert.equal(await text(page,'locks'),'54');
  await tap('screenAction');
  for (const input of ['holdPiece','moveLeft','hardDrop']) {
    await page.locator('[data-input='+input+']').tap();
    await frame();
  }
  assert.equal(await text(page,'turnText'),'You +1');
  assert.match(await text(page,'notice'),/beat the ghost/i);
  await tap('mobilePause');
  await tap('backToRecording');
  assert.equal(await text(page,'position'),'54 / 55');
  assert.deepEqual(await saved(page),old);
}, {viewport:{width:390,height:844}, hasTouch:true, isMobile:true});

scenario('The two escapes link can open either surviving continuation without racing',async page=>{
  const open=newTab(page);
  await open('#two-escapes');
  await page.locator('#comparisonDialog[open]').waitFor();
  assert.equal(await text(page,'pairCount'),'54 / 63');
  await click(page,'pairNext');
  await click(page,'pairOpenB');
  await page.locator('body[data-state=replay] #takeOver').waitFor();
  assert.equal(await text(page,'position'),'55 / 63');
  await click(page,'takeOver');
  await page.locator('body[data-state=playing]').waitFor();
  assert.equal(await text(page,'locks'),'55');
}, {clock:false});

scenario('Changing lessons while the losing ghost is loading cannot open a stale comparison',async page=>{
  await page.addInitScript(()=>{
    const fetchFile=window.fetch;
    let reads=0;
    window.fetch=async function(...args){
      const response=await fetchFile.apply(this,args);
      if(!document.querySelector('#replayDialog[open]')||++reads!==3)return response;
      const body=await response.text();
      await new Promise(resolve=>{window.releaseGhost=resolve;});
      return new Response(body);
    };
  });
  await newTab(page)('#two-escapes');
  await page.waitForFunction(()=>!!window.releaseGhost);
  await page.selectOption('#comparisonExample','hold');
  await click(page,'exampleCompare');
  await page.locator('#comparisonDialog[open]').waitFor();
  await page.evaluate(async()=>{
    window.releaseGhost();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  assert.equal(await text(page,'pairTitle'),'One hold, +22 pieces');
  assert.equal(await text(page,'pairGuide'),'Beat A from piece 42');
  await click(page,'pairGuide');
  await page.locator('body[data-state=paused] #screenAction').waitFor();
  assert.equal(await text(page,'locks'),'41');
}, {clock:false});
// Counts include the original twelve Last chance boards. A new page starts on
// the drill, with no auto-play, visible solution or demand for another click.
scenario(
  'One way out keeps the real controls and independent progress on every board',
  async (page) => {
    const cases = require('../fixtures/only-move.json');
    const keys = {
      move_left: ['ArrowLeft'],
      move_right: ['ArrowRight'],
      move_to_right: Array(10).fill('ArrowRight'),
      move_to_left: Array(10).fill('ArrowLeft'),
      rotate: ['x'],
      rotate_ccw: ['z'],
      rotate_180: ['Enter'],
      hold: ['c'],
      soft_drop: ['ArrowDown'],
      hard_drop: ['ArrowUp'],
    };
    const open = newTab(page);
    await open('#only-move');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('ArrowUp');
    await page.locator('body[data-state=ended]').waitFor();
    for (const id of ['playText', 'mobilePlay', 'screenAction']) {
      assert.equal(await text(page, id), 'Retry puzzle');
    }
    for (const id of ['retry', 'mobileRetry']) {
      assert.equal(await page.locator('#' + id).getAttribute('aria-label'), 'Retry puzzle');
    }
    await click(page, 'play');
    await page.locator('body[data-state=playing]').waitFor();
    for (const [i, c] of cases.entries()) {
      assert.equal(await text(page, 'turnText'), 'Puzzle ' + (13 + i));
      assert.equal(await text(page, 'locks'), '0');
      assert.equal(await text(page, 'waveDetail'), 'After this piece');
      if (i === 0)
        await page.evaluate(() => {
          location.hash = 'last-drop';
        });
      for (const cmd of c.commands) for (const key of keys[cmd]) await page.keyboard.press(key);
      await page.locator('body[data-state=ended]').waitFor();
      assert.equal(await text(page, 'screenTitle'), 'Escaped!');
      assert.equal(
        await text(page, 'screenAction'),
        i === cases.length - 1 ? 'First puzzle' : 'Next puzzle',
      );
      await click(page, 'screenReplay');
      await page.locator('body[data-state=replay]').waitFor();
      await page.keyboard.press('j');
      await page.locator('#jumpTurn').waitFor();
      await click(page, 'compareDrops');
      await page.locator('#landingSelect:visible').waitFor();
      assert.equal(await page.locator('#landingSelect option').count(), c.choices);
      await click(page, 'onlySafe');
      assert.equal(await page.locator('#landingSelect option').count(), 1);
      await page.keyboard.press('Escape');
      await page.locator('#landingDialog').waitFor({ state: 'hidden' });
      await click(page, 'exitReplay');
      await page.locator('body[data-state=ended]').waitFor();
      await click(page, 'screenAction');
    }
    assert.equal(await text(page, 'turnText'), 'Puzzle 1');
    await click(page, 'modes');
    const puzzle = page.locator('#puzzle');
    for (const c of cases) {
      await puzzle.selectOption(String(c.seed));
      assert.equal(
        await text(page, 'puzzleProgress'),
        cases.length +
          ' / ' +
          (12 + cases.length) +
          ' solved · ' +
          cases.length +
          ' solo · Solved solo',
      );
    }
  },
  { clock: false },
);
scenario(
  'Same four cells teaches the spin one input at a time, then gives you the board',
  async (page) => {
    const open = newTab(page);
    await open('#same-cells');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairTitle'), 'Same four cells');
    assert.equal(await text(page, 'pairCount'), '0 / 6');
    assert.equal(await text(page, 'pairBStats'), 'Ready');
    assert.match(await page.locator('#pairA').getAttribute('aria-label'), /T outline/);
    assert.equal(await page.locator('#pairSpeed').getAttribute('aria-label'), 'Inputs per second');
    for (const name of ['Hold', 'Turn left', 'Soft drop']) {
      await click(page, 'pairNext');
      for (const id of ['pairAStats', 'pairBStats']) assert.equal(await text(page, id), name);
    }
    await click(page, 'pairNext');
    assert.equal(await text(page, 'pairAResult'), 'Single');
    assert.match(await text(page, 'pairBStats'), /180°/);
    await click(page, 'pairPrevious');
    assert(await page.locator('#pairAResult').isHidden());
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairBResult'), 'T-spin');
    assert.equal(
      parseInt(await text(page, 'pairBStats')) - parseInt(await text(page, 'pairAStats')),
      100,
    );
    assert.match(await text(page, 'pairNote'), /three corners/);
    await click(page, 'pairSplit');
    assert.equal(await text(page, 'pairCount'), '0 / 6');
    await page.selectOption('#pairSpeed', '6');
    await click(page, 'pairPlay');
    await page.locator('#pairBResult:visible').waitFor();
    await click(page, 'pairGuide');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '0');
    for (const key of ['c', 'z', 'ArrowDown', 'ShiftLeft', 'ShiftLeft', 'ArrowUp'])
      await page.keyboard.press(key);
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'screenTitle'), 'T-spin single!');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'locks'), '0');
    await click(page, 'exitReplay');
    await click(page, 'replays');
    await page.selectOption('#comparisonExample', 'hold');
    await click(page, 'exampleCompare');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(
      await page.locator('#pairSpeed').getAttribute('aria-label'),
      'Comparison pieces per second',
    );
    assert.equal(await page.locator('#pairSpeed').inputValue(), '3');
    assert.equal(await text(page, 'pairSplit'), 'Before 42');
    await click(page, 'pairNext');
    assert.match(await text(page, 'pairCount'), /^42 /);

    await open('#same-cells');
    await click(page, 'pairGuide');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('h');
    for (let step = 0; step < 6; step++) await click(page, 'followHint');
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'screenTitle'), 'T-spin single!');
  },
  { clock: false },
);

scenario(
  'Climb lesson steps through a six-row wave and offers the split as a ghost',
  async (page) => {
    const tick = () => page.clock.runFor(32);
    const tap = async (id) => {
      await click(page, id);
      await tick();
    };
    const old = await saved(page);
    await tap('replays');
    await page.selectOption('#comparisonExample', 'climb');
    assert.match(await text(page, 'comparisonGoal'), /166/);
    await tap('exampleCompare');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairCount'), '165 / 171');
    assert.equal(await text(page, 'pairTitle'), 'Three pieces left');
    assert.match(await text(page, 'pairNote'), /six rows/i);
    assert.match(await page.locator('#pairA').getAttribute('aria-label'), /S outline/);
    assert.match(await page.locator('#pairB').getAttribute('aria-label'), /T outline/);
    await tap('pairNext');
    assert.match(await text(page, 'pairNote'), /one line/);
    await tap('pairNext');
    assert.match(await text(page, 'pairNote'), /column seven/);
    await tap('pairNext');
    assert.equal(await text(page, 'pairAResult'), 'Out at 168');
    assert.match(await text(page, 'pairBStats'), /Needed 6 · Had 7/);
    assert.match(await text(page, 'pairNote'), /one row/);
    await tap('pairSplit');
    assert.equal(await text(page, 'pairCount'), '165 / 171');
    await tap('pairFinish');
    await tap('pairGuide');
    assert.equal(await text(page, 'screenAction'), 'Play piece 166');
    assert.equal(await text(page, 'rivalPending'), 'Out on piece 168');
    await tap('screenAction');
    const press = async (key) => {
      await page.keyboard.press(key);
      await tick();
    };
    const right = async () => {
      await page.keyboard.down('ArrowRight');
      await page.clock.runFor(130);
      await page.keyboard.up('ArrowRight');
    };
    await right();
    await press('ArrowDown');
    await press('x');
    await press('ArrowUp');
    await press('c');
    await right();
    await press('x');
    await press('ArrowUp');
    await press('ArrowDown');
    await press('x');
    await press('ArrowUp');
    assert.equal(await text(page, 'locks'), '168');
    assert.match(await text(page, 'notice'), /beat the ghost/i);
    assert.deepEqual(await saved(page), old);
  },
  { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
);

scenario(
  'Climb lesson opens the same checkpoint from a link and from the middle of a replay',
  async (page) => {
    await newTab(page)('#three-turns');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairCount'), '165 / 171');
    await click(page, 'pairNext');
    await click(page, 'pairOpenB');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'position'), '166 / 171');
    await click(page, 'takeOver');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '166');
  },
  { clock: false },
);

scenario(
  'Four doors tests the ceiling after the wave without moving the replay or saving it',
  async (page) => {
    const old = await saved(page);
    await click(page, 'replays');
    await page.selectOption('#comparisonExample', 'doors');
    await click(page, 'exampleCompare');
    const panel = page.locator('#comparisonDialog[open]');
    await panel.waitFor();
    assert.equal(await text(page, 'pairCount'), '70 / 74');
    assert.equal(await text(page, 'pairGuide'), 'Beat A from piece 71');
    const lesson = panel.locator('.spawn-test');
    assert.ok(await lesson.isHidden());
    await click(page, 'pairNext');
    assert.match(await text(page, 'pairNote'), /51/);
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairAResult'), 'Out at 72');
    assert.equal(await text(page, 'pairBStats'), 'Needed 5 · Had 5');
    const summary = lesson.locator('summary');
    assert.ok(
      await summary.evaluate(
        (s) =>
          s.getBoundingClientRect().bottom <=
          s.closest('dialog').getBoundingClientRect().bottom + 1,
      ),
    );
    await summary.click();
    const status = lesson.locator('[role=status]');
    assert.match(await status.innerText(), /4 of 4 fit/);
    const draws = lesson.locator('.spawn-draws button');
    assert.equal(await draws.count(), 4);
    for (const kind of 'IOJL') {
      const piece = draws.filter({ hasText: kind });
      await piece.click();
      assert.equal(await piece.getAttribute('aria-pressed'), 'true');
      assert.match(
        await lesson.locator('canvas').getAttribute('aria-label'),
        new RegExp(kind + ' fits'),
      );
    }
    await lesson.getByRole('button', { name: 'Add a row' }).click();
    assert.match(await status.innerText(), /overflow/i);
    await lesson.getByRole('button', { name: 'Reset rise' }).click();
    assert.match(await status.innerText(), /4 of 4 fit/);
    assert.equal(await text(page, 'pairCount'), '72 / 74');
    assert.ok(await panel.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    await click(page, 'pairSplit');
    assert.ok(await lesson.isHidden());
    await page.keyboard.press('Escape');
    assert.equal(await lesson.count(), 0);
    assert.deepEqual(await saved(page), old);
  },
  { clock: false, viewport: { width: 320, height: 660 }, hasTouch: true, isMobile: true },
);

scenario(
  'Four doors opens by link and its spawn forecast follows the selected hint landing',
  async (page) => {
    await click(page, 'settings');
    for (const [key, value] of [
      ['nextQueueSize', '1'],
      ['gravityValue', '0'],
    ]) {
      await page.locator('#setting-' + key).evaluate((e, value) => {
        e.value = value;
        for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles: true }));
      }, value);
    }
    await click(page, 'saveSettings');
    // Load the paired replay before taking over at the common checkpoint.
    await newTab(page)('#four-doors');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairCount'), '70 / 74');
    await click(page, 'pairOpenA');
    await page.locator('body[data-state=replay]').waitFor();
    await click(page, 'takeOver');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '70');
    await page.selectOption('#profile', 'Survival');
    await page.locator('input[name=quality][value=quick]').locator('..').click();
    await click(page, 'wasmDebugBtn');
    await page.locator('#followHint:enabled').waitFor();
    await click(page, 'debugModeBtn');
    const lesson = page.locator('#analysisDialog[open] .spawn-test');
    const at = page.locator('#hintPlan .plan-order button');
    await lesson.locator('summary').click();
    const status = lesson.locator('[role=status]');
    assert.match(await status.innerText(), /T fits/);
    assert.match(await lesson.locator('summary').innerText(), /71/);
    await at.nth(1).click();
    assert.match(await lesson.locator('summary').innerText(), /72/);
    assert.match(await status.innerText(), /4 of 4 fit/);
    await lesson.getByRole('button', { name: 'Add a row' }).click();
    assert.match(await status.innerText(), /overflow/i);
    await at.first().click();
    assert.match(await status.innerText(), /T fits/);
    assert.equal(await text(page, 'locks'), '70');
    await click(page, 'followPlan');
    let n = 0;
    while (await page.locator('#hintBar').isVisible()) {
      assert.ok(++n < 30);
      await click(page, 'followHint');
    }
    assert.equal(await text(page, 'locks'), '72');
    assert.equal(await page.locator('body').getAttribute('data-state'), 'playing');
  },
  { clock: false },
);

scenario(
  'No way down compares entrances, resets the forecast and lets you play the fork',
  async (page) => {
    const old = await saved(page);
    await newTab(page)('#no-way-down');
    const panel = page.locator('#comparisonDialog[open]');
    await panel.waitFor();
    assert.equal(await text(page, 'pairCount'), '336 / 340');
    assert.equal(await text(page, 'pairTitle'), 'No way down');
    const test = panel.locator('.spawn-test');
    assert.ok(await test.isHidden());
    await click(page, 'pairNext');
    assert.match(await test.locator('summary').innerText(), /337/);
    await test.locator('summary').click();
    await test.locator('.spawn-path:visible').waitFor();
    const result = test.locator('[role=status]');
    assert.match(await result.innerText(), /4 of 5 fit/);
    assert.match(await result.innerText(), /J fits/);
    assert.match(await result.innerText(), /No visible landing/);
    const choice = (name) => test.getByRole('button', { name, exact: true });
    await choice('B · Turn').click();
    assert.match(await result.innerText(), /5 of 5 fit/);
    assert.match(await result.innerText(), /Turn 180° → Drop/);
    assert.equal(await choice('B · Turn').getAttribute('aria-pressed'), 'true');
    const diagram = test.locator('canvas');
    const before = await diagram.evaluate((c) => c.toDataURL());
    await choice('Show landing').click();
    assert.match(await diagram.getAttribute('aria-label'), /J landing.*row 1.*4, 5, 6.*row 2.*6/i);
    assert.match(await result.innerText(), /Clears 1 line/);
    assert.notEqual(await diagram.evaluate((c) => c.toDataURL()), before);
    await choice('Show entry').click();
    assert.equal(await diagram.evaluate((c) => c.toDataURL()), before);
    await choice('Show landing').click();
    await choice('Add a row').click();
    assert.match(await result.innerText(), /overflow/i);
    assert.doesNotMatch(await result.innerText(), /→/);
    assert.equal(await choice('Show entry').count(), 0);
    assert.equal(await choice('Show landing').count(), 0);
    await choice('Reset rise and piece').click();
    assert.match(await result.innerText(), /Turn 180° → Drop/);
    assert.equal(await diagram.evaluate((c) => c.toDataURL()), before);
    await choice('A · Slide').click();
    assert.equal(await choice('Show landing').count(), 0);
    await choice('I blocked').click();
    assert.match(await result.innerText(), /Blocked column/);
    assert.doesNotMatch(await result.innerText(), /No visible landing/);
    await choice('Reset rise and piece').click();
    assert.match(await result.innerText(), /No visible landing/);
    assert.equal(await text(page, 'pairCount'), '337 / 340');
    assert.ok(await panel.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairAResult'), 'Out at 338');
    await click(page, 'pairNext');
    await click(page, 'pairNext');
    assert.match(await text(page, 'pairNote'), /340/);
    await click(page, 'pairSplit');
    assert.ok(await test.isHidden());
    await click(page, 'pairGuide');
    await page.locator('body[data-state=paused]').waitFor();
    assert.equal(await text(page, 'screenAction'), 'Play piece 337');
    assert.equal(await text(page, 'locks'), '336');
    assert.equal(await test.count(), 0);
    assert.deepEqual(await saved(page), old);
  },
  { clock: false, viewport: { width: 320, height: 680 }, hasTouch: true, isMobile: true },
);

scenario(
  'No way down reaches the same move through replay analysis and can reproduce it live',
  async (page) => {
    await click(page, 'replays');
    await page.selectOption('#comparisonExample', 'ceiling');
    await click(page, 'exampleCompare');
    await page.locator('#comparisonDialog[open]').waitFor();
    await click(page, 'pairNext');
    await click(page, 'pairOpenB');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'locks'), '337');
    await page.keyboard.press('j');
    const panel = page.locator('#analysisDialog[open] .spawn-test');
    await panel.locator('summary').click();
    await panel.locator('.spawn-path:visible').waitFor();
    assert.match(await panel.locator('[role=status]').innerText(), /Turn 180° → Drop/);
    await page.keyboard.press('Escape');
    await click(page, 'takeOver');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('ShiftLeft');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '338' }).waitFor();
    assert.equal(await text(page, 'locks'), '338');
    assert.ok(await page.locator('body[data-state=playing]').count());
  },
  { clock: false },
);
