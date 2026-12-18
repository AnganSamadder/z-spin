// Smoke-test the release directory through the same HTTP entry point players use.
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require('playwright-core');

async function launch(){
  const name = process.env.ZSPIN_BROWSER || 'chromium';
  if (name === 'firefox') return firefox.launch({ headless: true });
  if (name === 'webkit') return webkit.launch({ headless: true });
  if (name !== 'chromium') throw Error('Unknown ZSPIN_BROWSER: ' + name);
  const executablePath = process.env.CHROME_PATH ||
    ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
  return chromium.launch({ executablePath, headless: true });
}

function newPage(browser, options = {}) {
  // Firefox supports touch input and small viewports, but does not emulate
  // a mobile browser's viewport meta tag.
  if (browser.browserType().name() !== 'firefox') return browser.newPage(options);
  const {isMobile, ...desktop} = options;
  return browser.newPage(desktop);
}

async function withGame(run) {
  const server = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
  });
  server.stderr.pipe(process.stderr);
  let browser;
  try {
    const port = await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.once('exit', (code) => reject(new Error('Server exited ' + code)));
      server.stdout.on('data', (data) => {
        const match = data.toString().match(/listening on port (\d+)/i);
        if (match) resolve(Number(match[1]));
      });
    });
    const url = 'http://127.0.0.1:' + port;
    const response = await fetch(url);
    assert.equal(response.status, 200, 'Missing game page');
    assert.match(await response.text(), /<title>.*Z-Spin/i);
    const wasm = await fetch(url + '/wasm/z_spin_engine_bg.wasm');
    assert.equal(wasm.status, 200);
    assert.match(wasm.headers.get('content-type'), /^application\/wasm/);
    browser = await launch();
    await run(browser, url);
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null && server.kill()) await once(server, 'exit');
  }
}

module.exports = { launch, withGame, newPage };
