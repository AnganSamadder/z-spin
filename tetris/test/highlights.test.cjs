const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { Playback } = require('../src/modules/logic/Playback.ts');

const sample = (name) => readFileSync(join(__dirname, '../public/runs', name + '.zspin'), 'utf8');
const pick = (film, kind, side = 0) =>
  film.highlights.find((m) => m.kind === kind && m.side === side);

for (const [file, kind, first, last, value] of [
  ['triple', 'spin', 32, 32, 3],
  ['combo', 'combo', 25, 40, 16],
  ['sprint', 'finish', 100, 100, 1],
  ['sprint', 'perfect', 100, 100, 1],
  ['ghost', 'finish', 17, 17, 1],
]) {
  test(
    'recorded ' + file + ' opens one piece before the ' + kind + ' and pauses at its exact end',
    () => {
      const film = Replay.read(sample(file));
      const moment = pick(film, kind);
      assert.deepEqual(moment, {
        kind,
        side: 0,
        turn: last,
        value,
        from: film.locks[first - 2],
        to: film.locks[last - 1],
      });
      const screen = new Playback(film);
      screen.seek(film.length);
      screen.cue(moment);
      assert.equal(screen.cursor, moment.from);
      assert.equal(screen.position.lockCount, first - 1);
      assert.ok(screen.position.canAct(0));
      assert.ok(!screen.playing);
      screen.toggle();
      screen.update(film.duration + 123);
      assert.equal(screen.cursor, moment.to);
      assert.equal(screen.position.lockCount, last);
      assert.ok(!screen.playing);
      assert.equal(screen.position.fingerprint(), film.seek(moment.to).fingerprint());
      assert.deepEqual(film.highlights, Replay.capture(film.seek(film.length)).highlights);
      if (moment.to !== film.length) {
        screen.toggle();
        screen.update(film.duration);
        assert.equal(screen.cursor, film.length);
      }
    },
  );
}

test('a verified replay ignores file-supplied cues and never copies an unplayed highlight to a branch', () => {
  const raw = JSON.parse(sample('triple'));
  raw.highlights = [{ kind: 'spin', side: 1, from: -9, to: 0, value: 2000 }];
  const film = Replay.read(JSON.stringify(raw));
  const original = pick(film, 'spin');
  assert.equal(original.value, 3);
  assert.ok(Object.isFrozen(original));
  assert.ok(Object.isFrozen(film.highlights));
  const branch = film.seek(original.from);
  assert.notEqual(pick(Replay.capture(branch), 'spin')?.value, 3);
  branch.act(0, 'hard_drop', 'player');
  const copy = Replay.capture(branch);
  assert.deepEqual(copy.highlights, Replay.read(branch.export()).highlights);
  assert.equal(pick(film, 'spin'), original);
  assert.throws(() => new Playback(copy).cue(original), RangeError);
  assert.throws(() => new Playback(film).cue({ ...original, from: -1 }), RangeError);
});

test('a Combo crosses checkpoint boundaries and play stops even if all inputs share a timestamp', () => {
  const raw = JSON.parse(sample('combo'));
  // Piece 25 is still controllable. Add a reversible pair of moves to
  // put a real checkpoint inside the streak.
  const i = raw.actions.reduce((a, v, i) => (v[3] === 'hard_drop' ? [...a, i + 1] : a), [])[29];
  const m = new Match(raw.mode, raw.seed);
  for (const [n, [, s, source, cmd]] of raw.actions.entries()) {
    if (n === i) {
      for (let k = 0; k < 550; k++) {
        assert.equal(m.act(0, 'move_left', 'player'), 'moved');
        assert.equal(m.act(0, 'move_right', 'player'), 'moved');
      }
    }
    assert.notEqual(m.act(s, cmd, source), 'stale');
  }
  const a = Replay.capture(m),
    b = Replay.read(m.export());
  assert.deepEqual(a.highlights, b.highlights);
  for (const film of [a, b]) {
    const m = pick(film, 'combo'),
      p = new Playback(film);
    assert.equal(m.from, film.locks[23]);
    assert.equal(m.to, film.locks[39]);
    assert.equal(m.value, 16);
    const branch = film.seek(film.locks[33]);
    assert.equal(pick(Replay.capture(branch), 'combo').value, 10);
    film.advance(branch, film.length);
    assert.deepEqual(Replay.capture(branch).highlights, film.highlights);
    p.cue(m);
    p.toggle();
    p.update(1);
    assert.equal(p.position.lockCount, 40);
    assert.ok(!p.playing);
    p.cue(m);
    p.step(1);
    p.toggle();
    p.update(1);
    assert.equal(p.position.lockCount, 46);
    p.step(-1);
    assert.equal(p.position.lockCount, 45);
  }
});

const open = [
  'hold,move_to_right,hard_drop',
  'soft_drop,move_to_right,hard_drop',
  'move_to_left,hard_drop',
  'move_right,rotate,hard_drop',
  'move_to_left,hard_drop',
  'hold,rotate_ccw,soft_drop,rotate_ccw,hard_drop',
];
function play(m, side, sequence) {
  for (const cmd of sequence.split(',')) {
    m.time += 2;
    assert.notEqual(m.act(side, cmd, 'engine'), 'stale');
  }
}

test('Duel cues cover both seats and never expose an unfinished exchange', () => {
  const m = new Match('battle', 1);
  for (const seq of open.slice(0, 5)) {
    play(m, 1, seq);
    play(m, 0, seq);
  }
  const start = m.actions.length;
  play(m, 1, open[5]);
  assert.equal(pick(Replay.capture(m), 'attack', 1), undefined);
  play(m, 0, open[5]);
  const film = Replay.read(m.export());
  for (const side of [0, 1]) {
    const a = pick(film, 'attack', side);
    assert.equal(a.value, 4);
    assert.equal(a.from, start);
    assert.equal(a.to, m.actions.length);
    const q = film.seek(a.to);
    assert.equal(q.rounds[0].incoming, 4);
    assert.equal(q.rounds[1].incoming, 4);
  }
});

test('Live duel cues follow the actor across interleaved actions and independent clocks', () => {
  const m = new Match('rush', 1);
  for (const seq of open.slice(0, 5)) play(m, 1, seq);
  const start = m.actions.length;
  play(m, 0, 'hard_drop');
  play(m, 1, open[5]);
  const stop = m.actions.length;
  play(m, 0, 'hard_drop');
  const film = Replay.read(m.export()),
    a = pick(film, 'attack', 1);
  assert.equal(a.turn, 6);
  assert.equal(a.from, start);
  assert.equal(a.to, stop);
  const review = new Playback(film);
  review.cue(a);
  review.toggle();
  review.update(1000);
  assert.equal(review.position.rounds[1].stats.sent, 4);
  assert.equal(review.position.rounds[0].state.totalPiecesPlaced, 1);
  assert.equal(review.position.time, m.actions[stop - 1][0]);
});

test('an empty game has no invented highlights and a hidden loss cannot extend a streak', () => {
  const m = new Match('zen', 1);
  assert.deepEqual(Replay.capture(m).highlights, []);
  while (!m.ended) m.act(0, 'hard_drop', 'player');
  assert.deepEqual(Replay.read(m.export()).highlights, []);
});

test('one-input stepping reveals the held T and retains the stop until the last turn', () => {
  const film = Replay.read(sample('triple')),
    p = new Playback(film);
  const cue = pick(film, 'spin');
  p.cue(cue);
  assert.equal(p.nextInput[3], 'hold');
  assert.ok(Object.isFrozen(p.nextInput));
  p.stepInput(1);
  assert.equal(p.position.rounds[0].state.currentTetromino.typeKey, 'T');
  p.stepInput(-1);
  assert.equal(p.cursor, cue.from);
  for (const name of ['hold', 'soft_drop', 'rotate_ccw', 'rotate_180']) {
    assert.equal(p.nextInput[3], name);
    p.stepInput(1);
    assert.equal(p.playing, false);
  }
  assert.equal(p.nextInput[3], 'hard_drop');
  p.toggle();
  p.update(4000);
  assert.equal(p.cursor, cue.to);
  assert.equal(p.position.rounds[0].last.lock.clearedRows.length, 3);
  p.seek(0);
  p.stepInput(-1);
  assert.equal(p.cursor, 0);
  p.seek(film.length);
  p.stepInput(1);
  assert.equal(p.nextInput, undefined);
  assert.equal(p.cursor, film.length);
});

test('only survived rises count as escapes, and the closest surviving one wins', () => {
  const { Highlights } = require('../src/modules/logic/Highlights.ts');
  const clips = new Highlights(0);
  const base = {
    lock: { clearedRows: [], comboCount: 0 },
    rise: 4,
    status: 'playing',
    sent: 0,
    canceled: 0,
    dug: 0,
  };
  clips.add({ ...base, headroom: 14, index: 1 }, 4);
  assert.equal(clips.list().length, 0);
  clips.add({ ...base, headroom: 10, index: 2 }, 10);
  clips.add({ ...base, headroom: 7, index: 3 }, 14);
  clips.add({ ...base, headroom: 7, index: 4 }, 20);
  clips.add({ ...base, headroom: 6, index: 5, status: 'blocked' }, 23);
  clips.add({ ...base, headroom: 2, index: 6, status: 'overflow' }, 28);
  assert.deepEqual(clips.list(), [
    { kind: 'escape', value: 3, side: 0, turn: 3, from: 10, to: 14 },
  ]);
});

test('a final attack pauses before packets arrive in the idle tail, including when stepping input by input', () => {
  const m = new Match('rush', 1);
  for (const seq of open) play(m, 0, seq);
  const sent = m.time;
  m.time += 1500;
  const film = Replay.read(m.export());
  const clip = pick(film, 'attack');
  for (const manual of [false, true]) {
    const screen = new Playback(film);
    screen.cue(clip);
    if (manual) {
      while (screen.nextInput) screen.stepInput(1);
    } else {
      screen.toggle();
      screen.update(2000);
    }
    assert.equal(screen.cursor, film.length);
    assert.equal(screen.position.time, sent);
    assert.equal(screen.position.rounds[1].transit.total, 4);
    screen.toggle();
    screen.update(999);
    assert.equal(screen.position.rounds[1].incoming, 0);
    screen.update(1);
    assert.equal(screen.position.rounds[1].incoming, 4);
    screen.update(500);
    assert.equal(screen.position.export(), m.export());
  }
});

test('jump goes to either edge of a numbered turn and clears the highlight stop', () => {
  const film = Replay.read(sample('combo'));
  const view = new Playback(film);
  view.cue(pick(film,'combo'));
  view.toggle();
  view.jump(40);
  assert.equal(view.playing,false);
  assert.equal(view.cursor,film.locks[38]);
  view.jump(40,true);
  assert.equal(view.cursor,film.locks[39]);
  view.jump(1);
  view.toggle();
  view.update(film.duration+1000);
  assert.equal(view.cursor,film.length);
  for(const bad of [NaN,0,-1,1.5,Infinity,film.turnCount+1]){
    assert.throws(()=>view.jump(bad),RangeError);
    assert.equal(view.cursor,film.length);
  }
});

test('a jump respects duel exchanges, parallel locks and a final unfinished turn',()=>{
  for(const mode of ['zen','battle','rush']){
    const m=new Match(mode,2424001);
    for(let i=0;i<3;i++){
      m.act(0,'hard_drop','player');
      if(mode!=='zen')m.act(1,'hard_drop','engine');
    }
    m.act(0,'move_left','player');
    const film=Replay.read(m.export());
    const view=new Playback(film);
    assert.equal(film.turnCount,mode==='rush'?7:4);
    view.jump(2);
    assert.equal(view.cursor,mode==='battle'?2:1);
    view.jump(2,true);
    assert.equal(view.cursor,mode==='battle'?4:2);
    view.jump(film.turnCount);
    assert.equal(view.cursor,film.length-1);
    view.jump(film.turnCount,true);
    assert.equal(view.cursor,film.length);
    assert.equal(view.position.fingerprint(),m.fingerprint());
  }
  const empty=new Playback(Replay.capture(new Match('zen',0)));
  assert.throws(()=>empty.jump(1),RangeError);
});
