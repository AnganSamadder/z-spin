const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Match,Replay}=require('../src/modules/logic/Match.ts');
const {GhostRace}=require('../src/modules/logic/GhostRace.ts');
const dig=require('./fixtures/dig.cjs');

test('a race requires a verified timed finish and ignores idle time after the last drop',()=>{
  const original=dig();
  const finish=original.time;
  original.time+=2400;
  const film=Replay.read(original.export());
  assert.equal(film.timeToBeat,finish);
  const slow=new GhostRace(film,.25);
  assert.equal(slow.target,finish*4);
  for(const bad of [0,1/7,-1,NaN,Infinity])assert.throws(()=>new GhostRace(film,bad));
  for(const game of [dig(17),new Match('sprint',12),new Match('deep',42),new Match('zen',42)]){
    const other=Replay.read(game.export());
    assert.equal(other.timeToBeat,null);
    assert.throws(()=>new GhostRace(other,1));
  }
  assert.equal(film.seek(film.length).time,finish+2400);
});

test('ghost action boundaries, pause, catch-up and retry keep both timelines independent',()=>{
  const sample=dig();
  const film=Replay.read(sample.export());
  const race=new GhostRace(film,.5);
  const player=new Match('dig',sample.seed);
  const before=player.export();
  for(const t of [0,119,120,120,1201,2*sample.time-1,2*sample.time,8*sample.time,0,240]){
    const at=Math.min(sample.time,Math.floor(t/2));
    const ghost=race.at(t);
    const reference=film.seek(film.positionAt(at));
    assert.equal(ghost.state.totalPiecesPlaced,reference.lockCount);
    assert.equal(ghost.stats.dug,reference.rounds[0].stats.dug);
    assert.equal(ghost.status,reference.rounds[0].status);
  }
  assert.equal(player.export(),before);
  assert.equal(film.seek(film.length).export(),sample.export());
});

test('a ghost follows only the recorded match and times the last action to the millisecond',()=>{
  const sample=dig();
  const file=JSON.parse(sample.export());
  file.actions.forEach(row=>row[0]=101);
  file.duration=234;
  const film=Replay.read(JSON.stringify(file));
  const fast=new GhostRace(film,4);
  assert.equal(fast.target,26);
  assert.equal(fast.at(25).state.totalPiecesPlaced,0);
  assert.equal(fast.at(26).status,'cleared');
  assert.equal(fast.at(26).state.totalPiecesPlaced,18);
  assert.equal(fast.at(1000).stats.dug,10);
  const slow=new GhostRace(film,.5);
  assert.equal(slow.at(200).stats.dug,0);
  assert.equal(slow.at(202).stats.dug,10);
  file.actions.forEach(row=>row[0]=0);
  assert.equal(Replay.read(JSON.stringify(file)).timeToBeat,null);
});


test('completed 40 lines and Dig 16 use their own public finishes, even after a large clock jump',()=>{
  const {record}=require('../bench/play.cjs');
  for(const mode of ['sprint','deep']){
    const {replay,result}=record({mode,seed:42,profile:'Survival',quality:'strong',previews:5,limit:160},2);
    assert.equal(result.status,'cleared');
    const film=Replay.read(replay);
    assert.equal(film.timeToBeat,result.locks*500);
    const race=new GhostRace(film,2);
    const end=race.at(race.target);
    assert.equal(end.status,'cleared');
    assert.equal(end.state.totalPiecesPlaced,result.locks);
    if(mode==='deep')assert.equal(end.stats.dug,16);
    else assert.ok(end.state.totalLinesCleared>=40);
    assert.equal(race.at(0).state.totalPiecesPlaced,0);
    assert.equal(race.at(race.target-1).status,'playing');
    assert.equal(race.at(race.target).status,'cleared');
  }
});


function out(seed,mode='burst',moves={}){
  const game=new Match(mode,seed);
  while(!game.ended){
    game.time+=40;
    const next=moves[game.lockCount];
    if(next)game.act(0,next,'player');
    if(!game.ended)game.act(0,'hard_drop','player');
    assert.ok(game.actions.length<100);
  }
  return game;
}

test('survival ghosts follow locks, with no future moves during a pause, hold, wait or retry',()=>{
  for(const mode of ['burst','blind','climb','torrent','flood','surge','pulse']){
    const original=out(42,mode,{1:'hold',4:'move_left'});
    const data=original.export();
    for(const f of [Replay.read(data),Replay.capture(original)]){
      assert.equal(GhostRace.available(f),true);
      const r=new GhostRace(f,4);
      assert.equal(r.outlast,true);
      assert.equal(r.target,f.locks.length);
      const before=f.seek(0);
      for(const i of [0,1,1,3,f.locks.length-1,f.locks.length,f.locks.length+1,0,1]){
        const cursor=f.locks[Math.min(i,f.locks.length)-1]??0;
        const board=r.at(1e12,i);
        assert.equal(board.state.totalPiecesPlaced,Math.min(i,r.target));
        assert.deepEqual(board.state.board,f.seek(cursor).rounds[0].state.board);
        assert.equal(board.status,i>=r.target?original.rounds[0].status:'playing');
      }
      const partial=Replay.capture(f.seek(f.length-1));
      assert.equal(GhostRace.available(partial),false);
      assert.throws(()=>new GhostRace(partial,1));
      assert.equal(before.actions.length,0);
    }
    assert.equal(original.export(),data);
  }
  const timed=new GhostRace(Replay.capture(dig()),1);
  assert.equal(timed.outlast,false);
  for(const mode of ['zen','battle','rush','triple']) {
    const m=new Match(mode,7);
    while(!m.ended&&m.actions.length<60){
      m.act(0,'hard_drop','player');
      if(m.canAct(1))m.act(1,'hard_drop','player');
    }
    assert.equal(GhostRace.available(Replay.capture(m)),false);
  }
});

test('survive the losing turn to win, including a final blocked hold with no lock',()=>{
  const a=out(2);
  const r=new GhostRace(Replay.read(a.export()),.25);
  assert.equal(r.target,7);
  assert.equal(r.margin(a.rounds[0]),0);
  assert.equal(r.margin(out(2,'burst',{0:'rotate'}).rounds[0]),-1);
  const lead=out(2,'burst',{1:'move_right'});
  assert.equal(r.margin(lead.rounds[0]),1);
  const won=Replay.capture(lead).seek(8);
  assert.equal(won.lockCount,7);
  assert.equal(won.ended,false);
  assert.equal(r.margin(won.rounds[0]),1);
  const blocked=out(29,'burst',{11:'hold'});
  const f=Replay.capture(blocked);
  assert.equal(f.locks.length,11);
  const other=new GhostRace(f,2);
  assert.equal(other.target,12);
  assert.equal(other.at(0,11).status,'playing');
  assert.equal(other.at(0,12).status,'blocked');
  assert.equal(other.margin(blocked.rounds[0]),0);
  assert.equal(other.margin(out(29).rounds[0]),0);
  assert.equal(other.margin(out(29,'burst',{3:'move_right'}).rounds[0]),1);
});

test('a late start puts both fields at the same spawn and retries without following ghost inputs',()=>{
  const data=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/runs/last.zspin'),'utf8');
  const film=Replay.read(data);
  assert.equal(film.turnCount,55);
  const full=new GhostRace(film,1,55);
  assert.equal(full.checkpoint,54);
  assert.equal(full.start().lockCount,0);
  const race=full.otherStart();
  const player=race.start();
  assert.equal(player.lockCount,54);
  assert.ok(race.ready(player));
  assert.equal(player.time,13500);
  assert.deepEqual(race.at(0,54).state.board,player.rounds[0].state.board);
  const original=player.export();
  const play=key=>player.act(0,key,'player');
  assert.equal(play('soft_drop'),'moved');
  assert.equal(race.ready(player),false);
  assert.equal(play('rotate'),'moved');
  assert.equal(play('hard_drop'),'locked');
  const local=player.rounds[0],ghost=race.at(0,55);
  assert.equal(ghost.status,'overflow');
  assert.equal(ghost.last.headroom,6);
  assert.equal(local.last.headroom,8);
  assert.equal(local.last.rise,7);
  assert.equal(race.margin(local),1);
  assert.equal(race.start().export(),original);
  assert.equal(race.otherStart().start().lockCount,0);
  assert.equal(film.seek(film.length).recording().data,data);
  assert.equal(Replay.read(player.export()).seek(player.actions.length).fingerprint(),player.fingerprint());
});

test('blocked holds count as a final turn and timed races never move the starting line',()=>{
  const blocked=Replay.capture(out(29,'burst',{11:'hold'}));
  const race=new GhostRace(blocked,1,blocked.locks.length,true);
  assert.equal(race.checkpoint,11);
  assert.equal(race.target,12);
  const live=race.start();
  assert.equal(live.lockCount,11);
  assert.ok(live.canAct(0));
  live.time+=1;
  assert.equal(race.ready(live),false);
  const timed=new GhostRace(Replay.capture(dig()),4,3,true);
  assert.equal(timed.checkpoint,0);
  assert.equal(timed.start().lockCount,0);
  assert.throws(()=>timed.otherStart());
  for (const n of [-1,NaN,4.5,12])assert.throws(()=>new GhostRace(blocked,1,n));
});

test('timed split clocks start after the previous lock and use only the time left at each speed',()=>{
  const original=dig();
  original.time+=1800;
  const film=Replay.capture(original);
  for(const piece of [2,9,18])for(const rate of [.25,.5,1,2,4]){
    const whole=new GhostRace(film,rate,{fromPiece:piece});
    const cursor=film.locks[piece-2];
    const offset=film.inputAt(cursor-1)[0];
    const remaining=film.timeToBeat-offset;
    assert.equal(whole.startCursor,0);
    assert.equal(whole.target,Math.ceil(film.timeToBeat/rate));
    assert.equal(whole.checkpoint,piece-1);
    assert.equal(whole.finishTarget,Math.ceil(remaining/rate));
    const race=whole.otherStart();
    assert.equal(race.startCursor,cursor);
    assert.equal(race.target,Math.ceil(remaining/rate));
    const player=race.start();
    assert.equal(player.lockCount,piece-1);
    assert.ok(race.ready(player));
    assert.equal(race.elapsed(player.time),0);
    assert.equal(race.elapsed(player.time+322),322);
    const before=player.export();
    for(const ms of [0,40,300,race.target-1,race.target,race.target+23,0]){
      const when=offset+Math.floor(ms*rate);
      const g=race.at(ms), other=film.seek(film.positionAt(when)).rounds[0];
      assert.deepEqual(g.state.board,other.state.board);
      assert.equal(g.status,ms>=race.target?'cleared':'playing');
    }
    assert.equal(player.export(),before);
    player.time++;
    assert.equal(race.ready(player),false);
    assert.equal(race.start().export(),before);
    assert.equal(race.otherStart().startCursor,0);
  }
  const first=new GhostRace(film,2,{fromPiece:1});
  assert.throws(()=>first.otherStart());
  for(const n of [0,-1,NaN,1.25,19])assert.throws(()=>new GhostRace(film,1,{fromPiece:n}));
});

test('timed splits start with a clean input boundary and refuse a zero-duration ending',()=>{
  const raw=JSON.parse(dig().export());
  const pivot=Replay.read(JSON.stringify(raw)).locks[6];
  raw.actions.forEach((row,i)=>{row[0]=i<pivot+4?51:152;});
  const film=Replay.read(JSON.stringify(raw));
  const split=new GhostRace(film,4,{fromPiece:8},true);
  assert.equal(split.target,26);
  assert.equal(split.at(0).state.totalPiecesPlaced,7);
  assert.equal(split.at(1).state.totalPiecesPlaced,film.seek(pivot+4).lockCount);
  assert.equal(split.at(25).status,'playing');
  assert.equal(split.at(26).status,'cleared');
  assert.equal(split.at(0).state.totalPiecesPlaced,7);
  const same=new GhostRace(film,4,{fromPiece:18});
  assert.equal(same.target,38);
  assert.equal(same.checkpoint,0);
  assert.equal(same.finishTarget,null);
  assert.throws(()=>same.otherStart());
  assert.throws(()=>new GhostRace(Replay.capture(out(29,'burst',{11:'hold'})),1,{fromPiece:3}));
});

test('comparison races only start where a real clock or a losing turn remains',()=>{
  const original=dig();
  const plain=Replay.capture(original);
  assert.equal(GhostRace.canStart(plain,1),true);
  assert.equal(GhostRace.canStart(plain,18),true);
  const raw=JSON.parse(original.export());
  for(const a of raw.actions)a[0]=500;
  const instant=Replay.read(JSON.stringify(raw));
  assert.equal(GhostRace.canStart(instant,1),true);
  assert.equal(GhostRace.canStart(instant,2),false);
  for(const n of [0,-1,1.25,NaN,19])assert.equal(GhostRace.canStart(plain,n),false);
  const dead=Replay.capture(out(29,'burst',{11:'hold'}));
  assert.equal(GhostRace.canStart(dead,dead.turnCount),true);
  assert.equal(GhostRace.canStart(dead,dead.turnCount+1),false);
  assert.equal(GhostRace.canStart(Replay.capture(plain.seek(plain.locks[0])),1),false);
});

test('race results use the displayed millisecond, including a split, and require the goal',()=>{
  const finish=dig();
  const film=Replay.capture(finish);
  const split=new GhostRace(film,2,{fromPiece:18},true);
  const when=split.start().time+split.target;
  for(const [offset,result] of [[-.51,'win'],[-.5,'draw'],[.49,'draw'],[.5,'loss']]){
    finish.time=when+offset;
    assert.equal(split.outcome(finish),result);
  }
  const failed=new Match('dig',42);
  while(failed.canAct(0))failed.act(0,'hard_drop','player');
  assert.notEqual(failed.rounds[0].status,'cleared');
  assert.equal(split.outcome(failed),'loss');
  const game=out(29,'burst',{11:'hold'});
  const race=new GhostRace(Replay.capture(game),1);
  assert.equal(race.outcome(game),'draw');
});
