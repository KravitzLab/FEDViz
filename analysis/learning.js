let dynamicsWindow=30,dynamicsCriterion=80,dynamicsPeakWindow=5;
// Same pre-reversal accuracy definition as PeakAccuracy: ten choices before the forced final choice.
function rollingPreReversalAccuracy(rows,window=dynamicsPeakWindow){
 const values=preReversalObservations(rows).map(o=>o.value),rolling=[];let sum=0;
 for(let i=0;i<values.length;i++){sum+=values[i];if(i>=window)sum-=values[i-window];rolling.push(i+1>=window?sum/window:null)}
 return {values,rolling};
}
let learningBinTrials=50,learningBinReversals=1,learningBinRuns=1,learningCoveragePct=100,learningPRAlignment='runs';
function learningProgress(values,bin=learningBinTrials){
 const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>mean(values.slice(i*bin,(i+1)*bin)));
 const n=bins.length,mid=(n-1)/2,den=n*(n*n-1)/12;
 return {values:bins,index:n>=2?100*bins.reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN};
}
const banditLearningCache=new WeakMap();
function banditLearningBins(rows,bin){
 const old=banditLearningCache.get(rows);if(old&&old.bin===bin)return old;
 const validChoices=trials(rows).filter(r=>finite(r.t)&&probabilityChoiceEligible(r)).map(r=>+(r.e===r.rich));
 const result={bin,progress:learningProgress(validChoices,bin),valid:validChoices.length};banditLearningCache.set(rows,result);return result;
}
function learningRecord(f){
 const cached=banditLearningBins(f.rows,learningBinTrials),progress={...cached.progress,values:cached.progress.values.slice()};
 return {progress,v:{Learning_index_pp_per_100_trials:progress.index*100/learningBinTrials,Learning_bin_trials:learningBinTrials,Learning_progress_bins:progress.values.length,Learning_progress_early_accuracy:progress.values[0]??NaN,Learning_progress_late_accuracy:progress.values.at(-1)??NaN,Learning_valid_trials:cached.valid}};
}
// Longest finite prefix retaining the requested fraction of initially eligible recordings per group.
function learningCommonWindow(records,coverage=learningCoveragePct){
 const groups=dynamicsGroups(records),prefix=new Map(records.map(r=>{const a=r.progress.values,i=a.findIndex(v=>!finite(v));return [r,i<0?a.length:i]}));
 const eligibleGroups=groups.map(g=>({...g,a:g.a.filter(r=>prefix.get(r)>=2)}));
 const omittedGroups=eligibleGroups.filter(g=>!g.a.length).map(g=>g.name);
 const limits=eligibleGroups.filter(g=>g.a.length).map(g=>g.a.map(r=>prefix.get(r)).sort((a,b)=>b-a)[Math.ceil(g.a.length*Math.max(50,Math.min(100,coverage))/100)-1]);
 const cutoff=limits.length?Math.min(...limits):0;
 return {cutoff,omittedGroups,complete:(r,n)=>n>=2&&prefix.get(r)>=n};
}
function learningRecordingCoverage(records,included){
 const eligible=records.filter(r=>r.progress.values.length>=2&&r.progress.values.slice(0,2).every(finite)).length;
 return included.length+' of '+records.length+' recordings included · '+(records.length-included.length)+' excluded ('+(records.length-eligible)+' insufficient complete bins; '+(eligible-included.length)+' shorter than common window). ';
}
function learningCoverageWarning(omittedGroups){return omittedGroups.length?'Warning: no eligible recordings in '+omittedGroups.join(', ')+'. Comparisons do not represent all groups. ':''}
function learningCoverageNote(el,omittedGroups,message){
 el.textContent=learningCoverageWarning(omittedGroups)+message;
 el.classList.toggle('circadian-duration-warning',omittedGroups.length>0);
 if(omittedGroups.length)el.setAttribute('role','alert');else el.removeAttribute('role');
}
function learningCohort(records){
 const {cutoff,omittedGroups,complete}=learningCommonWindow(records);
 for(const r of records){const a=r.progress.values,n=cutoff,eligible=complete(r,n),mid=(n-1)/2,den=n*(n*n-1)/12;r.v.Learning_index_pp_per_100_trials=eligible?10000/learningBinTrials*a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN;r.v.Learning_progress_bins=eligible?n:0;r.v.Learning_progress_early_accuracy=eligible?a[0]:NaN;r.v.Learning_progress_late_accuracy=eligible?a[n-1]:NaN;r.v.Learning_common_trials=n*learningBinTrials;r.v.Learning_included=eligible;}
 return {cutoff,omittedGroups,included:records.filter(r=>finite(r.v.Learning_index_pp_per_100_trials))};
}
function learningCohortRecords(fs){const records=fs.filter(isBandit).map(f=>({f,...learningRecord(f)}));const cohort=learningCohort(records);return {...cohort,records}}
// Task-specific learning measures, separate from Bandit accuracy.
// Cache only recording-local observations, never group-dependent cutoffs or slopes.
const instrumentalLearningCache=new WeakMap();
function instrumentalLearningBins(rows,bin){
 const old=instrumentalLearningCache.get(rows);if(old&&old.bin===bin)return old;
 const valid=rows.filter(r=>finite(r.t)&&probabilityChoiceEligible(r)).map(r=>+(r.e===r.rich)*100);
 const values=Array.from({length:Math.floor(valid.length/bin)},(_,i)=>mean(valid.slice(i*bin,(i+1)*bin)));
 const result={bin,values,valid:valid.length,omitted:rows.filter(r=>['Left','Right','Poke'].includes(r.e)).length-valid.length};instrumentalLearningCache.set(rows,result);return result;
}
function instrumentalLearningRecords(fs,mode,bin){
 const pr=mode==='PR1',key='Learning_index_pp_per_100_pokes';
 const records=fs.filter(pr?isPR1:isFR1).map(f=>{
  const {values,valid,omitted}=instrumentalLearningBins(f.rows,bin);
  return {f,progress:{values:values.slice()},v:{Learning_valid_pokes:valid,Learning_omitted_pokes:omitted}};
 });
 const {cutoff,omittedGroups,complete}=learningCommonWindow(records);
 for(const r of records){const n=cutoff,a=r.progress.values,ok=complete(r,n),mid=(n-1)/2,den=n*(n*n-1)/12;r.v[key]=ok?a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den*100/bin:NaN;r.v.Learning_included=ok;r.v.Learning_common_pokes=n*bin;r.v.Learning_progress_bins=ok?n:0;r.v.Learning_bin_pokes=bin;r.v.Learning_early_poke_accuracy_pct=ok?a[0]:NaN;r.v.Learning_late_poke_accuracy_pct=ok?a[n-1]:NaN}
 return {records,cutoff,omittedGroups,included:records.filter(r=>r.v.Learning_included),key};
}
function instrumentalLearningView(fs,mode){
 const unit='eligible pokes',ylabel='Poke accuracy (%)',indexLabel='Percentage points / 100 eligible pokes';
 $('summary').textContent='';
 $('body').innerHTML='<h2>Learning</h2><p class="pca-method">Does performance change over the course of the task? The slider controls how many consecutive choices are averaged into each point. Dashed lines show the observed group averages; solid lines show fitted trends. The learning index describes how quickly performance changes, but motivation and fullness may also affect it.</p><div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinTrials','Bin size (pokes):',25,300,learningBinTrials,25)+'</div><div class="dashboard-grid learning-overview"><div class="mini-card">'+plotDiv('learnRolling')+'</div><div class="mini-card" style="display:flex;flex-direction:column;justify-content:flex-end">'+plotDiv('learnIndex')+'</div></div><div id="learnCoverage" class="stats-compact-note"></div><details><summary>Methods</summary><p>'+'Accuracy = 100 × active pokes / total eligible left and right pokes in consecutive complete bins. Pokes with unknown or conflicting active-port labels are omitted. At least two complete bins are required.'+' The longest common window retains at least half of the recordings with two eligible bins in each eligible group. Groups without eligible recordings are omitted. Dashed lines connect observed means; thicker solid lines show mean individual linear fits. Index is the individual linear slope across that window. Positive values indicate increasing performance, which may also reflect motivation, satiety, or other changes rather than learning alone. Means ± 95% t confidence intervals.</p></details>';
 function draw(){
  const {records,cutoff,included,key,omittedGroups}=instrumentalLearningRecords(fs,mode,learningBinTrials),step=learningBinTrials;
  if(!cutoff){Plotly.purge('learnRolling');Plotly.purge('learnIndex');learningCoverageNote($('learnCoverage'),omittedGroups,'At least two complete bins per recording are needed. Reduce the bin size above to include shorter recordings.');return}
  const labels=Array.from({length:cutoff},(_,i)=>(i+1)*step);
  const fits=dynamicsGroups(included).map(g=>{const slope=mean(g.a.map(r=>r.v[key]))/100,center=(cutoff+1)*step/2,y=mean(g.a.map(r=>mean(r.progress.values.slice(0,cutoff))));return {type:'scatter',mode:'lines',x:[step,cutoff*step],y:[y+slope*(step-center),y+slope*(cutoff*step-center)],legendgroup:JSON.stringify([g.g,g.h]),showlegend:false,hoverinfo:'skip',line:{color:color(g.g),dash:'solid',width:3.5}}});
  dynamicsCurve('learnRolling',included,labels,(r,k,j)=>r.progress.values[j],'Eligible pokes',ylabel,{height:400,shadedCI:true,observedDash:'dash',xaxis:{title:'Eligible pokes',type:'linear',nticks:6},yaxis:{title:ylabel,range:[0,100]},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:50,y1:50,line:{color:'#999',dash:'dash'}}],fitTraces:fits});
  dynamicsScalar('learnIndex',included,key,'Learning Index<br><span style="font-size:10px">'+indexLabel+'</span>',{height:400,shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]});
  learningCoverageNote($('learnCoverage'),omittedGroups,'Common analysis window: '+cutoff*step+' '+unit+' · '+included.length+' of '+records.length+' recordings. '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>r.v.Learning_included).length+'/'+g.a.length).join(' · ')+' · '+records.reduce((n,r)=>n+r.v.Learning_omitted_pokes,0)+' pokes omitted (unknown/conflicting port or timestamp).');
 }
 const slider=$('learnBinTrials');bindPlotSliderRedraw(slider,()=>{learningBinTrials=+slider.value;$('learnBinTrialsValue').textContent=slider.value},draw);
}
function taskLearningRecords(fs){
 if(fs.some(isFR1)&&fs.every(isFR1))return instrumentalLearningRecords(fs,'FR1',learningBinTrials);
 if(fs.some(isPR1)&&fs.every(isPR1))return instrumentalLearningRecords(fs,'PR1',learningBinTrials);
 return learningCohortRecords(fs);
}

// Trial-aligned secondary learning curves; retain the original metric definitions.
const secondaryLearningSpecs=[
 {metric:'PeakAccuracy',id:'learnPre',key:'Learning_pre_reversal_pp_per_reversal',label:'Pre-reversal accuracy',units:'Percentage points / reversal',scale:100,chance:.5},
 {metric:'RetrievalTime',id:'learnRetrieval',key:'Learning_retrieval_s_per_100_trials',label:'Median retrieval time (s)',units:'Seconds / 100 trials',scale:1},
 {metric:'PokeTime',id:'learnPokeTime',key:'Learning_poke_time_s_per_100_trials',label:'Median poke time (s)',units:'Seconds / 100 trials',scale:1},
 {metric:'Win-stay',id:'learnStay',key:'Learning_win_stay_pp_per_100_trials',label:'Win-stay probability',units:'Percentage points / 100 trials',scale:100,chance:.5},
 {metric:'Lose-shift',id:'learnShift',key:'Learning_lose_shift_pp_per_100_trials',label:'Lose-shift probability',units:'Percentage points / 100 trials',scale:100,chance:.5},
 {metric:'Total_pellets',id:'learnPellets',key:'Learning_pellets_per_bin_change_per_100_trials',label:'Pellets per bin',units:'Pellets / 100 trials',scale:1},
 {metric:'PokesPerPellet',id:'learnEffort',key:'Learning_pokes_per_pellet_change_per_100_trials',label:'Pokes per pellet',units:'Pokes/pellet / 100 trials',scale:1},
 {metric:'Left_Poke',id:'learnLeft',key:'Learning_left_pp_per_100_trials',label:'Left choice proportion',units:'Percentage points / 100 trials',scale:100,chance:.5},
 {metric:'Right_Poke',id:'learnRight',key:'Learning_right_pp_per_100_trials',label:'Right choice proportion',units:'Percentage points / 100 trials',scale:100,chance:.5}
];
const learningAccuracySpec={metric:'Accuracy',id:'learnAccuracy',key:'Learning_index_pp_per_100_trials',label:'Accuracy',units:'Percentage points / 100 trials',scale:100,chance:.5};
const prBreakpointLearningSpec={metric:'MedianBreakPoint',id:'learnBreakpoint',key:'Learning_breakpoint_change_per_10_runs',label:'Median breakpoint',units:'Pellets / 10 completed runs',scale:1,run:true};
const prExpBreakpointLearningSpec={metric:'PRExp_median_breakpoint_FR',id:'learnBreakpoint',key:'Learning_PRExp_breakpoint_FR_change_per_10_runs',label:'Median breakpoint (pokes)',units:'Pokes / 10 eligible runs',scale:1,run:true,priced:true};
function learningMetricSpecs(mode){return [learningAccuracySpec,...secondaryLearningSpecs.filter(s=>mode==='Bandit'||!['PeakAccuracy','Win-stay','Lose-shift'].includes(s.metric)),...(mode==='PR1'?[selectedProtocol==='PRExp'?prExpBreakpointLearningSpec:prBreakpointLearningSpec]:[])]}
const breakpointLearningCache=new WeakMap();
function breakpointLearningBins(rows,priced,bin){
 const old=breakpointLearningCache.get(rows);if(old&&old.priced===priced&&old.bin===bin)return old.values;
 const runs=completedPRRuns(rows),values=priced?prExpRunObservations(runs).observations.map(o=>o.breakpoint):runs.map(o=>o.breakpoint);
 const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>median(values.slice(i*bin,(i+1)*bin)));
 breakpointLearningCache.set(rows,{priced,bin,values:bins});return bins;
}
function prRunAlignment(){return protocolMode()==='PR1'&&learningPRAlignment==='runs'}
function activeLearningSpecs(mode=protocolMode()){
 const specs=learningMetricSpecs(mode).filter(spec=>picked.includes(spec.metric));
 if(mode!=='PR1'||learningPRAlignment!=='runs')return specs;
 return specs.map(spec=>spec.run?spec:{...spec,run:true,priced:selectedProtocol==='PRExp',key:spec.key.replace(/_per_100_trials$/,'_per_10_runs'),units:spec.units.replace('100 trials','10 completed runs'),label:spec.metric==='Total_pellets'?'Pellets per run bin':spec.label});
}
function prAlignedRuns(rows,priced){
 const runs=completedPRRuns(rows);
 return priced?runs.flatMap(run=>{const observation=prExpRunObservations([run]).observations[0];return observation?[{...run,breakpoint:observation.breakpoint}]:[]}):runs;
}
function prRunBinValue(runs,metric){
 if(metric==='MedianBreakPoint'||metric==='PRExp_median_breakpoint_FR')return median(runs.map(r=>r.breakpoint));
 const rows=runs.flatMap(r=>r.rows.slice(0,-1));
 const pokes=rows.filter(r=>finite(r.t)&&['Left','Right'].includes(r.e)),pellets=rows.filter(r=>r.e==='Pellet').length;
 if(metric==='Total_pellets')return pellets;
 if(metric==='PokesPerPellet')return pellets?pokes.length/pellets:NaN;
 if(metric==='Accuracy'){const eligible=pokes.filter(probabilityChoiceEligible);return eligible.length?mean(eligible.map(r=>+(r.e===r.rich))):NaN}
 if(metric==='Left_Poke'||metric==='Right_Poke')return pokes.length?mean(pokes.map(r=>+(r.e===(metric==='Left_Poke'?'Left':'Right')))):NaN;
 if(metric==='RetrievalTime'||metric==='PokeTime'){const values=rows.map(r=>metric==='RetrievalTime'?r.rt:r.pt).filter(v=>finite(v)&&(metric==='RetrievalTime'?v>=0&&v<10:v>0&&v<1));return values.length?median(values):NaN}
 return NaN;
}
function prSharedLearning(fs,specs,bin=learningBinRuns){
 const byMetric=new Map(specs.map(spec=>[spec.metric,[]])),joint=[];
 if(!specs.length)return new Map();
 for(const f of fs){
  const runs=prAlignedRuns(f.rows,!!specs[0].priced),bins=Array.from({length:Math.floor(runs.length/bin)},(_,i)=>runs.slice(i*bin,(i+1)*bin));
  const values=specs.map(spec=>bins.map(b=>prRunBinValue(b,spec.metric)));
  specs.forEach((spec,i)=>byMetric.get(spec.metric).push({f,progress:{values:values[i]},v:{}}));
  joint.push({f,progress:{values:bins.map((_,j)=>values.every(a=>finite(a[j]))?1:NaN)}});
 }
 const {cutoff,omittedGroups,complete}=learningCommonWindow(joint),eligible=new Set(joint.filter(r=>complete(r,cutoff)).map(r=>r.f));
 const results=new Map();
 for(const spec of specs){
  const records=byMetric.get(spec.metric),mid=(cutoff-1)/2,den=cutoff*(cutoff*cutoff-1)/12;
  for(const r of records){
   const ok=eligible.has(r.f),a=r.progress.values;
   r.v[spec.key]=ok?secondaryLearningSlopeFactor(spec)/bin*a.slice(0,cutoff).reduce((sum,v,i)=>sum+(i-mid)*v,0)/den:NaN;
   r.v[spec.key+'_minimum_coverage_pct']=learningCoveragePct;r.v[spec.key+'_included']=ok;r.v[spec.key+'_common_runs']=ok?cutoff*bin:NaN;r.v[spec.key+'_bin_runs']=bin;
  }
  results.set(spec.metric,{records,cutoff,omittedGroups,included:records.filter(r=>eligible.has(r.f)),joint});
 }
 return results;
}
function secondaryLearningBin(spec){return spec.run?learningBinRuns:spec.metric==='PeakAccuracy'?learningBinReversals:learningBinTrials}
function secondaryLearningSlopeFactor(spec){return spec.scale*(spec.run?10:spec.metric==='PeakAccuracy'?1:100)}

// One bin size per metric and row array; group-dependent results remain uncached.
const secondaryLearningCache=new WeakMap();
function secondaryLearningBins(f,spec,bin){
 if(spec.run)return breakpointLearningBins(f.rows,!!spec.priced,bin);
 const pre=spec.metric==='PeakAccuracy';
 let byMetric=secondaryLearningCache.get(f.rows);if(!byMetric){byMetric=new Map();secondaryLearningCache.set(f.rows,byMetric)}
 const old=byMetric.get(spec.metric);if(old&&old.bin===bin)return old.values;
 const compute=()=>{
  const a=trials(f.rows),valid=r=>finite(r.t)&&['Left','Right'].includes(r.e),target=r=>valid(r)&&probabilityChoiceEligible(r);
  if(pre){
   const values=preReversalObservations(f.rows).map(o=>o.value);
   const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>mean(values.slice(i*bin,(i+1)*bin)));
   return bins;
  }
  let n=0;const indices=a.map(r=>(spec.metric==='Accuracy'?target(r):valid(r))?++n:null),buckets=Array.from({length:Math.floor(n/bin)},()=>[]),counts=Array(buckets.length).fill(0);
  const add=(index,value)=>{if(index!=null&&index>0&&finite(value)&&buckets[Math.floor((index-1)/bin)])buckets[Math.floor((index-1)/bin)].push(value)};
  if(['RetrievalTime','PokeTime'].includes(spec.metric)){
   let index=null,previous=null,k=0;
   for(const r of f.rows){
    if(previous&&(r.concat!==previous.concat||r.e==='Startup'||(finite(r.t)&&finite(previous.t)&&r.t<previous.t)))index=null;
    if(choice(r))index=indices[k++];
    const v=spec.metric==='RetrievalTime'?r.rt:r.pt;
    if(finite(v)&&(spec.metric==='RetrievalTime'?v>=0&&v<10:v>0&&v<1))add(index,v);
    previous=r;
   }
  }else if(['Total_pellets','PokesPerPellet'].includes(spec.metric)){
   let index=null,k=0,previous=null;
   for(const r of f.rows){
    if(previous&&(r.concat!==previous.concat||r.e==='Startup'||(finite(r.t)&&finite(previous.t)&&r.t<previous.t)))index=null;
    if(choice(r))index=indices[k++];
    if(r.e==='Pellet'&&index!=null&&Math.floor((index-1)/bin)<counts.length)counts[Math.floor((index-1)/bin)]++;
    previous=r;
   }
  }else for(let j=0;j<a.length;j++){
   const r=a[j],q=a[j+1],index=indices[j];
   if(spec.metric==='Accuracy'&&target(r))add(index,+(r.e===r.rich));
   if(spec.metric==='Left_Poke'||spec.metric==='Right_Poke')add(index,+(r.e===(spec.metric==='Left_Poke'?'Left':'Right')));
   if(q&&eligibleChoicePair(r,q)){
    if(spec.metric==='Win-stay'&&r.reward)add(index,+(r.e===q.e));
    if(spec.metric==='Lose-shift'&&!r.reward)add(index,+(r.e!==q.e));
   }
  }
  const values=buckets.map((b,i)=>spec.metric==='Total_pellets'?counts[i]:spec.metric==='PokesPerPellet'?(counts[i]?bin/counts[i]:NaN):b.length?(['RetrievalTime','PokeTime'].includes(spec.metric)?median(b):mean(b)):NaN);
  return values;
 };
 const values=compute();byMetric.set(spec.metric,{bin,values});return values;
}
function secondaryLearningRecords(fs,spec,bin=learningBinTrials){
 const pre=spec.metric==='PeakAccuracy';if(pre||spec.run)bin=secondaryLearningBin(spec);
 const records=fs.map(f=>({f,progress:{values:secondaryLearningBins(f,spec,bin).slice()},v:{}}));
 const {cutoff,omittedGroups,complete}=learningCommonWindow(records);
 for(const r of records){const n=cutoff,a=r.progress.values,ok=n>=2&&complete(r,n),mid=(n-1)/2,den=n*(n*n-1)/12;r.v[spec.key]=ok?secondaryLearningSlopeFactor(spec)/bin*a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN;r.v[spec.key+'_minimum_coverage_pct']=learningCoveragePct;r.v[spec.key+'_included']=ok;r.v[spec.key+(spec.run?'_common_runs':pre?'_common_reversals':'_common_trials')]=ok?n*bin:NaN;if(spec.run){r.v[spec.key+'_bin_runs']=bin;}}
 return {records,cutoff,omittedGroups,included:records.filter(r=>finite(r.v[spec.key]))};
}
function drawSecondaryLearning(fs,spec,shared=null){
 const {records,cutoff,included,omittedGroups,joint}=shared||secondaryLearningRecords(fs,spec),bin=secondaryLearningBin(spec),curve=spec.id+'Curve',index=spec.id+'Index';
 const note=$(spec.id+'Coverage'),pre=spec.metric==='PeakAccuracy',xTitle=spec.run?(spec.priced?'Eligible priced run number':'Completed PR run number'):pre?'Eligible reversal number':spec.metric==='Accuracy'?'Eligible accuracy trials':'Valid left/right trials';
 if(!cutoff){if(spec.run&&!shared){const longest=records.reduce((n,r)=>Math.max(n,r.progress.values.length),0);if(longest){const labels=Array.from({length:longest},(_,i)=>(i+1)*bin);dynamicsCurve(curve,records,labels,(r,k,j)=>r.progress.values[j],xTitle,spec.label,{height:400,shadedCI:true,xaxis:{title:xTitle,type:'linear',dtick:Math.max(bin,Math.ceil(longest/10)*bin)},yaxis:{title:spec.label,rangemode:'tozero'}});const el=$(index);if(el._fullLayout)Plotly.purge(el);el.textContent='At least two complete bins are required for a change index.';learningCoverageNote(note,omittedGroups,'Available runs shown (n varies by run); '+records.filter(r=>r.progress.values.some(finite)).length+' of '+records.length+' recordings have at least one complete bin. No common window for slope comparison.');return}}for(const id of [curve,index]){const el=$(id);if(el._fullLayout)Plotly.purge(el);el.textContent='Insufficient eligible observations.'}learningCoverageNote(note,omittedGroups,'0 of '+records.length+' recordings included in a slope comparison. '+(pre?'At least two complete reversal bins in a recording are needed; try smaller bins.':'No common window at this bin size; try a different bin size.'));return}
 const labels=Array.from({length:cutoff},(_,i)=>(i+1)*bin),bounds=spec.chance===undefined?[]:[spec.chance];
 for(const g of dynamicsGroups(included))for(let j=0;j<cutoff;j++){const a=g.a.map(r=>r.progress.values[j]),m=mean(a),ci=a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):0;bounds.push(m-ci,m+ci)}
 const fits=dynamicsGroups(included).map(g=>{const slope=mean(g.a.map(r=>r.v[spec.key]))/secondaryLearningSlopeFactor(spec),center=(cutoff+1)*bin/2,y=mean(g.a.map(r=>mean(r.progress.values.slice(0,cutoff)))),y0=y+slope*(bin-center),y1=y+slope*(cutoff*bin-center);bounds.push(y0,y1);return {type:'scatter',mode:'lines',x:[bin,cutoff*bin],y:[y0,y1],legendgroup:JSON.stringify([g.g,g.h]),showlegend:false,hoverinfo:'skip',line:{color:color(g.g),width:3.5},opacity:.8}});
 const zero={type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}},lo=Math.min(...bounds),hi=Math.max(...bounds),pad=Math.max(.005,(hi-lo)*.05);
 dynamicsCurve(curve,included,labels,(r,k,j)=>r.progress.values[j],xTitle,spec.label,{height:400,shadedCI:true,observedDash:'dash',xaxis:{title:xTitle,type:'linear',nticks:6,...((pre||spec.run)?{dtick:Math.max(bin,Math.ceil(cutoff/10)*bin)}:{})},yaxis:{title:spec.label,range:[Math.max(0,lo-pad),spec.scale===100?Math.min(1,hi+pad):hi+pad]},shapes:[...(spec.chance===undefined?[]:[{...zero,y0:spec.chance,y1:spec.chance}])],fitTraces:fits});
 dynamicsScalar(index,included,spec.key,'Change index<br><span style="font-size:10px">'+spec.units+'</span>',{height:400,shapes:[zero]});
 learningCoverageNote(note,omittedGroups,learningRecordingCoverage(joint||records,included)+'Common analysis window: '+cutoff*bin+(spec.run?' '+(spec.priced?'eligible priced runs':'completed PR runs')+' · ':pre?' eligible reversals · ':spec.metric==='Accuracy'?' eligible accuracy trials · ':' valid left/right trials · ')+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.v[spec.key])).length+'/'+g.a.length).join(' · '));
}

function learningToolbar(mode,aligned){
 const slider=(id,label,min,max,value,step,suffix='')=>'<label style="display:inline-flex;align-items:center;gap:7px;white-space:nowrap;flex:1 1 220px;min-width:0"><span>'+label+' <strong id="'+id+'Value">'+value+'</strong>'+suffix+'</span><input id="'+id+'" type="range" min="'+min+'" max="'+max+'" value="'+value+'" step="'+step+'" aria-label="'+label+'" style="flex:1;min-width:70px;width:100%;max-width:220px;margin:0"></label>';
 return '<div class="learning-toolbar" style="display:flex;align-items:center;flex-wrap:wrap;gap:10px 22px;margin:8px 0 16px">'+(mode==='PR1'?'<div style="display:flex;align-items:center;gap:6px;white-space:nowrap"><strong>Align by</strong><div class="group-display-switch"><button id="learnAlignTrials" aria-pressed="'+(!aligned)+'">Trials</button><button id="learnAlignRuns" aria-pressed="'+aligned+'">PR runs</button></div></div>':'')+(aligned?slider('learnBinRuns','Runs/bin',1,20,learningBinRuns,1):slider('learnBinTrials','Trials/bin',25,300,learningBinTrials,25))+'<div title="Higher coverage retains more eligible recordings but may shorten the common window. At least two complete bins are required." style="display:flex;align-items:center;flex:1 1 250px;min-width:0">'+slider('learnCoveragePct','Min. coverage',50,100,learningCoveragePct,5,'%')+'</div></div>';
}
function learningView(fs){
 const mode=protocolMode(),specs=activeLearningSpecs(mode),aligned=prRunAlignment();
 const drawAll=()=>{const shared=aligned?prSharedLearning(fs,specs):null;for(const spec of specs)drawSecondaryLearning(fs,spec,shared?.get(spec.metric))};
 $('summary').textContent='';
 $('body').innerHTML='<h2>Learning</h2><p class="pca-method">How does behavior change as the task progresses? Choose metrics in the sidebar and adjust the bin size to average over more or fewer choices. Dashed lines show observed averages, solid lines show fitted trends, and the shaded bands show uncertainty around the group averages. Changes may reflect learning, motivation or other factors.</p>'+learningToolbar(mode,aligned)++(specs.length?specs.map(spec=>'<h2>'+esc(spec.label)+'</h2>'+(spec.run&&!aligned?'<div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinRuns','Bin size (runs):',1,20,learningBinRuns,1)+'</div>':spec.metric==='PeakAccuracy'?'<div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinReversals','Bin size (reversals):',1,10,learningBinReversals,1)+'</div>':'')+'<div id="'+spec.id+'Coverage" class="stats-compact-note" style="font-weight:600;margin:4px 0 8px"></div><div class="dashboard-grid learning-overview"><div class="mini-card">'+plotDiv(spec.id+'Curve')+'</div><div class="mini-card">'+plotDiv(spec.id+'Index')+'</div></div>').join(''):'<p>Select metrics to plot in the sidebar.</p>')+'<details><summary>Methods</summary><p>Accuracy bins count only choices with known, nonconflicting active-port labels. Other trial bins count valid left/right choices, so their horizontal axes may cover different portions of the recording. Consecutive complete choice bins; pre-reversal accuracy averages consecutive complete bins of eligible reversals (ten choices before the final pre-switch choice for each observed reversal; no additional post-switch choices required). At least two complete populated bins per recording. In PR runs mode all selected metrics share the same completed runs, cohort and window; missing metric values shorten the shared finite prefix. Run-bin effort is total valid left/right pokes divided by total earned pellets; accuracy pools eligible pokes; timing uses medians; pellets are summed. In trial mode each metric has its own common window retaining at least the selected percentage of initially eligible recordings in each group. The default is 100%. Shorter recordings and those without two consecutive populated bins are reported above each plot. Relaxing coverage may preferentially omit animals with fewer observations. Dashed lines connect recording means, shaded bands are 95% t confidence intervals, solid lines average individual linear fits. Indices are slopes per 100 trials, per eligible reversal, or per 10 completed PR runs. Breakpoints are the median of consecutive complete run bins within each recording. PR1 uses the existing block pellet counter breakpoint; PRExp uses the highest completed logged FR price, omitting runs without valid prices. Incomplete runs and incomplete bins are omitted. Run number is not elapsed time. Retrieval and poke times are medians of valid logged values (0–&lt;10 s and &gt;0–&lt;1 s respectively). Win-stay and lose-shift use eligible successive choice pairs. Pellet counts are assigned to preceding choices; pokes per pellet is bin size divided by pellet count. Left/right choice metrics are proportions rather than counts. Changes may reflect motivation or satiety rather than learning alone.</p></details>';
 const slider=$('learnBinTrials');
 if(slider)bindPlotSliderRedraw(slider,()=>{learningBinTrials=+slider.value;$('learnBinTrialsValue').textContent=slider.value},()=>{for(const spec of specs)if(!spec.run&&spec.metric!=='PeakAccuracy')drawSecondaryLearning(fs,spec)});
 const coverageSlider=$('learnCoveragePct');
 bindPlotSliderRedraw(coverageSlider,()=>{learningCoveragePct=+coverageSlider.value;$('learnCoveragePctValue').textContent=coverageSlider.value},drawAll);
 for(const [id,value] of [['learnAlignTrials','trials'],['learnAlignRuns','runs']])if($(id))$(id).onclick=()=>{if(learningPRAlignment===value)return;learningPRAlignment=value;savePreferences();dashboard()};
 const runSlider=$('learnBinRuns');
 if(runSlider)bindPlotSliderRedraw(runSlider,()=>{learningBinRuns=+runSlider.value;$('learnBinRunsValue').textContent=runSlider.value;savePreferences()},()=>{if(aligned)drawAll();else drawSecondaryLearning(fs,specs.find(s=>s.run))});
 const reversalSlider=$('learnBinReversals');
 if(reversalSlider)bindPlotSliderRedraw(reversalSlider,()=>{learningBinReversals=+reversalSlider.value;$('learnBinReversalsValue').textContent=reversalSlider.value},()=>drawSecondaryLearning(fs,specs.find(s=>s.metric==='PeakAccuracy')));
}
function selectedLearningMetricRows(fs){const out=new Map(),specs=activeLearningSpecs(),shared=prRunAlignment()?prSharedLearning(fs,specs):null;for(const spec of specs)for(const r of (shared?.get(spec.metric)||secondaryLearningRecords(fs,spec)).records)out.set(r.f,{...out.get(r.f),...r.v});return out}
function saveLearningMetrics(fs){const extra=selectedLearningMetricRows(fs);save('FEDViz_learning',fs.map(f=>({...summary(f),...extra.get(f)})))}
