'use strict';
const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launch, newPage, withGame } = require('../host.cjs');
const click = (page, id) => page.locator('#' + id).click();
const text = (page, id) => page.locator('#' + id).textContent();
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zspin.runs.v2')));

async function begin(page, mode, seed) {
  await click(page, 'modes');
  await page.locator('[data-mode="' + mode + '"].mode-tile').click();
  await page.locator('#seed').fill(String(seed));
  await click(page, 'chooseGame');
}

async function download(page) {
  await click(page, 'replays');
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'exportGame')]);
  const recording = JSON.parse(await readFile(await file.path(), 'utf8'));
  await page.keyboard.press('Escape');
  return recording;
}

async function withFile(check) {
  const browser = await launch();
  try {
    await check(browser, pathToFileURL(path.resolve('dist/Z-Spin.html')).href);
  } finally {
    await browser.close();
  }
}

function scenario(name, check, { clock = true, ...options } = {}) {
  for (const offline of [false, true]) {
    const start = offline ? withFile : withGame;
    test((offline ? 'File' : 'Site') + ' · ' + name, { timeout: 30000 }, () =>
      start(async (browser, origin) => {
        const page = await newPage(browser,{ offline, reducedMotion: 'reduce', ...options });
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.route(/^https?:/, (route) => {
          if (
            !offline &&
            route
              .request()
              .url()
              .startsWith(origin + '/')
          )
            return route.continue();
          errors.push('Unexpected network request');
          return route.abort();
        });
        if (clock) await page.clock.install({ time: new Date('2026-12-13T11:00:00Z') });
        await page.goto(origin);
        await page.locator('body[data-state=demo]').waitFor();
        if (clock) await page.clock.pauseAt(new Date('2026-12-13T11:00:10Z'));
        await check(page);
        assert.deepEqual(errors, []);
      }),
    );
  }
}

module.exports = { scenario, begin, click, text, saved, download };
