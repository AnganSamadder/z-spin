const { readFile } = require('node:fs/promises');
const assert = require('node:assert/strict');
const { scenario, begin, click, text, saved, download } = require('./release.cjs');
const { Match, Replay } = require('../../src/modules/logic/Match.ts');

async function recover(page) {
  await click(page, 'replays');
  const row = page.locator('#recentRuns .replayRow').first();
  assert.match(await row.textContent(), /Only in this tab/);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    row.getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  const film = Replay.read(await readFile(await file.path(), 'utf8'));
  await page.keyboard.press('Escape');
  return film;
}

scenario('A game restored from the back-forward cache saves an ending without a new lock', async page => {
  await begin(page, 'zen', 440011);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('p');
  // Playwright normally disables the cache. Deliver the browser lifecycle events directly.
  await page.evaluate(() => {
    for (const type of ['pagehide', 'pageshow']) {
      window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
    }
  });
  assert.equal((await saved(page)).recent[0].locks, 1);
  await page.keyboard.press('p');
  for (let i = 0; i < 2; i++) {
    await click(page, 'debugModeBtn');
    await click(page, 'addRows');
  }
  await page.clock.runFor(16);
  assert.equal(await page.locator('body').getAttribute('data-state'), 'ended');
  const newest = (await saved(page)).recent[0];
  const replay = Replay.read(newest.data);
  assert.equal(replay.seek(replay.length).rounds[0].status, 'overflow');
  assert.equal(newest.assisted, true);
  assert.equal(newest.locks, 1);
});

scenario(
  'Retry and a mode change leave a visible recovery path when storage is full',
  async (page) => {
    await page.evaluate(() => {
      const put = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'zspin.runs.v2') throw new DOMException('Full', 'QuotaExceededError');
        return put.call(this, key, value);
      };
    });
    await begin(page, 'zen', 411030);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('r');
    assert.equal(await saved(page), null);
    assert.match(await text(page, 'notice'), /Save in Replays/);
    assert.equal((await recover(page)).locks.length, 1);
    await page.clock.runFor(4000);
    assert.equal(await text(page, 'notice'), '');
    await page.keyboard.press('ArrowUp');
    await begin(page, 'sprint', 411031);
    assert.match(await text(page, 'notice'), /Save in Replays/);
    assert.equal((await recover(page)).seed, 411030);
  },
);

scenario(
  'A verified run larger than the local replay cap remains downloadable after branching',
  async (page) => {
    for (const seed of [411033, 411034, 411035]) {
      await begin(page, 'zen', seed);
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('r');
    }
    const before = await saved(page);
    assert.equal(before.recent.length, 3);
    const game = new Match('zen', 411032);
    game.act(0, 'hard_drop', 'player');
    // Recent runs pack long inputs before checking the local cap. Exercise
    // a file that still exceeds it with one command and two clock bytes per move.
    for (let i = 1; i <= 150500; i++) {
      game.time = i * 130;
      game.act(0, i % 2 ? 'move_left' : 'move_right', 'player');
    }
    const buffer = Buffer.from(game.recording(600000).data);
    assert.ok(buffer.length > 600000);
    await click(page, 'replays');
    await page
      .locator('#fileInput')
      .setInputFiles({ name: 'long.zspin', mimeType: 'application/json', buffer });
    await page.locator('body[data-state=replay]').waitFor();
    await page.locator('#timeline').press('End');
    await page.locator('#position').getByText('1 / 1').waitFor();
    await click(page, 'takeOver');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('r');
    assert.deepEqual(await saved(page), before);
    await click(page, 'replays');
    assert.match(await text(page, 'recentRuns'), /411032/);
    await page.keyboard.press('Escape');
    const recovered = await recover(page);
    assert.equal(recovered.locks.length, 2);
    assert.equal(recovered.seed, 411032);
    assert.equal(recovered.length, game.actions.length + 1);
  },
  { clock: false },
);

scenario('Retry a pending save before leaving once space returns, without another lock', async page => {
  await begin(page, 'zen', 440001);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'zspin.runs.v2') {
        Storage.prototype.setItem = set;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
  });
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  await page.clock.runFor(16);
  assert.equal(await saved(page), null);
  assert.match(await text(page, 'notice'), /Save in Replays/);
  const run = await download(page);
  assert.equal(Replay.read(JSON.stringify(run)).locks.length, 12);
  await page.keyboard.press('r');
  await page.reload();
  const kept = await saved(page);
  assert.ok(kept, 'the pending run disappeared after a transient write failure');
  assert.deepEqual(JSON.parse(kept.recent[0].data), run);
  assert.equal(kept.scores.zen, 228);
});

scenario('A mode change retries a pending binding after a transient storage failure', async page => {
  await begin(page, 'zen', 1540022);
  await click(page, 'controls');
  await page.getByRole('button', { name: /^Hard drop key,/ }).click();
  await page.keyboard.press('f');
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'zspin.settings.v2') {
        Storage.prototype.setItem = set;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
  });
  await click(page, 'saveSettings');
  await page.clock.runFor(16);
  assert.match(await text(page, 'notice'), /could not save/);
  await begin(page, 'zen', 1540023);
  await page.reload();
  await page.locator('body[data-state=demo]').waitFor();
  assert.match(await text(page, 'instructions'), /FDrop/);
});
