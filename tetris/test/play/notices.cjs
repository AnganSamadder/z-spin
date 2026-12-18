const assert = require('node:assert/strict');
const { scenario, begin, download, text } = require('./release.cjs');

scenario(
  'Moving away from a hint keeps touch controls visible and tappable',
  async (page) => {
    await begin(page, 'triple', 411030);
    await page.locator('#mobileHint').tap();
    await page.locator('#followHint:enabled').waitFor();
    await page.locator('#reserve').tap();
    assert.match(await text(page, 'notice'), /Guide cleared/);
    const hidden = await page.locator('.touch button').evaluateAll((buttons) => {
      const note = document.querySelector('#notice').getBoundingClientRect();
      return buttons
        .filter((button) => {
          const box = button.getBoundingClientRect();
          return (
            box.top < note.bottom &&
            box.bottom > note.top &&
            box.left < note.right &&
            box.right > note.left
          );
        })
        .map((button) => button.dataset.input);
    });
    assert.deepEqual(hidden, []);
    await page.locator('[data-input=rotateCW]').tap({ timeout: 1000 });
    await page.locator('#mobilePause').tap();
    assert.ok((await download(page)).actions.some((a) => a[3] === 'rotate'));
  },
  { clock: false, viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
);

scenario('The engine buttons advertise the saved keys after H becomes Hard drop', async page => {
  await begin(page, 'zen', 1540017);
  await page.locator('#controls').click();
  for (const [action, key] of [
    ['Show hint', 'f'], ['One move alternate', 'g'], ['One move', 'Delete'],
    ['Hard drop', 'h'], ['Retry seed', 'j'],
  ]) {
    await page.getByRole('button', { name: new RegExp('^' + action + ' key,') }).click();
    await page.keyboard.press(key);
  }
  await page.locator('#saveSettings').click();
  await page.clock.runFor(16);
  await page.keyboard.press('h');
  await page.clock.runFor(16);
  assert.equal(await text(page, 'locks'), '1');
  assert.deepEqual(await page.locator('#retry, #wasmDebugBtn, #step').evaluateAll(
    buttons => buttons.map(b => b.title)
  ), ['Retry seed (J)', 'Show where the engine would play (F)', 'Play one engine move (G)']);
  await page.keyboard.press('j');
  await page.clock.runFor(16);
  assert.equal(await text(page, 'locks'), '0');
  await page.keyboard.press('f');
  await page.clock.runFor(16);
  assert.ok(await page.locator('#hintBar').isVisible());
});
