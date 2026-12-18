'use strict';
const assert = require('node:assert/strict');
const { scenario, click, text, download } = require('./release.cjs');
const { Replay } = require('../../src/modules/logic/Match.ts');

async function layout(page) {
  const problems = await page.locator('#comparisonDialog').evaluate((panel) => {
    const rect = panel.getBoundingClientRect();
    const out = [];
    const close = panel.querySelector('.close').getBoundingClientRect();
    const name = document.createRange();
    name.selectNodeContents(panel.querySelector('#pairBName'));
    const label = name.getBoundingClientRect();
    if (label.bottom > close.top && label.top < close.bottom && label.right > close.left)
      out.push('name obscured');
    if (panel.scrollWidth > panel.clientWidth + 1) out.push('horizontal scrolling');
    for (const el of panel.querySelectorAll('button,select,h2,h3,span,canvas')) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (b.left < rect.left - 1 || b.right > rect.right + 1 || el.scrollWidth > el.clientWidth + 1)
        out.push(el.id || el.tagName);
    }
    return out;
  });
  assert.deepEqual(problems, []);
}

scenario(
  'Watch a recorded duel at the crisis, swap seats and take over against a local opponent',
  async (page) => {
    const url = page.url();
    await page.goto('about:blank');
    await page.goto(url + '#cold-clear');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairAName'), 'Z-Spin');
    assert.equal(await text(page, 'pairBName'), 'Cold Clear');
    assert.equal(await text(page, 'pairCount'), '26 / 53');
    assert.match(await text(page, 'pairAStats'), /2 free · 3 pending/);
    assert.match(await text(page, 'pairNote'), /three/i);
    await layout(page);
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 568 });
    await layout(page);
    await page.setViewportSize(size);
    await click(page, 'pairNext');
    assert.equal(await text(page, 'pairCount'), '27 / 53');
    assert.match(await text(page, 'pairAStats'), /2 canceled/);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await text(page, 'pairCount'), '26 / 53');
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairAName'), 'Cold Clear');
    assert.equal(await text(page, 'pairBName'), 'Z-Spin');
    assert.equal(await text(page, 'pairCount'), '57 / 76');
    await page.locator('#pairTimeline').press('End');
    assert.equal(await text(page, 'pairCount'), '76 / 76');
    assert.equal(await text(page, 'pairAResult'), 'Winner');
    assert.equal(await text(page, 'pairBResult'), 'Out');
    await click(page, 'pairFinish');
    await click(page, 'pairGuide');
    await page.locator('body[data-state=replay] #takeOver').waitFor();
    assert.equal(await text(page, 'position'), '26 / 53');
    await click(page, 'position');
    await click(page, 'watchExchange');
    assert.equal(await text(page, 'pairAName'), 'Left');
    assert.equal(await text(page, 'pairCount'), '26 / 53');
    await click(page, 'pairNext');
    await page.keyboard.press('Escape');
    assert.equal(await text(page, 'position'), '26 / 53');
    await click(page, 'takeOver');
    await page.locator('body[data-state=playing]').waitFor();
    assert.doesNotMatch(await text(page, 'opponentName'), /Cold Clear|Right side/);
    for (const key of ['c', 'ArrowLeft', 'ArrowDown', 'z', 'ArrowUp'])
      await page.keyboard.press(key);
    await page.waitForFunction(() => Number(document.querySelector('#locks').textContent) === 27);
    const branch = await download(page);
    assert.deepEqual(
      branch.actions.filter((a) => a[1] === 0 && a[2] === 'player').map((a) => a[3]),
      ['hold', 'move_left', 'soft_drop', 'rotate_ccw', 'hard_drop'],
    );
    const film = Replay.read(JSON.stringify(branch));
    const move = film.seek(film.length).rounds[0].last;
    assert.equal(move.canceled, 2);
    assert.ok(move.lock.spin);
  },
  { clock: false },
);

scenario(
  'Duel playback isolates the two records from a solo comparison in the same dialog',
  async (page) => {
    await click(page, 'replays');
    await page.selectOption('#highlightExample', 'cc2');
    await click(page, 'showExample');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.equal(await text(page, 'pairBName'), 'Cold Clear 2');
    assert.equal(await text(page, 'pairCount'), '50 / 66');
    assert.match(await text(page, 'pairBStats'), /1 free/);
    await layout(page);
    await click(page, 'pairPlay');
    await page.waitForFunction(
      () => document.querySelector('#pairCount').textContent !== '50 / 66',
    );
    await click(page, 'pairFinish');
    assert.equal(await text(page, 'pairAName'), 'Cold Clear 2');
    assert.equal(await text(page, 'pairCount'), '100 / 109');
    assert.match(await text(page, 'pairAStats'), /0 free/);
    assert.equal(await page.locator('#pairAResult').isVisible(), false);
    await click(page, 'pairNext');
    assert.match(await text(page, 'pairAStats'), /2 free/);
    await click(page, 'pairSplit');
    assert.equal(await text(page, 'pairCount'), '100 / 109');
    await page.keyboard.press('Escape');
    await click(page, 'replays');
    await page.selectOption('#comparisonExample', 'keep');
    await click(page, 'exampleCompare');
    await page.locator('#comparisonDialog[open]').waitFor();
    assert.match(await text(page, 'pairCount'), /^92 /);
    assert.equal(await page.locator('#pairPlay').getAttribute('aria-label'), 'Play both runs');
    assert.ok(await page.locator('#pairOpenA').isVisible());
    await click(page, 'pairNext');
    assert.match(await text(page, 'pairCount'), /^93 /);
    await click(page, 'pairOpenA');
    await page.locator('body[data-state=replay] #takeOver').waitFor();
    await click(page, 'position');
    assert.equal(await page.locator('#watchExchange').count(), 0);
  },
  { clock: false, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
);
