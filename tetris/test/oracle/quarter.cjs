'use strict';

// Start with the two distinct clockwise attempts in each family. Reverse
// turns negate the offsets in order. A half turn mirrors the I attempts.
// https://tetris.wiki/SRS#Wall_Kicks
const negate = offsets => offsets.map(([x,y]) => [-x || 0,-y || 0]);
const a = [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]];
const b = a.map(([x,y]) => [-x || 0,y]);
const c = [[0,0],[-2,0],[1,0],[-2,-1],[1,2]];
const d = [[0,0],[-1,0],[2,0],[-1,2],[2,-1]];

function quarterTurns(clockwise) {
  const table = {};
  clockwise.forEach((offsets, from) => {
    const to = (from + 1) % 4;
    table[from + '->' + to] = offsets;
    table[to + '->' + from] = negate(offsets);
  });
  return table;
}

module.exports = {
  iKicks: quarterTurns([c, d, negate(c), negate(d)]),
  otherKicks: quarterTurns([a, negate(a), b, negate(b)]),
};
