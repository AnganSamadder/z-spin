const test = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { Playback } = require('../src/modules/logic/Playback.ts');
const { Comparison } = require('../src/modules/logic/Comparison.ts');
const { Book } = require('../src/modules/state/Records.ts');

const opening = [
  'hold,move_to_right,hard_drop', 'soft_drop,move_to_right,hard_drop',
  'move_to_left,hard_drop', 'move_right,rotate,hard_drop',
  'move_to_left,hard_drop', 'hold,rotate_ccw,soft_drop,rotate_ccw,hard_drop',
];
function act(m,side,seq='hard_drop'){
  for (const cmd of seq.split(',')) assert.equal(m.act(side,cmd,side?'engine':'player'),
    cmd==='hard_drop'?'locked':'moved',side+' '+cmd+' at '+m.time);
  return m.rounds[side].last;
}

function send(m,side,when){
  for(const [i,seq] of opening.entries()) {
    m.time=when-100*(5-i);
    act(m,side,seq);
  }
  assert.equal(m.rounds[side].last.sent,4);
}

function quad(m,side) {
  const g=m.rounds[side],s=g.state;
  s.resetBoard();
  s.nextTetrominoQueue[0]={typeKey:'I'};
  g.physics.spawnNewTetromino();
  for(let y=36;y<40;y++){s.board[y].fill(1);s.board[y][4]=null;}
  s.board[35][0]=2;
  return act(m,side,'rotate_ccw,hard_drop');
}

test('Live duel allows six unopposed pieces and a packet rises at the exact arrival time',()=>{
  for(const side of [0,1]){
    const m=new Match('rush',1);
    send(m,side,600);
    const other=1-side,g=m.rounds[other];
    assert.equal(g.state.totalPiecesPlaced,0);
    assert.equal(g.stats.received,4);
    assert.equal(g.incoming,0);
    assert.deepEqual(g.transit.next,{at:1600,rows:4});
    const active=g.state.currentTetromino;
    m.time=1599;
    assert.equal(g.state.currentTetromino,active);
    assert.equal(act(m,other).rise,0);
    m.time=1600;
    assert.equal(g.incoming,4);
    assert.equal(g.remaining,0);
    assert.equal(g.transit.next,undefined);
    assert.equal(act(m,other).rise,4);
    assert.equal(g.incoming,0);
    assert.equal(g.remaining,4);
    assert.equal(Replay.read(m.export()).locks.length,8);
  }
});

test('two simultaneous sends cross, a clear cancels mature rows and stalls the excess',()=>{
  const m=new Match('rush',12);
  const [a,b]=m.rounds;
  m.time=100;
  assert.equal(quad(m,0).sent,4);
  assert.equal(quad(m,1).sent,4);
  m.time=300;
  assert.equal(quad(m,0).sent,5);
  assert.equal(b.transit.total,9);
  m.time=1100;
  assert.equal(a.incoming,4);
  assert.equal(b.incoming,4);
  assert.equal(b.transit.total,5);
  assert.equal(b.incomingBy(1299),4);
  assert.equal(b.incomingBy(1300),9);
  m.time=1300;
  const counter=quad(m,1);
  assert.equal(counter.canceled,5);
  assert.equal(counter.rise,0);
  assert.equal(counter.sent,0);
  assert.equal(b.incoming,4);
  assert.equal(act(m,1).rise,4);
  assert.equal(act(m,0).rise,4);
  for(const g of m.rounds)assert.equal(g.stats.received,g.stats.risen+g.stats.canceled);
});

test('packets can remain in flight across a checkpoint, a rewind and an independent branch',()=>{
  const m=new Match('rush',1);
  send(m,0,600);
  m.time=800;
  for(let i=0;i<120;i++)act(m,1,'move_left,move_right');
  const cut=m.actions.length;
  m.time=1800;
  act(m,1);
  const film=Replay.read(m.export());
  const clone=film.seek(cut);
  const branch=film.seek(cut);
  assert.equal(clone.rounds[1].transit.total,4);
  branch.time=1600;
  assert.equal(act(branch,1).rise,4);
  assert.equal(clone.rounds[1].transit.total,4);
  assert.equal(film.seek(cut).rounds[1].incoming,0);
  assert.equal(film.seek(film.length).fingerprint(),m.fingerprint());
  const view=new Playback(film);
  view.toggle();
  view.update(1599);
  assert.equal(view.position.rounds[1].incoming,0);
  view.update(1);
  assert.equal(view.position.rounds[1].incoming,4);
  view.step(-1);
  assert.equal(view.position.time,600);
  assert.equal(view.position.rounds[1].transit.total,4);
  assert.throws(()=>new Comparison(film,film),/single-player/);
  const file=JSON.parse(m.export());
  file.actions.at(-1)[0]=1599;
  assert.throws(()=>Replay.read(JSON.stringify(file)),/diverged/);
});

test('six rows can rise per lock, and the first loss ends both boards immediately',()=>{
  const m=new Match('rush',12);
  const [a,b]=m.rounds;
  quad(m,0);quad(m,0);
  m.time=1000;
  assert.equal(act(m,1).rise,6);
  assert.equal(b.incoming,3);
  assert.equal(act(m,1).rise,3);
  while(!m.ended)act(m,1);
  assert.equal(m.winner,'left');
  assert.equal(a.status,'playing');
  assert.equal(m.act(0,'hard_drop','player'),'stale');
});

test('even a game where only the opponent played is reviewable and earns no record',()=>{
  const m=new Match('rush',1);
  send(m,1,600);
  m.time=1700;
  const fake={getItem:()=>null,setItem:()=>{}};
  const book=new Book(fake);
  assert.ok(book.keep(m,false));
  assert.equal(book.best('rush'),null);
  assert.equal(book.recent.length,1);
  const film=Replay.read(book.recent[0].data);
  assert.equal(film.seek(film.length).rounds[0].incoming,4);
});

const {Pilot} = require('../src/modules/wasm/Pilot.ts');
const {solve,observe,requestArgs,strength} = require('../src/modules/wasm/Planner.ts');
const {execute,prove} = require('../src/modules/wasm/Proof.ts');
const wasm=require('./wasm.cjs');

function planReply(job){
  return {id:job.id,done:true,analysis:solve(wasm,job.input,job.profile,job.search)};
}
const settings={profile:'Tempo',quality:'strong',previews:5,pps:5};

test('only already-sent attacks enter the six scheduled lock times, no private gaps',()=>{
  const m=new Match('rush',1);
  send(m,1,600);
  const g=m.rounds[0];
  const input=observe(g,5,{at:800,interval:200});
  assert.equal(input.incoming,0);
  assert.deepEqual(input.deliveries,[0,0,0,4,0]);
  const args=requestArgs(input,'Tempo',strength('Tempo','strong'));
  assert.equal(args[0],5);
  assert.deepEqual([...args.slice(21)],[0,0,0,4,0]);
  assert.equal('gap' in input,false);
  assert.equal('seed' in input,false);
  assert.equal(g.incoming,0);
  for(const profile of ['Survival','Tempo','Perfect','Right','Cheese']){
    const analysis=solve(wasm,input,profile,strength(profile,'strong','rush'));
    assert.ok(prove(g,input,analysis),profile);
  }
});

test('an engine move due at the same time as its packet uses that packet exactly once',()=>{
  const m=new Match('rush',1),jobs=[];
  send(m,1,600);
  m.time=1400;
  const pilot=new Pilot(j=>jobs.push(j),()=>0);
  pilot.start(m,0,settings,'play',9000);
  const job=jobs[0];
  assert.equal(job.input.incoming,4);
  assert.equal(job.input.settleAt,1600);
  pilot.receive(planReply(job),9002);
  assert.equal(pilot.ready.result.rise,4);
  pilot.tick(9080);
  assert.equal(m.rounds[0].state.totalPiecesPlaced,0);
  m.time=1600;
  pilot.tick(9200);
  assert.equal(pilot.failure,'');
  assert.equal(pilot.decisions,1);
  assert.equal(m.rounds[0].last.rise,4);
  assert.equal(m.rounds[0].stats.risen,4);
  assert.equal(m.rounds[0].incoming,0);
  assert.equal(Replay.read(m.export()).seek(m.actions.length).fingerprint(),m.fingerprint());
});

test('a delayed frame never locks an obsolete zero-rise proof',()=>{
  const m=new Match('rush',1),jobs=[];
  send(m,1,600);
  m.time=1300;
  const pilot=new Pilot(j=>jobs.push(j),()=>0);
  pilot.start(m,0,settings,'play',0);
  pilot.receive(planReply(jobs[0]),4);
  const proof=pilot.ready;
  assert.equal(proof.result.rise,0);
  m.time=1500;
  pilot.tick(180);
  const g=m.rounds[0];
  m.time=1610;
  assert.equal(execute(g,proof,proof.commands.length-1),'stale');
  assert.equal(g.state.totalPiecesPlaced,0);
  pilot.tick(310);
  assert.equal(pilot.failure,'');
  assert.equal(pilot.decisions,1);
  assert.equal(pilot.last.result.rise,4);
  assert.equal(g.last.rise,4);
  assert.ok(Replay.read(m.export()));
});

test('a late first reply can be superseded after the field receives a packet',()=>{
  const m=new Match('rush',1),jobs=[];
  send(m,1,600);
  m.time=1300;
  const pilot=new Pilot(j=>jobs.push(j),()=>0);
  pilot.start(m,0,settings,'play',0);
  m.time=1610;
  pilot.receive(planReply(jobs[0]),310);
  assert.equal(pilot.failure,'');
  assert.equal(pilot.busy,false);
  assert.equal(m.rounds[0].state.totalKeyPresses,0);
});

test('the independent Live duel referee processes a legal hold after earlier inputs',()=>{
  const {verify}=require('./oracle/rush.cjs');
  const {path}=require('./oracle/reference.cjs');
  const {observe}=require('../src/modules/wasm/Planner.ts');
  const m=new Match('rush',347561);
  const start=observe(m.rounds[0],5);
  for(const prefix of [['move_to_right'],['soft_drop']]){
    for(const cmd of [...prefix,'hold','move_to_right','hard_drop']){
      assert.equal(m.act(0,cmd,'engine'),cmd==='hard_drop'?'locked':'moved');
    }
    assert.equal(verify(m.export()).locks,m.lockCount);
  }
  assert.throws(()=>path(start,['move_left','hold','hold','hard_drop']),/bad input: hold/);
  assert.throws(()=>path({...start,canHold:false},['move_left','hold','hard_drop']),/bad input: hold/);
  assert.throws(()=>path(start,['move_to_left','move_left','hold','hard_drop']),/bad input: move_left/);
});
