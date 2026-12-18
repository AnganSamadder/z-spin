const test = require('node:test');
const assert = require('node:assert/strict');
const {record} = require('./play.cjs');
const {audit,summarize,parse,decisionStats,checkDownload} = require('./live.cjs');

test('a rejected live download can be investigated without replacing any recording', t=>{
  const fs=require('node:fs');
  const path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zspin-download-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'trial.zspin');
  const rejected=path.join(dir,'trial.unverified.zspin');
  const opts=parse(['--seed','4','--limit','3','--replay',file]);
  const text=record(opts).replay;
  const check=(data,locks)=>checkDownload(data,opts,{locks,rival:[],late:0,fallbacks:0,
    metrics:{'Late plans':'0',Fallbacks:'0 / 3'}});
  assert.throws(()=>check(text,4),/Counter changed.*trial\.unverified/);
  assert.equal(fs.readFileSync(rejected,'utf8'),text);
  assert.equal(fs.existsSync(file),false);
  assert.throws(()=>check('bad',3),/EEXIST/);
  assert.equal(fs.readFileSync(rejected,'utf8'),text);
  assert.equal(check(text,3).locks,3);
  assert.equal(fs.readFileSync(file,'utf8'),text);
  assert.throws(()=>check(text,3),/EEXIST/);
  assert.equal(fs.readFileSync(file,'utf8'),text);
});

test('replanning the actual positions compares each live choice without following a divergent future',()=>{
  const options=parse(['--mode','burst','--seed','622','--limit','48','--pps','30']);
  const exact=record(options,options.pps).replay;
  const full=audit(exact,options);
  assert.equal(full.locks,48);
  assert.equal(full.agreed,48);
  assert.equal(full.verified,48);
  const other=record({...options,quality:'fast'},30).replay;
  const mixed=audit(other,options);
  assert.equal(mixed.verified,48);
  assert.ok(mixed.agreed<48&&mixed.agreed>0);
  assert.throws(()=>audit(other,{...options,seed:623}),/seed/);
  const tampered=JSON.parse(exact);
  tampered.actions[0][2]='player';
  assert.throws(()=>audit(JSON.stringify(tampered),options),/engine/);
});

test('warm-up is excluded only from frame and interval metrics',()=>{
  const result=summarize([75,200,300,400,500],[100,200,225,250,275,300,325,350,375,400,425,450,475,500,525],1);
  assert.equal(result.pps,10);
  assert.equal(result.fps,40);
  assert.equal(result.intervalP95,100);
  assert.equal(result.frameP95,25);
  assert.equal(result.frameP99,25);
  assert.equal(result.intervalP99,100);
  assert.equal(result.intervals,3);
  assert.throws(()=>summarize([123],[],1));
  const short=summarize([10,40],[22],0);
  assert.equal(short.fps,null);
  assert.equal(short.frameP99,null);
  assert.equal(short.intervalP99,30);
});

test('timing percentiles isolate startup and include the slowest completed lock',()=>{
  const row=(n)=>({firstMs:n,chosenMs:n+2,verificationMs:n/10,lockMs:n+4,targetMs:11,
    searchMs:n/5,depth:n===94?3:6,extension:n>50?0:3,
    late:n>90,fallback:n===94,interrupted:n===92,alternate:n===96});
  const trial=[row(200),...Array.from({length:100},(_,i)=>row(i+1))];
  const stats=decisionStats(trial,1);
  assert.deepEqual(stats.cold,row(200));
  assert.deepEqual(stats.firstMs,{p50:50,p95:95,p99:99,max:100});
  assert.equal(stats.chosenMs.p99,101);
  assert.equal(stats.lockMs.max,104);
  assert.equal(stats.verificationMs.p50,5);
  assert.equal(stats.overrunMs.p99,92);
  assert.equal(stats.late,11);
  assert.equal(stats.fallbacks,1);
  assert.equal(stats.interrupted,1);
  assert.equal(stats.alternates,1);
  assert.equal(stats.extended,50);
  assert.equal(stats.searchMs.p95,19);
  assert.deepEqual(stats.depths,{3:1,6:100});
  assert.throws(()=>decisionStats([{...row(1),lockMs:NaN}],0));
});

test('live comparisons reject unsupported settings',()=>{
  assert.equal(parse(['--cpu','4']).cpu,4);
  assert.equal(parse([]).cpu,1);
  for(const args of [['--mode','battle'],['--seed','-2'],['--profile','oops'],['--pps','31'],['--previews','6'],['--cpu','0'],['--cpu','17']]){
    assert.throws(()=>parse(args));
  }
});

test('live timing counts independent seats and reproduces packet accounting from the recording',()=>{
  const o=parse(['--mode','rush','--rival-pps','8','--pps','12','--opponent','Spin','--seed','1']);
  assert.equal(o.rivalPps,8);
  assert.equal(o.opponent,'Spin');
  const {result,replay}=record({...o,limit:120,rivalPace:o.rivalPps},o.pps);
  const checked=audit(replay,o);
  assert.equal(checked.locks,result.left.locks);
  assert.equal(checked.rival.locks,result.right.locks);
  assert.equal(checked.rival.incoming,result.right.waiting);
  assert.equal(checked.verified,result.left.locks+result.right.locks);
  assert.equal(checked.exchanges.canceled,result.left.canceled+result.right.canceled);
  for(const bad of [['--rival-pps','4'],['--mode','rush','--rival-pps','44'],['--mode','rush','--opponent','bad']]){
    assert.throws(()=>parse(bad));
  }
});

test('live Sprint comparisons check the final ten pieces through the 40-line host',()=>{
  const o=parse(['--mode','sprint','--profile','Sprint','--seed','244801','--limit','120']);
  for(const mode of ['burst','zen','rush'])assert.throws(()=>parse(['--mode',mode,'--profile','Sprint']));
  const {result,replay}=record(o,o.pps);
  const live=audit(replay,o);
  assert.equal(live.status,'cleared');
  assert.equal(live.locks,result.locks);
  assert.ok(live.lines>=40);
  assert.deepEqual(live.finish,{locks:result.locks-90,sameRoute:result.locks-90});
  const early=audit(record({...o,limit:82},o.pps).replay,o);
  assert.deepEqual(early.finish,{locks:0,sameRoute:0});
});
