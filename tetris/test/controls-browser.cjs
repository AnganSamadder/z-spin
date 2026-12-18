const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { newPage, withGame } = require('./host.cjs');

const state = page => page.locator('body').getAttribute('data-state');
const text = (page, id) => page.locator('#' + id).textContent();
const click = (page, id) => page.locator('#' + id).click();
const key = (page, code) => page.keyboard.press(code);
const waitState = (page, phase) => page.waitForSelector('body[data-state=' + phase + ']');
const atLocks = (page, n) => page.waitForFunction(
  n => +document.getElementById('locks').textContent === n, n);
const records = page => page.evaluate(() => JSON.parse(localStorage.getItem('zspin.runs.v2')));
const frozenAt = new Date('2026-01-01T00:00:10Z');
const frame = page => page.clock.runFor(16);

function scenario(name, check, { clock = true, ...options } = {}) {
  test(name, { timeout: 30000 }, () => withGame(async (browser, url) => {
    const page = await newPage(browser,{ reducedMotion: 'reduce', ...options });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    if (clock) await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.goto(url);
    await waitState(page, 'demo');
    await check(page);
    assert.deepEqual(errors, []);
    await page.close();
  }));
}

async function mode(page, id, seed = 42) {
  await click(page, 'modes');
  await page.locator('.mode-tile[data-mode=' + id + ']').click();
  if (id !== 'rescue') await page.locator('#seed').fill(String(seed));
  await click(page, 'chooseGame');
  await page.waitForSelector('body[data-state=playing][data-mode=' + id + ']');
}

async function freeze(page) {
  await page.clock.pauseAt(frozenAt);
  await key(page, 'r');
}

async function setRange(page, id, value) {
  await page.locator('#' + id).evaluate((input, value) => {
    input.value = String(value);
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
  }, value);
}

async function configure(page, previews = 5) {
  await click(page, 'settings');
  await setRange(page, 'setting-gravityValue', 0);
  await setRange(page, 'setting-nextQueueSize', previews);
  await click(page, 'saveSettings');
}

async function download(page) {
  await click(page, 'replays');
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'exportGame')]);
  const data = await readFile(await file.path());
  await key(page, 'Escape');
  return JSON.parse(data);
}

async function importRun(page, run) {
  await page.locator('#fileInput').setInputFiles({
    name: run.mode + '-' + run.seed + '.zspin',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(run)),
  });
}

// Dig 10, seed 16. Each group ends in a hard drop. Use real keys throughout.
const solveDig = ['cLz', 'LLLz', 'cR', 'RRRRx', 'cz', 'cRRRRLx', 'xLLLL', 'cDx',
  'cLz', '', 'cRRRR', 'xRRRR', 'LLLT'];
async function playDig(page, pieces) {
  for (const piece of pieces) {
    for (const code of piece + 'U') {
      await page.clock.runFor(32);
      await key(page, ({ L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp',
        D: 'ArrowDown', T: 'ShiftLeft' })[code] || code);
    }
  }
  await frame(page);
}
async function finishDig(page) {
  await playDig(page, solveDig);
  assert.equal(await text(page, 'screenTitle'), 'Complete!');
  assert.equal(await text(page, 'waveAmount'), '10 / 10');
  assert.equal(await text(page, 'score'), '2,758');
}

scenario('Dig 10 measures active elapsed time through a dropped frame and protects manual PBs', async page => {
  await mode(page, 'dig', 16);
  await freeze(page);
  await page.clock.runFor(160);
  await page.clock.fastForward(1840); // one long frame, no pause or backgrounding
  await page.clock.runFor(32);
  await finishDig(page);
  const manual = await records(page);
  const game = JSON.parse(manual.recent[0].data);
  assert.equal(manual.recent[0].assisted, false);
  assert.equal(manual.recent[0].locks, 13);
  assert.equal(game.actions.length, 61);
  assert.equal(game.duration, 2032 + 61 * 32);
  assert.equal(manual.scores.dig, game.duration);
  assert.equal(await text(page, 'best'), 'Your best · 00:03.9');

  await key(page, 'r');
  await key(page, 'h');
  await key(page, 'h');
  await finishDig(page);
  const assisted = await records(page);
  assert.equal(assisted.recent[0].assisted, true);
  assert.ok(JSON.parse(assisted.recent[0].data).duration < game.duration);
  assert.equal(assisted.scores.dig, game.duration);
});

scenario('Pause and settings stop held directions, lock delay and the active clock', async page => {
  await mode(page, 'zen');
  await freeze(page);
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(112);
  await key(page, 'ArrowDown');
  await page.clock.runFor(160);
  await key(page, 'p');
  const before = await text(page, 'time');
  await page.clock.fastForward(4200);
  await configure(page, 0);
  await page.clock.fastForward(2700);
  assert.equal(await state(page), 'paused');
  assert.equal(await text(page, 'time'), before);
  assert.equal(await page.locator('#queue').isHidden(), true);
  assert.equal(await text(page, 'locks'), '0');
  await key(page, 'p');
  await page.clock.runFor(304);
  assert.equal(await text(page, 'locks'), '0');
  await page.clock.runFor(160);
  await page.keyboard.up('ArrowLeft');
  assert.equal(await text(page, 'locks'), '1');
  await click(page, 'settings');
  await page.clock.fastForward(1300);
  await key(page, 'ArrowUp');
  await key(page, 'Escape');
  await page.clock.runFor(160);
  const game = await download(page);
  assert.deepEqual(game.actions.map(a => a[3]), ['move_left', 'move_to_left', 'soft_drop', 'lock']);
  assert.ok(game.duration >= 864 && game.duration <= 912, JSON.stringify(game));
});

scenario('Pausing in a recording after the final input keeps the board and resumes at that time', async page => {
  await mode(page, 'zen');
  await freeze(page);
  await page.clock.runFor(160);
  await key(page, 'ArrowUp');
  await page.clock.runFor(304);
  await key(page, 'p');
  await click(page, 'screenReplay');
  await frame(page);
  await click(page, 'replayPlay');
  await page.clock.runFor(224);
  assert.equal(await text(page, 'position'), '1 / 1');
  await click(page, 'replayPlay');
  await frame(page);
  assert.equal(await page.locator('#replayPlay').getAttribute('aria-label'), 'Play replay');
  await page.clock.runFor(320);
  assert.equal(await text(page, 'position'), '1 / 1');
  assert.equal(await text(page, 'time'), '00:00.2');
  await click(page, 'replayPlay');
  await page.clock.runFor(256);
  assert.equal(await text(page, 'time'), '00:00.4');
  assert.equal(await page.locator('#replayPlay').getAttribute('aria-label'), 'Play replay');
  await click(page, 'replayPlay');
  await frame(page);
  assert.equal(await text(page, 'position'), '0 / 1');
});

scenario('A late read from a closed import cannot replace a new Replays dialog', async page => {
  await mode(page, 'zen');
  await key(page, 'ArrowUp');
  const saved = await download(page);
  await mode(page, 'pulse', 7);
  await key(page, 'ArrowUp');
  const newer = await download(page);
  await page.evaluate(() => {
    const read = File.prototype.text;
    window.pendingReads = [];
    File.prototype.text = async function () {
      const data = await read.call(this);
      await new Promise(resolve => window.pendingReads.push(resolve));
      return data;
    };
  });
  await click(page, 'replays');
  await importRun(page, saved);
  await page.waitForFunction(() => window.pendingReads.length === 1);
  await key(page, 'Escape');
  await click(page, 'replays');
  await page.evaluate(() => {
    window.pendingReads[0]();
    return new Promise(requestAnimationFrame);
  });
  assert.equal(await page.locator('#replayDialog').isVisible(), true);
  assert.equal(await state(page), 'playing');
  assert.equal(await text(page, 'seedLabel'), 'Seed 7');
  await importRun(page, saved);
  await page.waitForFunction(() => window.pendingReads.length === 2);
  await importRun(page, newer);
  await page.waitForFunction(() => window.pendingReads.length === 3);
  await page.evaluate(() => {
    window.pendingReads[1]();
    return new Promise(requestAnimationFrame);
  });
  assert.equal(await page.locator('#replayDialog').isVisible(), true);
  await page.evaluate(() => window.pendingReads[2]());
  await waitState(page, 'replay');
  assert.equal(await text(page, 'seedLabel'), 'Seed 7');
});

scenario('The last checkpoint of an overflow is reviewable without inventing a piece', async page => {
  await configure(page);
  await mode(page, 'zen');
  await key(page, 'ArrowUp');
  for (let i = 0; i < 2; i++) {
    await click(page, 'debugModeBtn');
    await click(page, 'addRows');
  }
  await waitState(page, 'ended');
  await click(page, 'screenReplay');
  await waitState(page, 'replay');
  await page.locator('#timeline').press('End');
  await atLocks(page, 1);
  assert.equal(await page.locator('#takeOver').isDisabled(), true);
  assert.equal(await text(page, 'position'), '1 / 1');
  await click(page, 'back');
  await page.locator('#takeOver:enabled').waitFor();
  await click(page, 'takeOver');
  await waitState(page, 'playing');
  await key(page, 'ArrowUp');
  await atLocks(page, 2);
  const branch = await download(page);
  assert.deepEqual(branch.actions.map(a => a[3]), ['hard_drop', 'hard_drop']);
});

// Let the release bundle create its own real workers. Observe the public messages only.
async function observeJobs(page) {
  await page.evaluate(() => {
    const log = window.workerLog = { jobs: [], done: [], errors: 0 };
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({ data }) => {
          if (data.done) log.done.push(data.id);
        });
        this.addEventListener('error', () => log.errors++);
      }
      postMessage(job, ...args) {
        log.jobs.push({ id: job.id, queue: [...job.input.queue], wave: job.input.warning });
        super.postMessage(job, ...args);
      }
    };
  });
}

async function interceptFirstWorker(page) {
  await observeJobs(page);
  const gate = Promise.withResolvers();
  await page.route('**/planner.worker.js', async route => {
    const fail = await gate.promise;
    if (fail) await route.abort();
    else await route.continue();
  }, { times: 1 });
  return gate.resolve;
}

scenario('Manual takeover discards a late verified answer and leaves a playable next turn', async page => {
  await configure(page);
  await mode(page, 'zen', 1);
  const release = await interceptFirstWorker(page);
  await key(page, 'b');
  await page.waitForFunction(() => window.workerLog.jobs.length === 1);
  await key(page, 'ArrowLeft');
  await key(page, 'ArrowUp');
  release();
  await page.waitForFunction(() => window.workerLog.done.length === 1);
  await atLocks(page, 1);
  await key(page, 'n');
  await atLocks(page, 2);
  await key(page, 'p');
  const saved = await download(page);
  assert.deepEqual(saved.actions.slice(0, 2).map(a => a.slice(2, 4)),
    [['player', 'move_left'], ['player', 'hard_drop']]);
  assert.equal(saved.actions.filter(a => a[2] === 'engine' && a.length === 5).length, 1);
  assert.equal(await state(page), 'paused');
}, { clock: false });

scenario('Taking control during a real engine hold cancels the rest of the route', async page => {
  await configure(page);
  await setRange(page, 'pace', 1);
  await mode(page, 'zen', 1);
  await key(page, 'b');
  await page.locator('#reserve:disabled').waitFor();
  assert.equal(await text(page, 'locks'), '0');
  await key(page, 'ArrowLeft');
  await key(page, 'ArrowUp');
  await atLocks(page, 1);
  await page.waitForFunction(() => document.querySelector('#time').textContent >= '00:01.2');
  const game = await download(page);
  assert.deepEqual(game.actions.map(a => a.slice(2, 4)),
    [['engine', 'hold'], ['player', 'move_left'], ['player', 'hard_drop']]);
}, { clock: false });

scenario('Changing five previews to zero with a hint in flight dispatches only current queue data', async page => {
  await mode(page, 'blind', 160048);
  const release = await interceptFirstWorker(page);
  await key(page, 'h');
  await page.waitForFunction(() => window.workerLog.jobs.length === 1);
  await key(page, 'p');
  await configure(page, 0);
  assert.equal(await state(page), 'paused');
  await key(page, 'p');
  await key(page, 'n');
  release();
  await atLocks(page, 1);
  await page.waitForFunction(() => window.workerLog.done.length === 2);
  const { jobs, done } = await page.evaluate(() => window.workerLog);
  assert.deepEqual(jobs.map(j => j.queue.length), [6, 1]);
  assert.deepEqual(jobs.map(j => j.wave), [null, null]);
  assert.deepEqual(jobs[0].queue.slice(0, 1), jobs[1].queue);
  assert.deepEqual(done, jobs.map(j => j.id));
  assert.equal(await page.locator('#hintBar').isHidden(), true);
  const game = await download(page);
  assert.equal(game.actions.filter(a => a[3] === 'hold').length, 0);
  assert.equal(game.actions.filter(a => a.length === 5).length, 1);
}, { clock: false });

scenario('A missing worker reported after cancellation leaves the manual game running', async page => {
  await mode(page, 'zen');
  const release = await interceptFirstWorker(page);
  await key(page, 'n');
  await page.waitForFunction(() => window.workerLog.jobs.length === 1);
  await key(page, 'ArrowRight');
  release(true);
  await page.waitForFunction(() => window.workerLog.errors === 1);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await state(page), 'playing');
  assert.equal(await text(page, 'notice'), '');
  await key(page, 'n');
  await atLocks(page, 1);
}, { clock: false });

scenario('A silent worker times out without a lock and the real worker can retry', async page => {
  await mode(page, 'zen');
  await freeze(page);
  await page.route('**/planner.worker.js', route => route.fulfill({
    contentType: 'application/javascript', body: 'self.onmessage = () => {};',
  }), { times: 1 });
  const loaded = page.waitForResponse('**/planner.worker.js');
  await key(page, 'n');
  await loaded;
  await page.clock.fastForward(5100);
  assert.equal(await state(page), 'paused');
  assert.equal(await text(page, 'locks'), '0');
  assert.match(await text(page, 'notice'), /stopped responding/);
  await page.clock.resume();
  await key(page, 'p');
  await key(page, 'n');
  await atLocks(page, 1);
});

scenario('A cancelled mobile drag releases the wall shift and a new hold works on the next piece', async page => {
  await configure(page);
  await mode(page, 'zen');
  await freeze(page);
  const right = page.locator('[data-input=moveRight]');
  const { x, y, width, height } = await right.boundingBox();
  const context = page.context();
  const cdp = context.browser().browserType().name() === 'chromium'
    ? await context.newCDPSession(page) : null;
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ id: 4, x: x + width / 2, y: y + height / 2 }],
    });
  } else {
    // Playwright cannot start a touch drag on these engines. Capture a real
    // pointer and dispatch cancel to the captured id before releasing it.
    await right.evaluate(b => b.addEventListener('pointerdown', e => {
      b.dataset.pointer = String(e.pointerId);
    }, { once: true }));
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
  }
  await page.clock.runFor(128);
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  } else {
    const pointerId = Number(await right.getAttribute('data-pointer'));
    assert.ok(Number.isInteger(pointerId));
    await right.dispatchEvent('pointercancel', { pointerId, pointerType: 'mouse' });
  }
  await page.locator('#reserve').tap();
  await frame(page);
  if (!cdp) await page.mouse.up();
  assert.ok(await page.locator('#reserve').isDisabled());
  await page.locator('[data-input=hardDrop]').tap();
  await page.clock.runFor(160);
  await page.locator('#reserve').tap();
  await frame(page);
  const run = await download(page);
  assert.deepEqual(run.actions.map(a => a[3]), ['move_right', 'move_to_right', 'hold', 'hard_drop', 'hold']);
  await cdp?.detach();
}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

scenario('A failed hint cannot spend the last few milliseconds of a grounded Spin lab attempt', async page => {
  await mode(page, 'triple', 1);
  await freeze(page);
  await observeJobs(page);
  await page.route('**/planner.worker.js', route => route.abort(), { times: 1 });
  for (let i = 0; i < 4; i++) await key(page, 'ArrowRight');
  await key(page, 'ArrowDown');
  await page.clock.runFor(496);
  await key(page, 'h');
  await page.waitForFunction(() => window.workerLog.errors === 1, null, { polling: 10 });
  await frame(page);
  assert.match(await text(page, 'notice'), /engine/i);
  assert.equal(await state(page), 'paused');
  assert.equal(await text(page, 'locks'), '0');
  assert.equal((await download(page)).duration, 496);
  await key(page, 'p');
  for (const code of ['ArrowLeft', 'x', 'ArrowUp']) await key(page, code);
  await frame(page);
  assert.equal(await text(page, 'screenTitle'), 'T-spin triple!');
  assert.equal(await text(page, 'score'), '1,216');
});

scenario('Two failed workers in a Duel pause once and a single Resume retries the opponent', async page => {
  await page.clock.pauseAt(frozenAt);
  await observeJobs(page);
  await page.route('**/planner.worker.js', route => route.abort(), { times: 2 });
  await mode(page, 'battle', 123);
  await key(page, 'b');
  await frame(page);
  await page.waitForFunction(() => window.workerLog.errors === 2, null, { polling: 10 });
  await frame(page);
  assert.equal(await state(page), 'paused');
  await key(page, 'p');
  await frame(page);
  assert.equal(await state(page), 'playing');
  await page.clock.resume();
  await key(page, 'ArrowUp');
  await atLocks(page, 1);
  await page.waitForFunction(() => document.querySelector('#stateText').textContent === 'Your turn');
  const record = await download(page);
  assert.deepEqual(record.actions.filter(a => a.length === 5).map(a => a[1]).sort(), [0, 1]);
});

scenario('The PPS readout keeps pace with time between moves when gravity is off', async page => {
  await configure(page);
  await mode(page, 'zen');
  await freeze(page);
  await page.clock.runFor(160);
  await key(page, 'ArrowUp');
  await page.clock.runFor(1600);
  assert.equal(await text(page, 'locks'), '1');
  assert.equal(await text(page, 'time'), '00:01.7');
  assert.equal(await text(page, 'speed'), (1000 / 1760).toFixed(2));
});

test('Saving an assisted run from another tab preserves a newer manual best and replay',
  { timeout: 20000 }, () => withGame(async (browser, url) => {
    const context = await browser.newContext();
    const manual = await context.newPage();
    const practice = await context.newPage();
    for (const page of [manual, practice]) {
      page.setDefaultTimeout(6000);
      await page.goto(url);
      await waitState(page, 'demo');
    }
    await manual.bringToFront();
    await configure(manual);
    await mode(manual, 'zen', 42);
    await key(manual, 'ArrowUp');
    await key(manual, 'r');
    const saved = await records(manual);
    assert.equal(saved.scores.zen, 38);
    await practice.bringToFront();
    await click(practice, 'trySample');
    await key(practice, 'ArrowUp');
    await key(practice, 'r');
    const book = await records(practice);
    assert.equal(book.scores.zen, 38);
    assert.equal(book.recent[0].assisted, true);
    assert.equal(book.recent[1].data, saved.recent[0].data);
    await manual.bringToFront();
    await manual.reload();
    await mode(manual, 'zen', 42);
    assert.equal(await text(manual, 'best'), 'Your best · 38');
    await context.close();
  }));

scenario('Speed and strength controls keep arrow navigation without swallowing Pause and takeover', async page => {
  await configure(page);
  await mode(page, 'zen');
  await freeze(page);
  await key(page, 'b');
  await frame(page);
  assert.equal(await state(page), 'engine');
  const slider = page.locator('#pace');
  await slider.click({ position: { x: 48, y: 8 } });
  const previous = Number(await slider.inputValue());
  await key(page, 'ArrowRight');
  assert.equal(Number(await slider.inputValue()), previous + 1);
  await key(page, 'p');
  await frame(page);
  assert.equal(await state(page), 'paused');
  await key(page, 'p');
  await frame(page);
  await page.locator('#qualities label').first().click();
  await key(page, 'w');
  await frame(page);
  assert.equal(await state(page), 'playing');
  assert.equal(await text(page, 'locks'), '1');
  assert.equal((await download(page)).actions.at(-1)[2], 'player');
});

scenario('Branching an all-manual recording cannot earn a timed PB', async page => {
  await mode(page, 'dig', 16);
  await freeze(page);
  await playDig(page, solveDig.slice(0, -2));
  const run = await download(page);
  await click(page, 'replays');
  await importRun(page, run);
  await page.waitForFunction(() => !document.querySelector('#replayDialog').open, null, { polling: 10 });
  await frame(page);
  await page.locator('#timeline').press('End');
  await frame(page);
  assert.equal(await text(page, 'position'), '11 / 11');
  await click(page, 'takeOver');
  await playDig(page, solveDig.slice(-2));
  assert.equal(await text(page, 'screenTitle'), 'Complete!');
  const book = await records(page);
  assert.equal(book.scores.dig, undefined);
  assert.equal(book.recent[0].assisted, true);
  assert.ok(JSON.parse(book.recent[0].data).actions.every(a => a[2] === 'player'));
  assert.deepEqual(JSON.parse(book.recent[1].data).actions, run.actions);
});

scenario('A delayed Spin lab response cannot play a stale route after switching to Last chance', async page => {
  await mode(page, 'triple', 1);
  const release = await interceptFirstWorker(page);
  await key(page, 'n');
  await page.waitForFunction(() => window.workerLog.jobs.length === 1);
  await mode(page, 'rescue');
  await key(page, 'n');
  release();
  await waitState(page, 'ended');
  assert.equal(await text(page, 'screenTitle'), 'Escaped!');
  assert.equal(await text(page, 'locks'), '1');
  const { jobs, done } = await page.evaluate(() => window.workerLog);
  assert.deepEqual(jobs.map(j => j.wave), [null, { in: 1, rows: 7 }]);
  assert.deepEqual(done, jobs.map(j => j.id));
  const game = await download(page);
  assert.equal(game.seed, 160048);
  assert.equal(game.actions.filter(a => a.length === 5).length, 1);
}, { clock: false });

scenario('The release worker completes Sprint and Dig 16 without earning manual records', async page => {
  await setRange(page, 'pace', 30);
  for (const [id, target] of [['sprint', 40], ['deep', 16]]) {
    await mode(page, id, 4);
    await key(page, 'b');
    await page.waitForSelector('body[data-state=ended]', { timeout: 14000 });
    assert.equal(await text(page, 'screenTitle'), 'Complete!');
    assert.equal(await text(page, 'waveAmount'), target + ' / ' + target);
    assert.ok(Number(await text(page, 'lines')) >= target);
    const book = await records(page);
    assert.equal(book.scores[id], undefined);
    assert.equal(book.recent[0].assisted, true);
    assert.equal(book.recent[0].mode, id);
  }
}, { clock: false });

scenario('A pending hint cannot open stale analysis or leave an enabled next input', async page => {
  // Changing the profile can preload the worker before the hint request.
  const release = await interceptFirstWorker(page);
  await page.locator('#profile').selectOption('Perfect');
  await mode(page,'zen',342501);
  const pending = await page.evaluate(()=>{
    const status=()=>[document.getElementById('followHint').disabled,document.getElementById('debugModeBtn').disabled];
    const idle=status();
    document.getElementById('wasmDebugBtn').click();
    return [idle,status()];
  });
  try {
    await page.waitForFunction(()=>window.workerLog.jobs.length===1);
    assert.deepEqual(pending,[[true,false],[true,true]]);
    await page.locator('#debugModeBtn').evaluate(button=>button.click());
    assert.equal(await page.locator('#analysisDialog').isVisible(),false);
  } finally {
    release();
  }
  await page.waitForSelector('#followHint:enabled');
  await click(page,'debugModeBtn');
  await page.locator('#debugPanelRoot').getByText(/All clear is setting up a compact field/).waitFor();
  await click(page,'analyseNow');
  await click(page,'hideHint');
  await page.waitForSelector('#hintBar',{state:'hidden'});
  assert.ok(await page.locator('#followHint').isDisabled());
  assert.ok(await page.locator('#debugModeBtn').isEnabled());
  await atLocks(page,0);
}, {clock:false});

scenario('Tuning an engine loads its worker without sending a position or starting a game', async page => {
  await observeJobs(page);
  const left = page.waitForEvent('worker');
  await setRange(page, 'pace', 30);
  await left;
  await setRange(page, 'pace', 24);
  await click(page, 'modes');
  await page.locator('.mode-tile[data-mode=rush]').click();
  const right = page.waitForEvent('worker');
  await page.locator('#rivalRate').selectOption('10');
  await right;
  assert.equal(page.workers().length, 2);
  assert.equal(await state(page), 'demo');
  assert.deepEqual(await page.evaluate(() => window.workerLog.jobs), []);
  await click(page, 'chooseGame');
  await key(page, 'b');
  await page.waitForFunction(() => +document.querySelector('#locks').textContent >= 3);
  await key(page, 'p');
  assert.equal(page.workers().length, 2);
  assert.equal(await state(page), 'paused');
}, { clock: false });

scenario('A queued frame from before Retry cannot add time to the new game', async page => {
  await configure(page);
  await mode(page, 'zen');
  await freeze(page);
  // Give the next callback a timestamp from before the input event, as
  // happens when a long task spans a refresh. Later frames are ordinary.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      window.requestAnimationFrame = raf;
      return raf(now => callback(now - 80));
    };
  });
  await frame(page);
  await key(page, 'r');
  await frame(page);
  await frame(page);
  await key(page, 'ArrowUp');
  await key(page, 'p');
  assert.equal((await download(page)).duration, 32);
});

scenario('A missing speculative worker leaves manual controls live and retries on demand', async page => {
  await observeJobs(page);
  await mode(page, 'zen');
  await page.route('**/planner.worker.js', route => route.abort(), { times: 1 });
  await setRange(page, 'pace', 30);
  await page.waitForFunction(() => window.workerLog.errors === 1);
  assert.equal(await text(page, 'notice'), '');
  assert.equal(await state(page), 'playing');
  await key(page, 'ArrowUp');
  await atLocks(page, 1);
  await key(page, 'n');
  await atLocks(page, 2);
  assert.equal(await page.evaluate(() => window.workerLog.jobs.length), 1);
}, { clock: false });

scenario('Enabling auto-play loads a worker immediately and sends the position on the first frame', async page => {
  await mode(page, 'zen', 450205);
  await freeze(page);
  await observeJobs(page);
  const request = page.waitForRequest('**/planner.worker.js');
  await key(page, 'b');
  await request;
  assert.deepEqual(await page.evaluate(() => window.workerLog.jobs), []);
  await frame(page);
  assert.equal(await page.evaluate(() => window.workerLog.jobs.length), 1);
});

for (const manual of [false, true]) {
  scenario('A worker failure before the first frame ' + (manual ? 'is retired by takeover' : 'keeps its diagnostic'), async page => {
    await mode(page, 'zen', 450206);
    await freeze(page);
    await observeJobs(page);
    await page.route('**/planner.worker.js', route => route.abort(), { times: 1 });
    await key(page, 'b');
    await page.waitForFunction(() => window.workerLog.errors === 1, null, { polling: 10 });
    if (manual) await key(page, 'ArrowLeft');
    await frame(page);
    if (manual) {
      assert.equal(await state(page), 'playing');
      assert.equal(await text(page, 'notice'), '');
      await key(page, 'n');
      await page.clock.resume();
      await atLocks(page, 1);
    } else {
      await frame(page);
      assert.equal(await state(page), 'paused');
      assert.equal(await text(page, 'locks'), '0');
      await click(page, 'debugModeBtn');
      await page.getByRole('button', { name: 'Save diagnostic' }).waitFor();
    }
  });
}

scenario('A blocked Worker constructor pauses auto-play and permits a retry', async page => {
  await mode(page, 'burst', 450207);
  await freeze(page);
  await page.evaluate(() => {
    const RealWorker = window.Worker;
    window.Worker = class {
      constructor() {
        window.Worker = RealWorker;
        throw new DOMException('Blocked', 'SecurityError');
      }
    };
  });
  await key(page, 'b');
  await frame(page);
  await frame(page);
  assert.equal(await state(page), 'paused');
  assert.match(await text(page, 'notice'), /could not start the engine/);
  assert.equal(await text(page, 'locks'), '0');
  await key(page, 'n');
  await page.clock.resume();
  await atLocks(page, 1);
});

scenario('A cold worker requests the binary before the JS binding has arrived', async page => {
  const gate = Promise.withResolvers();
  await page.route('**/wasm/z_spin_engine.js', async route => {
    await gate.promise;
    await route.continue();
  });
  try {
    await Promise.all([
      page.waitForRequest('**/wasm/z_spin_engine.js'),
      page.waitForRequest('**/wasm/z_spin_engine_bg.wasm'),
      setRange(page, 'pace', 30),
    ]);
    assert.equal(await state(page), 'demo');
  } finally {
    gate.resolve();
  }
  await mode(page, 'burst', 450202);
  await key(page, 'n');
  await atLocks(page, 1);
}, { clock: false });

for (const file of ['z_spin_engine.js', 'z_spin_engine_bg.wasm']) {
  scenario('A failed speculative fetch of ' + file + ' gets an on-demand retry', async page => {
    const failed = page.waitForEvent('requestfailed', req => req.url().endsWith(file));
    await page.route('**/wasm/' + file, route => route.abort(), { times: 1 });
    await setRange(page, 'pace', 30);
    await failed;
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await state(page), 'demo');
    await key(page, 'n');
    await atLocks(page, 1);
  }, { clock: false });
}

scenario('Board lab draws a fast stroke, edits gray gaps and shares a playable opening', async page => {
  await click(page,'modes');
  await click(page,'boardLab');
  const choose=value=>page.locator('#labSource').selectOption(value);
  await choose('empty');
  const cells=page.locator('#labGrid button');
  const grid=await page.locator('#labGrid').boundingBox();
  const point=(x,y)=>[grid.x+(x+.5)*grid.width/10,grid.y+(y+.5)*grid.height/20];
  await page.mouse.move(...point(0,19));
  await page.mouse.down();
  await page.mouse.move(...point(8,19));
  await page.mouse.up();
  const count=()=>page.locator('#labGrid button[aria-pressed=true]').count();
  assert.equal(await count(),9);
  await cells.nth(199).click();
  await click(page,'playLab');
  assert.match(await text(page,'labError'),/gap/);
  await click(page,'undoDraw');
  assert.equal(await count(),9);
  await click(page,'addGray');
  await cells.nth(190).click();
  assert.equal(await count(),18);
  assert.equal(await cells.nth(190).getAttribute('aria-pressed'),'false');
  await key(page,'ArrowRight');
  await key(page,'Space');
  assert.equal(await cells.nth(191).getAttribute('aria-pressed'),'false');
  await click(page,'removeGray');
  assert.equal(await count(),9);
  await page.locator('#labQueue').fill('oit');
  await page.locator('#labHold').selectOption('J');
  await page.locator('#labTask').selectOption('rescue');
  await page.locator('#labHeight').selectOption('3');
  await page.locator('#labInterval').selectOption('2');
  await page.locator('#labSeed').fill('4321');
  const [f]=await Promise.all([page.waitForEvent('download'),click(page,'saveLab')]);
  const board=JSON.parse(await readFile(await f.path(),'utf8'));
  assert.equal(board.layout.rows[19],511);
  assert.deepEqual(board.layout.wave,{in:2,rows:3});
  assert.equal(board.layout.queue,'OIT');
  assert.equal(board.layout.hold,'J');
  assert.deepEqual(board.actions,[]);
  await key(page,'Escape');
  await click(page,'replays');
  await importRun(page,board);
  await waitState(page,'replay');
  await click(page,'takeOver');
  await waitState(page,'playing');
  assert.equal(await text(page,'modeName'),'Board lab');
  await key(page,'n');
  await atLocks(page,1);
  await key(page,'n');
  await waitState(page,'ended');
  assert.equal(await text(page,'screenTitle'),'Escaped!');
  const saved=await download(page);
  assert.deepEqual(saved.layout,board.layout);
  assert.equal(saved.seed,4321);
  await click(page,'undoPiece');
  await atLocks(page,1);
  await key(page,'r');
  await atLocks(page,0);
  await key(page,'ArrowUp');
  const attempt=await download(page);
  assert.equal(attempt.seed,4321);
  assert.deepEqual(attempt.layout,board.layout);
  await click(page,'new');
  await key(page,'ArrowUp');
  const shuffle=await download(page);
  assert.notEqual(shuffle.seed,4321);
  assert.deepEqual(shuffle.layout,board.layout);
  const book=await records(page);
  assert.equal(book.scores.lab,undefined);
  assert.ok(book.recent.every(t=>t.assisted));
}, {clock:false});

scenario('Board lab on touch keeps the chosen gray gap across panes and can undo a clear',async page=>{
  const tap=id=>page.locator('#'+id).tap();
  await tap('modes');
  await tap('boardLab');
  await tap('labContinue');
  await page.locator('#labSource').selectOption('well');
  await tap('labDraw');
  const cells=page.locator('#labGrid button');
  await cells.nth(190).tap();
  assert.equal(await cells.nth(190).getAttribute('aria-pressed'),'false');
  await tap('labSetup');
  await tap('labDraw');
  assert.equal(await cells.nth(190).getAttribute('aria-pressed'),'false');
  await tap('undoDraw');
  assert.equal(await cells.nth(199).getAttribute('aria-pressed'),'false');
  await tap('labContinue');
  await tap('playLab');
  await waitState(page,'playing');
  await tap('step');
  await waitState(page,'ended');
  assert.equal(await text(page,'waveAmount'),'4 / 4');
  await tap('undoPiece');
  await atLocks(page,0);
  await tap('modes');
  await tap('boardLab');
  await tap('labSetup');
  assert.equal(await page.locator('#labSource').inputValue(),'opening');
  await tap('pastePosition');
  await page.locator('#labInput').fill('{"observation":{"queue":[52],"held":1}}');
  await tap('loadPosition');
  assert.match(await text(page,'labError'),/copied/);
  await page.locator('#labInput').fill(JSON.stringify({observation:{held:-1,queue:[0],
    rows:Array(40).fill(0),garbage:Array(40).fill(0),warning:{in:3,rows:1}}}));
  await tap('loadPosition');
  assert.equal(await page.locator('#labTask').inputValue(),'rescue');
  assert.equal(await page.locator('#labHeight').inputValue(),'1');
  await tap('playLab');
  await waitState(page,'playing');
  assert.match(await text(page,'objective'),/Survive 1 row after 3 pieces/);
}, {clock:false,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});

test('Mode and sound changes in an older tab keep newer keyboard bindings',
  { timeout: 20000 }, () => withGame(async (browser, url) => {
    const context = await browser.newContext();
    const older = await context.newPage();
    const newer = await context.newPage();
    for (const page of [older, newer]) {
      page.setDefaultTimeout(6000);
      await page.goto(url);
      await waitState(page, 'demo');
    }
    await newer.bringToFront();
    await click(newer, 'controls');
    await newer.getByRole('button', { name: /^Hard drop key,/ }).click();
    await key(newer, 'f');
    await click(newer, 'saveSettings');
    await newer.locator('#instructions').getByText('F', { exact: true }).waitFor();
    await older.bringToFront();
    await mode(older, 'zen', 1540004);
    await click(older, 'sound');
    await newer.bringToFront();
    await newer.reload();
    await waitState(newer, 'demo');
    assert.equal(await newer.locator('#sound').getAttribute('aria-label'), 'Unmute sound');
    assert.match(await text(newer, 'instructions'), /FDrop/);
    await mode(newer, 'zen', 1540005);
    await key(newer, 'f');
    await atLocks(newer, 1);
    await context.close();
  }));

test('Saving one slider in a stale dialog preserves newer keys and an explicit reset still clears them',
  {timeout:30000},()=>withGame(async(browser,url)=>{
    const ctx=await browser.newContext();
    const [a,b]=await Promise.all([ctx.newPage(),ctx.newPage()]);
    try {
      for (const p of [a,b]) {
        p.setDefaultTimeout(6000);
        await p.goto(url);
        await waitState(p,'demo');
      }
      await a.bringToFront();
      await click(a,'settings');
      await setRange(a,'setting-nextQueueSize',3);
      await b.bringToFront();
      await click(b,'controls');
      await b.getByRole('button',{name:/^Hard drop key,/}).click();
      await key(b,'f');
      await click(b,'saveSettings');
      await a.bringToFront();
      await click(a,'saveSettings');
      const stored=()=>a.evaluate(()=>JSON.parse(localStorage.getItem('zspin.settings.v2')));
      assert.equal((await stored()).nextQueueSize,3);
      assert.equal((await stored()).keybinds.hardDrop[0],'KeyF');
      await click(a,'settings');
      await click(a,'restore');
      await click(a,'saveSettings');
      assert.equal((await stored()).keybinds.hardDrop[0],'ArrowUp');
      assert.equal((await stored()).nextQueueSize,5);
    } finally {
      await ctx.close();
    }
  }));
