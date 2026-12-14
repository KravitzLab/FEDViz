import assert from 'node:assert/strict';

export async function checkBanditRestarts(page){
 const result=await page.evaluate(async()=>{
  Object.assign(slice,sliceDefaults,{syncMode:'None'});
  const source=(kind,label='Bandit80')=>{
   const epoch=Date.UTC(2025,0,1,12),csv=['DateTime,Event,Session_Type,Prob_left,Prob_right,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count'];
   let lc=0,rc=0,pc=0,bpc=0;
   const row=(ms,event,switched,block=bpc)=>csv.push([new Date(epoch+ms).toISOString().slice(0,19),event,label,switched?20:80,switched?80:20,lc,rc,pc,block].join(','));
   for(let i=0;i<48;i++){
    const switched=i>=24,at=i*60000+(switched&&kind!=='shortRestart'?114*60000:0);
    if(i===24){
     if(['restart','shortRestart','startup'].includes(kind))lc=rc=pc=bpc=0;
     if(kind==='block')bpc=0;
     if(kind==='pellet')pc=0;
     if(kind==='startup')row(at-1000,'Startup',switched);
     if(kind==='glitch'){
      const counters=[lc,rc,pc,bpc];lc=rc=pc=bpc=0;
      row(at-1000,'Status',false);
      [lc,rc,pc,bpc]=counters;
     }
    }
    const left=i%2===0;left?lc++:rc++;
    row(at,left?'Left':'Right',switched);
    if(i%3!==0){pc++;bpc++;row(at+1000,'Pellet',switched)}
   }
   return parse(kind+'.csv',csv.join('\n'));
  };
  const summarize=f=>({
   inferred:f.rows.filter(r=>inferredCounterRestarts.has(r)).length,
   switches:profile(f).switches,
   reversals:reversalMetrics(f.rows).Bandit_reversals,
   eligible:reversalMetrics(f.rows).Bandit_reversals_eligible,
   windows:extendedReversals(f.rows).length,
   rlResets:rlTrialData(f.rows).data.flatMap((trial,i)=>trial.reset?[i]:[]),
   retainedCompleteBlocks:recordingBlocks(f.rows,false).filter(b=>b.complete).length,
   choices:f.rows.filter(choice).length,
   pellets:f.m.Total_pellets
  });
  const values=Object.fromEntries(['pause','block','pellet','glitch','startup','restart','shortRestart'].map(kind=>[kind,summarize(source(kind))]));
  const parsed=source('restart'),i=parsed.rows.findIndex(r=>inferredCounterRestarts.has(r));
  const serialized=JSON.parse(JSON.stringify({name:parsed.name,rows:parsed.rows,baseMeta:parsed.baseMeta,sessionType:parsed.sessionType,secondsOK:parsed.secondsOK}));
  const decoded=decodeSessionRecording(serialized,{names:new Set(),meta:new Map()});
  const window=parsed.rows.slice(i-4,i+1);
  // The first post-restart choice (trial 24) has no observed outcome in this
  // truncated acquisition. Do not turn it into a known loss.
  const truncated=rlTrialData(window),terminalUnknown=trials(window).at(-1)?.rewardUnknown===true;
  const nextChoice=parsed.rows.findIndex((r,j)=>j>i&&choice(r));
  const nextPellet=parsed.rows.findIndex((r,j)=>j>nextChoice&&r.e==='Pellet');
  const extended=parsed.rows.slice(i-4,nextPellet+1),extendedRL=rlTrialData(extended);
  // When the original acquisition is available, recover the known loss at
  // trial 24 from the subsequent choice, even though that choice is filtered out.
  const filtered=window.slice();registerTrialSource(filtered,parsed.rows);
  const filteredRL=rlTrialData(filtered);
  // Trial 25 is rewarded; filtering immediately before its pellet must not
  // change its reward outcome or reset the model a second time.
  const beforePellet=parsed.rows.slice(i-4,nextChoice+1);registerTrialSource(beforePellet,parsed.rows);
  const recovered=rlTrialData(beforePellet);
  const shortWindowChecks={
   terminalUnknown,unknown:truncated.unknown,
   retainedChoices:truncated.data.length,
   observedReset:extendedRL.data.at(-2)?.reset===true,
   observedReward:extendedRL.data.at(-1)?.reward,
   filteredReset:filteredRL.data.at(-1)?.reset===true,
   filteredReward:filteredRL.data.at(-1)?.reward,
   recoveredReward:recovered.data.at(-1)?.reward,
   recoveredReset:recovered.data.at(-1)?.reset
  };
  // A completed observation window remains a known loss at a later boundary.
  const row=(e,t)=>({e,t,concat:0}),left=row('Left',0),status=row('Status',120000),short=row('Status',30000),restart=row('Startup',180000),poke=row('Poke',120000),earlyPoke=row('Poke',119999),reward=row('Pellet',1000),right=row('Right',180001);
  const inferred=row('Status',180000);inferredCounterRestarts.add(inferred);
  const outcome=rows=>{const a=trials(rows);return a[0].reward?'reward':a[0].rewardUnknown?'unknown':'loss'};
  const completeSource=[left,status,restart,right],completeFiltered=[left];registerTrialSource(completeFiltered,completeSource);
  const rewardBoundaryChecks={
   terminal:outcome([left,status]),restart:outcome(completeSource),
   shortRestart:outcome([left,short,restart]),poke:outcome([left,poke]),
   reward:outcome([left,reward,restart]),earlyPoke:outcome([left,earlyPoke]),
   inferred:outcome([left,status,inferred]),filtered:outcome(completeFiltered),
   segments:trials(completeSource).map(x=>x.concat),
   noCrossReward:outcome([left,short,row('Startup',40000),row('Pellet',41000)])
  };
  const legacy=source('restart','20');
  Object.assign(slice,{mode:'Trials',trialEdge:'First',trialN:25});
  const result={values,restored:summarize(decoded),markIsRealChoice:choice(parsed.rows[i]),markersWereNotSerialized:!Object.hasOwn(serialized.rows[i],'inferredRestart'),shortWindowChecks,rewardBoundaryChecks,qcWindow:profile(qcSlice(parsed)).switches,choiceStartsWindow:!recordingSequenceBoundary(null,parsed.rows[i]),legacy:{supportsSwitchMinimum:supportsSwitchMinimum(legacy),switches:profile(qcSlice(legacy)).switches},investigation:investigationWarnings(parsed).find(([kind])=>kind==='Counter resets')?.[1]};
  files=[parsed];selectedProtocol=recordingProtocol(parsed);await rememberDataset();
  return result;
 });
 const {values}=result;
 for(const name of ['pause','block','pellet','glitch']){
  const row=values[name];
  assert.equal(row.inferred,0,name);
  assert.equal(row.switches,1,name);
  assert.equal(row.reversals,1,name);
  assert.equal(row.eligible,1,name);
  assert.equal(row.windows,1,name);
  assert.deepEqual(row.rlResets,[0],name);
 }
 for(const name of ['startup','restart','shortRestart']){
  const row=values[name];
  assert.equal(row.inferred,name==='startup'?0:1,name);
  assert.equal(row.switches,0,name);
  assert.equal(row.reversals,0,name);
  assert.equal(row.eligible,0,name);
  assert.equal(row.windows,0,name);
  assert.deepEqual(row.rlResets,[0,24],name);
  assert.equal(row.retainedCompleteBlocks,0,name);
  assert.equal(row.choices,48,name);
  assert.equal(row.pellets,32,name);
 }
 assert.deepEqual(result.restored,values.restart);
 assert.equal(result.markIsRealChoice,true);
 assert.equal(result.markersWereNotSerialized,true);
 assert.deepEqual(result.shortWindowChecks,{
  terminalUnknown:true,unknown:1,retainedChoices:2,
  observedReset:true,observedReward:1,
  filteredReset:true,filteredReward:0,
  recoveredReward:1,recoveredReset:false
 });
 assert.deepEqual(result.rewardBoundaryChecks,{
  terminal:'loss',restart:'loss',shortRestart:'unknown',poke:'loss',
  reward:'reward',earlyPoke:'unknown',inferred:'loss',filtered:'loss',
  segments:[0,1],noCrossReward:'unknown'
 });
 assert.equal(result.qcWindow,0);
 assert.equal(result.choiceStartsWindow,true);
 assert.deepEqual(result.legacy,{supportsSwitchMinimum:true,switches:0});
 assert.match(result.investigation,/1 probable restart; switch and choice history split here/);
 await page.reload();
 await page.locator('#loadLastDataset').click();
 await page.waitForFunction(()=>files.length===1&&!datasetBusy);
 const cached=await page.evaluate(()=>({switches:profile(files[0]).switches,inferred:files[0].rows.filter(r=>inferredCounterRestarts.has(r)).length}));
 assert.deepEqual(cached,{switches:0,inferred:1});
}
