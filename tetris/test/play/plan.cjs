const assert = require('node:assert/strict');
const { scenario, begin, click, text, download } = require('./release.cjs');

scenario(
  'Plan preview changes only the diagram and the player performs all five locks',
  async (page) => {
    await begin(page, 'zen', 1555801);
    await page.keyboard.press('h');
    await page.locator('#followHint:enabled').waitFor();
    await click(page, 'debugModeBtn');
    const steps = page.locator('#hintPlan .plan-order button');
    assert.equal(await steps.count(), 5);
    assert.equal(await page.locator('#analysisDialog .spawn-test').count(),0);
    const diagram = page.locator('#hintPlan figure canvas');
    const landing = await diagram.getAttribute('aria-label');
    assert.ok(landing);
    await steps.last().click();
    assert.equal(await steps.last().getAttribute('aria-pressed'), 'true');
    assert.notEqual(await diagram.getAttribute('aria-label'), landing);
    assert.equal(await text(page, 'locks'), '0');
    assert.ok(
      await page.locator('#analysisDialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    );
    await click(page, 'followPlan');
    await page.locator('#hintLabel').filter({ hasText: 'Plan 1 / 5' }).waitFor();
    assert.equal(await text(page, 'locks'), '0');
    assert.ok(await page.locator('#cycleHint').isHidden());
    let count = 0;
    while (await page.locator('#hintBar').isVisible()) {
      const index = Number(await text(page, 'locks')) + 1;
      assert.equal(await text(page, 'hintLabel'), 'Plan ' + index + ' / 5');
      assert.ok(++count < 65);
      await click(page, 'followHint');
    }
    assert.equal(await text(page, 'locks'), '5');
    await page.locator('#notice').filter({ hasText: 'Plan complete' }).waitFor();
    const file = await download(page);
    assert.equal(file.actions.filter((row) => row[3] === 'hard_drop').length, 5);
    assert.equal(file.actions.filter((row) => row[2] === 'player').length, count);
    assert.ok(file.actions.every((row) => row[2] !== 'engine'));
  },
  { clock: false, viewport: { width: 320, height: 660 }, hasTouch: true, isMobile: true },
);

scenario(
  'A different hint landing has no attached plan',
  async (page) => {
    await begin(page, 'zen', 1555801);
    await click(page, 'wasmDebugBtn');
    await page.locator('#cycleHint').waitFor();
    await click(page, 'debugModeBtn');
    await page.locator('#hintPlan').waitFor();
    await page.locator('#hintLandings button').nth(1).click();
    await click(page, 'debugModeBtn');
    assert.equal(await page.locator('#hintPlan').count(), 0);
    await page.keyboard.press('Escape');
    assert.equal(await text(page, 'locks'), '0');
  },
  { clock: false },
);

scenario(
  'A Dig preview shows the board after a clear without using the piece',
  async (page) => {
    await begin(page, 'deep', 42);
    await page.keyboard.press('h');
    await page.locator('#followHint:enabled').waitFor();
    await click(page, 'debugModeBtn');
    await page.locator('#hintPlan .plan-order button').last().click();
    const canvas = page.locator('#hintPlan figure canvas');
    const landing = await canvas.evaluate((c) => c.toDataURL());
    const change = page.locator('#hintPlan .plan-result');
    assert.equal(await change.count(), 1);
    await change.click();
    assert.notEqual(await canvas.evaluate((c) => c.toDataURL()), landing);
    assert.match(await canvas.getAttribute('aria-label'), /After/);
    await change.focus();
    assert.equal(await change.evaluate((b) => b === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await canvas.evaluate((c) => c.toDataURL()), landing);
    assert.equal(await text(page, 'locks'), '0');
  },
  { clock: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);

scenario(
  'Copy position downloads an inspectable Sprint hint when clipboard access is blocked',
  async (page) => {
    const { readFile } = require('node:fs/promises');
    const { inspect } = require('../../bench/inspect.cjs');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await begin(page, 'sprint', 42);
    await page.locator('#profile').selectOption('Sprint');
    await click(page, 'wasmDebugBtn');
    await page.locator('#followHint:enabled').waitFor();
    await click(page, 'debugModeBtn');
    const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'copyMove')]);
    const data = await readFile(await file.path(), 'utf8');
    const result = inspect(data);
    assert.equal(result.profile, 'Sprint');
    assert.equal(result.mode, 'sprint');
    assert.ok(result.matches);
    assert.deepEqual(result.target, JSON.parse(data).selected);
    assert.equal(await text(page, 'locks'), '0');
  },
  { clock: false },
);

scenario('Move analysis uses the last unseen piece when it follows from the bag', async page => {
  await click(page, 'settings');
  await page.locator('#setting-nextQueueSize').evaluate((e)=>{
    e.value='0';
    for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}));
  });
  await click(page,'saveSettings');
  await begin(page,'blind',42);
  await page.keyboard.press('c');
  for(let i=0;i<4;i++)await page.keyboard.press('ArrowUp');
  await page.keyboard.press('h');
  await page.locator('#followHint:enabled').waitFor();
  assert.equal(await text(page,'locks'),'4');
  assert.ok(await page.locator('#queue').isHidden());
  await click(page,'debugModeBtn');
  const dialog=page.locator('#analysisDialog[open]');
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /Six pieces have appeared in this bag\. Only [IOTSZJL] remains\./);
  const steps=dialog.locator('#hintPlan .plan-order button');
  assert.equal(await steps.count(),2);
  const spawn = dialog.locator('.spawn-test');
  await spawn.locator('summary').click();
  assert.equal(await spawn.locator('.spawn-draws button').count(), 1);
  await steps.last().click();
  assert.equal(await spawn.locator('.spawn-draws button').count(), 7);
  assert.match(await spawn.locator('small').innerText(), /Hypothetical/i);
  assert.equal(await steps.last().getAttribute('aria-pressed'),'true');
  await click(page,'followPlan');
  await page.locator('#hintLabel').filter({ hasText:'Plan 1 / 2' }).waitFor();
  let n=0;
  while(Number(await text(page,'locks'))<6) {
    assert.ok(++n<36);
    await click(page,'followHint');
  }
  assert.ok(await page.locator('#queue').isHidden());
  await page.locator('#notice').filter({hasText:'Plan complete'}).waitFor();
}, { clock:false });

scenario(
  'Check a spawn in Blind with no previews, one move and no wave information',
  async (page) => {
    await click(page, 'settings');
    await page.locator('#setting-nextQueueSize').evaluate((control) => {
      control.value = '0';
      for (const type of ['input', 'change'])
        control.dispatchEvent(new Event(type, { bubbles: true }));
    });
    await click(page, 'saveSettings');
    await begin(page, 'blind', 42);
    await page.keyboard.press('h');
    await page.locator('#followHint:enabled').waitFor();
    await click(page, 'debugModeBtn');
    await page.locator('#analysisDialog[open]').waitFor();
    assert.equal(await page.locator('#hintPlan').count(), 0);
    const panel = page.locator('#analysisDialog .spawn-test');
    await panel.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.match(await panel.locator('small').innerText(), /Hypothetical/i);
    assert.equal(await panel.locator('.spawn-draws button').count(), 6);
    const down = panel.getByRole('button', { name: 'Remove a row' });
    const up = panel.getByRole('button', { name: 'Add a row' });
    assert.ok(await down.isDisabled());
    for (let i = 0; i < 7; i++) await up.click();
    assert.ok(await up.isDisabled());
    await up.focus();
    await page.keyboard.press('Enter');
    assert.ok(await up.evaluate((b) => document.activeElement === b));
    assert.equal(await panel.locator('.spawn-adjust strong').textContent(), '+7 rows');
    assert.match(await panel.locator('[role=status]').innerText(), /6 of 6 fit/);
    await down.click();
    assert.equal(await panel.locator('.spawn-adjust strong').textContent(), '+6 rows');
    await page.keyboard.press('Escape');
    assert.equal(await text(page, 'locks'), '0');
    assert.ok(await page.locator('#queue').isHidden());
  },
  { clock: false, viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
);
