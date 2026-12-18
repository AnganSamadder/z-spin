'use strict';
const { scenario, click, text, saved } = require('./release.cjs');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');

// The offline notes bundle adds an inert copy of each featured recording.
// Add the same element to the site and plain file before the module starts.
const tape = readFileSync('public/runs/climb-hold.zspin');
const id = createHash('sha256').update(tape).digest('hex').slice(0, 24);
const link = '#study/' + id;
async function feature(page, name = id, bytes = tape) {
  await page.addInitScript(
    ({ name, content }) => {
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'interactive') return;
        const item = document.createElement('script');
        item.id = 'study-' + name;
        item.type = 'application/octet-stream';
        item.textContent = content;
        document.head.append(item);
      });
    },
    { name, content: gzipSync(bytes).toString('base64') },
  );
}
function visit(page) {
  const origin = page.url();
  return async (fragment) => {
    await page.goto('about:blank');
    await page.goto(origin + fragment);
  };
}
scenario(
  'Study links open a bundled replay at an exact turn or its last chance',
  async (page) => {
    const open = visit(page);
    const records = await saved(page);
    await feature(page);
    for (const [fragment, turn] of [
      ['/166', 165],
      ['/last', 167],
      ['', 0],
      ['/1', 0],
    ]) {
      await open(link + fragment);
      await page.locator('body[data-state=replay] #takeOver').waitFor({ timeout: 3200 });
      assert.equal(await text(page, 'position'), turn + ' / 168');
      assert.equal(await text(page, 'locks'), String(turn));
      assert.deepEqual(await saved(page), records);
    }
    await click(page, 'takeOver');
    await page.locator('body[data-state=playing]').waitFor();
    await page.evaluate((fragment) => {
      location.hash = fragment;
    }, link + '/last');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.querySelector('#locks').textContent === '1');
    assert.equal(await page.locator('body').getAttribute('data-state'), 'playing');
  },
  { clock: false },
);

scenario(
  'Study links reject a missing turn or a broken recording and leave personal records alone',
  async (page) => {
    const open = visit(page);
    const records = await saved(page);
    const bad = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    await feature(page);
    await feature(page, bad, '{}');
    for (const fragment of [link + '/169', '#study/' + bad]) {
      await open(fragment);
      await page.locator('#replayDialog[open]').waitFor({ timeout: 3200 });
      await page.waitForFunction(() =>
        /could not|turn|piece/i.test(document.querySelector('#replayError').textContent),
      );
      await page.keyboard.press('Escape');
      await page.locator('body[data-state=demo]').waitFor();
      assert.deepEqual(await saved(page), records);
    }
    for (const fragment of [
      '#study/000000000000000000000000',
      link + '/0',
      link + '/01',
      link + '/1/2',
      '#study/climb-hold.zspin',
    ]) {
      await open(fragment);
      await page.locator('body[data-state=demo]').waitFor();
      assert.ok(await page.locator('#replayDialog').isHidden());
      assert.deepEqual(await saved(page), records);
    }
  },
  { clock: false },
);

// The data is already packed in the page. Delay only unpacking to check
// that an explicit action taken while it opens keeps priority.
scenario(
  'Closing a study while it opens cannot replace a new game',
  async (page) => {
    const open = visit(page);
    await feature(page);
    await page.addInitScript(() => {
      const original = Response.prototype.text;
      Response.prototype.text = function () {
        if (this.url || window.finishOpening) return original.call(this);
        return new Promise((resolve) => {
          window.finishOpening = () => original.call(this).then(resolve);
        });
      };
    });
    await open(link + '/last');
    await page.locator('#replayDialog[open]').waitFor();
    await page.waitForFunction(() => typeof window.finishOpening === 'function');
    await page.keyboard.press('Escape');
    await click(page, 'play');
    await page.locator('body[data-state=playing]').waitFor();
    await page.evaluate(async () => {
      await window.finishOpening();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    assert.equal(await page.locator('body').getAttribute('data-state'), 'playing');
    assert.equal(await text(page, 'locks'), '0');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.querySelector('#locks').textContent === '1');
  },
  { clock: false },
);
