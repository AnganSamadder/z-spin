'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { launch } = require('./host.cjs');

test('one copied HTML file plays, compares and reviews offline without a server', {timeout:45000}, async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'Z-Spin # offline '));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const file=path.join(root,'Z-Spin 🎮.html');
  await fs.copyFile(path.resolve(__dirname,'../dist/Z-Spin.html'),file);
  const url=pathToFileURL(file).href;
  const browser=await launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true,serviceWorkers:'block'});
  const errors=[];
  const workers=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{
    if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push(r.url());
  });
  page.on('worker',worker=>workers.push(worker));
  page.setDefaultTimeout(8500);
  const waitFor = (id,str)=>page.waitForFunction(([id,str])=>document.getElementById(id).textContent===str,[id,str]);
  const boot=async()=>{
    await page.goto(url);
    await page.waitForSelector('body[data-state=demo] #field');
    assert.deepEqual(errors,[]);
  };
  await boot();
  assert.ok(await page.evaluate(async()=>{
    await document.fonts.ready;
    return ['Space','Mono','Barlow'].every(font=>[...document.fonts].some(face=>face.family===font&&face.status==='loaded'))
      && document.querySelector('.brand img').naturalWidth>0;
  }));
  await page.locator('#replays').click();
  for (const [id,before] of [['triple',31],['combo',24],['sprint',99]]) {
    await page.locator('#highlightExample').selectOption(id);
    await page.locator('#showExample').click();
    await waitFor('locks',String(before));
    await page.locator('#highlights button').first().waitFor();
    await page.locator('#replays').click();
  }
  await page.locator('#highlightExample').selectOption('defense');
  await page.locator('#showExample').click();
  await waitFor('coachTurn','Left · Piece 23 · 1 of 1');
  await page.locator('#coachJump').click();
  await waitFor('position','22 / 23');
  await page.locator('#replays').click();
  await page.locator('#exampleCompare').click();
  await waitFor('pairCount','41 / 86');
  await page.locator('#pairNext').click();
  await waitFor('pairCount','42 / 86');
  await page.locator('#pairOpenB').click();
  await page.locator('#takeOver').click();
  await page.keyboard.press('h');
  await page.waitForSelector('#followHint:enabled');
  assert.ok(workers.length>0);
  await page.keyboard.press('n');
  await waitFor('locks','43');
  await boot();
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=rescue]').click();
  await page.locator('#chooseGame').click();
  await page.waitForSelector('body[data-mode=rescue][data-state=playing]');
  await page.keyboard.press('ArrowUp');
  await page.locator('#screenReplay').click();
  await page.locator('#reviewPressure').click();
  await page.locator('#pressureResult').getByText(/right wall/i).waitFor();
  await waitFor('oneCapacity','7 rows');
  // Two independent workers have to be able to use the same payload.
  await boot();
  workers.length=0;
  await page.locator('#modes').click();
  await page.locator('.mode-tile[data-mode=battle]').click();
  await page.locator('#seed').fill('42');
  await page.locator('#chooseGame').click();
  await page.waitForSelector('body[data-mode=battle][data-state=playing]');
  await page.keyboard.press('b');
  await page.waitForFunction(()=>Number(document.getElementById('locks').textContent)>=5);
  await page.keyboard.press('p');
  assert.equal(workers.length,2);
  await page.locator('#replays').click();
  const [save]=await Promise.all([page.waitForEvent('download'),page.locator('#exportGame').click()]);
  const record=JSON.parse(await fs.readFile(await save.path(),'utf8'));
  const turns=[0,0];
  for(const row of record.actions)if(row.length===5)turns[row[1]]++;
  assert.ok(Math.min(...turns)>=4);
  assert.ok(Math.abs(turns[0]-turns[1])<=1);
  assert.deepEqual(errors,[]);
  assert.deepEqual(await fs.readdir(root),[path.basename(file)]);
});
