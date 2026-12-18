'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { scenario, click, text } = require('./release.cjs');

async function open(page, name) {
  await click(page, 'replays');
  await page.locator('#fileInput').setInputFiles(resolve('public/runs/' + name + '.zspin'));
  await page.locator('body[data-state=replay]').waitFor();
  await page.keyboard.press('j');
  await page.locator('#jumpTurn').waitFor();
}

async function choose(page, value) {
  await page.locator('#jumpTurn').fill(value);
  await click(page, 'compareDrops');
  await page.locator('#landingSelect:visible').waitFor();
}
scenario(
  'Compare every landing against a recorded wave and keep playing from a save',
  async (page) => {
    await open(page, 'last');
    await page.locator('#jumpTurn').fill('56');
    await click(page, 'compareDrops');
    assert.match(await text(page, 'jumpError'), /55/);
    await choose(page, '55');
    assert.match(await text(page, 'landingCount'), /15 of 26/);
    assert.match(await text(page, 'landingState'), /Overflow/);
    assert.ok(await page.locator('#keepDrop').isDisabled());
    assert.equal(await page.locator('#landingFields canvas').count(), 2);
    assert.equal(await page.locator('#landingSelect option').count(), 26);
    await click(page, 'onlySafe');
    assert.equal(await page.locator('#landingSelect option').count(), 15);
    assert.ok(await page.locator('#keepDrop').isEnabled());
    const v = await page.locator('#landingSelect').inputValue();
    await click(page, 'nextDrop');
    assert.notEqual(await page.locator('#landingSelect').inputValue(), v);
    await click(page, 'prevDrop');
    assert.equal(await page.locator('#landingSelect').inputValue(), v);
    assert.match(await text(page, 'landingRoute'), /Drop/);
    await click(page, 'keepDrop');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '55');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '56' }).waitFor();
    await page.keyboard.press('r');
    await page.locator('#locks').filter({ hasText: '55' }).waitFor();
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'locks'), '54');
    await click(page, 'position');
    await choose(page, '55');
    await click(page, 'practiceDrop');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '54');
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await page.locator('#landingFields canvas').count(), 0);
  },
  { clock: false },
);

scenario(
  'All landings closes cleanly and a cleared one-drop drill ends there',
  async (page) => {
    await open(page, 'flood');
    await click(page, 'compareDrops');
    await page.keyboard.press('Escape');
    await page.locator('#landingDialog').waitFor({ state: 'hidden' });
    await page.keyboard.press('j');
    await choose(page, '1');
    assert.match(await text(page, 'landingCount'), /30 of 51/);
    assert.equal(await page.locator('#keepDrop').isVisible(), false);
    assert.ok(await page.locator('#practiceDrop').isVisible());
    assert.ok(
      await page.locator('#landingDialog').evaluate((p) => p.scrollWidth <= p.clientWidth + 1),
    );
    await page.keyboard.press('Escape');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await page.locator('#landingSelect option').count(), 0);
    assert.equal(await page.locator('#landingFields canvas').count(), 0);
  },
  { clock: false, viewport: { width: 360, height: 720 } },
);

scenario(
  'Blind example opens at piece 55 from a shared moment and from Replays',
  async (page) => {
    const origin = page.url();
    await page.goto('about:blank');
    await page.goto(origin + '#all-landings');
    await page.locator('#landingSelect:visible').waitFor();
    assert.match(await text(page, 'landingCount'), /15 of 26/);
    assert.match(await text(page, 'landingTitle'), /55/);
    await page.keyboard.press('Escape');
    assert.equal(await text(page, 'locks'), '54');
    await click(page, 'replays');
    await page.selectOption('#highlightExample', 'last');
    await click(page, 'showExample');
    await page.locator('#landingSelect:visible').waitFor();
    assert.equal(await page.locator('#landingSelect option').count(), 26);
    await click(page, 'practiceDrop');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('x');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '55' }).waitFor();
    assert.ok(await page.locator('#screen').isHidden());
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'locks'), '54');
  },
  { clock: false },
);

scenario(
  'Resize a recorded wave, try the drill, and return to the unchanged replay',
  async (page) => {
    await open(page, 'last');
    await choose(page, '55');
    assert.equal(await page.locator('#landingWave').inputValue(), '0');
    assert.ok(await page.locator('#keepDrop').isDisabled());
    await page.selectOption('#landingWave', '6');
    assert.match(await text(page, 'landingState'), /Rescued/);
    assert.equal(await page.locator('#keepDrop').isVisible(), false);
    assert.match(await text(page, 'landingNote'), /practice/i);
    assert.match(await text(page, 'practiceDrop'), /6 rows/);
    await click(page, 'nextDrop');
    const was = await text(page, 'landingRoute');
    await page.selectOption('#landingWave', '1');
    assert.equal(await text(page, 'landingRoute'), was);
    await page.selectOption('#landingWave', '0');
    assert.equal(await text(page, 'landingRoute'), was);
    assert.ok(await page.locator('#keepDrop').isVisible());
    assert.ok(await page.locator('#keepDrop').isEnabled());
    await page.selectOption('#landingWave', '6');
    await click(page, 'practiceDrop');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '0');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('x');
    await page.keyboard.press('ArrowUp');
    await page.locator('#screen:visible').waitFor();
    assert.equal(await text(page, 'locks'), '1');
    await page.keyboard.press('r');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '0');
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'position'), '54 / 55');
    await page.keyboard.press('j');
    await choose(page, '55');
    assert.equal(await page.locator('#landingWave').inputValue(), '0');
    assert.match(await text(page, 'landingState'), /Overflow/);
    assert.ok(await page.locator('#keepDrop').isDisabled());
  },
  { clock: false, viewport: { width: 375, height: 812 } },
);

scenario(
  'Blind 114 has one save among 70 landings and the recorded move blocks the next spawn',
  async (page) => {
    const origin = page.url();
    await page.goto('about:blank');
    await page.goto(origin + '#one-in-70');
    await page.locator('#landingSelect:visible').waitFor();
    assert.match(await text(page, 'landingCount'), /1 of 70/);
    assert.match(await text(page, 'landingTitle'), /114/);
    assert.match(await text(page, 'landingState'), /Next piece blocked/);
    assert.equal(await page.locator('#landingSelect option').count(), 70);
    assert.ok(await page.locator('#keepDrop').isDisabled());
    await click(page, 'onlySafe');
    assert.equal(await page.locator('#landingSelect option').count(), 1);
    assert.match(await text(page, 'landingState'), /1 line cleared/);
    assert.match(await text(page, 'landingRoute'), /Left wall → Drop/);
    await click(page, 'keepDrop');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '114');
    await page.keyboard.press('p');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    assert.equal(await text(page, 'locks'), '113');
    await click(page, 'replays');
    await page.selectOption('#highlightExample', 'spawn');
    await click(page, 'showExample');
    await page.locator('#landingSelect:visible').waitFor();
    assert.match(await text(page, 'landingCount'), /1 of 70/);
    await click(page, 'practiceDrop');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('x');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.locator('#locks').filter({ hasText: '114' }).waitFor();
    assert.ok(await page.locator('#screen').isHidden());
  },
  { clock: false, viewport: { width: 360, height: 720 } },
);

scenario(
  'Recorded entry exposes the blocked columns and preserves the landing comparison',
  async (page) => {
    await open(page, 'spawn');
    const analysis = page.locator('#analysisDialog[open]');
    const test = analysis.locator('.spawn-test');
    assert.equal(await test.count(), 0);
    await page.locator('#jumpTurn').fill('114');
    await click(page, 'jumpAfter');
    await page.locator('#position').filter({ hasText: '114 / 114' }).waitFor();
    assert.equal(await text(page, 'position'), '114 / 114');
    await page.keyboard.press('j');
    await test.locator('summary').click();
    assert.match(await test.locator('summary').innerText(), /Blocked/);
    assert.match(await test.locator('[role=status]').innerText(), /Blocked column/);
    assert.match(await test.locator('small').innerText(), /Recorded.*\+6/);
    const saved = await test.locator('canvas').getAttribute('aria-label');
    await test.getByRole('button', { name: 'Remove a row' }).click();
    assert.equal(await test.locator('.spawn-adjust strong').innerText(), '+5 rows');
    assert.doesNotMatch(await test.locator('summary').innerText(), /Blocked/);
    assert.match(await test.locator('canvas').getAttribute('aria-label'), /fits/);
    await test.getByRole('button', { name: 'Add a row' }).click();
    assert.equal(await test.locator('canvas').getAttribute('aria-label'), saved);
    await test.getByRole('button', { name: 'Add a row' }).click();
    assert.match(await test.locator('[role=status]').innerText(), /overflow/i);
    await test.getByRole('button', { name: 'Reset rise' }).click();
    assert.equal(await text(page, 'position'), '114 / 114');
    assert.equal(await page.locator('#jumpTurn').inputValue(), '114');
    assert.ok(await page.locator('#compareDrops').isHidden());
    await page.locator('#jumpTurn').fill('1');
    assert.ok(await page.locator('#compareDrops').isVisible());
    await test.getByRole('button', { name: 'Compare landings on 114' }).click();
    await page.locator('#landingSelect:visible').waitFor();
    assert.match(await text(page, 'landingCount'), /1 of 70/);
    assert.equal(await page.locator('#analysisDialog .spawn-test').count(), 0);
    await click(page, 'onlySafe');
    await click(page, 'keepDrop');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'locks'), '114');
    assert.equal(await page.locator('body').getAttribute('data-state'), 'playing');
  },
  { clock: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
);
scenario(
  'Recorded entry counts an overflow before drawing a piece',
  async (page) => {
    await open(page, 'last');
    await page.locator('#jumpTurn').fill('55');
    await click(page, 'jumpAfter');
    await page.locator('#position').filter({ hasText: '55 / 55' }).waitFor();
    await page.keyboard.press('j');
    const check = page.locator('#analysisDialog[open] .spawn-test');
    await check.locator('summary').click();
    assert.match(await check.locator('summary').innerText(), /Overflow/);
    assert.match(await check.locator('small').innerText(), /No piece entered/);
    assert.match(await check.locator('[role=status]').innerText(), /overflow/i);
    await check.getByRole('button', { name: 'Remove a row' }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#analysisDialog .spawn-test').count(), 0);
    await page.keyboard.press('j');
    await check.locator('summary').click();
    assert.equal(await check.locator('.spawn-adjust strong').innerText(), '+7 rows');
    assert.ok(await page.locator('#takeOver').isDisabled());
  },
  { clock: false },
);
