'use strict';
// A second referee for engine-only Live duels. Use the independent cell
// geometry and schedule packets from observed attacks, not Round.deliver.
const assert=require('node:assert/strict');
const {path}=require('./reference.cjs');
const {observe,occupancy}=require('./imports.cjs');
const {Match}=require('../../src/modules/logic/Match.ts');
const {race}=require('../../bench/rush.cjs');

function verify(raw){
  const {mode,seed,duration,actions,digest}=JSON.parse(raw);
  assert.equal(mode,'rush');
  const m=new Match(mode,seed);
  const refs=m.rounds.map(g=>({input:observe(g,5),queue:[],commands:[],ready:0,
    score:0,received:0,sent:0,attack:0,canceled:0,risen:0,locks:0,arrived:0}));
  let exact=0,crossed=0;
  function tick(at){
    m.time=at;
    for(const [side,r] of refs.entries()){
      while(r.queue.length&&r.queue[0].at<=at){
        const packet=r.queue.shift();
        if(packet.at===at)exact++;
        r.arrived++;
        r.ready+=packet.rows;
      }
      const round=m.rounds[side];
      assert.equal(round.incoming,r.ready);
      assert.equal(round.transit.total,r.queue.reduce((n,p)=>n+p.rows,0));
    }
  }
  for(const [at,side,source,command,hash] of actions){
    tick(at);
    assert.equal(source,'engine');
    const r=refs[side],op=refs[1-side];
    const round=m.rounds[side];
    r.commands.push(command);
    if(command!=='hard_drop'){
      assert.equal(m.act(side,command,source),'moved');
      continue;
    }
    const v=path({...r.input,incoming:r.ready},r.commands);
    const {attack,lines,hidden,overflow}=v;
    const canceled=Math.min(r.ready,attack),sent=attack-canceled;
    r.ready-=canceled;
    const rise=lines||hidden?0:Math.min(6,r.ready);
    r.ready-=rise;
    r.locks++;
    r.score+=v.points;
    r.canceled+=canceled;
    r.attack+=attack;
    r.sent+=sent;
    r.risen+=rise;
    if(sent){
      if(r.queue.length)crossed++;
      op.received+=sent;
      op.queue.push({at:at+1000,rows:sent});
    }
    assert.equal(m.act(side,command,source),'locked');
    const {lock}=round.last;
    assert.deepEqual(lock.cells.map(c=>10*c.y+c.x),v.squares);
    assert.deepEqual(lock.clearedRows,v.clears);
    assert.equal(lock.spin,v.spin);
    assert.equal(lock.perfectClear,v.perfect);
    assert.equal(lock.scoreDelta,v.scoreDelta);
    assert.equal(round.state.score,r.score);
    assert.equal(round.status,hidden?'hidden':overflow?'overflow':v.lives?'playing':'blocked');
    for(const [key,count] of Object.entries({canceled,sent,rise,attack}))assert.equal(round.last[key],count);
    assert.equal(round.incoming,r.ready);
    const board=occupancy(round.state.board);
    assert.deepEqual([...board.slice(0,40-rise)],v.after.slice(rise));
    for(const mask of board.slice(40-rise)){
      const bit=1023^mask;
      assert.ok(bit>0&&(bit&(bit-1))===0);
    }
    assert.equal(m.fingerprint(),hash);
    r.commands=[];
    if(!m.ended)r.input=observe(round,5);
  }
  tick(duration);
  assert.equal(m.fingerprint(),digest);
  const sums={locks:0,arrived:0,risen:0,canceled:0,sent:0,attack:0};
  for(const [i,r] of refs.entries()){
    for(const k in sums)sums[k]+=r[k];
    for(const k of ['risen','attack','sent','received','canceled'])assert.equal(m.rounds[i].stats[k],r[k]);
  }
  return {...sums,exact,crossed,commands:actions.length};
}

if(require.main===module){
  const count=Number(process.argv[2]??8);
  const profiles=['Tempo','Survival','Spin','Center','Perfect','Right','Cheese','Balanced'];
  const speeds=[[5,5],[4,7],[11,3],[23,24],[30,9],[8,2],[1,12],[29,25]];
  let total={};
  for(let i=0;i<count;i++){
    const [pace,rivalPace]=speeds[i%speeds.length];
    const options={profile:profiles[i%8],opponent:i%8===0?'Survival':'Tempo',seed:262101+i,
      pace,rivalPace,previews:[5,0,1,4,3,2][Math.floor(i/8)%6],quality:process.argv[3]??'quick',limit:260};
    const {replay,result}=race(options);
    const checks=verify(replay);
    for(const [key,value]of Object.entries(checks))total[key]=(total[key]??0)+value;
    console.log(JSON.stringify({result,checks}));
  }
  console.error(JSON.stringify({games:count,...total}));
}
module.exports={verify};
