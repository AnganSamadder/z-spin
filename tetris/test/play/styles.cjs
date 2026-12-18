'use strict';
const assert = require('node:assert/strict');
const { record } = require('../../bench/play.cjs');
const { scenario, click, text, saved, download } = require('./release.cjs');

async function start(page) {
  await click(page, 'trialStart');
  await page.locator('#comparisonDialog[open]').waitFor({ timeout: 15000 });
}

scenario(
  'Compare styles on a fresh seed, change the measure and take home a playable result',
  async (page) => {
    const old = await saved(page);
    await click(page, 'replays');
    await click(page, 'styleMatch');
    await page.locator('#trialSeed').fill('42');
    assert.equal(await page.inputValue('#trialA'), 'Twist');
    assert.equal(await page.inputValue('#trialB'), 'Combo');
    await start(page);
    assert.equal(await text(page, 'pairAName'), 'A · Twist');
    assert.equal(await text(page, 'pairBName'), 'B · Combo');
    assert.match(await text(page, 'pairInfo'), /42/);
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairCount'), '200 / 200');
    const run = (profile) =>
      record({
        mode: 'zen',
        profile,
        seed: 42,
        limit: 200,
        quality: 'strong',
        previews: 5,
        budget: 0,
      });
    const a = run('Twist'),
      b = run('Combo');
    assert.equal(await text(page, 'pairAStats'), a.result.technique.twists.total + ' twists');
    await page.selectOption('#pairMetric', 'combo');
    assert.equal(await text(page, 'pairBStats'), b.result.maxCombo + ' in a row');
    await page.selectOption('#pairMetric', 'commands');
    assert.equal(await text(page, 'pairAStats'), a.result.commands + ' inputs');
    await click(page, 'pairSplit');
    assert.ok(parseInt(await text(page, 'pairAStats')) < a.result.commands);
    await click(page, 'pairFinish');
    await click(page, 'pairOpenB');
    await page.locator('body[data-state=replay]').waitFor();
    assert.deepEqual(await download(page), JSON.parse(b.replay));
    assert.deepEqual(await saved(page), old);
  },
  { clock: false },
);

scenario(
  'Limit comparisons to valid settings and let the shorter game finish first',
  async (page) => {
    const origin = page.url();
    await page.goto('about:blank');
    await page.goto(origin + '#compare-styles');
    await page.locator('#styleDialog[open]').waitFor();
    await page.selectOption('#trialMode', 'sprint');
    assert.equal(await page.inputValue('#trialA'), 'Sprint');
    await page.locator('#trialSeed').fill('4294967296');
    await click(page, 'trialStart');
    assert.match(await text(page, 'trialError'), /seed/i);
    await page.locator('#trialSeed').fill('2140109');
    await page.selectOption('#trialB', 'Sprint');
    await click(page, 'trialStart');
    assert.match(await text(page, 'trialError'), /different/i);
    await page.selectOption('#trialB', 'Survival');
    await start(page);
    const run = (profile) =>
      record({
        mode: 'sprint',
        profile,
        seed: 2140109,
        limit: 200,
        quality: 'strong',
        previews: 5,
        budget: 0,
      }).result;
    const a = run('Sprint'),
      b = run('Survival');
    await click(page, 'pairFinish');
    const end = Math.max(a.locks, b.locks);
    assert.equal(await text(page, 'pairCount'), end + ' / ' + end);
    assert.equal(await text(page, 'pairAResult'), 'Clear in ' + a.locks);
    assert.equal(await text(page, 'pairBResult'), 'Clear in ' + b.locks);
    await click(page, 'pairAgain');
    assert.equal(await page.inputValue('#trialSeed'), '2140109');
    await page.selectOption('#trialMode', 'blind');
    assert.equal(await page.locator('#trialA option[value="Sprint"]').count(), 0);
    await page.keyboard.press('Escape');
    await click(page, 'replays');
    await click(page, 'exampleCompare');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.ok(await page.locator('#pairMetric').isHidden());
    assert.equal(await text(page, 'pairGuide'), 'Beat A from piece 42');
  },
  { clock: false, viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
);

scenario(
  'Stop an isolated match while its first worker is still deciding',
  async (page) => {
    await page.evaluate(() => {
      const Native = window.Worker;
      window.counter = { opened: 0, terminated: 0 };
      window.Worker = class extends Native {
        constructor(...args) {
          super(...args);
          window.counter.opened++;
        }
        postMessage(data) {
          if (!data.inputs) return super.postMessage(data);
        }
        terminate() {
          window.counter.terminated++;
          super.terminate();
        }
      };
    });
    await click(page, 'replays');
    await click(page, 'styleMatch');
    await click(page, 'trialStart');
    await page.locator('#trialCancel:visible').waitFor();
    await click(page, 'trialCancel');
    await page.locator('#trialStart:enabled').waitFor();
    assert.deepEqual(await page.evaluate(() => window.counter), { opened: 1, terminated: 1 });
    await click(page, 'trialStart');
    await page.keyboard.press('Escape');
    await page.locator('#styleDialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.counter.terminated === 2);
    await click(page, 'modes');
    assert.ok(await page.locator('#modeDialog[open]').isVisible());
    assert.deepEqual(await page.evaluate(() => window.counter), { opened: 2, terminated: 2 });
  },
  { clock: false },
);

scenario(
  'A failed trial preserves the seed and leaves the original manual game playable',
  async (page) => {
    await click(page, 'play');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.querySelector('#locks').textContent === '1');
    const original = await text(page, 'locks');
    assert.equal(original, '1');
    await click(page, 'replays');
    await click(page, 'styleMatch');
    await page.selectOption('#trialMode', 'deep');
    await page.locator('#trialSeed').fill('320');
    await page.evaluate(() => {
      const Native = window.Worker;
      window.Worker = class extends Native {
        postMessage(data) {
          if (!data.inputs) return super.postMessage(data);
          window.Worker = Native;
          queueMicrotask(() =>
            this.dispatchEvent(new MessageEvent('message', { data: { id: 0, plans: [] } })),
          );
        }
      };
    });
    await click(page, 'trialStart');
    await page.getByText(/could not start a style comparison/i).waitFor();
    assert.equal(await page.inputValue('#trialSeed'), '320');
    await start(page);
    assert.match(await text(page, 'pairInfo'), /Dig 16 · Seed 320/);
    await page.keyboard.press('Escape');
    await page.locator('#comparisonDialog').waitFor({ state: 'hidden' });
    assert.equal(await text(page, 'locks'), original);
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.querySelector('#locks').textContent === '2');
    assert.equal(await text(page, 'locks'), '2');
  },
  { clock: false },
);
