const assert = require('node:assert/strict');
const { scenario, begin, click, download } = require('./release.cjs');

// A focused element can be in the viewport but completely behind sticky controls.
async function visibleFocus(page) {
  const blocked = await page.evaluate(() => {
    const target = document.activeElement;
    const { x, y, width, height } = target.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return target.contains(top)
      ? null
      : target.getAttribute('aria-label') || target.id || target.tagName;
  });
  assert.equal(blocked, null, 'Focus covered on ' + blocked);
}

scenario(
  'Settings keeps every binding above Save when tabbing at phone width',
  async (page) => {
    await click(page, 'settings');
    await click(page, 'keyTab');
    await page.keyboard.press('Tab'); // Sound & display
    const bindings = page.locator('#keyList button');
    const count = await bindings.count();
    assert.ok(count > 0);
    for (let i = 0; i < count; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await bindings.nth(i).evaluate((el) => document.activeElement === el));
      await visibleFocus(page);
    }
  },
  { viewport: { width: 320, height: 568 } },
);

scenario(
  'Board lab keeps the keyboard cursor below its fixed heading in landscape',
  async (page) => {
    await click(page, 'modes');
    await click(page, 'boardLab');
    await page.locator('#labGrid [tabindex="0"]').focus();
    for (let row = 1; row <= 20; row++) {
      assert.match(
        await page.locator('#labGrid :focus').getAttribute('aria-label'),
        new RegExp('row ' + row + ' from bottom'),
      );
      await visibleFocus(page);
      if (row !== 20) await page.keyboard.press('ArrowUp');
    }
  },
  { viewport: { width: 568, height: 320 } },
);

scenario('Resuming keyboard movement returns Hold, Half turn and Drop to the field', async page => {
  await begin(page, 'zen', 1540002);
  // Keyboard activation still works while deliberately navigating the controls.
  await page.locator('#settings').press('Enter');
  await page.locator('#saveSettings').press('Enter');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.locator('#sound:focus').count(), 'Shift+Tab should reach Sound');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  assert.ok(await page.locator('#settingsDialog').isHidden(), 'Hold reopened Settings');
  await page.locator('#sound').press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#sound').getAttribute('aria-label'), 'Unmute sound');
  const pace = page.locator('#pace');
  await pace.press('ArrowRight');
  assert.equal(await pace.inputValue(), '5');
  await page.keyboard.press('x');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('p');
  const run = await download(page);
  assert.deepEqual(run.actions.map(a => a[3]),
    ['move_left', 'hold', 'move_right', 'rotate_180', 'rotate', 'hard_drop']);
});
