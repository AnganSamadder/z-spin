'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { KICK_DATA_I, KICK_DATA_JLSTZ } = require('../src/constants.ts');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { pack, compact } = require('../src/modules/logic/Compact.ts');

const { otherKicks, iKicks } = require('./oracle/quarter.cjs');

test('all sixteen quarter turns use the ordered SRS tests, in positive-up coordinates', () => {
  for (const [table, turns] of [[KICK_DATA_JLSTZ,otherKicks],[KICK_DATA_I,iKicks]]) {
    for (const [key,expected] of Object.entries(turns)) assert.deepEqual(table[key],expected,key);
  }
});

// Six real controls and both historical lock digests from the v2 host.
// The fifth input is the first move governed by a corrected kick.
const old = (seed, first, start, move, turn, last) => ({
  game: 'z-spin', version: 2, mode: 'zen', seed, duration: 0,
  actions: [
    [0,0,'player','hard_drop',first], [0,0,'player',start], [0,0,'player',move],
    [0,0,'player','soft_drop'], [0,0,'player',turn], [0,0,'player','hard_drop',last],
  ],
  digest: last,
});
const v2 = [
  [old(4,3165377977,'rotate_180','move_right','rotate',679774430), [6,38,3], [6,36,3]],
  [old(11,2913863621,'rotate_180','move_left','rotate',3708878509), [2,36,3], [5,36,3]],
  [old(11,2913863621,'rotate_ccw','move_to_left','rotate_ccw',2848935414), [2,36,2], [1,35,2]],
];

function pose(match) {
  const { x, y, rotation } = match.rounds[0].state.currentTetromino;
  return [x, y, rotation];
}

for (const [file, legacy, current] of v2) {
  test('old kicks survive playback and end at takeover on seed ' + file.seed + ' from ' + file.actions[1][3], () => {
    const film = Replay.read(JSON.stringify(file));
    assert.deepEqual(pose(film.seek(5)), legacy);
    assert.equal(film.seek(6).export(), JSON.stringify(file));
    const branch = film.seek(4);
    assert.equal(branch.act(0,file.actions[4][3],'player'),'moved');
    assert.deepEqual(pose(branch), current);
    branch.act(0,'hard_drop','player');
    const data = JSON.parse(branch.recording().data);
    assert.equal(data.version,3);
    assert.equal(data.legacyInputs,4);
    const live = new Match('zen',file.seed);
    for (const [,,source,cmd] of file.actions) live.act(0,cmd,source);
    assert.equal(JSON.parse(live.export()).version,3);
    assert.equal(live.fingerprint(),branch.fingerprint());
    const fork = Replay.read(JSON.stringify(data));
    assert.equal(film.firstDifferentPiece(fork),2);
    assert.equal(fork.firstDifferentPiece(Replay.capture(live)),null);
    assert.deepEqual(pose(fork.seek(5)), current);
    assert.deepEqual(pose(Replay.capture(branch).seek(5)), current);
    assert.throws(() => Replay.read(JSON.stringify({...file, version:3})), /diverged/);
  });
}

test('a mixed recording keeps the original prefix through checkpoints, packing and a second branch', () => {
  const [file] = v2[1];
  const game = Replay.read(JSON.stringify(file)).seek(6);
  for (let i=0; i<1500; i++) game.act(0,i%2?'move_right':'move_left','engine');
  const data = JSON.parse(game.recording().data);
  assert.equal(data.legacyInputs,6);
  const rows = pack(game.actions,0,game.actions.length);
  data.actions = compact(game.actions.length,rows.raw,game.mode,0,data.legacyInputs);
  const film = Replay.read(JSON.stringify(data));
  assert.equal(film.seek(film.length).fingerprint(),game.fingerprint());
  const again = film.seek(1200);
  again.act(0,'hard_drop','player');
  assert.equal(JSON.parse(again.export()).legacyInputs,6);
  assert.equal(Replay.read(again.export()).seek(1201).fingerprint(),again.fingerprint());
  assert.equal(JSON.parse(film.seek(5).export()).version,2);
  for(const value of [null,-1,0,5,1.2,1507,'6']) {
    assert.throws(()=>Replay.read(JSON.stringify({...data,legacyInputs:value})));
  }
  assert.throws(()=>Replay.read(JSON.stringify({...file,legacyInputs:1})));
});
