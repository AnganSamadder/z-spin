'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../test/register.cjs');
const { checkLength, fullReplay } = require('./recording.cjs');

test('the command-line recorder never substitutes a playable prefix for a complete run', () => {
  const match = {
    actions: { length: 4_000_000 },
    recording: () => ({ data: 'complete', partial: false }),
  };
  assert.equal(fullReplay(match), 'complete');
  match.recording = () => ({ data: 'truncated', partial: true });
  assert.throws(() => fullReplay(match), /32 MB/);
  match.actions.length++;
  assert.throws(() => checkLength(match), /4,000,000/);
  assert.throws(() => fullReplay(match), /4,000,000/);
});
