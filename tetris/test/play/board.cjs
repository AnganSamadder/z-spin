const { readFile } = require('node:fs/promises');
const assert = require('node:assert/strict');
const { scenario, click, download, saved, text } = require('./release.cjs');

scenario(
  'A saved key binding survives reload and plays a downloaded Board lab opening',
  async (page) => {
    await click(page, 'settings');
    await click(page, 'keyTab');
    const drop = page.getByRole('button', { name: /^Hard drop key,/ });
    await drop.click();
    await page.keyboard.press('c');
    assert.match(await text(page, 'captureStatus'), /already used for hold/i);
    await page.keyboard.press('f');
    assert.equal(await drop.textContent(), 'F');
    await click(page, 'saveSettings');
    await page.reload();
    await page.locator('body[data-state=demo]').waitFor();
    await click(page, 'modes');
    await click(page, 'boardLab');
    await click(page, 'labContinue');
    await page.locator('#labSource').selectOption('well');
    await page.locator('#labSeed').fill('411021');
    const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'saveLab')]);
    const buffer = await readFile(await file.path());
    await page.keyboard.press('Escape');
    await click(page, 'replays');
    await page.locator('#fileInput').setInputFiles({
      name: file.suggestedFilename(),
      mimeType: 'application/json',
      buffer,
    });
    await page.locator('#replayDialog').waitFor({ state: 'hidden' });
    await click(page, 'takeOver');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('x');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('f');
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'waveAmount'), '4 / 4');
    const solved = await download(page);
    assert.equal(solved.seed, 411021);
    assert.deepEqual(solved.layout, JSON.parse(buffer).layout);
    assert.equal(solved.actions.filter((a) => a[3] === 'hard_drop').length, 1);
    const book = await saved(page);
    assert.equal(book.recent[0].assisted, true);
    assert.equal(book.scores.lab, undefined);
    await click(page, 'undoPiece');
    await page.locator('body[data-state=playing]').waitFor();
    assert.equal(await text(page, 'waveAmount'), '0 / 4');
  },
  { clock: false, viewport: { width: 360, height: 740 } },
);

scenario(
  'Replay coach makes a real spin, returns to the recording and keeps the landscape transport usable',
  async (page) => {
    await click(page, 'replays');
    await click(page, 'tryCoach');
    await page.locator('#coachTry').waitFor();
    assert.equal(await text(page, 'coachTurn'), 'Piece 54 · 1 of 2');
    await click(page, 'coachTry');
    await page.locator('#turnText').filter({ hasText: 'T-spin single' }).waitFor();
    await page.keyboard.press('n');
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'screenTitle'), 'T-spin single!');
    await click(page, 'backToRecording');
    await page.locator('body[data-state=replay]').waitFor();
    for (const [width, height] of [
      [550, 320],
      [568, 320],
      [740, 360],
      [820, 412],
      [950, 510],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      const problems = await page.locator('#review').evaluate((root) => {
        const bounds = root.getBoundingClientRect();
        const controls = [...root.querySelectorAll('button,input,select,#position')].filter(
          (el) => el.getClientRects().length,
        );
        return controls
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (
              r.left < bounds.left - 1 ||
              r.right > bounds.right + 1 ||
              r.top < bounds.top - 1 ||
              r.bottom > bounds.bottom + 1
            )
              return true;
            if (el.id !== 'position' && (r.width < 24 || r.height < 24)) return true;
            return controls.some((other) => {
              if (el === other) return false;
              const z = other.getBoundingClientRect();
              return (
                Math.min(r.right, z.right) - Math.max(r.left, z.left) > 1 &&
                Math.min(r.bottom, z.bottom) - Math.max(r.top, z.top) > 1
              );
            });
          })
          .map((n) => n.id);
      });
      assert.deepEqual(problems, [], width + ' × ' + height);
    }
    await page.locator('#playbackRate').selectOption('.5');
    await click(page, 'forward');
    await page.locator('#position').filter({ hasText: '54 / 64' }).waitFor();
  },
  { clock: false, viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true },
);

scenario(
  'Board lab grades the right-wall spin and a failed hint leaves an impossible goal playable',
  async (page) => {
    for (const possible of [true, false]) {
      await click(page, 'modes');
      await click(page, 'boardLab');
      await click(page, 'labContinue');
      await page.locator('#labSource').selectOption('wall');
      assert.equal(await page.locator('#labTask').inputValue(), 'spin1');
      if (!possible) await page.locator('#labTask').selectOption('spin3');
      await click(page, 'playLab');
      await page.locator('body[data-state=playing]').waitFor();
      await page.keyboard.press(possible ? 'n' : 'h');
      if (possible) {
        await page.locator('body[data-state=ended]').waitFor();
        assert.equal(await text(page, 'screenTitle'), 'T-spin single!');
      } else {
        await page.getByText(/No finish from here/).waitFor();
        assert.equal(await text(page, 'locks'), '0');
        await page.keyboard.press('ArrowUp');
        await page.locator('body[data-state=ended]').waitFor();
        assert.equal(await text(page, 'screenTitle'), 'Try again');
      }
    }
  },
  { clock: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);

scenario(
  'Play the Z-spin triple by hand, finish the other twists, then load the recording',
  async (page) => {
    const ended = () => page.locator('body[data-state=ended]').waitFor();
    const started = () => page.locator('body[data-state=playing]').waitFor();
    await click(page, 'modes');
    await page.locator('[data-mode="triple"]').click();
    assert.equal(await page.inputValue('#spinDrill'), 'T');
    await page.selectOption('#spinDrill', 'Z');
    await click(page, 'chooseGame');
    await started();
    assert.equal(await text(page, 'modeName'), 'Spin lab');
    assert.equal(await text(page, 'waveDetail'), 'Rotate, then lock in place');
    for (const input of ['ArrowDown', 'x', 'ArrowUp']) await page.keyboard.press(input);
    await ended();
    assert.equal(await text(page, 'screenTitle'), 'Z-spin triple!');
    assert.match(await text(page, 'screenDetail'), /Regular line points/);
    const film = await download(page);
    assert.equal(film.layout.task, 'twist');
    assert.deepEqual(
      film.actions.map((a) => a[3]),
      ['soft_drop', 'rotate', 'hard_drop'],
    );
    for (const [piece, lines] of [
      ['S', 3],
      ['J', 2],
      ['L', 3],
      ['I', 3],
    ]) {
      assert.equal(await text(page, 'screenAction'), 'Next twist');
      await click(page, 'screenAction');
      await started();
      assert.equal(await text(page, 'waveDetail'), 'Rotate, then lock in place');
      await page.keyboard.press('n');
      await ended();
      assert.match(await text(page, 'screenTitle'), new RegExp('^' + piece + '-spin '));
      assert.equal(await text(page, 'lines'), String(lines));
    }
    await click(page, 'replays');
    await page.selectOption('#highlightExample', 'zspin');
    await click(page, 'showExample');
    await page.locator('body[data-state=replay]').waitFor();
    assert.match(await text(page, 'highlights'), /Z-spin triple/);
    assert.equal(await text(page, 'position'), '0 / 1');
  },
  { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, clock: false },
);

scenario(
  'Choose and edit a twist in Board lab and retry a missed turn',
  async (page) => {
    await click(page, 'modes');
    await click(page, 'boardLab');
    if (await page.locator('#labContinue').isVisible()) await click(page, 'labContinue');
    await page.selectOption('#labSource', 'Z');
    assert.equal(await page.inputValue('#labTask'), 'twist');
    await click(page, 'playLab');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('ArrowUp');
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'screenTitle'), 'Try again');
    await click(page, 'screenAction');
    await page.locator('body[data-state=playing]').waitFor();
    await page.keyboard.press('n');
    await page.locator('body[data-state=ended]').waitFor();
    assert.equal(await text(page, 'screenTitle'), 'Z-spin triple!');
  },
  { clock: false },
);
