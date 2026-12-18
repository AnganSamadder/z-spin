const assert = require('node:assert/strict');
const { scenario, begin, click, saved, download, text } = require('./release.cjs');

async function playDigToLastDrop(page) {
  await begin(page, 'dig', 411009);
  await page.clock.runFor(16);
  await page.keyboard.press('r');
  await digInputs(page);
}

async function digInputs(page, step = 32) {
  const moves = 'RxU xU DxU cLLLzU LLzU cxLLLLU RRRRU RRRRU cDRRU xU cRRRRxU cLTU cLLLzU cDLxU RDz';
  const keys = { L: 'ArrowLeft', R: 'ArrowRight', T: 'ShiftLeft', D: 'ArrowDown', U: 'ArrowUp' };
  for (const code of moves.replaceAll(' ', '')) {
    await page.clock.runFor(step);
    await page.keyboard.press(keys[code] || code);
  }
}

scenario('Race a verified Dig ghost, retry and restore the replay without claiming a personal best', async page => {
  const frame = () => page.clock.runFor(16);
  await playDigToLastDrop(page);
  await page.clock.runFor(32);
  await page.keyboard.press('ArrowUp');
  await frame();
  const original = await saved(page);
  await click(page, 'screenReplay');
  await frame();
  await click(page, 'forward');
  await frame();
  const turn = await text(page, 'position');
  await page.selectOption('#playbackRate', '.5');
  await click(page, 'raceReplay');
  await frame();
  assert.equal(await text(page, 'screenAction'), 'Start race');
  assert.match(await text(page, 'screenDetail'), /00:04\.3/);
  assert.equal(await text(page, 'opponentName'), 'Ghost · ½×');
  assert.equal(await text(page, 'rivalCount'), '0');
  await page.clock.runFor(512);
  assert.equal(await text(page, 'time'), '00:00.0');
  await click(page, 'screenAction');
  await page.clock.runFor(1040);
  await page.keyboard.press('p');
  await frame();
  const count = Number(await text(page, 'rivalCount'));
  assert.ok(count > 0);
  await page.clock.runFor(1008);
  assert.equal(Number(await text(page, 'rivalCount')), count);
  await page.keyboard.press('p');
  await page.clock.runFor(3600);
  assert.match(await text(page, 'trade'), /Finished/);
  await page.keyboard.press('r');
  await frame();
  assert.equal(await text(page, 'rivalCount'), '0');
  await click(page, 'screenAction');
  await digInputs(page, 16);
  await frame();
  await page.keyboard.press('ArrowUp');
  await frame();
  assert.equal(await text(page, 'screenTitle'), 'You win!');
  const records = await saved(page);
  assert.equal(records.scores.dig, original.scores.dig);
  assert.equal(records.recent[0].assisted, true);
  assert.ok(JSON.parse(records.recent[0].data).duration < records.scores.dig);
  await click(page, 'backToRecording');
  await frame();
  assert.equal(await text(page, 'position'), turn);
  assert.ok(await page.locator('#opponentPanel').isHidden());
  await click(page, 'exitReplay');
  await frame();
  assert.equal(await text(page, 'screenTitle'), 'Complete!');
  assert.deepEqual(await download(page), JSON.parse(original.recent[0].data));
});

scenario(
  'Dig 10 charges a manual best through the final key, even between delayed frames',
  async (page) => {
    await playDigToLastDrop(page);
    // Delay only the second frame. The keyboard and performance clock keep running.
    await page.evaluate(() => {
      const request = window.requestAnimationFrame;
      window.requestAnimationFrame = (callback) => {
        window.requestAnimationFrame = request;
        return setTimeout(() => request(callback), 560);
      };
    });
    await page.clock.runFor(16 + 503);
    await page.keyboard.press('ArrowUp');
    const book = await saved(page);
    const run = JSON.parse(book.recent[0].data);
    assert.equal(book.recent[0].assisted, false);
    assert.equal(run.actions.length, 68);
    assert.equal(book.scores.dig, 67 * 32 + 16 + 503);
    assert.equal(run.duration, book.scores.dig);
    assert.equal(run.actions.at(-1)[0], run.duration);
  },
);

scenario(
  'Between frames, pause and settings preserve active milliseconds and exclude idle time',
  async (page) => {
    await begin(page, 'sprint', 411010);
    await page.clock.runFor(16);
    await page.keyboard.press('r');
    await page.clock.runFor(23);
    await page.keyboard.press('ArrowLeft');
    await page.clock.runFor(5);
    await page.keyboard.press('p');
    await page.clock.runFor(1000);
    await page.keyboard.press('p');
    await page.clock.runFor(21);
    await click(page, 'settings');
    await page.clock.runFor(1000);
    await click(page, 'saveSettings');
    await page.clock.runFor(27);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('p');
    const run = await download(page);
    assert.deepEqual(
      run.actions.map((a) => a[0]),
      [23, 28 + 21 + 27],
    );
    assert.equal(run.duration, 76);
  },
);

scenario('Rapid taps between frames cannot postpone gravity or double-count time', async (page) => {
  await begin(page, 'zen', 411040);
  await page.clock.runFor(16);
  await page.keyboard.press('r');
  for (let i = 0; i < 50; i++) {
    await page.clock.runFor(11);
    await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft');
  }
  await page.keyboard.press('p');
  const run = await download(page);
  assert.deepEqual(
    run.actions.filter((a) => a[2] === 'clock'),
    [[512, 0, 'clock', 'gravity']],
  );
  assert.equal(run.duration, 550);
});

scenario(
  'A timed retry shows both the running clock and the earned best on small screens',
  async (page) => {
    await playDigToLastDrop(page);
    await page.clock.runFor(32);
    await page.keyboard.press('ArrowUp');
    await page.clock.runFor(16);
    assert.equal((await saved(page)).scores.dig, 2176);
    await page.keyboard.press('r');
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [600, 800],
      [768, 1024],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await page.clock.runFor(16);
      assert.equal(await page.locator('#best').textContent(), 'Your best · 00:02.1');
      for (const selector of ['#time', '#best', '.mobile-actions']) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(
          box && box.y + box.height <= height + 1 && box.x + box.width <= width + 1,
          selector + ' hidden or outside ' + width + '×' + height,
        );
      }
      const best = await page.locator('#best').boundingBox();
      const score = await page.locator('#score').boundingBox();
      assert.ok(best.x + best.width <= score.x || best.y >= score.y + score.height);
    }
    await page.setViewportSize({ width: 375, height: 667 });
    for (const [mode, seed] of [
      ['deep', 411041],
      ['sprint', 411042],
    ]) {
      await begin(page, mode, seed);
      await page.clock.runFor(16);
      assert.ok(await page.locator('#time').isVisible());
      assert.ok(await page.locator('#best').isHidden());
    }
  },
  { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true },
);

scenario('The built-in ghost starts paused on the correct board and supports another speed', async page => {
  const frame=()=>page.clock.runFor(16);
  await click(page,'replays');
  await click(page,'tryRace');
  await page.locator('#screenAction').waitFor();
  assert.equal(await text(page,'screenAction'),'Start race');
  assert.equal(await text(page,'seedLabel'),'Seed 42');
  assert.equal(await text(page,'rivalPending'),'00:17.000');
  await click(page,'backToRecording');
  await frame();
  assert.equal(await text(page,'position'),'0 / 17');
  await page.selectOption('#playbackRate','.25');
  await click(page,'raceReplay');
  assert.equal(await text(page,'rivalPending'),'01:08.000');
  await click(page,'screenAction');
  await page.clock.runFor(3984);
  assert.equal(await text(page,'rivalCount'),'0');
  await page.clock.runFor(32);
  assert.equal(await text(page,'rivalCount'),'1');
  await page.keyboard.press('p');
  await frame();
  await click(page,'backToRecording');
  await frame();
  await click(page,'exitReplay');
  await frame();
  assert.ok(await page.locator('body[data-state=demo]').isVisible());
  await begin(page,'deep',1);
  await page.keyboard.press('ArrowUp');
  await frame();
  await click(page,'replays');
  await click(page,'reviewGame');
  await frame();
  assert.ok(await page.locator('#raceReplay').isHidden());
  assert.ok(await page.locator('#opponentPanel').isHidden());
}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });


scenario('Outlast a Survival recording at your own pace, then return to the exact replay turn',async page=>{
  const frame=()=>page.clock.runFor(32);
  const press=async key=>{await page.keyboard.press(key);await frame();};
  const drop=()=>press('ArrowUp');
  await begin(page,'burst',2);
  await frame();
  for(let i=0;i<7;i++)await drop();
  assert.equal(await text(page,'screenTitle'),'Game over');
  const original=await saved(page);
  await click(page,'screenReplay');
  await frame();
  await click(page,'forward');
  await frame();
  const position=await text(page,'position');
  assert.match(position,/1 \/ 7/);
  const button=page.locator('#raceReplay');
  for(const [width,height] of [[320,568],[550,510],[600,440],[390,844]]){
    await page.setViewportSize({width,height});
    await frame();
    assert.ok(await button.evaluate(b=>b.clientWidth>=b.scrollWidth));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const exit=await page.locator('#exitReplay').boundingBox();
    assert.ok(exit.x+exit.width<=width);
  }
  await page.selectOption('#playbackRate','4');
  await click(page,'raceReplay');
  await frame();
  assert.equal(await text(page,'screenTitle'),'Outlast the ghost');
  assert.match(await text(page,'screenDetail'),/Survive piece 7/);
  const rival=()=>page.locator('#rival').evaluate(c=>c.toDataURL());
  const start=await rival();
  await click(page,'screenAction');
  await page.clock.runFor(480);
  assert.equal(await text(page,'rivalCount'),'0');
  await drop();
  assert.notEqual(await rival(),start);
  assert.equal(await text(page,'rivalCount'),'1');
  await press('p');
  await page.clock.runFor(1008);
  assert.equal(await text(page,'rivalCount'),'1');
  await press('p');
  for(let i=1;i<7;i++)await drop();
  assert.equal(await text(page,'screenTitle'),'Tied!');
  await click(page,'screenAction');
  await frame();
  assert.equal(await text(page,'rivalCount'),'0');
  assert.equal(await rival(),start);
  await click(page,'screenAction');
  await drop();
  await press('ArrowRight');
  for(let i=1;i<5;i++)await drop();
  assert.equal(await text(page,'turnText'),'11 free (+1)');
  assert.equal(await text(page,'trade'),'10 rows free');
  await drop();
  await drop();
  assert.equal(await text(page,'turnText'),'You +1');
  assert.match(await text(page,'notice'),/beat the ghost/i);
  assert.equal(await text(page,'trade'),'Out');
  assert.ok(await page.locator('body[data-state=playing]').isVisible());
  await drop();
  assert.equal(await text(page,'screenTitle'),'You win!');
  assert.equal(await text(page,'screenDetail'),'You lasted 1 piece longer.');
  assert.equal(await text(page,'notice'),'');
  const after=await saved(page);
  assert.equal(after.scores.burst,original.scores.burst);
  assert.equal(after.recent[0].assisted,true);
  await click(page,'backToRecording');
  await frame();
  assert.equal(await text(page,'position'),position);
  assert.ok(await page.locator('#opponentPanel').isHidden());
  await click(page,'exitReplay');
  await frame();
  assert.equal(await text(page,'screenTitle'),'Game over');
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

scenario('Every bundled ghost opens a playable race and returns to the correct recording',async page=>{
  const frame=()=>page.clock.runFor(32);
  for(const [name,seed,locks,title] of [
    ['opener',2,7,'Outlast the ghost'],['first',252121,64,'Outlast the ghost'],
    ['second',252121,86,'Outlast the ghost'],['save',400695,45,'Outlast the ghost'],
    ['sprint',296001,100,'Race the ghost'],['ghost',42,17,'Race the ghost'],
  ]){
    const timed=name==='sprint'||name==='ghost';
    await click(page,'replays');
    await page.selectOption('#ghostExample',name);
    assert.match(await text(page,'ghostGoal'),timed?/second/:/drop|wave|piece/);
    assert.match(await text(page,'tryRace'),timed?/Race/:/Outlast/);
    await click(page,'tryRace');
    await page.locator('#screenAction').waitFor();
    await frame();
    assert.equal(await text(page,'screenTitle'),title);
    assert.equal(await text(page,'seedLabel'),'Seed '+seed);
    if(!timed)assert.equal(await text(page,'rivalPending'),'Out on piece '+locks);
    await click(page,'screenAction');
    await frame();
    await page.keyboard.press('ArrowUp');
    await frame();
    assert.equal(await text(page,'locks'),'1');
    if(!timed)assert.equal(await text(page,'rivalCount'),'1');
    await page.keyboard.press('p');
    await frame();
    await click(page,'backToRecording');
    await frame();
    assert.equal(await text(page,'position'),'0 / '+locks);
    await click(page,'exitReplay');
    await frame();
    assert.ok(await page.locator('body[data-state=demo]').isVisible());
  }
},{viewport:{width:360,height:780},hasTouch:true,isMobile:true});

scenario('Four engines lost on 55. Play the last piece, retry it and jump into another turn',async page=>{
  const frame=()=>page.clock.runFor(32);
  const tap=async id=>{await click(page,id);await frame();};
  const key=async k=>{await page.keyboard.press(k);await frame();};
  const screen=()=>text(page,'screenTitle');
  await tap('replays');
  assert.equal(await page.locator('#ghostExample option[value=last]').count(),1);
  await page.selectOption('#ghostExample','last');
  assert.match(await text(page,'ghostGoal'),/55/);
  await tap('tryRace');
  await page.locator('#screenAction').waitFor();
  await frame();
  assert.equal(await screen(),'Outlast the ghost');
  assert.equal(await text(page,'rivalCount'),'54');
  assert.equal(await text(page,'locks'),'54');
  assert.equal(await text(page,'screenAction'),'Play piece 55');
  await page.setViewportSize({width:568,height:320});
  await frame();
  const fits=()=>page.locator('#screen').evaluate(s=>s.scrollHeight<=s.clientHeight+1);
  assert.ok(await fits(),'all three actions fit in landscape');
  assert.equal(await text(page,'mobilePlay'),'Start race');
  await page.setViewportSize({width:390,height:844});
  await frame();
  assert.equal(await text(page,'switchStart'),'Start from 1');
  assert.equal(await text(page,'rivalPending'),'Out on piece 55');
  await tap('screenAction');
  await key('x');
  for(let i=0;i<4;i++)await key('ArrowRight');
  await key('ArrowUp');
  assert.equal(await screen(),'Tied!');
  assert.equal(await text(page,'screenAction'),'Retry from here');
  await tap('screenAction');
  assert.equal(await text(page,'rivalCount'),'54');
  await tap('screenAction');
  for(const k of ['ArrowDown','x','ArrowUp'])await key(k);
  assert.equal(await text(page,'turnText'),'You +1');
  assert.match(await text(page,'notice'),/beat the ghost/i);
  assert.equal(await text(page,'trade'),'Out');
  await key('r');
  assert.equal(await text(page,'locks'),'54');
  await tap('switchStart');
  assert.ok(await page.locator('body[data-state=playing]').isVisible());
  assert.equal(await text(page,'rivalCount'),'0');
  assert.equal(await text(page,'locks'),'0');
  await key('p');
  assert.ok(await page.locator('#switchStart').isHidden());
  await tap('backToRecording');
  assert.equal(await text(page,'position'),'54 / 55');
  assert.ok(!(await saved(page))?.recent?.length);
  await tap('back');
  await tap('nextInput');
  const pos=await text(page,'position');
  const cursor=await page.locator('#timeline').inputValue();
  assert.equal(pos,'53 / 55');
  await tap('raceReplay');
  assert.equal(await text(page,'locks'),'0');
  assert.equal(await text(page,'switchStart'),'Play piece 54');
  await tap('switchStart');
  assert.equal(await text(page,'rivalCount'),'53');
  assert.equal(await text(page,'locks'),'53');
  await key('p');
  await tap('backToRecording');
  assert.equal(await text(page,'position'),pos);
  assert.equal(await page.locator('#timeline').inputValue(),cursor);
  await tap('exitReplay');
  assert.ok(await page.locator('body[data-state=demo]').isVisible());
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

scenario('A tap just before a frame gets only its actual time toward auto-shift', async page => {
  await begin(page, 'zen', 1540001);
  await page.clock.runFor(16);
  await page.keyboard.press('r');
  await page.clock.runFor(15);
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(81); // Cross six frames, but release before the default 90 ms DAS.
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('p');
  const run = await download(page);
  assert.deepEqual(run.actions.map(a => a[3]), ['move_left', 'hard_drop']);
});

scenario('A soft drop just before a late frame still gets a full lock delay', async page => {
  await begin(page, 'zen', 1540013);
  await page.clock.runFor(16);
  await page.keyboard.press('r');
  // Leave the event loop running while one animation frame is delayed.
  await page.evaluate(() => {
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      window.requestAnimationFrame = request;
      return setTimeout(() => request(callback), 96);
    };
  });
  await page.clock.runFor(127);
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 48; i++) {
    await page.clock.runFor(11);
    await page.keyboard.press('ArrowDown'); // Blocked inputs cannot postpone the lock.
  }
  await page.keyboard.press('p');
  const {actions} = await download(page);
  const lock = actions.find(a => a[3] === 'lock');
  assert.equal(actions[0][3], 'soft_drop');
  assert.ok(lock, 'Blocked drops delayed the lock');
  assert.equal(lock[0] - actions[0][0], 513); // First display frame after 500 ms.
});

scenario('Two turns of a T on 94. Rewind, outlast A using the nine moves from B, and retry', async page => {
  const frame = () => page.clock.runFor(32);
  const tap = async id => { await click(page, id); await frame(); };
  await tap('replays');
  assert.equal(await page.locator('#comparisonExample option[value=turn]').count(), 1);
  await page.selectOption('#comparisonExample', 'turn');
  assert.match(await text(page, 'comparisonGoal'), /seven/);
  await tap('exampleCompare');
  await page.locator('#comparisonDialog[open]').waitFor();
  assert.equal(await text(page, 'pairCount'), '93 / 110');
  assert.equal(await text(page, 'pairTitle'), 'One T, two endings');
  assert.match(await text(page, 'pairNote'), /outline/i);
  assert.match(await page.locator('#pairA').getAttribute('aria-label'), /T outline.*column 5, row 12/);
  assert.match(await page.locator('#pairB').getAttribute('aria-label'), /T outline.*column 7, row 12/);
  assert.notEqual(...await page.locator('.pair-fields canvas').evaluateAll(els => els.map(el => el.toDataURL())));
  await tap('pairNext');
  for (const side of ['A', 'B']) {
    assert.match(await text(page, 'pair' + side + 'Stats'), /8 free/);
    assert.doesNotMatch(await page.locator('#pair' + side).getAttribute('aria-label'), /outline/);
  }
  for (let i=0; i<3; i++) await tap('pairNext');
  assert.match(await text(page, 'pairAStats'), /4 free/);
  assert.match(await text(page, 'pairBStats'), /2 free/);
  assert.match(await text(page, 'pairNote'), /five/);
  await tap('pairFinish');
  assert.equal(await text(page, 'pairAResult'), 'Out at 102');
  assert.equal(await text(page, 'pairAStats'), 'Needed 7 · Had 6');
  assert.equal(await text(page, 'pairBStats'), 'Needed 7 · Had 8');
  assert.match(await text(page, 'pairNote'), /Z/);
  assert.equal(await text(page, 'pairGuide'), 'Beat A from piece 94');
  await tap('pairGuide');
  assert.equal(await text(page, 'screenAction'), 'Play piece 94');
  assert.equal(await text(page, 'rivalPending'), 'Out on piece 102');
  await tap('screenAction');
  // Real controls, including the tuck on 98. Repeated taps reach the walls.
  const keys = { L: 'ArrowLeft', R: 'ArrowRight', D: 'ArrowDown', U: 'ArrowUp', T: 'ShiftLeft' };
  const line = 'RxU RRRRRzU LLLLLU LTU cDRzU cLLLLLU xRRRRRU cxU LzU';
  for (const code of line.replaceAll(' ', '')) {
    await page.keyboard.press(keys[code] || code);
    await frame();
  }
  assert.equal(await text(page, 'locks'), '102');
  assert.equal(await text(page, 'trade'), 'Out');
  assert.match(await text(page, 'notice'), /beat the ghost/i);
  await page.keyboard.press('r');
  await frame();
  assert.equal(await text(page, 'locks'), '93');
  await tap('backToRecording');
  assert.equal(await text(page, 'position'), '93 / 102');
  await tap('exitReplay');
  assert.ok(await page.locator('body[data-state=demo]').isVisible());
}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

scenario('Race your own timed finish after three other runs and beat it without replacing the solo best', async page => {
  const frame = () => page.clock.runFor(32);
  await playDigToLastDrop(page);
  await frame();
  await page.keyboard.press('ArrowUp');
  await frame();
  const original = await saved(page);
  const time = original.scores.dig;
  for (const seed of [2, 15, 26]) {
    await begin(page, 'burst', seed);
    await frame();
    await page.keyboard.press('ArrowUp');
    await frame();
  }
  await begin(page, 'zen', 12);
  await frame();
  assert.ok(!(await saved(page)).recent.some(r => r.mode === 'dig'));
  await click(page, 'replays');
  const option = page.locator('#ghostExample option[value="my-dig"]');
  assert.equal(await option.count(), 1);
  assert.match(await option.textContent(), /Dig 10/);
  await page.selectOption('#ghostExample','my-dig');
  assert.match(await text(page,'ghostGoal'),/411009/);
  assert.match(await text(page,'tryRace'),/Beat my time/);
  const [file]=await Promise.all([page.waitForEvent('download'),click(page,'saveGhost')]);
  assert.equal(file.suggestedFilename(),'z-spin-dig-411009.zspin');
  assert.equal(await require('node:fs/promises').readFile(await file.path(),'utf8'),original.recent[0].data);
  await page.selectOption('#ghostExample','ghost');
  assert.ok(await page.locator('#saveGhost').isHidden());
  await page.selectOption('#ghostExample','my-dig');
  await click(page,'tryRace');
  await frame();
  assert.equal(await text(page,'screenTitle'),'Race the ghost');
  assert.equal(await text(page,'seedLabel'),'Seed 411009');
  await click(page,'screenAction');
  await digInputs(page,16);
  await frame();
  await page.keyboard.press('ArrowUp');
  await frame();
  assert.equal(await text(page,'screenTitle'),'You win!');
  const after=await saved(page);
  assert.equal(after.scores.dig,time);
  assert.equal(after.recent[0].assisted,true);
  assert.deepEqual(after.finishes,original.finishes);
  await click(page,'backToRecording');
  await frame();
  assert.match(await text(page,'position'),/0 \/ 15/);
  await click(page,'exitReplay');
  await frame();
  assert.equal(await text(page,'seedLabel'),'Seed 12');
});

scenario('Outlast your own survival finish and reject an incorrect local target', async page => {
  const frame = () => page.clock.runFor(32);
  await begin(page,'burst',2);
  await frame();
  for(let i=0;i<7;i++){await page.keyboard.press('ArrowUp');await frame();}
  assert.equal(await text(page,'screenTitle'),'Game over');
  const original=await saved(page);
  for(let i=0;i<2;i++){
    await click(page,'replays');
    assert.equal(await page.locator('#ghostExample option[value="my-burst"]').count(),1);
    await page.selectOption('#ghostExample','my-burst');
    assert.match(await text(page,'ghostGoal'),/piece 7/);
    for(const name of ['saveGhost','tryRace'])assert.ok(await page.locator('#'+name).evaluate(el=>el.clientWidth>=el.scrollWidth&&el.clientHeight>=40));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if(!i)await page.keyboard.press('Escape');
    await frame();
  }
  await click(page,'tryRace'); await frame();
  assert.equal(await text(page,'screenTitle'),'Outlast the ghost');
  assert.equal(await text(page,'rivalPending'),'Out on piece 7');
  await click(page,'screenAction'); await frame();
  await page.keyboard.press('ArrowUp'); await frame();
  await page.keyboard.press('ArrowRight'); await frame();
  for(let i=1;i<7;i++){await page.keyboard.press('ArrowUp');await frame();}
  assert.equal(await text(page,'rivalCount'),'7');
  assert.ok(await page.locator('#screenAction').isHidden());
  await page.keyboard.press('p');await frame();
  assert.match(await text(page,'screenDetail'),/beat the ghost/i);
  assert.deepEqual((await saved(page)).finishes,original.finishes);
  await page.evaluate(book=>{
    book.finishes[0].target=8;
    localStorage.setItem('zspin.runs.v2',JSON.stringify(book));
  },original);
  await page.reload();
  await page.locator('body[data-state=demo]').waitFor();
  await frame();await click(page,'replays');
  await page.selectOption('#ghostExample','my-burst');
  await click(page,'tryRace');await frame();
  assert.match(await text(page,'replayError'),/saved finish/);
  assert.ok(await page.locator('#replayDialog').isVisible());
  await page.selectOption('#ghostExample','opener');
  await click(page,'tryRace');
  // A frame on the simulated clock does not complete the hosted example's fetch.
  await page.locator('#replayDialog').waitFor({ state: 'hidden' });
  await frame();
  assert.equal(await text(page,'rivalPending'),'Out on piece 7');
},{viewport:{width:320,height:568},hasTouch:true,isMobile:true});

scenario('Race a timed split from the last Dig piece, retry and leave solo records untouched',async page=>{
  const frame=()=>page.clock.runFor(32);
  await click(page,'replays');
  await click(page,'tryRace');
  await page.locator('#screenAction').waitFor();
  await click(page,'backToRecording');
  await frame();
  await page.keyboard.press('j');
  const target=page.getByRole('textbox',{name:'Go to piece'});
  await target.fill('17');
  await target.press('Enter');
  await frame();
  await page.keyboard.press('Shift+ArrowRight');
  await frame();
  const savedPosition=await text(page,'position');
  const initial=await saved(page);
  await page.selectOption('#playbackRate','.5');
  await click(page,'raceReplay');
  await frame();
  assert.equal(await text(page,'screenAction'),'Start race');
  assert.equal(await text(page,'switchStart'),'From piece 17');
  assert.match(await text(page,'screenDetail'),/00:34\.000 at ½×.*00:02\.000 from 17/);
  assert.equal(await text(page,'rivalPending'),'00:34.000');
  await click(page,'switchStart');
  await frame();
  assert.equal(await text(page,'rivalPending'),'00:02.000');
  assert.equal(await text(page,'locks'),'16');
  assert.equal(await text(page,'rivalCount'),'16');
  assert.equal(await text(page,'speed'),'0.00');
  await page.clock.runFor(1024);
  await page.keyboard.press('p');
  await frame();
  assert.equal(await text(page,'screenTitle'),'Paused');
  assert.ok(await page.locator('#switchStart').isHidden());
  const paused=await text(page,'time');
  assert.match(paused,/^00:01\./);
  await page.clock.runFor(2304);
  assert.equal(await text(page,'time'),paused);
  assert.equal(await text(page,'rivalCount'),'16');
  await page.keyboard.press('p');
  await page.clock.runFor(1104);
  assert.equal(await text(page,'rivalCount'),'17');
  await page.keyboard.press('r');
  await frame();
  assert.equal(await text(page,'switchStart'),'Start from 1');
  assert.equal(await text(page,'screenTitle'),'Race the finish');
  assert.equal(await text(page,'locks'),'16');
  assert.equal(await text(page,'time'),'00:00.0');
  await click(page,'screenAction');
  for(const key of ['c','ArrowDown','x','ArrowUp']){
    await page.clock.runFor(64);
    await page.keyboard.press(key);
  }
  await frame();
  assert.equal(await text(page,'screenTitle'),'You win!');
  assert.match(await text(page,'screenDetail'),/You 00:00\.\d+ · Ghost 00:02\.000/);
  assert.equal(await text(page,'screenAction'),'Retry from here');
  await click(page,'screenAction');
  await frame();
  assert.equal(await text(page,'locks'),'16');
  await click(page,'backToRecording');
  await frame();
  assert.equal(await text(page,'position'),savedPosition);
  assert.deepEqual(await saved(page),initial);
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

scenario('Save the T on 93, rotate on 99 and finish in 100 by hand from the Sprint comparison',async page=>{
  const frame=()=>page.clock.runFor(32);
  const tap=async id=>{await click(page,id);await frame();};
  const initial=await saved(page);
  await tap('replays');
  assert.equal(await page.locator('#comparisonExample option[value=keep]').count(),1);
  await page.selectOption('#comparisonExample','keep');
  await tap('exampleCompare');
  await page.locator('#comparisonDialog[open]').waitFor();
  assert.equal(await text(page,'pairCount'),'92 / 101');
  assert.equal(await text(page,'pairTitle'),'Save the T?');
  assert.match(await text(page,'pairNote'),/36 lines/);
  assert.match(await page.locator('#pairA').getAttribute('aria-label'),/T outline/);
  assert.match(await page.locator('#pairB').getAttribute('aria-label'),/L outline/);
  await tap('pairNext');
  assert.match(await text(page,'pairAStats'),/37 lines.*Hold L/);
  assert.match(await text(page,'pairBStats'),/36 lines.*Hold T/);
  await tap('pairFinish');
  assert.equal(await text(page,'pairBResult'),'Clear in 100');
  assert.match(await text(page,'pairNote'),/empty/);
  await tap('pairPrevious');
  assert.match(await text(page,'pairNote'),/T-spin/);
  await tap('pairNext');
  await tap('pairNext');
  assert.equal(await text(page,'pairAResult'),'Clear in 101');
  assert.equal(await text(page,'pairGuide'),'Beat A from piece 93');
  await tap('pairGuide');
  assert.equal(await text(page,'screenTitle'),'Race the finish');
  assert.equal(await text(page,'rivalPending'),'00:09.000');
  assert.equal(await text(page,'locks'),'92');
  await tap('screenAction');
  const arrows={L:'ArrowLeft',R:'ArrowRight',D:'ArrowDown',U:'ArrowUp'};
  for(const step of ['DLLLLLU','LLLLLU','RRRRRU','DxxU','RU','LLU','cRRRRRDLzU','RRRRRU']){
    for(const key of step){await page.keyboard.press(arrows[key]||key);await frame();}
  }
  assert.equal(await text(page,'locks'),'100');
  assert.equal(await text(page,'screenTitle'),'You win!');
  assert.match(await text(page,'screenDetail'),/Ghost 00:09\.000/);
  await page.keyboard.press('r');await frame();
  assert.equal(await text(page,'locks'),'92');
  await tap('backToRecording');
  assert.equal(await text(page,'position'),'92 / 101');
  assert.deepEqual(await saved(page),initial);
},{viewport:{width:390,height:844},hasTouch:true,isMobile:true});

scenario('Race sounds agree with the last Dig drop, even one millisecond apart', async page => {
  // Capture the notes the actual game sends to Web Audio. Headless tests
  // need neither a speaker nor a wall-clock recording.
  await page.evaluate(() => {
    window.played = [];
    const set = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (value, at) {
      if (value > 20) window.played.push(Math.round(69 + 12 * Math.log2(value / 440)));
      return set.call(this, value, at);
    };
  });
  const frame = () => page.clock.runFor(32);
  const tap = async id => { await click(page, id); await frame(); };
  await tap('replays');
  await tap('tryRace');
  await tap('backToRecording');
  await page.keyboard.press('j');
  const jump = page.getByRole('textbox', { name: 'Go to piece' });
  await jump.fill('17');
  await jump.press('Enter');
  await frame();
  await page.selectOption('#playbackRate', '1');
  await tap('raceReplay');
  await tap('switchStart');
  assert.equal(await text(page, 'rivalPending'), '00:01.000');
  // Switching starts immediately. Retry to put each trial on the start screen.
  await page.keyboard.press('r');
  await frame();
  for (const [ms, title, notes] of [
    [1001, 'Ghost wins', [55, 50, 43]],
    [1000, 'Tied!', [62, 69, 62]],
    [999, 'You win!', [62, 66, 69, 74]],
  ]) {
    await click(page, 'screenAction');
    await page.clock.runFor(ms);
    for (const key of ['c', 'ArrowDown', 'x', 'ArrowUp']) await page.keyboard.press(key);
    await frame();
    assert.equal(await text(page, 'screenTitle'), title);
    const keys = await page.evaluate(() => window.played.splice(0));
    assert.deepEqual(keys.slice(-notes.length), notes, title);
    await tap('screenAction');
  }
});
