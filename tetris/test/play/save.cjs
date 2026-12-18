const assert = require('node:assert/strict');
const { scenario, begin, click, text, saved, download } = require('./release.cjs');
const { Replay } = require('../../src/modules/logic/Match.ts');

scenario(
  'find a save after a real loss, try the same piece, then return to the original',
  async (page) => {
    await begin(page, 'burst', 1);
    assert.ok(await page.locator('#screenSave').isHidden());
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('ArrowUp');
      if (await page.locator('body[data-state=ended]').count()) break;
    }
    await page.locator('body[data-state=ended]').waitFor();
    const data = await download(page);
    const film = Replay.read(JSON.stringify(data));
    const history = await saved(page);
    assert.ok(film.ended);
    await click(page, 'screenSave');
    await page.locator('#comparisonDialog[open]').waitFor();
    const turn = Number((await text(page, 'pairSplit')).match(/\d+/)[0]);
    assert.ok(turn <= film.locks.length);
    assert.match(await text(page, 'pairInfo'), /Drop/);
    assert.equal(await text(page, 'pairCount'), turn - 1 + ' / ' + (film.locks.length + 8));
    const boards = await page.evaluate(() =>
      ['pairA', 'pairB'].map((id) => document.getElementById(id).toDataURL()),
    );
    assert.notEqual(boards[0], boards[1]);
    await click(page, 'pairFinish');
    assert.match(await text(page, 'pairAResult'), /Out at/);
    assert.ok(await page.locator('#pairBResult').isHidden());
    await click(page, 'pairOpenA');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), String(turn - 1));
    await page.keyboard.press('ArrowUp');
    await click(page, 'retry');
    await page.waitForFunction(
      (n) => document.getElementById('locks').textContent === String(n),
      turn - 1,
    );
    assert.equal(await page.locator('#retry').getAttribute('aria-label'), 'Retry from here');
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'position'), turn - 1 + ' / ' + film.locks.length);
    await click(page, 'position');
    await click(page, 'reviewSave');
    await page.locator('#comparisonDialog[open]').waitFor();
    await click(page, 'pairOpenB');
    await page.locator('body[data-state=replay]').waitFor();
    await page
      .locator('#position')
      .filter({ hasText: turn - 1 + ' / ' + (film.locks.length + 8) })
      .waitFor();
    await click(page, 'position');
    assert.ok(await page.locator('#reviewSave').isHidden());
    await page.keyboard.press('Escape');
    await click(page, 'exitReplay');
    await page.locator('body[data-state=ended]').waitFor();
    assert.deepEqual(await download(page), data);
    assert.deepEqual(await saved(page), history);
  },
  { clock: false },
);

scenario(
  'a self-contained seven-row save shows the pre-wave margin without changing preview settings',
  async (page) => {
    await click(page, 'replays');
    await page.locator('#highlightExample').selectOption('save');
    await click(page, 'showExample');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairCount'), '44 / 53');
    assert.match(await text(page, 'pairNote'), /1 preview/);
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairAStats'), 'Needed 7 · Had 6');
    assert.equal(await text(page, 'pairBStats'), 'Needed 7 · Had 7');
    await click(page, 'pairOpenB');
    await page.locator('#position').filter({ hasText: '44 / 53' }).waitFor();
    await click(page, 'settings');
    assert.equal(await page.locator('#setting-nextQueueSize').inputValue(), '5');
  },
  { clock: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);

scenario(
  'a rescue lesson follows real inputs through the wave and lets the player leave and retry',
  async (page) => {
    await click(page, 'replays');
    await page.locator('#highlightExample').selectOption('save');
    await click(page, 'showExample');
    await page.locator('#comparisonDialog[open]').waitFor();
    await click(page, 'pairOpenA');
    await page.locator('#hintLabel').filter({ hasText: 'Escape 1 / 9' }).waitFor();
    assert.equal(await text(page, 'hintLabel'), 'Escape 1 / 9');
    assert.equal(await page.locator('#queue canvas:visible').count(), 1);
    assert.match(await text(page, 'hintText'), /Hold.+Soft drop.+180°.+Drop/);
    await page.keyboard.press('c');
    await page.locator('#hintText').filter({ hasNotText: 'Hold' }).waitFor();
    assert.doesNotMatch(await text(page, 'hintText'), /Hold/);
    await click(page, 'followHint');
    assert.match(await text(page, 'hintText'), /180°.*Drop/);
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '45' }).waitFor();
    assert.equal(await text(page, 'locks'), '45');
    assert.equal(await text(page, 'hintLabel'), 'Escape 2 / 9');
    await click(page, 'hideHint');
    assert.equal(await page.locator('#queue canvas:visible').count(), 5);
    assert.ok(await page.locator('#hintBar').isHidden());
    await click(page, 'retry');
    await page.locator('#hintLabel').filter({ hasText: 'Escape 1 / 9' }).waitFor();
    assert.equal(await text(page, 'locks'), '44');
    assert.equal(await text(page, 'hintLabel'), 'Escape 1 / 9');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '45' }).waitFor();
    assert.ok(await page.locator('#hintBar').isHidden());
    await page.keyboard.press('r');
    await page.locator('#hintBar').waitFor();
    assert.equal(await text(page, 'locks'), '44');
    let remaining = 60;
    while (await page.locator('#hintBar').isVisible()) {
      assert.ok(remaining-- > 0);
      await click(page, 'followHint');
    }
    assert.equal(await text(page, 'locks'), '53');
    assert.match(await text(page, 'notice'), /8 pieces beyond/);
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'position'), '44 / 45');
  },
  { clock: false },
);

scenario(
  'dismiss a long rescue scan without a late comparison taking the board back',
  async (page) => {
    await click(page, 'replays');
    await page
      .locator('#fileInput')
      .setInputFiles(require('node:path').resolve('public/runs/second.zspin'));
    await page.locator('body[data-state=replay]').waitFor();
    const position = await text(page, 'position');
    await click(page, 'position');
    await click(page, 'reviewSave');
    await page.locator('#saveDialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#saveDialog').waitFor({ state: 'hidden' });
    await click(page, 'position');
    await page.locator('#analysisDialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    assert.equal(await text(page, 'position'), position);
    assert.equal(await page.locator('dialog[open]').count(), 0);
  },
  { clock: false },
);

scenario(
  'only public boards cross to the rescue worker and closing the search stops it',
  async (page) => {
    await click(page, 'replays');
    await page
      .locator('#fileInput')
      .setInputFiles(require('node:path').resolve('public/runs/second.zspin'));
    await page.locator('body[data-state=replay]').waitFor();
    await page.evaluate(() => {
      const stats = (window.scanStats = { jobs: 0, workers: 0, ended: 0, fields: [] });
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          stats.workers++;
        }
        postMessage(request) {
          stats.jobs++;
          stats.fields = Object.keys(request).sort();
          stats.pieces = request.inputs?.[0]?.queue?.length;
          // Keep the request pending until the player cancels the scan.
        }
        terminate() {
          stats.ended++;
          super.terminate();
        }
      };
    });
    await click(page, 'position');
    await click(page, 'reviewSave');
    await page.locator('#saveDialog[open]').waitFor();
    await page.waitForFunction(() => window.scanStats.jobs > 0, undefined, { timeout: 2000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.scanStats.ended > 0);
    const stats = await page.evaluate(() => window.scanStats);
    assert.deepEqual(stats, {
      workers: 1,
      jobs: 1,
      ended: 1,
      pieces: 6,
      fields: ['id', 'inputs', 'search'],
    });
    assert.equal(await page.locator('dialog[open]').count(), 0);
  },
  { clock: false },
);

scenario(
  'the rescue guide still works when the scan worker is unavailable',
  async (page) => {
    await click(page, 'replays');
    await page.locator('#highlightExample').selectOption('save');
    await page.evaluate(() => {
      window.attempts = 0;
      window.Worker = class {
        constructor() {
          window.attempts++;
          throw new Error('Worker blocked');
        }
      };
    });
    await click(page, 'showExample');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairCount'), '44 / 53');
    assert.equal(await page.evaluate(() => window.attempts), 1);
  },
  { clock: false },
);

scenario(
  'practice the escape near the loss or on the exact piece selected in the comparison',
  async (page) => {
    await click(page, 'replays');
    await page
      .locator('#fileInput')
      .setInputFiles(require('node:path').resolve('public/runs/second.zspin'));
    await page.locator('body[data-state=replay]').waitFor();
    const enter = async () => {
      await click(page, 'position');
      await click(page, 'reviewSave');
      await page.locator('#comparisonDialog[open]').waitFor();
    };
    await enter();
    assert.equal(await text(page, 'pairOpenA'), 'Try piece 67');
    assert.equal(await text(page, 'pairGuide'), 'Practice B from piece 86');
    await click(page, 'pairGuide');
    await page.locator('#hintBar').waitFor();
    assert.equal(await text(page, 'locks'), '85');
    assert.equal(await text(page, 'hintLabel'), 'Escape 20 / 28');
    let steps = 12;
    while ((await text(page, 'locks')) === '85') {
      assert.ok(steps--);
      await click(page, 'followHint');
    }
    assert.equal(await text(page, 'hintLabel'), 'Escape 21 / 28');
    await page.keyboard.press('r');
    await page.locator('#hintLabel').filter({ hasText: 'Escape 20 / 28' }).waitFor();
    assert.equal(await text(page, 'locks'), '85');
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'position'), '66 / 86');
    await enter();
    await click(page, 'pairNext');
    assert.equal(await text(page, 'pairGuide'), 'Practice B from piece 68');
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairGuide'), 'Practice B from piece 87');
    await page.locator('#pairTimeline').press('End');
    assert.equal(await text(page, 'pairGuide'), 'Practice B from piece 94');
    await click(page, 'pairGuide');
    await page.locator('#hintBar').waitFor();
    assert.equal(await text(page, 'locks'), '93');
    assert.equal(await text(page, 'hintLabel'), 'Escape 28 / 28');
    steps = 12;
    while (await page.locator('#hintBar').isVisible()) {
      assert.ok(steps--);
      await click(page, 'followHint');
    }
    assert.equal(await text(page, 'locks'), '94');
    assert.match(await text(page, 'notice'), /8 pieces beyond/);
  },
  { clock: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);

scenario(
  'a wider rescue can be stopped and resumed from a cached miss, then practiced on the lost turn',
  async (page) => {
    await click(page, 'replays');
    await page
      .locator('#fileInput')
      .setInputFiles(require('node:path').resolve('test/fixtures/climb-retry.zspin'));
    await page.locator('body[data-state=replay]').waitFor();
    const start = async () => {
      await click(page, 'position');
      await click(page, 'reviewSave');
      await page.locator('#saveWider').waitFor({ timeout: 17000 });
      assert.match(await text(page, 'saveStatus'), /80 turns/);
    };
    await start();
    await click(page, 'saveWider');
    await page.locator('#saveResult').waitFor({ state: 'hidden' });
    await page.locator('#saveStatus').filter({ hasText: 'Pass 1 of 3' }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#saveDialog').waitFor({ state: 'hidden' });
    await start();
    await click(page, 'saveWider');
    await page.locator('#comparisonDialog[open]').waitFor({ timeout: 16000 });
    assert.equal(await text(page, 'pairGuide'), 'Practice B from piece 208');
    await click(page, 'pairGuide');
    await page.locator('#hintBar').waitFor();
    assert.equal(await text(page, 'locks'), '207');
    assert.match(await text(page, 'hintLabel'), /Escape /);
  },
  { clock: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
);

scenario('A late rescue answer never spends the final lock on a losing fallback', async page => {
  await click(page, 'modes');
  await page.locator('.mode-tile[data-mode=rescue]').click();
  await page.locator('#puzzle').selectOption({index: 7});
  await click(page, 'chooseGame');
  await page.locator('#turnText').filter({hasText: 'Puzzle 8'}).waitFor();
  await page.evaluate(() => {
    // Delay delivery past the refinement cutoff. The real worker still solves the position.
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (...args) {
      setTimeout(() => send.apply(this, args), 250);
    };
  });
  for (const key of ['n', 'h', 'b']) {
    await page.keyboard.press('r');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.querySelector('#locks').textContent === '1');
    await page.keyboard.press(key);
    await page.waitForFunction(() => document.querySelector('#notice').textContent ||
      document.body.dataset.state === 'ended' || !document.querySelector('#followHint').disabled);
    assert.equal(await text(page, 'locks'), '1', key + ' spent the last piece');
    assert.equal(await text(page, 'notice'), 'No escape from here. Undo a piece or try again.');
    assert.ok(await page.locator('#hintBar').isHidden());
  }
  await click(page, 'undoPiece');
  await page.waitForFunction(() => document.querySelector('#locks').textContent === '0');
  await click(page, 'wasmToggleBtn');
  await page.locator('body[data-state=ended]').waitFor();
  assert.equal(await text(page, 'screenTitle'), 'Escaped!');
  assert.equal(await text(page, 'locks'), '2');
}, {clock: false});
