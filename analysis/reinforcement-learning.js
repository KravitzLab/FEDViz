 // Beta: chosen-action Rescorla-Wagner, chronological validation.
 const rlBetaCache=new WeakMap(),rlBetaPredictions=new WeakMap();
 // Exclude uncertain outcomes, and never carry estimated values across them.
 const rlTrialDataCache=new WeakMap();
 function rlTrialData(rows){
  if(rlTrialDataCache.has(rows))return rlTrialDataCache.get(rows);
  const data=[];let previous=null,unknown=0,invalid=0;
  for(const r of trials(rows)){
   if(r.rewardUnknown){unknown++;previous=null;continue}
   if(!finite(r.t)||!['Left','Right'].includes(r.e)){invalid++;previous=null;continue}
   data.push({right:+(r.e==='Right'),reward:+r.reward,reset:!previous||r.concat!==previous.concat||r.t-previous.t>dynamicsGap||r.t<previous.t});
   previous=r;
  }
  const result={data,unknown,invalid};rlTrialDataCache.set(rows,result);return result;
 }
// The same numerical kernel runs in the page and in a same-origin worker.
 function rlFitKernel({data,unknown,invalid}){
  const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
 function historyAUC(y,s){const a=y.map((v,i)=>({y:v,s:s[i]})).sort((a,b)=>a.s-b.s),pos=y.reduce((a,b)=>a+b,0),neg=y.length-pos;if(!pos||!neg)return NaN;let rank=0;for(let i=0;i<a.length;){let j=i+1;while(j<a.length&&a[j].s===a[i].s)j++;for(let k=i;k<j;k++)if(a[k].y)rank+=(i+j+1)/2;i=j}return (rank-pos*(pos+1)/2)/(pos*neg)}
  const cut=Math.floor(data.length*.7);
  const balanced=d=>[0,1].every(k=>d.filter(r=>r.right===k).length>=10&&d.filter(r=>r.reward===k).length>=10);
  if(cut<140||data.length-cut<60||!balanced(data.slice(0,cut))||!balanced(data.slice(cut))){return {v:null,predictions:[]}}
  const lo=[.001,0,0,-6],hi=[.999,20,.3,6],clamp=(v,i)=>Math.max(lo[i],Math.min(hi[i],v));
  function evaluate(p,end,start=0,predictions=null){let l=.5,r=.5,loss=0;const [alpha,beta,lapse,bias]=p;
   for(let i=0;i<end;i++){const t=data[i];if(t.reset)l=r=.5;const q=Math.max(1e-12,Math.min(1-1e-12,lapse*.5+(1-lapse)/(1+Math.exp(-(beta*(r-l)+bias)))));if(i>=start){loss-=Math.log(t.right?q:1-q);if(predictions)predictions.push({trial:i+1,observed:t.right,predicted:q})}if(t.right)r+=alpha*(t.reward-r);else l+=alpha*(t.reward-l)}
   return loss/Math.max(1,end-start);
  }
  function optimize(end,seeds){let best=null;for(const seed of seeds){let p=seed.slice(),score=evaluate(p,end),step=[.2,3,.06,1];for(let it=0;it<70;it++){let improved=false;for(let j=0;j<4;j++){let next=p,ns=score;for(const sign of [-1,1]){const q=p.slice();q[j]=clamp(p[j]+sign*step[j],j);if(q[j]===p[j])continue;const s=evaluate(q,end);if(s<ns-1e-9){next=q;ns=s}}if(ns<score){p=next;score=ns;improved=true}}if(!improved)step=step.map(x=>x*.5);if(Math.max(...step)<.001)break}if(!best||score<best.score)best={p,score}}return best}
  const seeds=[[.1,2,.02,0],[.5,5,.1,0],[.9,10,.02,0],[.25,12,.2,0]],fit=optimize(cut,seeds),full=optimize(data.length,[fit.p,...seeds.slice(0,3)]),[alpha,beta,lapse,bias]=full.p;
  const base=Math.max(.001,Math.min(.999,mean(data.slice(0,cut).map(r=>r.right)))),test=data.slice(cut),baseline=-mean(test.map(r=>Math.log(r.right?base:1-base))),predictions=[],loss=evaluate(fit.p,data.length,cut,predictions);
  const v={RL_alpha:alpha,RL_beta:beta,RL_lapse:lapse,RL_bias:bias,RL_test_logloss:loss,RL_test_gain:baseline-loss,RL_test_accuracy:mean(predictions.map(t=>t.predicted===.5?.5:+((t.predicted>.5)===Boolean(t.observed)))),RL_test_auc:historyAUC(predictions.map(t=>t.observed),predictions.map(t=>t.predicted)),RL_test_pseudo_R2:baseline>0?1-loss/baseline:NaN,RL_train_trials:cut,RL_test_trials:test.length,RL_unknown_reward_trials:unknown,RL_invalid_trials:invalid,RL_boundary_fit:+full.p.some((q,i)=>Math.abs(q-lo[i])<.002*(hi[i]-lo[i])||Math.abs(q-hi[i])<.002*(hi[i]-lo[i]))};return {v,predictions};
 }

const rlWorkerURL=typeof document!=='undefined'?document.currentScript?.src:null;
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=e=>{try{self.postMessage({result:rlFitKernel(e.data)})}catch(error){self.postMessage({error:String(error?.message||error)})}};
}
function rememberRLFit(rows,result){rlBetaCache.set(rows,result.v);rlBetaPredictions.set(rows,result.predictions);return result.v}
function rlBetaFit(rows){return rlBetaCache.has(rows)?rlBetaCache.get(rows):rememberRLFit(rows,rlFitKernel(rlTrialData(rows)))}
let activeRLFit=null;
function cancelRLFit(){if(activeRLFit){activeRLFit.abort();activeRLFit=null}}
async function rlFitBatch(rowsList,signal,progress=()=>{}){
 let worker=null,workerFailed=false;
 if(typeof Worker==='function'&&rlWorkerURL){try{worker=new Worker(rlWorkerURL)}catch(error){workerFailed=true}}
 const stop=()=>{worker?.terminate();worker=null};
 signal.addEventListener('abort',stop,{once:true});
 try{
  for(let i=0;i<rowsList.length;i++){
   if(signal.aborted)return false;
   const rows=rowsList[i];
   if(!rlBetaCache.has(rows)){
    const input=rlTrialData(rows);
    let result;
    if(worker&&!workerFailed){
     result=await new Promise(resolve=>{
      const w=worker;let settled=false;
      const finish=value=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);w.onmessage=w.onerror=w.onmessageerror=null;resolve(value)};
      const abort=()=>finish(undefined);
      signal.addEventListener('abort',abort,{once:true});
      w.onmessage=e=>finish(e.data.result);
      w.onerror=e=>{e.preventDefault();finish(undefined)};
      w.onmessageerror=()=>finish(undefined);
      try{w.postMessage(input)}catch(error){finish(undefined)}
     });
     if(signal.aborted)return false;
     if(!result){workerFailed=true;stop()}
    }
    if(!result){await new Promise(resolve=>setTimeout(resolve,0));if(signal.aborted)return false;result=rlFitKernel(input)}
    if(signal.aborted)return false;
    rememberRLFit(rows,result);
   }
   progress(i+1,rowsList.length);
  }
  return true;
 }finally{signal.removeEventListener('abort',stop);stop()}
}
function startRLFitView(fs){
 cancelRLFit();const controller=new AbortController();activeRLFit=controller;
 $('summary').textContent='';$('metricsCSV').disabled=true;
 $('body').innerHTML='<h2>Reinforcement learning · Beta</h2><div class="rl-fit-review"><p id="rlFitProgress" role="status" aria-live="polite">Fitting models…</p><progress id="rlFitMeter" max="'+fs.length+'" value="0"></progress> <button type="button" id="rlCancelFit">Cancel fitting</button></div>';
 const status=$('rlFitProgress'),meter=$('rlFitMeter'),button=$('rlCancelFit');
 const current=()=>!controller.signal.aborted&&activeRLFit===controller&&status.isConnected&&page===1&&view==='Reinforcement Learning';
 button.onclick=()=>{cancelRLFit();status.textContent='Fitting canceled.';button.textContent='Resume fitting';button.onclick=()=>startRLFitView(fs)};
 rlFitBatch(fs.map(f=>f.rows),controller.signal,(done,total)=>{if(current()){status.textContent='Fitting models: '+done+' of '+total+' recordings';meter.value=done}}).then(ok=>{
  if(ok&&current()){activeRLFit=null;$('metricsCSV').disabled=false;rlBetaView(fs,true)}
 }).catch(error=>{if(current()){activeRLFit=null;status.textContent='Model fitting failed: '+String(error?.message||error);button.textContent='Retry fitting';button.onclick=()=>startRLFitView(fs)}});
}
 function rlBetaView(fs,tryAnyway=false){
  fs=fs.filter(isBandit);
  if(!tryAnyway){
   const counts=fs.map(f=>({f,n:rlTrialData(f.rows).data.length}));
   const short=counts.filter(o=>o.n<1000),eligible=counts.filter(o=>o.n>=200);
   if(!eligible.length||(short.length&&counts.some(o=>!rlBetaCache.has(o.f.rows)))){
    $('summary').textContent='';
    $('body').innerHTML='<h2>Reinforcement learning · Beta</h2><div class="rl-fit-review"><p class="circadian-duration-warning" role="alert"><strong>Warning:</strong> '+short.length+' of '+fs.length+' recordings have fewer than 1,000 trials. Model fitting is unlikely to be reliable with short recordings.</p><p>Recommended: at least 1,000 trials per recording. Minimum: 200 trials; '+eligible.length+' of '+fs.length+' recordings meet the minimum.</p>'+(eligible.length?'<button type="button" id="rlTryAnyway">Try anyway</button>':'<p>No recordings meet the minimum trial count.</p>')+'</div>';
    const button=$('rlTryAnyway');
    if(button)button.onclick=()=>{button.disabled=true;button.textContent='Fitting models…';setTimeout(()=>{if(button.isConnected&&view==='Reinforcement Learning')rlBetaView(fs,true)},50)};
    return;
   }
  }
  if(fs.some(f=>!rlBetaCache.has(f.rows))){startRLFitView(fs);return}
  const records=fs.map(f=>({f,v:rlBetaFit(f.rows)})).filter(r=>r.v),quality=[['RL_test_pseudo_R2','Held-out pseudo-R²'],['RL_test_auc','Held-out ROC AUC'],['RL_test_logloss','Held-out log loss'],['RL_test_gain','Held-out gain vs side bias']],metrics=[['RL_alpha','Learning rate (α)'],['RL_beta','Inverse temperature (β)'],['RL_lapse','Lapse rate'],['RL_bias','Right-port bias (log odds)']];
  $('summary').textContent=records.length===fs.length?'':records.length+' of '+fs.length+' recordings fitted';
  const all=fs.map(f=>({f,v:rlBetaFit(f.rows)})),usable=records.filter(rlScreenPass),fitGroups=dynamicsGroups(all),passes=rlScreenPass;
  const showParameters=rlComparisonEligible(fitGroups,passes);
  const omittedTrials=fs.reduce((n,f)=>n+rlTrialData(f.rows).unknown,0);
  const fitSummary='<div class="rl-fit-review"><p>'+omittedTrials+' choices omitted because reward outcomes were unknown; model values reset after these choices.</p><p><strong>Model screening:</strong> '+usable.length+'/'+fs.length+' passed · '+fitGroups.map(g=>esc(g.name)+': '+g.a.filter(passes).length+'/'+g.a.length+' ('+(100*g.a.filter(passes).length/g.a.length).toFixed(1)+'%)').join(' · ')+'. Requires >50% passing in every group.</p><p class="stats-compact-note">We recommend at least 1,000 trials (minimum 200). A model passes if it predicts later choices better than a fixed side preference, has AUC of at least 0.60, and none of its fitted parameters are too close to their allowed limits. We have not yet established how accurately the model recovers the underlying parameters.</p></div>';
  const balanceNote=fitGroups.length>1?'<p class="circadian-duration-warning" role="alert"><strong>Caution:</strong> Unequal screening rates between groups may bias parameter comparisons. Passing recordings may not represent the original groups.</p>':'';
  const gateNote=showParameters?'':'<p class="circadian-duration-warning" role="alert"><strong>Warning:</strong> Only '+fitGroups.map(g=>g.a.filter(passes).length+'/'+g.a.length+' '+esc(g.name)).join(' and ')+' files passed model fitting.<br>Reinforcement learning comparisons will only be performed if &gt;50% of the files pass fitting.<br>At least 1,000 trials are recommended for model fitting.</p>';

  $('body').innerHTML='<h2>Reinforcement learning · Beta</h2>'+fitSummary+gateNote+balanceNote+'<h2>Model performance</h2><p class="pca-method">Can a simple model of learning from rewards predict a mouse’s choices? We fit the model using earlier choices and check its predictions on later choices. A good prediction does not necessarily mean the mouse performed well at the task.</p>'+dynamicsGrid(quality.map(([k])=>k))+'<h2>Observed vs. predicted choices</h2><div class="actions"><label>Recording <select id="rlRecording"></select></label></div>'+dynamicsGrid(['rlPredictionCurve'])+'<p class="stats-compact-note">For each set of 25 later choices, compare the model’s predicted chance of choosing right with how often the mouse actually chose right. These choices were not used to fit the prediction model.</p>'+(showParameters?'<h2>Model parameters</h2><p class="stats-compact-note">Only recordings passing individual model screening are included. Parameter recovery has not been validated.</p>'+dynamicsGrid(metrics.map(([k])=>k)):'')+'<p id="rlCoverage" class="stats-compact-note"></p><details><summary>Methods</summary><p>Chosen-action Rescorla–Wagner: Q ← Q + α(reward − Q); right-choice probability = lapse/2 + (1−lapse) × logistic(β(Qright−Qleft)+bias). Values start at 0.5 and reset at recording boundaries (including probable device restarts inferred from coordinated counter drops), gaps greater than 8 hours, and after omitted choices with unknown reward or invalid timestamps. Uses observed pellet delivery as reward, no reversal labels. Bounded multi-start coordinate search minimizes negative log likelihood. Parameters use all eligible choices; chronological 70% training / 30% testing fits separately and predicts each test choice using only preceding outcomes. Positive held-out gain indicates lower log loss than a constant right-choice probability estimated from training. Held-out pseudo-R² = 1 − model log loss / baseline log loss (negative means worse than baseline; not variance explained). ROC AUC measures discrimination (0.5 = chance). Observed versus predicted curves use complete 25-choice test bins from the training-only fit, with no future outcomes used. Requires 140 training and 60 test choices, with at least 10 of each side and outcome in both sets. Bounds: α 0.001–0.999, β 0–20, lapse 0–0.3, bias −6 to 6. Parameters can be confounded, particularly β and lapse. Fits at bounds are flagged; not evidence of a specific neural mechanism. Group tests assume independent recordings.</p></details>';
  for(const [k,label] of [...quality,...(showParameters?metrics:[])])if(rlPlotRecords(k,records,usable).length)dynamicsScalar(k,rlPlotRecords(k,records,usable),k,label,k==='RL_test_auc'?{yaxis:{range:[0,1],title:label},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:.5,y1:.5,line:{color:'#999',dash:'dash'}}]}:k==='RL_test_pseudo_R2'||k==='RL_test_gain'?{shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]}:{});else $(k).textContent='Insufficient eligible choices.';
  const select=$('rlRecording');records.forEach((r,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=r.f.name+(rlScreenPass(r)?' (passed)':' (failed screening)');select.append(option)});select.disabled=!records.length;
  function drawPrediction(){const rec=records[Number(select.value)];if(!rec){$('rlPredictionCurve').textContent='Insufficient eligible choices.';return}const p=rlBetaPredictions.get(rec.f.rows)||[],bins=[];for(let i=0;i+25<=p.length;i+=25){const b=p.slice(i,i+25);bins.push({x:b.at(-1).trial,observed:mean(b.map(t=>t.observed)),predicted:mean(b.map(t=>t.predicted))})}plot('rlPredictionCurve',[{type:'scatter',mode:'lines+markers',name:'Observed',x:bins.map(b=>b.x),y:bins.map(b=>b.observed),line:{color:color(group(rec.f,gx)),width:2},marker:{size:5}},{type:'scatter',mode:'lines+markers',name:'Predicted',x:bins.map(b=>b.x),y:bins.map(b=>b.predicted),line:{color:'#999',dash:'dash',width:2},marker:{size:4}}],'Eligible trials','Right-choice probability',{height:330,yaxis:{title:'Right-choice probability',range:[0,1]},legend:{orientation:'h',x:.5,xanchor:'center',y:1.08}})}select.onchange=drawPrediction;drawPrediction();
  $('rlCoverage').textContent=(fs.length-records.length)+' omitted · '+records.filter(r=>r.v.RL_boundary_fit).length+' fits near parameter bounds · '+dynamicsGroups(records).map(g=>g.name+': '+g.a.length).join(' · ');
 }
 function saveRLBetaMetrics(fs){if(fs.filter(isBandit).some(f=>!rlBetaCache.has(f.rows)))return;const all=fs.filter(isBandit).map(f=>({f,v:rlBetaFit(f.rows)})),gate=rlComparisonEligible(dynamicsGroups(all),rlScreenPass);save('FEDViz_RL_beta',all.map(r=>({...summary(r.f),...analysisGroupExportFields(r.f),...rlExportFields(r.v,gate),RL_unknown_reward_trials:rlTrialData(r.f.rows).unknown,RL_invalid_trials:rlTrialData(r.f.rows).invalid})))}
const rlParameterKeys=['RL_alpha','RL_beta','RL_lapse','RL_bias'];
function rlScreenPass(r){return !!r.v&&Number.isFinite(r.v.RL_test_gain)&&r.v.RL_test_gain>0&&Number.isFinite(r.v.RL_test_auc)&&r.v.RL_test_auc>=.6&&r.v.RL_boundary_fit===0}
function rlPlotRecords(k,records,usable){return rlParameterKeys.includes(k)?usable:records}
function rlExportFields(v,gate){const pass=rlScreenPass({v}),out={...(v||{}),RL_eligible:+!!v,RL_screen_pass:+pass,RL_comparison_gate:+gate};for(const k of rlParameterKeys)out[k]=pass&&gate?v[k]:null;return out;}


function rlComparisonEligible(groups,passes){return groups.length>0&&groups.every(g=>g.a.length>0&&g.a.filter(passes).length/g.a.length>.5)}
