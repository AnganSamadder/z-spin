'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const load = require('node:module').createRequire(path.resolve(__dirname,'../package.json'));
const { Opponent, select } = load('./bench/tbp.cjs');
const { Round } = load('./src/modules/logic/Round.ts');
const { observe } = load('./src/modules/wasm/Planner.ts');
const { execute } = load('./src/modules/wasm/Proof.ts');

function fixture(t, name, reply) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-regression-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'bot');
  fs.writeFileSync(file, [
    '#!/usr/bin/env node',
    'const send = msg => console.log(JSON.stringify(msg));',
    'send(' + JSON.stringify({ type:'info', name, version:'fixture', selections:512 }) + ');',
    'require("node:readline").createInterface({input:process.stdin}).on("line", line=>{',
    '  require("node:fs").appendFileSync(__filename+".jsonl",line+"\\n");',
    '  const m = JSON.parse(line);',
    '  if(m.type==="rules") send({type:"ready"});',
    '  if(m.type==="suggest") send(' + JSON.stringify(reply) + ');',
    '  if(m.type==="quit") process.exit(0);',
    '});',
  ].join('\n'), {mode:0o700});
  return file;
}

const square = {location:{type:'O', x:4, y:0, orientation:'north'}, spin:'none'};
const proposal = {type:'suggestion', moves:[square]};
function oneTurn(t, options = []) {
  const exe = fixture(t, 'Cold Clear', proposal);
  const r = spawnSync(process.execPath, [path.join(__dirname,'arena.cjs'),'--seed','339001','--limit','1',
    '--opponent','CC1','--opponent-ms','0','--profile','Survival', ...options], {
    env:{...process.env, ZSPIN_CC1:exe}, encoding:'utf8', timeout:15000,
  });
  assert.ifError(r.error);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const rows = r.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(rows.length, 2);
  return rows;
}

test('a paired one-lock Survival game starts with identical cache state', t => {
  const [a,b] = oneTurn(t, ['--reuse']);
  assert.equal(a.left.digest, b.right.digest);
  assert.equal(a.left.expanded, b.right.expanded);
  assert.ok(a.left.reused > 0, 'retain within-search memoization');
  assert.equal(b.right.reused, a.left.reused);
});

test('ponder time includes the final local search until stop', t => {
  for (const r of oneTurn(t, ['--reuse'])) {
    const local = r.swapped ? r.right : r.left;
    assert.ok(r.protocol.ponderWindowMs >= local.searchMs.total,
      JSON.stringify({reported:r.protocol.ponderWindowMs, local:local.searchMs.total}));
  }
  for (const r of oneTurn(t)) assert.equal(r.protocol.ponderWindowMs, 0);
});

async function opponent(t, name, reply, run) {
  const sold = name === 'Sold';
  const key = 'ZSPIN_' + name.toUpperCase();
  const previous = process.env[key];
  const file = fixture(t, sold ? 'Sold Slear' : 'Cold Clear 2', reply);
  process.env[key] = file;
  const api = new Opponent({ opponent:name, reuse:!sold, opponentMs:0, selections:512 },
    performance.now()+5000);
  if (previous === undefined) delete process.env[key];
  else process.env[key] = previous;
  try {
    await api.ready();
    await run(api);
    await api.quit();
    return fs.readFileSync(file + '.jsonl','utf8').trim().split('\n').map(JSON.parse);
  } finally {
    await api.close();
  }
}

test('a retained CC2 gets the true combo after a clearing lock only', async t => {
  for (const clear of [true, false]) {
    const game = new Round('battle',339001);
    if (clear) game.state.board[39] = Array.from({length:10}, (_,i) => i===4 || i===5 ? null : 1);
    const messages = await opponent(t, 'CC2', proposal, async api => {
      const input = observe(game,5);
      const { moves } = await api.suggest(game,input,1);
      const choice = select(game,input,'CC2',moves);
      api.accept(choice,input);
      const proof = choice.proof;
      for (const i of proof.commands.keys()) {
        assert.equal(execute(game,proof,i), i+1 === proof.commands.length ? 'locked' : 'moved');
      }
      assert.equal(game.last.lock.comboCount,Number(clear));
      await api.suggest(game,observe(game,5),2);
    });
    assert.deepEqual(messages.map(m=>m.type), ['rules','start','suggest',
      ...(clear ? ['stop','start'] : ['play','new_piece']), 'suggest','stop','quit']);
    if (clear) assert.equal(messages[4].combo,1);
  }
});

test('Sold separates inherited work from new selections and rejects inconsistent counters', async t => {
  const game = new Round('battle',339001);
  const info = { reason:'selection-budget', status:'move', limit:512, spent:512, recycled:256, reused:true };
  for (const [patch, valid] of [[{},true], [{spent:513},false], [{spent:511},false],
    [{recycled:513},false], [{reused:false},false]]) {
    const reply = {type:'suggestion',moves:[{...square,hold:false}],move_info:{...info,...patch}};
    await opponent(t,'Sold',reply, async api => {
      const answer = api.suggest(game,observe(game,5),1);
      if (!valid) return assert.rejects(answer,/Sold counters/);
      await answer;
      assert.equal(api.stats.spent,512);
      assert.equal(api.stats.recycled,256);
      assert.equal(api.stats.newSelections,256);
    });
  }
});

test('offline play starts each case cold and never shares the two duel seats',()=>{
  const {run}=load('./bench/play.cjs');
  const options={mode:'zen',profile:'Survival',opponent:'Survival',quality:'strong',
    seed:339001,limit:1,previews:5,budget:0,reuse:true};
  const first=run(options);
  const second=run(options);
  assert.ok(first.reused>0);
  assert.equal(first.reused,second.reused);
  const duel=run({...options,mode:'battle'});
  assert.equal(duel.reuse,false);
  assert.equal(duel.left.reused,0);
  assert.equal(duel.right.reused,0);
  assert.equal(duel.left.digest,duel.right.digest);
});
