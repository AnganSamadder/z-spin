const assert = require('node:assert/strict');
const { scenario, click, download, begin } = require('./release.cjs');

scenario(
  'A touch player can rotate a tablet and still steer, turn and drop',
  async (page) => {
    await begin(page, 'burst', 411004);
    await page.locator('[data-input=moveLeft]').tap();
    const pad = page.locator('.touch');
    for (const [width, height] of [
      [768, 1024],
      [960, 540],
      [1180, 820],
      [1366, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      const buttons = await pad.locator('button:visible').all();
      assert.equal(buttons.length, 7, 'Touch buttons at ' + width + '×' + height);
      for (const button of buttons) {
        const box = await button.boundingBox();
        assert.ok(box.height >= 42 && box.y + box.height <= height, JSON.stringify(box));
      }
    }
    await page.locator('[data-input=rotateCW]').tap();
    await page.locator('[data-input=hardDrop]').tap();
    await page.locator('#play').tap();
    const run = await download(page);
    assert.deepEqual(
      run.actions.map((a) => a[3]),
      ['move_left', 'rotate', 'hard_drop'],
    );
    await click(page, 'screenReplay');
    await page.clock.runFor(16);
    assert.ok(await pad.isHidden());
  },
  { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
);

scenario(
  'A keyboard-only tablet-sized window keeps shortcuts and one hard drop',
  async (page) => {
    assert.ok(await page.locator('.touch').isHidden());
    assert.ok(await page.locator('#instructions').isVisible());
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('p');
    assert.deepEqual(
      (await download(page)).actions.map((a) => a[3]),
      ['hard_drop'],
    );
  },
  { viewport: { width: 1024, height: 768 } },
);

scenario(
  'On a touch tablet a Live duel hint leaves the pad and Next in view',
  async (page) => {
    await begin(page, 'rush', 411030);
    await page.locator('#wasmDebugBtn').tap();
    await page.locator('#followHint:enabled').waitFor();
    for (const [width, height] of [
      [1024, 768],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      for (const selector of ['.touch', '#followHint']) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box && box.y + box.height <= height, selector + ' at ' + width + '×' + height);
      }
    }
    await page.locator('#hideHint').tap();
  },
  { clock: false, viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
);

scenario(
  'A short landscape picker can change mode again after showing extra options',
  async page => {
    for (const [width, height] of [[480, 320], [512, 300], [390, 320]]) {
      await page.setViewportSize({width, height});
      await page.locator('#modes').tap();
      for (const mode of ['triple', 'rush', 'rescue', 'clear', 'zen']) {
        const tile = page.locator('.mode-tile[data-mode=' + mode + ']');
        await tile.tap();
        const visible = await tile.evaluate(button => {
          const list = button.parentElement.getBoundingClientRect();
          const r = button.getBoundingClientRect();
          return r.top >= list.top - 1 && r.bottom <= list.bottom + 1;
        });
        assert.ok(visible, mode + ' clipped at ' + width + '×' + height);
      }
      await page.locator('#seed').fill('1540003');
      await page.locator('#chooseGame').tap();
      assert.equal(await page.locator('body').getAttribute('data-mode'), 'zen');
    }
  },
  { hasTouch: true, isMobile: true },
);
