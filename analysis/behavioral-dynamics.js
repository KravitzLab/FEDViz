// FEDViz — learning dynamics and meal microstructure.
// All scalar summaries use one recording per point. Group traces average recordings.
const dynamicsGap=8*3600000;
function dynamicsSD(a){if(a.length<2)return NaN;const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1))}
function dynamicsCV(a){const m=mean(a);return a.length>=5&&m>0?dynamicsSD(a)/m:NaN}
function dynamicsBurst(a){const cv=dynamicsCV(a);return finite(cv)?(cv-1)/(cv+1):NaN}
function dynamicsSegments(rows){
 const out=[];let run=[],prev=null;
 for(const r of rows){
  if(!finite(r.t)){if(run.length)out.push(run);run=[];prev=null;continue}
  if(prev&&(r.concat!==prev.concat||r.e==='Startup'||r.t<prev.t||r.t-prev.t>dynamicsGap)){if(run.length)out.push(run);run=[]}
  run.push(r);prev=r;
 }if(run.length)out.push(run);return out;
}
function dynamicsPellets(rows){const taken=new Set(rows.filter(r=>r.e==='PelletTaken').map(r=>r.concat));return r=>r.e===(taken.has(r.concat)?'PelletTaken':'Pellet')}
function dynamicsPoke(r){return choice(r)||r.e==='Poke'}
function dynamicsIntervals(segments,predicate){
 const out=[];for(const rows of segments){let prev=null;for(const r of rows){if(!predicate(r))continue;if(prev!==null&&r.t>prev)out.push((r.t-prev)/1000);prev=r.t}}return out;
}
function dynamicsFano(segments,predicate,minutes){
 const w=minutes*60000,counts=[];
 for(const rows of segments){const start=rows[0].t,n=Math.floor((rows.at(-1).t-start)/w);if(n<=0)continue;
  // Avoid unbounded allocation for malformed dates; segments split at gaps.
  if(n>527040)return NaN;
  const bins=Array(n).fill(0);for(const r of rows){const i=Math.floor((r.t-start)/w);if(i<n&&predicate(r))bins[i]++}for(const b of bins)counts.push(b);
 }
 const m=mean(counts);return counts.length>=10&&m>0?dynamicsSD(counts)**2/m:NaN;
}
function dynamicsEntropy(a){const n=a.length;if(n<10)return NaN;const p=a.filter(r=>r.e==='Right').length/n;return p===0||p===1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p)}
function dynamicsGroups(records){
 const groups=[];for(const g of uniqueGroups(records.map(o=>o.f),gx))for(const h of uniqueGroups(records.filter(o=>group(o.f,gx)===g).map(o=>o.f),gh)){
  const a=records.filter(o=>group(o.f,gx)===g&&group(o.f,gh)===h);if(a.length)groups.push({name:gh?g+' | '+h:g,g,h,a});
 }return groups;
}
function dynamicsScalar(id,records,key,label,extra={}){
 $(id).dataset.helpMetric=key;
 const gs=dynamicsGroups(records),data=[],ticks=[],names=[];
 for(const [i,o] of gs.entries()){const a=o.a.filter(r=>finite(r.v[key]));if(!a.length)continue;ticks.push(i);names.push(esc(o.name)+'<br>n='+a.length);
  data.push({type:'bar',x:[i],y:[mean(a.map(r=>r.v[key]))],marker:{color:color(o.g)},opacity:.4,showlegend:false});
  data.push({type:'scatter',mode:'markers',x:a.map((_,j)=>i+((j*.61803399)%1-.5)*.25),y:a.map(r=>r.v[key]),text:a.map(r=>esc(r.f.name)),customdata:a.map(r=>({fedRecording:r.f.name})),marker:{color:color(o.g),size:8,opacity:.75},showlegend:false,hovertemplate:'%{text}<br>%{y:.3g}<extra></extra>'});
 }
 const test=recordingGroupTest(records.map(r=>({y:r.v[key],f:[group(r.f,gx),group(r.f,gh)]})));plot(id,data,'',label,{height:300,margin:{l:65,r:15,t:test?48:20,b:65},xaxis:{tickmode:'array',tickvals:ticks,ticktext:names,showgrid:false,automargin:true},...extra,annotations:barTestAnnotations(test,false)});
}
function dynamicsCurve(id,records,x,get,labelX,labelY,extra={}){
 const {shadedCI=false,observedDash,...layout}=extra,traces=[];
 for(const [i,o] of dynamicsGroups(records).entries()){
  const samples=x.map((v,j)=>o.a.map(r=>get(r,v,j)).filter(finite)),n=samples.map(a=>a.length);
  if(!n.some(Boolean))continue;
  if(shadedCI){const ci=samples.map(a=>a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):NaN),rgb=color(o.g).match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,.18)';for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:samples.map((a,i)=>finite(ci[i])?mean(a)+sign*ci[i]:null),line:{width:0},showlegend:false,hoverinfo:'skip',connectgaps:false,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})})}
  traces.push({type:'scatter',mode:'lines+markers',x,y:samples.map(a=>a.length?mean(a):null),customdata:n,name:o.name+' (n≤'+Math.max(...n)+')',line:{color:color(o.g),dash:observedDash||['solid','dash','dot','dashdot'][gh?uniqueGroups(records.map(r=>r.f),gh).indexOf(o.h)%4:0],...(observedDash?{width:2}: {})},marker:{size:4},connectgaps:false,error_y:{type:'data',array:samples.map(a=>a.length>1?dynamicsSD(a)/Math.sqrt(a.length):null),visible:!shadedCI},hovertemplate:'%{x}<br>%{y:.3g}<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot(id,traces,labelX,labelY,{height:330,margin:{l:65,r:20,t:40,b:65},legend:{orientation:'h',x:.5,xanchor:'center',y:1.04,yanchor:'bottom'},...layout});
}
const dynamicsGrid=(ids)=>'<div class="dashboard-grid">'+ids.map(id=>'<div class="mini-card">'+plotDiv(id)+'</div>').join('')+'</div>';
let dynamicsWindow=30,dynamicsCriterion=80,dynamicsPeakWindow=5;
// Same pre-reversal accuracy definition as PeakAccuracy: ten choices before the forced final choice.
function rollingPreReversalAccuracy(rows,window=dynamicsPeakWindow){
 const values=rev(rows,11).map(v=>mean(v.slice(0,10))),rolling=[];let sum=0;
 for(let i=0;i<values.length;i++){sum+=values[i];if(i>=window)sum-=values[i-window];rolling.push(i+1>=window?sum/window:null)}
 return {values,rolling};
}
let learningBinTrials=50,learningBinReversals=1;
function learningProgress(values,bin=learningBinTrials){
 const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>mean(values.slice(i*bin,(i+1)*bin)));
 const n=bins.length,mid=(n-1)/2,den=n*(n*n-1)/12;
 return {values:bins,index:n>=2?100*bins.reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN};
}
function learningRecord(f){
 const validChoices=trials(f.rows).filter(r=>finite(r.t)&&['Left','Right'].includes(r.rich)&&['Left','Right'].includes(r.e)&&!r.probConflict).map(r=>+(r.e===r.rich));
 const progress=learningProgress(validChoices);
 return {progress,v:{Learning_index_pp_per_100_trials:progress.index*100/learningBinTrials,Learning_bin_trials:learningBinTrials,Learning_progress_bins:progress.values.length,Learning_progress_early_accuracy:progress.values[0]??NaN,Learning_progress_late_accuracy:progress.values.at(-1)??NaN,Learning_valid_trials:validChoices.length}};
}
function learningCohort(records){
 const groups=dynamicsGroups(records),max=Math.max(0,...records.map(r=>r.progress.values.length));let cutoff=0;
 for(let n=2;n<=max;n++){if(!groups.some(g=>g.a.some(r=>r.progress.values.length>=2))||!groups.filter(g=>g.a.some(r=>r.progress.values.length>=2)).every(g=>g.a.filter(r=>r.progress.values.length>=n).length>=Math.max(1,Math.ceil(g.a.filter(r=>r.progress.values.length>=2).length*.5))))break;cutoff=n}
 for(const r of records){const a=r.progress.values,n=cutoff,eligible=n>=2&&a.length>=n,mid=(n-1)/2,den=n*(n*n-1)/12;r.v.Learning_index_pp_per_100_trials=eligible?10000/learningBinTrials*a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN;r.v.Learning_progress_bins=eligible?n:0;r.v.Learning_progress_early_accuracy=eligible?a[0]:NaN;r.v.Learning_progress_late_accuracy=eligible?a[n-1]:NaN;r.v.Learning_common_trials=n*learningBinTrials;r.v.Learning_included=eligible;}
 return {cutoff,included:records.filter(r=>finite(r.v.Learning_index_pp_per_100_trials))};
}
function learningCohortRecords(fs){const records=fs.filter(isBandit).map(f=>({f,...learningRecord(f)}));const cohort=learningCohort(records);return {...cohort,records}}
// Task-specific learning measures, separate from Bandit accuracy.
function instrumentalLearningRecords(fs,mode,bin){
 const pr=mode==='PR1',key='Learning_index_pp_per_100_pokes';
 const records=fs.filter(pr?isPR1:isFR1).map(f=>{
  const valid=f.rows.filter(r=>finite(r.t)&&['Left','Right'].includes(r.e)&&['Left','Right'].includes(r.rich)&&!r.probConflict).map(r=>+(r.e===r.rich)*100);
  const values=Array.from({length:Math.floor(valid.length/bin)},(_,i)=>mean(valid.slice(i*bin,(i+1)*bin)));
  return {f,progress:{values},v:{Learning_valid_pokes:valid.length,Learning_omitted_pokes:f.rows.filter(r=>['Left','Right','Poke'].includes(r.e)).length-valid.length}};
 });
 const groups=dynamicsGroups(records),max=Math.max(0,...records.map(r=>r.progress.values.length)),min=2;let cutoff=0;
 for(let n=min;n<=max;n++){if(!groups.some(g=>g.a.some(r=>r.progress.values.length>=2))||!groups.filter(g=>g.a.some(r=>r.progress.values.length>=2)).every(g=>g.a.filter(r=>r.progress.values.length>=n).length>=Math.max(1,Math.ceil(g.a.filter(r=>r.progress.values.length>=2).length*.5))))break;cutoff=n}
 for(const r of records){const n=cutoff,a=r.progress.values,ok=n>=min&&a.length>=n,mid=(n-1)/2,den=n*(n*n-1)/12;r.v[key]=ok?a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den*100/bin:NaN;r.v.Learning_included=ok;r.v.Learning_common_pokes=n*bin;r.v.Learning_progress_bins=ok?n:0;r.v.Learning_bin_pokes=bin;r.v.Learning_early_poke_accuracy_pct=ok?a[0]:NaN;r.v.Learning_late_poke_accuracy_pct=ok?a[n-1]:NaN}
 return {records,cutoff,included:records.filter(r=>r.v.Learning_included),key};
}
function instrumentalLearningView(fs,mode){
 const unit='pokes',ylabel='Poke accuracy (%)',indexLabel='Percentage points / 100 pokes';
 $('summary').textContent=fs.length+' '+mode+' recordings';
 $('body').innerHTML='<h2>Learning</h2><div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinTrials','Bin size (pokes):',25,300,learningBinTrials,25)+'</div><div class="dashboard-grid learning-overview"><div class="mini-card">'+plotDiv('learnRolling')+'</div><div class="mini-card" style="display:flex;flex-direction:column;justify-content:flex-end">'+plotDiv('learnIndex')+'</div></div><div id="learnCoverage" class="stats-compact-note"></div><details><summary>Methods</summary><p>'+'Accuracy = 100 × active pokes / total eligible left and right pokes in consecutive complete bins. Pokes with unknown or conflicting active-port labels are omitted. At least two complete bins are required.'+' The longest common window retains at least half of the recordings with two eligible bins in each eligible group. Groups without eligible recordings are omitted. Dashed lines connect observed means; thicker solid lines show mean individual linear fits. Index is the individual linear slope across that window. Positive values indicate increasing performance, which may also reflect motivation, satiety, or other changes rather than learning alone. Means ± 95% t confidence intervals.</p></details>';
 function draw(){
  const {records,cutoff,included,key}=instrumentalLearningRecords(fs,mode,learningBinTrials),step=learningBinTrials;
  if(!cutoff){Plotly.purge('learnRolling');Plotly.purge('learnIndex');$('learnCoverage').textContent='At least two complete bins per recording are needed. Reduce the bin size above to include shorter recordings.';return}
  const labels=Array.from({length:cutoff},(_,i)=>(i+1)*step);
  const fits=dynamicsGroups(included).map(g=>{const slope=mean(g.a.map(r=>r.v[key]))/100,center=(cutoff+1)*step/2,y=mean(g.a.map(r=>mean(r.progress.values.slice(0,cutoff))));return {type:'line',xref:'x',yref:'y',x0:step,x1:cutoff*step,y0:y+slope*(step-center),y1:y+slope*(cutoff*step-center),line:{color:color(g.g),dash:'solid',width:3.5}}});
  dynamicsCurve('learnRolling',included,labels,(r,k,j)=>r.progress.values[j],'Pokes',ylabel,{height:400,shadedCI:true,observedDash:'dash',xaxis:{title:'Pokes',type:'linear',nticks:6},yaxis:{title:ylabel,range:[0,100]},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:50,y1:50,line:{color:'#999',dash:'dash'}},...fits]});
  dynamicsScalar('learnIndex',included,key,'Learning Index<br><span style="font-size:10px">'+indexLabel+'</span>',{height:400,shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]});
  $('learnCoverage').textContent='Common window: '+cutoff*step+' '+unit+' · '+included.length+' of '+records.length+' recordings. '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>r.v.Learning_included).length+'/'+g.a.length).join(' · ')+' · '+records.reduce((n,r)=>n+r.v.Learning_omitted_pokes,0)+' pokes omitted (unknown/conflicting port or timestamp).';
 }
 {const slider=$('learnBinTrials');let pending=0;slider.oninput=()=>{learningBinTrials=+slider.value;$('learnBinTrialsValue').textContent=slider.value;if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(slider.isConnected)draw()})};slider.onchange=()=>{if(pending)cancelAnimationFrame(pending);pending=0;draw();savePreferences()}}
 draw();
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
function learningMetricSpecs(mode){return [learningAccuracySpec,...secondaryLearningSpecs.filter(s=>mode==='Bandit'||!['PeakAccuracy','Win-stay','Lose-shift'].includes(s.metric))]}
function secondaryLearningRecords(fs,spec,bin=learningBinTrials){
 const pre=spec.metric==='PeakAccuracy';
 if(pre)bin=learningBinReversals;
 const records=fs.map(f=>{
  const a=trials(f.rows),valid=r=>finite(r.t)&&['Left','Right'].includes(r.e),target=r=>valid(r)&&['Left','Right'].includes(r.rich)&&!r.probConflict;
  if(pre){
   const values=[],w=11;
   for(let j=w;j<a.length;j++){
    if(!target(a[j])||!target(a[j-1])||a[j].rich===a[j-1].rich)continue;
    const v=a.slice(j-w,j);
    if(a[j].concat===a[j-1].concat&&v.every(r=>target(r)&&r.concat===a[j].concat&&r.rich===a[j-1].rich))values.push(mean(v.slice(0,10).map(r=>+(r.e===r.rich))));
   }
   const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>mean(values.slice(i*bin,(i+1)*bin)));
   return {f,progress:{values:bins},v:{}};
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
  return {f,progress:{values},v:{}};
 });
 const groups=dynamicsGroups(records),max=Math.max(0,...records.map(r=>r.progress.values.length));let cutoff=0;
 const complete=(r,n)=>r.progress.values.length>=n&&r.progress.values.slice(0,n).every(finite);
 const eligibleGroups=groups.map(g=>({...g,a:g.a.filter(r=>complete(r,2))})).filter(g=>g.a.length);
 for(let n=2;n<=max;n++){if(!eligibleGroups.length||!eligibleGroups.every(g=>g.a.filter(r=>complete(r,n)).length>=Math.max(1,Math.ceil(g.a.length*.5))))break;cutoff=n}
 for(const r of records){const n=cutoff,a=r.progress.values,ok=n>=2&&complete(r,n),mid=(n-1)/2,den=n*(n*n-1)/12;r.v[spec.key]=ok?spec.scale*(pre?1:100)/bin*a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN;r.v[spec.key+(pre?'_common_reversals':'_common_trials')]=ok?n*bin:NaN;}
 return {records,cutoff,included:records.filter(r=>finite(r.v[spec.key]))};
}
function drawSecondaryLearning(fs,spec){
 const {records,cutoff,included}=secondaryLearningRecords(fs,spec),bin=spec.metric==='PeakAccuracy'?learningBinReversals:learningBinTrials,curve=spec.id+'Curve',index=spec.id+'Index';
 const note=$(spec.id+'Coverage'),pre=spec.metric==='PeakAccuracy',xTitle=pre?'Eligible reversal number':'Trials';
 if(!cutoff){for(const id of [curve,index]){const el=$(id);if(el._fullLayout)Plotly.purge(el);el.textContent='Insufficient eligible observations.'}note.textContent=pre?'At least two complete reversal bins in a recording are needed; try smaller bins.':'No common window at this bin size; try larger bins.';return}
 const labels=Array.from({length:cutoff},(_,i)=>(i+1)*bin),bounds=spec.chance===undefined?[]:[spec.chance];
 for(const g of dynamicsGroups(included))for(let j=0;j<cutoff;j++){const a=g.a.map(r=>r.progress.values[j]),m=mean(a),ci=a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):0;bounds.push(m-ci,m+ci)}
 const fits=dynamicsGroups(included).map(g=>{const slope=mean(g.a.map(r=>r.v[spec.key]))/(spec.scale*(pre?1:100)),center=(cutoff+1)*bin/2,y=mean(g.a.map(r=>mean(r.progress.values.slice(0,cutoff)))),y0=y+slope*(bin-center),y1=y+slope*(cutoff*bin-center);bounds.push(y0,y1);return {type:'line',xref:'x',yref:'y',x0:bin,x1:cutoff*bin,y0,y1,line:{color:color(g.g),width:3.5},opacity:.8}});
 const zero={type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}},lo=Math.min(...bounds),hi=Math.max(...bounds),pad=Math.max(.005,(hi-lo)*.05);
 dynamicsCurve(curve,included,labels,(r,k,j)=>r.progress.values[j],xTitle,spec.label,{height:400,shadedCI:true,observedDash:'dash',xaxis:{title:xTitle,type:'linear',nticks:6,...(pre?{dtick:Math.max(1,Math.ceil(cutoff/10))}:{})},yaxis:{title:spec.label,range:[Math.max(0,lo-pad),spec.scale===100?Math.min(1,hi+pad):hi+pad]},shapes:[...(spec.chance===undefined?[]:[{...zero,y0:spec.chance,y1:spec.chance}]),...fits]});
 dynamicsScalar(index,included,spec.key,'Change index<br><span style="font-size:10px">'+spec.units+'</span>',{height:400,shapes:[zero]});
 note.textContent='Common window: '+cutoff*bin+(pre?' eligible reversals · ':' trials · ')+included.length+' of '+records.length+' recordings. '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.v[spec.key])).length+'/'+g.a.length).join(' · ');
}

function learningView(fs){
 const mode=protocolMode(),specs=learningMetricSpecs(mode).filter(spec=>picked.includes(spec.metric));
 $('summary').textContent=fs.length+' recordings';
 $('body').innerHTML='<h2>Learning</h2><div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinTrials','Bin size (trials):',25,300,learningBinTrials,25)+'</div>'+(specs.length?specs.map(spec=>'<h2>'+esc(spec.label)+'</h2>'+(spec.metric==='PeakAccuracy'?'<div style="width:100%;max-width:480px;padding:0 12px 8px;box-sizing:border-box">'+rangeControl('learnBinReversals','Bin size (reversals):',1,10,learningBinReversals,1)+'</div>':'')+'<div class="dashboard-grid learning-overview"><div class="mini-card">'+plotDiv(spec.id+'Curve')+'</div><div class="mini-card">'+plotDiv(spec.id+'Index')+'</div></div><div id="'+spec.id+'Coverage" class="stats-compact-note"></div>').join(''):'<p>Select metrics to plot in the sidebar.</p>')+'<details><summary>Methods</summary><p>Consecutive complete choice bins; pre-reversal accuracy averages consecutive complete bins of eligible reversals (ten choices before the final pre-switch choice for each reversal). At least two complete populated bins per recording. Each metric has its own common window retaining at least half of initially eligible recordings per eligible group. Dashed lines connect recording means, shaded bands are 95% t confidence intervals, solid lines average individual linear fits. Indices are slopes per 100 trials or per eligible reversal. Retrieval and poke times are medians of valid logged values (0–&lt;10 s and &gt;0–&lt;1 s respectively). Win-stay and lose-shift use eligible successive choice pairs. Pellet counts are assigned to preceding choices; pokes per pellet is bin size divided by pellet count. Left/right choice metrics are proportions rather than counts. Changes may reflect motivation or satiety rather than learning alone.</p></details>';
 const slider=$('learnBinTrials');let pending=0;
 const draw=()=>{pending=0;if(slider.isConnected)for(const spec of specs)drawSecondaryLearning(fs,spec)};
 slider.oninput=()=>{learningBinTrials=+slider.value;$('learnBinTrialsValue').textContent=slider.value;if(!pending)pending=requestAnimationFrame(draw)};
 slider.onchange=()=>{learningBinTrials=+slider.value;$('learnBinTrialsValue').textContent=slider.value;if(pending)cancelAnimationFrame(pending);draw();savePreferences()};
 const reversalSlider=$('learnBinReversals');
 if(reversalSlider){let reversalPending=0;const redraw=()=>{reversalPending=0;if(reversalSlider.isConnected)drawSecondaryLearning(fs,specs.find(s=>s.metric==='PeakAccuracy'))};const change=()=>{learningBinReversals=+reversalSlider.value;$('learnBinReversalsValue').textContent=reversalSlider.value};reversalSlider.oninput=()=>{change();if(!reversalPending)reversalPending=requestAnimationFrame(redraw)};reversalSlider.onchange=()=>{change();if(reversalPending)cancelAnimationFrame(reversalPending);redraw();savePreferences()};}
 draw();
}
function selectedLearningMetricRows(fs){const out=new Map();for(const spec of learningMetricSpecs(protocolMode()).filter(s=>picked.includes(s.metric)))for(const r of secondaryLearningRecords(fs,spec).records)out.set(r.f,{...out.get(r.f),...r.v});return out}
function saveLearningMetrics(fs){const extra=selectedLearningMetricRows(fs);save('FEDViz_learning',fs.map(f=>({...summary(f),...extra.get(f)})))}
// Within-recording OLS: subsequent interval (min) versus meal size (pellets).
function mealSatietyFit(pairs){
 const m=Math.max(2,mealMinimum),valid=pairs.filter(p=>finite(p.gap)&&p.gap>0&&finite(p.size));
 const bins=Array.from({length:4},()=>[]);
 for(const p of valid)bins[Math.min(3,Math.max(0,p.size-m))].push(p.gap);
 const counts=bins.map(a=>a.length),values=bins.map(a=>a.length>=3?median(a):NaN);
 // OLS slope across equally spaced ordered categories; require every bin.
 const center=(values.length-1)/2;
 const index=values.every(finite)?values.reduce((s,v,i)=>s+(i-center)*v,0)/values.reduce((s,v,i)=>s+(i-center)**2,0):NaN;
 return {values,counts,index};
}
function microstructureRecord(f){
 const seg=dynamicsSegments(f.rows),meals=[],pairs=[],within=[],satiationMeals=[];if(secondsOK(f))for(const rows of seg){
  const data=mealData({...f,rows}),runs=data.meals||[];meals.push(...runs);
  // Require observation of both meal boundaries within the same valid segment.
  for(const a of runs)if(a[0]-rows[0].t>=mealGap*1000&&rows.at(-1).t-a.at(-1)>=mealGap*1000)satiationMeals.push(a.length);
  for(const a of runs)for(let j=1;j<a.length;j++){const dt=(a[j]-a[j-1])/1000;if(dt>0)within.push({position:j,dt})}
  // Interior meals are less vulnerable to observation-window censoring.
  for(let i=1;i<runs.length-1;i++){const a=runs[i],next=runs[i+1],gap=(next[0]-a.at(-1))/60000;if(gap>0)pairs.push({size:a.length,gap})}
 }
 const rates=meals.filter(a=>a.length>=2&&a.at(-1)>a[0]).map(a=>60*(a.length-1)/((a.at(-1)-a[0])/1000));
 const satiety=mealSatietyFit(pairs),absolute=satiety;
 return {f,meals,pairs,within,satiationMeals,satiety,v:{Meal_termination_at_minimum_pct:mealSatiationSummary({satiationMeals}),Meal_satiety_index_min_per_bin:absolute.index,Meal_satiety_small_interval_min:absolute.values[0],Meal_satiety_medium_interval_min:absolute.values[1],Meal_satiety_large_interval_min:absolute.values[2],Meal_satiety_extra_large_interval_min:absolute.values[3],Meal_satiety_small_n:absolute.counts[0],Meal_satiety_medium_n:absolute.counts[1],Meal_satiety_large_n:absolute.counts[2],Meal_satiety_extra_large_n:absolute.counts[3],Meal_mean_size_microstructure:mean(meals.map(a=>a.length)),Meal_size_CV:dynamicsCV(meals.map(a=>a.length)),Meal_within_rate_per_min:mean(rates),Meal_intermeal_interval_min:mean(pairs.map(p=>p.gap)),Meal_satiety_ratio_min_per_pellet:mean(pairs.map(p=>p.gap/p.size)),Meal_microstructure_meals:meals.length,Meal_intermeal_pairs:pairs.length}};
}
function mealSatiationSummary(r){const n=r.satiationMeals.length;return n>=5?100*r.satiationMeals.filter(k=>k===Math.max(2,mealMinimum)).length/n:NaN}
function mealMicrostructure(fs){
 const records=fs.filter(secondsOK).map(microstructureRecord),container=document.createElement('section');container.id='mealMicrostructure';
 container.innerHTML='<h2>Meal microstructure</h2>'+dynamicsGrid(['mealSizeDist','mealWithinCurve'])+'<h2>Satiety analysis</h2>'+dynamicsGrid(['mealSatietyScatter','mealSatietySlope'])+'<details><summary>Methods</summary><p>Uses the selected meal interval and minimum size. Microstructure excludes intervals across startup, concatenation, backward timestamps and gaps >8 h. Size distribution weights each recording equally and shows mean ± 95% t confidence intervals. Mean meal size is the average pellet count across qualifying meals within each recording. First and last meals in each segment are not index meals; the final meal may serve as the next onset. Meal-size categories: minimum-sized, minimum + 1, minimum + 2, and minimum + 3 or more pellets; index = slope of median subsequent intervals (min/bin). All bins require ≥3 eligible pairs; tied sizes remain together. Both plots use the same eligible recordings. Curves show group means ± 95% t confidence intervals. Medians reduce the influence of unusually long gaps; no recordings are excluded based on the index value. This exploratory association is not a direct measure of physiological satiety and may reflect time of day, activity or grazing. </p></details>';
 $('body').append(container);
 const maxSize=Math.max(0,...records.map(r=>r.meals.reduce((m,a)=>Math.max(m,a.length),0))),cap=Math.min(maxSize,50),minimum=Math.max(2,mealMinimum),x=Array.from({length:Math.max(0,cap-minimum+1)},(_,i)=>i+minimum);
 const meanMarkers=dynamicsGroups(records).map((g,i)=>{const values=g.a.map(r=>r.v.Meal_mean_size_microstructure).filter(finite);return {g,i,m:mean(values)}}).filter(o=>finite(o.m));
 const meanShapes=meanMarkers.map(({g,m})=>({type:'line',xref:'x',yref:'paper',x0:Math.min(50,m),x1:Math.min(50,m),y0:0,y1:.88,line:{color:color(g.g),width:1.2,dash:'dot'},opacity:.55}));
 const meanNotes=meanMarkers.map(({g,i,m})=>({xref:'paper',yref:'paper',x:.98,y:.93-i*.055,xanchor:'right',yanchor:'top',showarrow:false,text:esc(g.name)+': mean '+m.toFixed(2)+' pellets',font:{size:11,color:color(g.g)},opacity:.8}));
 dynamicsCurve('mealSizeDist',records,x,(r,k)=>r.meals.length?100*r.meals.filter(a=>k===50?a.length>=50:a.length===k).length/r.meals.length:NaN,cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)','Meals (%)',{shadedCI:true,xaxis:{title:cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)',type:'log',range:[Math.log10(minimum-.15),Math.log10(Math.max(minimum+.5,cap+.5))],tickmode:'array',tickvals:[...new Set([minimum,3,4,5,6,8,10,15,20,30,40,50])].filter(k=>k>=minimum&&k<=Math.max(minimum,cap)).sort((a,b)=>a-b),showgrid:false},yaxis:{title:'Meals (%)',rangemode:'tozero',showgrid:false},shapes:meanShapes,annotations:meanNotes});
 dynamicsScalar('mealWithinCurve',records,'Meal_mean_size_microstructure','Mean meal size (pellets)',{yaxis:{title:'Mean meal size (pellets)',rangemode:'tozero',showgrid:false}});
 const labels=['Small<br>('+minimum+' pellets)','Medium<br>('+(minimum+1)+' pellets)','Large<br>('+(minimum+2)+' pellets)','Extra large<br>(≥'+(minimum+3)+' pellets)'],satietyRecords=records.filter(r=>finite(r.satiety.index)),intervalLabel='Median subsequent interval (min)',indexLabel='Satiety Index';
 dynamicsCurve('mealSatietyScatter',satietyRecords,labels,(r,k,j)=>r.satiety.values[j],'Meal size (pellets)',intervalLabel,{shadedCI:true,xaxis:{title:'Meal size (pellets)',type:'category',categoryorder:'array',categoryarray:labels},yaxis:{title:intervalLabel,autorange:true,rangemode:'normal'}});
 dynamicsScalar('mealSatietySlope',satietyRecords,'Meal_satiety_index_min_per_bin',indexLabel,{shapes:[{type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0,y1:0,line:{color:'#999',dash:'dash',width:1}}]});
 const coverage=document.createElement('p');coverage.style.cssText='font-size:11px;color:var(--mute);margin:4px 0';coverage.textContent=satietyRecords.length+' of '+records.length+' recordings eligible (≥3 meals per bin). '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.satiety.index)).length+'/'+g.a.length).join(' · ');$('mealSatietySlope').after(coverage);

}
function mealAnalysisWithMicrostructure(fs){
 mealAnalysis(fs);mealMicrostructure(fs);let pending=0;const slider=$('mealGap');
 const redraw=()=>{pending=0;if(!slider.isConnected||view!=='Meal analysis')return;mealAnalysis(fs,true);const old=$('mealMicrostructure');if(old){old.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));old.remove()}mealMicrostructure(fs)};
 for(const id of ['mealGap','mealMinimum']){const el=$(id);const apply=()=>{const v=+el.value;if(!finite(v)||v<=0)return;if(id==='mealGap')mealGap=Math.round(v*60);else mealMinimum=Math.round(v);$(id+'Value').textContent=el.value};el.oninput=()=>{apply();if(!pending)pending=requestAnimationFrame(redraw)};el.onchange=()=>{apply();if(pending)cancelAnimationFrame(pending);redraw();savePreferences()}}
}



 // Beta: chosen-action Rescorla-Wagner, chronological validation.
 const rlBetaCache=new WeakMap(),rlBetaPredictions=new WeakMap();
 function rlBetaFit(rows){
  if(rlBetaCache.has(rows))return rlBetaCache.get(rows);
  const a=trials(rows).filter(r=>finite(r.t)&&['Left','Right'].includes(r.e)),data=a.map((r,i)=>({right:+(r.e==='Right'),reward:+r.reward,reset:!i||r.concat!==a[i-1].concat||r.t-a[i-1].t>dynamicsGap||r.t<a[i-1].t})),cut=Math.floor(data.length*.7);
  const balanced=d=>[0,1].every(k=>d.filter(r=>r.right===k).length>=10&&d.filter(r=>r.reward===k).length>=10);
  if(cut<140||data.length-cut<60||!balanced(data.slice(0,cut))||!balanced(data.slice(cut))){rlBetaCache.set(rows,null);return null}
  const lo=[.001,0,0,-6],hi=[.999,20,.3,6],clamp=(v,i)=>Math.max(lo[i],Math.min(hi[i],v));
  function evaluate(p,end,start=0,predictions=null){let l=.5,r=.5,loss=0;const [alpha,beta,lapse,bias]=p;
   for(let i=0;i<end;i++){const t=data[i];if(t.reset)l=r=.5;const q=Math.max(1e-12,Math.min(1-1e-12,lapse*.5+(1-lapse)/(1+Math.exp(-(beta*(r-l)+bias)))));if(i>=start){loss-=Math.log(t.right?q:1-q);if(predictions)predictions.push({trial:i+1,observed:t.right,predicted:q})}if(t.right)r+=alpha*(t.reward-r);else l+=alpha*(t.reward-l)}
   return loss/Math.max(1,end-start);
  }
  function optimize(end,seeds){let best=null;for(const seed of seeds){let p=seed.slice(),score=evaluate(p,end),step=[.2,3,.06,1];for(let it=0;it<70;it++){let improved=false;for(let j=0;j<4;j++){let next=p,ns=score;for(const sign of [-1,1]){const q=p.slice();q[j]=clamp(p[j]+sign*step[j],j);if(q[j]===p[j])continue;const s=evaluate(q,end);if(s<ns-1e-9){next=q;ns=s}}if(ns<score){p=next;score=ns;improved=true}}if(!improved)step=step.map(x=>x*.5);if(Math.max(...step)<.001)break}if(!best||score<best.score)best={p,score}}return best}
  const seeds=[[.1,2,.02,0],[.5,5,.1,0],[.9,10,.02,0],[.25,12,.2,0]],fit=optimize(cut,seeds),full=optimize(data.length,[fit.p,...seeds.slice(0,3)]),[alpha,beta,lapse,bias]=full.p;
  const base=Math.max(.001,Math.min(.999,mean(data.slice(0,cut).map(r=>r.right)))),test=data.slice(cut),baseline=-mean(test.map(r=>Math.log(r.right?base:1-base))),predictions=[],loss=evaluate(fit.p,data.length,cut,predictions);
  rlBetaPredictions.set(rows,predictions);
  const v={RL_alpha:alpha,RL_beta:beta,RL_lapse:lapse,RL_bias:bias,RL_test_logloss:loss,RL_test_gain:baseline-loss,RL_test_accuracy:mean(predictions.map(t=>t.predicted===.5?.5:+((t.predicted>.5)===Boolean(t.observed)))),RL_test_auc:historyAUC(predictions.map(t=>t.observed),predictions.map(t=>t.predicted)),RL_test_pseudo_R2:baseline>0?1-loss/baseline:NaN,RL_train_trials:cut,RL_test_trials:test.length,RL_boundary_fit:+full.p.some((q,i)=>Math.abs(q-lo[i])<.002*(hi[i]-lo[i])||Math.abs(q-hi[i])<.002*(hi[i]-lo[i]))};rlBetaCache.set(rows,v);return v;
 }
 function rlBetaView(fs,tryAnyway=false){
  fs=fs.filter(isBandit);
  if(!tryAnyway){
   const counts=fs.map(f=>({f,n:trials(f.rows).filter(r=>finite(r.t)&&['Left','Right'].includes(r.e)).length}));
   const short=counts.filter(o=>o.n<1000),eligible=counts.filter(o=>o.n>=200);
   if(!eligible.length||(short.length&&counts.some(o=>!rlBetaCache.has(o.f.rows)))){
    $('summary').textContent=fs.length+' bandit recordings';
    $('body').innerHTML='<h2>Reinforcement learning · Beta</h2><div class="rl-fit-review"><p class="circadian-duration-warning" role="alert"><strong>Warning:</strong> '+short.length+' of '+fs.length+' recordings have fewer than 1,000 trials. Model fitting is unlikely to be reliable with short recordings.</p><p>Recommended: at least 1,000 trials per recording. Minimum: 200 trials; '+eligible.length+' of '+fs.length+' recordings meet the minimum.</p>'+(eligible.length?'<button type="button" id="rlTryAnyway">Try anyway</button>':'<p>No recordings meet the minimum trial count.</p>')+'</div>';
    const button=$('rlTryAnyway');
    if(button)button.onclick=()=>{button.disabled=true;button.textContent='Fitting models…';setTimeout(()=>{if(button.isConnected&&view==='Reinforcement Learning')rlBetaView(fs,true)},50)};
    return;
   }
  }
  const records=fs.map(f=>({f,v:rlBetaFit(f.rows)})).filter(r=>r.v),quality=[['RL_test_pseudo_R2','Held-out pseudo-R²'],['RL_test_auc','Held-out ROC AUC'],['RL_test_logloss','Held-out log loss'],['RL_test_gain','Held-out gain vs side bias']],metrics=[['RL_alpha','Learning rate (α)'],['RL_beta','Inverse temperature (β)'],['RL_lapse','Lapse rate'],['RL_bias','Right-port bias (log odds)']];
  $('summary').textContent=records.length+' of '+fs.length+' recordings fitted';
  const beats=records.filter(r=>r.v.RL_test_gain>0),discriminates=records.filter(r=>r.v.RL_test_gain>0&&r.v.RL_test_auc>=.6),usable=discriminates.filter(r=>!r.v.RL_boundary_fit),boundary=records.filter(r=>r.v.RL_boundary_fit);
  const fitGroups=dynamicsGroups(fs.map(f=>({f,v:rlBetaFit(f.rows)}))),passes=r=>!!r.v&&r.v.RL_test_gain>0&&r.v.RL_test_auc>=.6&&!r.v.RL_boundary_fit;
  const showParameters=fitGroups.length>0&&fitGroups.every(g=>g.a.filter(passes).length/g.a.length>.8);
  const fitSummary='<div class="rl-fit-review"><p><strong>Model screening:</strong> '+usable.length+'/'+fs.length+' passed · '+fitGroups.map(g=>esc(g.name)+': '+g.a.filter(passes).length+'/'+g.a.length).join(' · ')+'. Requires >80% passing in every group.</p><p class="stats-compact-note">Recommended ≥1,000 trials; minimum 200. Pass: positive held-out gain, AUC ≥0.60, no boundary fit. Parameter recovery unvalidated.</p></div>';
  const gateNote=showParameters?'':'<p class="circadian-duration-warning" role="alert"><strong>Warning:</strong> Only '+fitGroups.map(g=>g.a.filter(passes).length+'/'+g.a.length+' '+esc(g.name)).join(' and ')+' files passed model fitting.<br>Reinforcement learning analyses will only be performed if &gt;80% of the files pass fitting.<br>Recommend at least 1000 trials for fitting.</p>';
  if(!showParameters){$('summary').textContent='';$('body').innerHTML='<h2>Reinforcement learning · Beta</h2>'+gateNote;return}
  $('body').innerHTML='<h2>Reinforcement learning · Beta</h2>'+fitSummary+gateNote+'<h2>Model performance</h2>'+dynamicsGrid(quality.map(([k])=>k))+'<h2>Observed vs predicted choices</h2><div class="actions"><label>Recording <select id="rlRecording"></select></label></div>'+dynamicsGrid(['rlPredictionCurve'])+'<p class="stats-compact-note">Held-out trials only · 25 trials per bin · predicted probability versus observed right-choice fraction.</p>'+(showParameters?'<h2>Model parameters</h2>'+dynamicsGrid(metrics.map(([k])=>k)):'')+'<p id="rlCoverage" class="stats-compact-note"></p><details><summary>Methods</summary><p>Chosen-action Rescorla–Wagner: Q ← Q + α(reward − Q); right-choice probability = lapse/2 + (1−lapse) × logistic(β(Qright−Qleft)+bias). Values start at 0.5 and reset at recording boundaries and gaps greater than 8 hours. Uses observed pellet delivery as reward, no reversal labels. Bounded multi-start coordinate search minimizes negative log likelihood. Parameters use all eligible choices; chronological 70% training / 30% testing fits separately and predicts each test choice using only preceding outcomes. Positive held-out gain indicates lower log loss than a constant right-choice probability estimated from training. Held-out pseudo-R² = 1 − model log loss / baseline log loss (negative means worse than baseline; not variance explained). ROC AUC measures discrimination (0.5 = chance). Observed versus predicted curves use complete 25-choice test bins from the training-only fit, with no future outcomes used. Requires 140 training and 60 test choices, with at least 10 of each side and outcome in both sets. Bounds: α 0.001–0.999, β 0–20, lapse 0–0.3, bias −6 to 6. Parameters can be confounded, particularly β and lapse. Fits at bounds are flagged; not evidence of a specific neural mechanism. Group tests assume independent recordings.</p></details>';
  for(const [k,label] of [...quality,...(showParameters?metrics:[])])if(records.length)dynamicsScalar(k,records,k,label,k==='RL_test_auc'?{yaxis:{range:[0,1],title:label},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:.5,y1:.5,line:{color:'#999',dash:'dash'}}]}:k==='RL_test_pseudo_R2'||k==='RL_test_gain'?{shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]}:{});else $(k).textContent='Insufficient eligible choices.';
  const select=$('rlRecording');records.forEach((r,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=r.f.name;select.append(option)});select.disabled=!records.length;
  function drawPrediction(){const rec=records[Number(select.value)];if(!rec){$('rlPredictionCurve').textContent='Insufficient eligible choices.';return}const p=rlBetaPredictions.get(rec.f.rows)||[],bins=[];for(let i=0;i+25<=p.length;i+=25){const b=p.slice(i,i+25);bins.push({x:b.at(-1).trial,observed:mean(b.map(t=>t.observed)),predicted:mean(b.map(t=>t.predicted))})}plot('rlPredictionCurve',[{type:'scatter',mode:'lines+markers',name:'Observed',x:bins.map(b=>b.x),y:bins.map(b=>b.observed),line:{color:color(group(rec.f,gx)),width:2},marker:{size:5}},{type:'scatter',mode:'lines+markers',name:'Predicted',x:bins.map(b=>b.x),y:bins.map(b=>b.predicted),line:{color:'#999',dash:'dash',width:2},marker:{size:4}}],'Trials','Right-choice probability',{height:330,yaxis:{title:'Right-choice probability',range:[0,1]},legend:{orientation:'h',x:.5,xanchor:'center',y:1.08}})}select.onchange=drawPrediction;drawPrediction();
  $('rlCoverage').textContent=(fs.length-records.length)+' omitted · '+records.filter(r=>r.v.RL_boundary_fit).length+' fits near parameter bounds · '+dynamicsGroups(records).map(g=>g.name+': '+g.a.length).join(' · ');
 }
 function saveRLBetaMetrics(fs){save('FEDViz_RL_beta',fs.filter(isBandit).map(f=>({...summary(f),...(rlBetaFit(f.rows)||{}),RL_eligible:+!!rlBetaFit(f.rows)})))}

 // BEAM circadian dashboard. Preserve native fractions internally; display percentages.
 function beamHourlyBins(rows,key,{origin=0,fold=h=>h,accept=h=>true}={}){
 const bins=new Map(),H=3600000,fraction=['activity','inactivity'].includes(key),scale=fraction?100:1;
 for(const {r,lo,hi} of beamSampleSupport(rows)){
  const v=r[key];if(!finite(v)||(fraction&&(v<0||v>1)))continue;
  for(let t=lo;t<hi;){const h=Math.floor((t-origin)/H),end=Math.min(hi,origin+(h+1)*H);if(end<=t)break;
   const k=fold(h),w=(end-t)/H;if(accept(k)){const bin=bins.get(k)||{sum:0,weight:0};bin.sum+=scale*v*w;bin.weight+=w;bins.set(k,bin)}t=end;
  }
 }
 return new Map([...bins].filter(([,a])=>a.weight>=.5).map(([h,a])=>[h,a.sum/a.weight]));
}
function beamHourly(f,key,rolled){
 return beamHourlyBins(f.rows,key,{origin:rolled?0:profile(f).first,fold:rolled?h=>((h-circLightsOff+12)%24+24)%24:h=>h,accept:h=>h>=0&&h<=100000});
}
 function beamPhaseMean(m,lo,hi){const a=[...m].filter(([h,v])=>h>=lo&&h<hi&&finite(v)).map(([,v])=>v);return a.length>=9?mean(a):NaN}
 function beamPhaseValues(key,hours){return {['BEAM_'+key+'_Light']:beamPhaseMean(hours,0,12),['BEAM_'+key+'_Dark']:beamPhaseMean(hours,12,24)}}
 function beamRhythmValues(fit){return {BEAM_cosinor_mesor:fit?.mesor??NaN,BEAM_cosinor_range:fit?.range??NaN,BEAM_cosinor_peak_ZT:fit?.peak??NaN,BEAM_cosinor_R2:fit?.r2??NaN}}
  function beamDashboard(fs){
  const environment=new Set(['BEAM_temperature_C','BEAM_humidity_pct','BEAM_pressure_hPa','BEAM_lux','BEAM_battery_V']);
  const timeMetrics=[['activity','Activity','%','BEAM_activity_mean'],['inactivity','Inactivity','%','BEAM_inactivity_mean'],['temperature','Temperature','°C','BEAM_temperature_C'],['humidity','Humidity','%','BEAM_humidity_pct'],['pressure','Pressure','hPa','BEAM_pressure_hPa'],['lux','Light','lux','BEAM_lux'],['battery','Battery','V','BEAM_battery_V']].filter(([key])=>fs.some(f=>f.rows.some(r=>finite(r[key]))));
  const prefixFor=key=>'beam'+key[0].toUpperCase()+key.slice(1);
  const visibleMetrics=timeMetrics.filter(([key,,,metric])=>picked.includes(metric));
  const computedMetrics=timeMetrics.filter(([key,,,metric])=>picked.includes(metric)||key==='activity'||key==='inactivity');

  const metricRow=(title,items)=>items.length?'<h2>'+title+'</h2><div class="dashboard-grid beam-metric-row">'+items.map(m=>'<div class="mini-card">'+plotDiv('beamMetric'+picked.indexOf(m))+'</div>').join('')+'</div>':'';
  const metricRows=metricRow('BEAM metrics',picked.filter(m=>!environment.has(m)&&!timeMetrics.some(t=>t[3]===m)))+metricRow('Environment',picked.filter(m=>environment.has(m)&&!timeMetrics.some(t=>t[3]===m)));
  $('body').innerHTML='<div class="circadian-row"><div class="circ-slider"><label for="beamLights">Lights off (ZT12): <output id="beamLightsValue">'+String(circLightsOff).padStart(2,'0')+':00</output></label><input id="beamLights" type="range" min="6" max="30" step="1" value="'+(circLightsOff<6?circLightsOff+24:circLightsOff)+'"><div class="circ-ticks"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span><span>02:00</span><span>06:00</span></div></div></div>'+visibleMetrics.map(([key])=>'<div class="circadian-row">'+plotDiv(prefixFor(key)+'ZT')+plotDiv(prefixFor(key)+'Phase')+'</div>').join('')+'<details><summary>Additional analyses</summary><h2>Multi-day activity</h2>'+dynamicsGrid(['beamActivityElapsed','beamInactivityElapsed'])+'<p id="beamNightNote" class="stats-compact-note"></p>'+'<h2>Actigram</h2><label>Recording <select id="beamActRecording"></select></label>'+plotDiv('beamActigram')+'<h2>24-hour cosinor rhythm</h2><div class="actions"><label><input type="checkbox" id="beamWT" '+(beamWTMode?'checked':'')+'> WT-referenced normalization</label><button id="beamRhythmCSV">Download rhythm metrics CSV</button></div><p id="beamWTNotice" class="stats-compact-note"></p>'+dynamicsGrid(['beamCosmesor','beamCosrange','beamCospeak_ZT','beamCosR2','beamRhythmlight','beamRhythmdark'])+'<label>Recording <select id="beamCosRecording"></select></label>'+plotDiv('beamCosFit')+'</details>'+metricRows+'<details><summary>Methods</summary><p>Native activity and inactivity fractions are multiplied by 100 for these time-series and phase plots. Environmental and battery measurements retain their native units. Each mouse contributes a time-weighted hourly mean (sample support capped at the nominal interval; at least 30 observed minutes per bin) after concatenation of eligible source files; group curves show means and 95% t confidence intervals across mice. Missing hours are not zeros. ZT0 is lights on and ZT12 is lights off. Elapsed time is relative to each retained recording start. Phase means require at least 9 of 12 eligible clock-hour bins and weight those bins equally. Summary metric bars retain source units. Cosinor fits a fixed 24-hour sinusoid to observed hourly means (at least 18 of 24 eligible hourly bins with nonconstant activity); peak-to-trough is twice the fitted amplitude. Optional WT normalization uses pooled valid WT samples within Gene, falling back to raw activity for all recordings if a reference is missing. Acrophase is circular and displayed descriptively without a linear group test.</p></details>';
  const slider=$('beamLights');let pending=0;
  slider.oninput=()=>{circLightsOff=+slider.value%24;$('beamLightsValue').textContent=String(circLightsOff).padStart(2,'0')+':00';if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(slider.isConnected)drawBeamCircadian()})};
  slider.onchange=()=>savePreferences();
  $('circCSV').style.display='';$('circCSV').disabled=false;
  function drawBeamCircadian(){
  const records=fs.map(f=>({f,v:{},hours:{}})),exportRows=[];
  const shade=[{type:'rect',xref:'x',yref:'paper',x0:12,x1:24,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'}];
  for(const [key,title,unit] of computedMetrics){
   for(const r of records){
    const z=beamHourly(r.f,key,true),elapsed=beamHourly(r.f,key,false);r.hours[key]={z,elapsed};
    for(const [h,v] of elapsed)exportRows.push({Filename:r.f.name,Group:group(r.f,gx),Hue:group(r.f,gh),Metric:key,Time_basis:'Elapsed hour',Hour:h,Value:v,Unit:unit});
    for(const [h,v] of z)exportRows.push({Filename:r.f.name,Group:group(r.f,gx),Hue:group(r.f,gh),Metric:key,Time_basis:'ZT hour',Hour:h,Value:v,Unit:unit});
    Object.assign(r.v,beamPhaseValues(key,z));
   }
   const prefix=prefixFor(key),label=title+' ('+unit+')',zt=Array.from({length:25},(_,i)=>i+6),max=Math.max(0,...records.flatMap(r=>[...r.hours[key].elapsed.keys()])),elapsed=Array.from({length:Math.min(max+1,10001)},(_,i)=>i);
   const clockProfiles=records.map(r=>({f:r.f,clock:Array.from({length:24},(_,h)=>{const value=r.hours[key].z.get((h-circLightsOff+36)%24);return {sums:{[key]:finite(value)?value:0},weights:{[key]:finite(value)?1:0}}})}));
   const nightShapes=[circLightsOff-24,circLightsOff,circLightsOff+24].map(h=>[Math.max(6,h),Math.min(30,h+12)]).filter(([a,b])=>b>a).map(([x0,x1])=>({...shade[0],x0,x1}));
   if($(prefix+'ZT'))dynamicsCurve(prefix+'ZT',records,zt,(r,h)=>r.hours[key].z.get((h-circLightsOff+36)%24),'Clock time (hours)',label,{shadedCI:true,height:370,shapes:nightShapes,xaxis:{title:'Clock time (hours)',range:[6,30],tickmode:'array',tickvals:[6,10,14,18,22,26,30],ticktext:['06:00','10:00','14:00','18:00','22:00','02:00','06:00'],showgrid:false,zeroline:false,showline:true},yaxis:{title:label,showgrid:false,zeroline:false,showline:true,...(['activity','inactivity','humidity','lux'].includes(key)?{rangemode:'tozero'}:{})}});
   if($(prefix+'Phase'))circPhasePlot(prefix+'Phase',clockProfiles,key,label);
   if($(prefix+'Elapsed'))dynamicsCurve(prefix+'Elapsed',records,elapsed,(r,h)=>r.hours[key].elapsed.get(h),'Elapsed hours',label,{shadedCI:true,shapes:beamSharedNightShapes(records,elapsed.length),xaxis:{title:'Elapsed hours',range:[0,Math.max(1,elapsed.length)],dtick:24,showgrid:false,zeroline:false},yaxis:{title:label,rangemode:'tozero',showgrid:false,zeroline:false}});

  }
  const starts=records.map(r=>profile(r.f).first).filter(finite);$('beamNightNote').textContent=starts.length&&starts.some(t=>Math.abs(((t-starts[0])%86400000+86400000)%86400000)>60000&&Math.abs(((t-starts[0])%86400000+86400000)%86400000-86400000)>60000)?'Multi-day shading marks hours when all recordings are in darkness.':'';
  if(computedMetrics.some(([key])=>key==='activity'))beamRhythm(records);
  $('circCSV').onclick=()=>save('FEDViz_BEAM_hourly',exportRows);
  }
  drawBeamCircadian();
  $('body').querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)requestAnimationFrame(()=>d.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.Plots.resize(p)))}));
  $('beamWT').onchange=e=>{beamWTMode=e.target.checked;drawBeamCircadian()};
  picked.forEach((m,i)=>{if($('beamMetric'+i))plotMetric('beamMetric'+i,m,fs)});
 }

let beamWTMode=false;
function beamCosFit(a){
 const dat=a.map((y,h)=>({h,y})).filter(d=>finite(d.y));if(dat.length<18||!(dynamicsSD(dat.map(d=>d.y))>1e-12))return null;
 const M=Array.from({length:3},()=>[0,0,0,0]);
 for(const {h,y} of dat){const v=[1,Math.cos(h*Math.PI/12),Math.sin(h*Math.PI/12)];for(let i=0;i<3;i++){for(let j=0;j<3;j++)M[i][j]+=v[i]*v[j];M[i][3]+=v[i]*y}}
 for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;[M[i],M[p]]=[M[p],M[i]];const d=M[i][i];if(Math.abs(d)<1e-12)return null;for(let j=i;j<4;j++)M[i][j]/=d;for(let j=0;j<3;j++)if(j!==i){const v=M[j][i];for(let k=i;k<4;k++)M[j][k]-=v*M[i][k]}}
 const [mesor,B,C]=M.map(r=>r[3]),amp=Math.hypot(B,C),peak=(Math.atan2(C,B)*12/Math.PI+24)%24,predict=h=>mesor+B*Math.cos(h*Math.PI/12)+C*Math.sin(h*Math.PI/12),m=mean(dat.map(d=>d.y)),ss=dat.reduce((s,d)=>s+(d.y-m)**2,0);
 return {mesor,range:2*amp,peak,r2:1-dat.reduce((s,d)=>s+(d.y-predict(d.h))**2,0)/ss,n:dat.length,predict};
}
function beamRhythm(records){
 const refs=new Map(),gene=f=>String(f.meta.Gene||'').trim(),wt=f=>/^(wt|wildtype|wild[ -]type|control|ctrl|con)$/i.test(String(f.meta.Genotype||'').trim());
 for(const {f} of records)if(wt(f)){const k=gene(f);if(!refs.has(k))refs.set(k,[]);for(const r of f.rows)if(finite(r.t)&&finite(r.activity)&&r.activity>=0&&r.activity<=1)refs.get(k).push(100*r.activity)}
 const stats=new Map([...refs].map(([k,a])=>[k,{m:mean(a),sd:dynamicsSD(a)}]));
 const useWT=beamWTMode&&records.length>0&&records.every(({f})=>stats.get(gene(f))?.sd>0),scale=useWT?'WT z-score':'%';
 $('beamWTNotice').textContent=beamWTMode&&!useWT?'WT reference unavailable for one or more genes; using raw activity for all recordings.':'Rhythm scale: '+scale; $('beamWTNotice').textContent+=' · '+records.filter(r=>r.hours.activity.z.size<18).length+' of '+records.length+' mice have fewer than 18 eligible clock-hour bins.';
 for(const r of records){const ref=stats.get(gene(r.f)),a=Array.from({length:24},(_,h)=>r.hours.activity.z.get(h)??NaN);r.rhythm=a.map(v=>useWT?(v-ref.m)/ref.sd:v);r.fit=beamCosFit(r.rhythm);const fit=r.fit;Object.assign(r.v,beamRhythmValues(fit));r.v.BEAM_cosinor_hours=fit?.n??a.filter(finite).length;r.v.BEAM_rhythm_light=beamPhaseMean(new Map(r.rhythm.map((v,h)=>[h,v])),0,12);r.v.BEAM_rhythm_dark=beamPhaseMean(new Map(r.rhythm.map((v,h)=>[h,v])),12,24)}
 for(const [k,label] of [['mesor','Cosinor MESOR ('+scale+')'],['range','Cosinor peak-to-trough ('+scale+')'],['peak_ZT','Acrophase (ZT hours)'],['R2','Cosinor R²']]){if(k==='peak_ZT'){plot('beamCos'+k,dynamicsGroups(records).map(g=>({x:g.a.filter(r=>r.fit).map(()=>g.name),y:g.a.filter(r=>r.fit).map(r=>r.fit.peak),mode:'markers',type:'scatter',name:g.name,marker:{color:color(g.g),size:8}})),'Group',label,{yaxis:{title:label,range:[0,24],dtick:6}})}else dynamicsScalar('beamCos'+k,records,'BEAM_cosinor_'+k,label)}
 for(const phase of ['light','dark'])dynamicsScalar('beamRhythm'+phase,records,'BEAM_rhythm_'+phase,'Rhythm '+phase+' ('+scale+')');
 const sel=$('beamCosRecording');sel.innerHTML=records.map((r,i)=>'<option value="'+i+'">'+esc(subject(r.f))+'</option>').join('');
 const draw=()=>{const r=records[+sel.value];if(!r)return;const x=Array.from({length:24},(_,i)=>i),t=[{x,y:r.rhythm,mode:'markers+lines',name:'Observed',connectgaps:false}];if(r.fit){const h=Array.from({length:241},(_,i)=>i/10);t.push({x:h,y:h.map(r.fit.predict),mode:'lines',name:'24 h fit'})}plot('beamCosFit',t,'ZT (h)','Activity ('+scale+')',{xaxis:{title:'ZT (h)',range:[0,24]},shapes:[{type:'rect',xref:'x',yref:'paper',x0:12,x1:24,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'}]})};sel.onchange=draw;draw();
 $('beamRhythmCSV').onclick=()=>save('FEDViz_BEAM_rhythm',records.map(r=>({filename:r.f.name,...r.f.meta,Analysis_scale:scale,Lights_off:circLightsOff,...r.v})));
 const act=$('beamActRecording');act.innerHTML=sel.innerHTML;const drawAct=()=>{const r=records[+act.value];if(!r)return;const bins=new Map(),origin=Math.floor((profile(r.f).first-(circLightsOff-12)*3600000)/86400000)*86400000+(circLightsOff-12)*3600000;
 for(const row of r.f.rows){if(!finite(row.t)||!finite(row.activity)||row.activity<0||row.activity>1)continue;const h=Math.floor((row.t-origin)/3600000);if(!bins.has(h))bins.set(h,[]);bins.get(h).push(100*row.activity)}
 const days=Math.min(366,Math.max(0,...[...bins.keys()].map(h=>Math.floor(h/24)))+1),x=Array.from({length:24},(_,i)=>i),y=Array.from({length:days},(_,i)=>i+1),z=y.map(d=>x.map(h=>bins.has((d-1)*24+h)?mean(bins.get((d-1)*24+h)):null));plot('beamActigram',[{type:'heatmap',x,y,z,colorscale:'Viridis',colorbar:{title:'Activity (%)'},hoverongaps:false}],'ZT (h)','Recording day',{height:Math.min(650,Math.max(260,days*20+100)),xaxis:{title:'ZT (h)',dtick:6},yaxis:{title:'Recording day',autorange:'reversed',dtick:1}})};act.onchange=drawAct;drawAct();
}

function beamSharedNightShapes(records,span){const H=3600000,starts=records.map(r=>profile(r.f).first).filter(finite);if(!starts.length)return [];const offsets=starts.map(t=>((t/H-circLightsOff)%24+24)%24),edges=[0,span];for(const o of new Set(offsets))for(let t=-o;t<span;t+=24){if(t>0)edges.push(t);if(t+12>0&&t+12<span)edges.push(t+12)}const sorted=[...new Set(edges)].sort((a,b)=>a-b),shapes=[];for(let i=1;i<sorted.length;i++){const a=sorted[i-1],b=sorted[i],mid=(a+b)/2;if(offsets.every(o=>(o+mid)%24<12)){const last=shapes.at(-1);if(last&&last.x1===a)last.x1=b;else shapes.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'})}}return shapes}
