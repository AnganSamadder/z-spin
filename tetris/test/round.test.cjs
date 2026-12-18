const test = require('node:test');
const assert = require('node:assert/strict');
const { Round, reconcile } = require('../src/modules/logic/Round.ts');
const { cells } = require('../src/modules/wasm/Route.ts');

function play(round, input) {
  for (const step of input.split(',')) assert.ok(round.apply(step), step);
  return round.last;
}

test('the built-in triple resolves once by hard drop or by a timer', () => {
  for (const final of ['hard_drop','lock']) {
    const round = new Round('triple', 1);
    const event = play(round,'move_to_right,soft_drop,move_to_left,rotate,'+final);
    assert.equal(event.lock.spin,true);
    assert.deepEqual(event.lock.clearedRows,[37,38,39]);
    assert.equal(round.state.score,1216);
    assert.equal(round.state.totalPiecesPlaced,1);
    assert.equal(round.state.totalLinesCleared,3);
    assert.equal(round.stats.dug,0);
    assert.equal(round.stats.spins,1);
    assert.equal(round.status,'cleared');
    assert.equal(round.apply('lock'),false);
    assert.equal(round.apply('hard_drop'),false);
  }
});

test('rescue starts from the recorded evidence including the next bag and delayed wave', () => {
  const record = JSON.parse(require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../../docs/research/evidence/position.jsonl'),'utf8').trim());
  const diagram = state => state.board.slice(-20).map((row,y) => row.map((c,x)=>
    c===null?'.':(state.garbage[y+20]&(1<<x))?'g':'#').join(''));
  for (const key of ['original','rescue']) {
    const g = new Round('rescue', 0);
    assert.equal(g.seed,160048);
    assert.deepEqual(diagram(g.state),record.before);
    assert.equal(g.state.currentTetromino.typeKey,record.active);
    assert.equal(g.state.heldTetromino.typeKey,record.held);
    assert.equal(g.state.nextTetrominoQueue.map(p=>p.typeKey).join(''),record.queue);
    assert.deepEqual(g.warning,{ in:1, rows:7 });
    const event = play(g,record[key].seq);
    const check = record[key].checks.at(-1);
    assert.equal(event.rise,7);
    assert.deepEqual(diagram(g.state),check.after);
    assert.equal(g.status, check.survives?'cleared':'blocked');
    assert.equal(g.stats.dug,record[key].clears);
    if (check.survives) {
      const p = g.state.currentTetromino;
      assert.deepEqual(cells(p.typeKey,p.x,p.y,p.rotation),check.footprint);
    }
  }
});

test('a grounded hidden lock never spawns a replacement', () => {
  const g = new Round('zen',1);
  const s = g.state;
  s.board[21][4]=1;
  const previews = structuredClone(s.nextTetrominoQueue);
  assert.ok(g.apply('lock'));
  assert.equal(g.status,'hidden');
  assert.equal(s.currentTetromino,null);
  assert.deepEqual(s.nextTetrominoQueue, previews);
  assert.equal(s.totalPiecesPlaced,1);
  assert.equal(g.apply('lock'),false);
});

test('empty hold consumes exactly one preview, fails safely if blocked and cannot repeat', () => {
  const game = new Round('zen',42);
  assert.ok(game.apply('hold'));
  assert.equal(game.state.currentTetromino.typeKey,'Z');
  assert.equal(game.state.heldTetromino.typeKey,'S');
  assert.equal(game.apply('hold'),false);
  assert.equal(game.state.totalPiecesPlaced,0);
  assert.equal(game.apply('lock'),false,'airborne lock ignored');
  assert.ok(game.apply('hard_drop'));
  assert.equal(game.state.totalPiecesPlaced,1);
  assert.equal(game.state.currentTetromino.typeKey,'I');
  assert.ok(game.apply('hold'));
  assert.equal(game.state.currentTetromino.typeKey,'S');
  const blocked = new Round('zen',42);
  blocked.state.board[20][5]=7;
  assert.ok(blocked.apply('hold'));
  assert.equal(blocked.status,'blocked');
  assert.equal(blocked.state.totalPiecesPlaced,0);
});

test('garbage blocks stay distinct from player blocks and finish a dig on the last gap', () => {
  const game = new Round('dig',1);
  assert.equal(game.remaining,10);
  const state = game.state;
  state.resetBoard();
  state.board[39].fill(1);
  state.board[39][4]=null;
  state.garbage[39]=1023^16;
  assert.ok(game.apply('rotate'));
  const result = play(game,'hard_drop');
  assert.equal(result.dug,1);
  assert.equal(game.remaining,0);
  assert.equal(game.status,'cleared');
});

test('duel attacks cross after both placements, with old incoming canceled first', () => {
  const a = new Round('battle',42), b = new Round('battle',42,43);
  assert.deepEqual(a.state.nextTetrominoQueue,b.state.nextTetrominoQueue);
  function quad(game) {
    const s = game.state;
    s.resetBoard();
    s.nextTetrominoQueue[0]={typeKey:'I'};
    game.physics.spawnNewTetromino();
    for(let y=36;y<40;y++){s.board[y].fill(1);s.board[y][4]=null;}
    s.board[35][0]=2;
    return play(game,'rotate_ccw,hard_drop');
  }
  a.incoming=2;
  assert.equal(quad(a).sent,2);
  assert.equal(quad(b).sent,4);
  reconcile(a,b);
  assert.equal(a.incoming,4);
  assert.equal(b.incoming,2);
  assert.equal(a.stats.canceled,2);
  assert.equal(a.stats.sent,b.stats.received);
  assert.equal(b.stats.sent,a.stats.received);
  assert.equal(play(a,'hard_drop').rise,4);
  assert.equal(play(b,'hard_drop').rise,2);
  reconcile(a,b);
  assert.equal(a.incoming,0);
  assert.equal(b.incoming,0);
});
