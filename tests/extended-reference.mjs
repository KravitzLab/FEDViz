import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
export async function checkExtendedReference(page){
 const fixtures=JSON.parse(await readFile('test-results/extended-reference.json','utf8'));
 const results=await page.evaluate(d=>{
  const clean=o=>JSON.parse(JSON.stringify(o)),base=Date.UTC(2025,0,1,18);
  const row=(s,e,extra={})=>({t:base+s*1000,e,concat:0,...extra});
  const rec=rows=>({name:'fixture.csv',rows,secondsOK:true,meta:{Group:'A'},sessionType:'FR1'});
  const meals=d.meals.map(o=>mealData(rec([row(0,'Startup'),...o.times.map((t,i)=>row(t,'Pellet',{pc:i+1})),row(500,'Status')]),60,2).metrics);
  const survival=d.survival.map(o=>mealInitiationSurvival(o.intervals,o.tau));
  const welch=d.welch.map(o=>welchTest(o.a,o.b));
  const multivariate=d.multivariate.map(o=>{const p=computePCA(o.matrix),z=standardizedMatrix(o.matrix);return {z,variance:p.components.map(c=>c.variance),scores:p.scores,heights:averageLinkage(z).merges.map(m=>m.height)}});
  const cosinor=d.cosinor.map(o=>{const f=beamCosFit(o.y);return {mesor:f.mesor,range:f.range,peak:f.peak,r2:f.r2}});
  const pr=d.pr.map(o=>{let t=0;const rows=[row(t++,'Startup',{bpc:0})];for(const n of o.ends){for(let i=0;i<n;i++)rows.push(row(t++,'Pellet',{bpc:i+1,fr:o.prices[i]}));rows.push(row(t++,'Status',{bpc:0}))}rows.push(row(t++,'Pellet',{bpc:1,fr:1}));return {...prMetrics(rows),...prExpSummary(rows).metrics}});
  const fr= [rec([row(0,'Startup'),row(3600,'Pellet'),row(7200,'Pellet'),row(10800,'Status')]),rec([row(0,'Startup'),row(3600,'Pellet'),row(7200,'Status')])];
  const frResult={hours:fr1CommonHours(fr),counts:fr1TotalRecords(fr,true).map(f=>f.analysisValues.Total_pellets)};
  let pc=0;const rlrows=[row(0,'Startup')];d.rl.choices.forEach(([side,reward,rich],i)=>{const t=i*10+1;rlrows.push(row(t,side?'Right':'Left',{rich:rich?'Right':'Left',pl:rich?20:80,pr:rich?80:20,pc}));if(reward)rlrows.push(row(t+1,'Pellet',{pc:++pc}))});rlrows.push(row(d.rl.choices.length*10+10,'Status'));
  const fit=rlBetaFit(rlrows),predictions=rlBetaPredictions.get(rlrows);
  return clean({meals,survival,welch,multivariate,cosinor,pr,fr:frResult,rl:{fit,predictions}});
 },fixtures);
 const errors=[];function compare(actual,expected,path,tol=1e-6){
  if(Array.isArray(expected)){if(!Array.isArray(actual)||actual.length!==expected.length){errors.push({path,actualLength:actual?.length,expectedLength:expected.length});return}expected.forEach((v,i)=>compare(actual[i],v,path+'.'+i,tol))}
  else if(expected!==null&&typeof expected==='object'){for(const [k,v] of Object.entries(expected))compare(actual?.[k],v,path+'.'+k,tol)}
  else if(expected===null?actual!==null:typeof actual!=='number'||Math.abs(actual-expected)>tol*Math.max(1,Math.abs(expected)))errors.push({path,actual,expected});
 }
 for(const k of ['meals','survival','welch','cosinor','pr'])fixtures[k].forEach((o,i)=>{const a=results[k][i];if(k==='cosinor'&&Math.abs(a.peak-o.expected.peak)>12)a.peak=(a.peak+12)%24-12;compare(a,o.expected,k+'.'+i)});
 fixtures.multivariate.forEach((o,i)=>{const {matrix,...expected}=o;compare(results.multivariate[i],expected,'multivariate.'+i)});
 compare(results.fr,{hours:2,counts:[2,1]},'FR1 common duration');
 const fit=results.rl.fit,p=results.rl.predictions;
 if(fit&&p?.length){const n=p.length,loss=-p.reduce((s,r)=>s+Math.log(r.observed?r.predicted:1-r.predicted),0)/n;compare(fit.RL_test_logloss,loss,'RL held-out loss');compare(fit.RL_train_trials+fit.RL_test_trials,fixtures.rl.choices.length,'RL eligible trials');const pos=p.filter(r=>r.observed),neg=p.filter(r=>!r.observed);const auc=pos.reduce((s,a)=>s+neg.reduce((v,b)=>v+(a.predicted>b.predicted?1:a.predicted===b.predicted?.5:0),0),0)/(pos.length*neg.length);compare(fit.RL_test_auc,auc,'RL independent pairwise AUC');}else errors.push({path:'RL fit unavailable'});
 const rates=[false,true].map(effect=>{const ix=fixtures.welch.map((o,i)=>o.effect===effect?i:-1).filter(i=>i>=0);return {effect,n:ix.length,reference:ix.filter(i=>fixtures.welch[i].expected.p<.05).length,app:ix.filter(i=>results.welch[i]?.p<.05).length}});
 await writeFile('test-results/extended-scientific-results.json',JSON.stringify({errors,rates,rl:{truth:fixtures.rl.truth,fit},cases:Object.fromEntries(Object.entries(fixtures).filter(([k,v])=>Array.isArray(v)).map(([k,v])=>[k,v.length]))},null,2));
 assert.deepEqual(errors,[]);
}
export async function checkScaleAndRecovery(page){
 const result=await page.evaluate(()=>{
  const t=Date.UTC(2025,0,1,18),bench=[];
  for(const n of [100,500,1000]){
   const start=performance.now(),recordings=Array.from({length:n},(_,i)=>{const rows=['DateTime,Event,Session_Type,Active_Poke,Pellet_Count'];for(let j=0;j<60;j++){const ts=new Date(t+j*60000).toISOString().slice(0,19);rows.push([ts,j%3?'Left':'Pellet','FR1','Left',Math.floor(j/3)+1].join(','))}const f=parse('scale-'+i+'.csv',rows.join('\n'));f.meta={...f.meta,Mouse_ID:'M'+i,Group:i%2?'A':'B'};return f});
   const parseMs=performance.now()-start;Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});const a=performance.now();const sliced=recordings.map(f=>sliceFile(f));const sliceMs=performance.now()-a;
   const b=performance.now(),matrix=sliced.map((f,i)=>[i,Math.sin(i),Math.cos(i),i%7]);const p=computePCA(matrix),pcaMs=performance.now()-b;
   const c=performance.now();if(n<=500)averageLinkage(standardizedMatrix(matrix));const clusterMs=n<=500?performance.now()-c:null;
   bench.push({n,parseMs,sliceMs,pcaMs,clusterMs,correct:sliced.every(f=>f.m.Total_pellets===20&&f.m.Total_pokes===40)&&p.scores.length===n});
  }
  const f=parse('recovery.csv','DateTime,Event,Session_Type,Active_Poke,Pellet_Count\n2025-01-01 18:00:00,Left,FR1,Left,0\n2025-01-01 18:00:01,Pellet,FR1,Left,1');files=[f];selectedProtocol='FR1';const snap=JSON.parse(JSON.stringify(sessionSnapshot())),restored=decodeVizSession(snap);
  const roundTrip=restored[0].m.Total_pellets===f.m.Total_pellets&&restored[0].rows.length===f.rows.length;
  return {bench,roundTrip};
 });
 await writeFile('test-results/scale-recovery.json',JSON.stringify(result,null,2));
 assert.ok(result.bench.every(r=>r.correct));assert.ok(result.roundTrip);
}
