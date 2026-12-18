'use strict';
// A downloadable prefix is useful in the game. A benchmark file has to
// match its reported totals, so fail before writing an incomplete run.
const { COMPACT_LIMIT } = require('../src/modules/logic/Compact.ts');

function checkLength(match) {
  if (match.actions.length > COMPACT_LIMIT) {
    throw Error('Recording exceeds ' + COMPACT_LIMIT.toLocaleString('en-US') + ' inputs. Reduce --limit.');
  }
}

function fullReplay(match) {
  checkLength(match);
  const { data, partial } = match.recording();
  if (partial) throw Error('Recording exceeds 32 MB. Reduce --limit.');
  return data;
}

module.exports = { checkLength, fullReplay };
