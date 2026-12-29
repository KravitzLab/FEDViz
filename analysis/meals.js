// FEDViz — analysis/meals.js
let mealGap=60,mealMinimum=2,mealBin=10,mealMax=1000;
const mealKeys=['Meal_count','Meal_mean_size','Meal_mean_duration_s','Meal_pellets_within','Meal_pellets_outside','Meal_pct_within','Meal_pct_outside','Meal_mean_IPI_s','Meal_median_IPI_s'];
function secondsOK(f){return f.secondsOK===true}
// Resolve event semantics on original acquisition segments, not the filtered window.
const mealEventSourceCache=new WeakMap();
function mealEventSource(f){
 const source=sliceSourceRows.get(f)??f.rows;
 if(!mealEventSourceCache.has(source)){
  const byRow=new WeakMap();
  for(const segment of dynamicsSegments(source)){
   const event=segment.some(r=>r.e==='PelletTaken')?'PelletTaken':'Pellet';
   for(const r of segment)byRow.set(r,event);
  }
  mealEventSourceCache.set(source,byRow);
 }
 return mealEventSourceCache.get(source);
}
function mealData(f,gapSeconds=mealGap,minimumPellets=mealMinimum,eventSource=mealEventSource(f)){
 const metrics=Object.fromEntries(mealKeys.map(k=>[k,NaN]));
 if(!secondsOK(f))return {metrics,ipi:[],eligible:false};
 const rows=f.rows;
 let runs=[],run=[],ipi=[],intervals=[],prev=null,prevSegment=null,prevPelletCounter=NaN;
 const finish=()=>{if(run.length)runs.push(run);run=[]};
 for(const segment of dynamicsSegments(rows)){finish();prev=null;prevSegment=null;prevPelletCounter=NaN;for(const r of segment){if(r.e!==eventSource.get(r))continue;if(!finite(r.t)){finish();prev=null;continue}const dt=prev===null?NaN:(r.t-prev)/1000;const same=prevSegment===r.concat;
 if(!finite(dt)||dt<0||!same){finish()}else{if(dt===0&&!(finite(r.pc)&&finite(prevPelletCounter)&&r.pc>prevPelletCounter))continue;if(dt>0){ipi.push(dt);intervals.push({t:r.t,dt})}if(dt>=gapSeconds)finish()}
 run.push(r.t);prev=r.t;prevSegment=r.concat;prevPelletCounter=r.pc;}}
 finish();const meals=runs.filter(r=>r.length>=Math.max(2,minimumPellets)),n=runs.reduce((s,r)=>s+r.length,0),inside=meals.reduce((s,r)=>s+r.length,0);
 Object.assign(metrics,{Meal_count:meals.length,Meal_mean_size:mean(meals.map(r=>r.length)),Meal_mean_duration_s:mean(meals.map(r=>(r.at(-1)-r[0])/1000)),Meal_pellets_within:inside,Meal_pellets_outside:n-inside,Meal_pct_within:n?100*inside/n:NaN,Meal_pct_outside:n?100*(n-inside)/n:NaN,Meal_mean_IPI_s:mean(ipi),Meal_median_IPI_s:median(ipi)});
 return {metrics,ipi,eligible:true,runs,meals,intervals};
}
const mealCache=new WeakMap();
function cachedMealData(f){let c=mealCache.get(f.rows),key=mealGap+'|'+mealMinimum+'|'+secondsOK(f),source=sliceSourceRows.get(f)??f.rows;if(!c||c.key!==key||c.source!==source){c={key,source,data:mealData(f)};mealCache.set(f.rows,c)}return c.data}
function mealMetrics(f){return cachedMealData(f).metrics}
function mealAnalysis(fs,live=false,embedded=false){
 const good=fs.filter(secondsOK),bad=fs.filter(f=>!secondsOK(f)),metrics=embedded?['Meal_pct_outside']:picked.filter(m=>mealKeys.includes(m)),first=metrics[0];
 if(!live){const warning=bad.length?'<div class="meal-warning-block"><span class="meal-warning">Warning: '+bad.length+' of '+fs.length+' files lack seconds resolution<br>and cannot be used for meal analysis.</span><span class="meal-warning-help" role="button" aria-haspopup="dialog" tabindex="0" title="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue." aria-label="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue.">?</span>'+(bad.length?'<details><summary>Files excluded from meal analysis: '+bad.length+'</summary><p>'+bad.map(f=>esc(f.name)).join('<br>')+'</p></details>':'')+'</div>':'';
 if(!embedded)$('summary').innerHTML=warning;
 const target=embedded?$('taskMeals'):$('body');target.innerHTML=(embedded?warning:'')+'<div class="grid2 meal-controls">'+rangeControl('mealGap','Minutes between meals',0.5,10,mealGap/60,0.5)+rangeControl('mealMinimum','Minimum pellets per meal',2,10,Math.max(2,mealMinimum),1)+'</div><div class="circadian-row meal-plots">'+plotDiv('mealIPI')+(first?plotDiv('mealMetric0'):'')+'</div><div class="dashboard-grid">'+metrics.slice(1).map((m,i)=>'<div class="mini-card">'+plotDiv('mealMetric'+(i+1))+'</div>').join('')+'</div>';
 for(const [id,set] of [['mealGap',v=>mealGap=Math.round(v*60)],['mealMinimum',v=>mealMinimum=Math.round(v)]]){
  $(id).oninput=e=>{$(id+'Value').textContent=e.target.value};
  $(id).onchange=e=>{const v=Number(e.target.value);if(finite(v)&&v>0)set(v);if(embedded)dashboard();else mealAnalysis(fs)};
 }
 }
 if(!live){
 const perDecade=Math.min(50,Math.max(1,mealBin)),upper=Math.max(1/60+.000001,mealMax),low=0.1,logLow=Math.log10(low),logHigh=Math.log10(upper),n=Math.max(1,Math.ceil((logHigh-logLow)*perDecade)),edges=Array.from({length:n+1},(_,i)=>10**(logLow+(logHigh-logLow)*i/n)),x=edges.slice(0,-1).map((a,i)=>(a+edges[i+1])/2),width=edges.slice(0,-1).map((a,i)=>edges[i+1]-a);let traces=[];
 for(const g of uniqueGroups(good,gx))for(const h of uniqueGroups(good.filter(f=>group(f,gx)===g),gh,'secondary')){
 const vs=good.filter(f=>group(f,gx)===g&&group(f,gh,'secondary')===h).map(f=>cachedMealData(f).ipi.filter(dt=>dt>0)).filter(a=>a.length);if(!vs.length)continue;
 const hist=vs.map(a=>{let b=Array(n).fill(0);for(const dt of a){let m=dt/60;if(m<low||m>upper)continue;let i=Math.min(n-1,Math.max(0,Math.floor((Math.log10(m)-logLow)/(logHigh-logLow)*n)));b[i]++}return b.map(v=>100*v/a.length)});
 const name=(gh?g+' | '+h:g)+' (n='+vs.length+')',groupIndex=gh?uniqueGroups(good,gh,'secondary').indexOf(h)%4:0;
 traces.push({type:'bar',x,width,y:x.map((_,i)=>mean(hist.map(b=>b[i]))),name,legendgroup:name,marker:{color:seriesGroupColor(g,h),pattern:{shape:['','/','x','.'][groupIndex]}},opacity:.45});
 // Gaussian KDE in log10(minutes), equally weighted by recording, scaled to percent per histogram bin.
 const weights=new Map(),bw=.12,binWidth=(logHigh-logLow)/n;
 for(const a of vs){const w=1/(vs.length*a.length);for(const dt of a)weights.set(dt,(weights.get(dt)||0)+w);}
 const kdeLog=Array.from({length:241},(_,i)=>logLow+(logHigh-logLow)*i/240),kdeY=Array(kdeLog.length).fill(0),scale=100*binWidth/(bw*Math.sqrt(2*Math.PI));
 for(const [dt,w] of weights){const z=Math.log10(dt/60);for(let i=0;i<kdeLog.length;i++){const u=(kdeLog[i]-z)/bw;if(Math.abs(u)<=5)kdeY[i]+=w*Math.exp(-.5*u*u)*scale;}}
 traces.push({type:'scatter',mode:'lines',x:kdeLog.map(z=>10**z),y:kdeY,name:name+' KDE',legendgroup:name,showlegend:false,line:{color:seriesGroupColor(g,h),width:2.5,dash:['solid','dash','dot','dashdot'][groupIndex]},hovertemplate:'%{x:.3g} min<br>KDE: %{y:.2f}%<extra>'+esc(name)+'</extra>'});}
 $('mealIPI').dataset.helpMetric='Meal_IPI_distribution';$('mealIPI').dataset.helpXMetric='Meal_IPI_distribution';
 plot('mealIPI',traces,'Interpellet interval (minutes)','Intervals (%)',{height:embedded?Math.min(610,330+Math.max(0,traces.length/2-3)*18):250,margin:{l:55,r:18,t:embedded?Math.min(220,55+Math.max(0,traces.length/2-2)*16):52,b:48},legend:{orientation:'h',x:.5,xanchor:'center',y:1.05,yanchor:'bottom',font:{size:embedded?9:11}},barmode:'overlay',bargap:0,xaxis:{type:'log',range:[logLow,logHigh],title:'Interpellet interval (minutes)',showgrid:false,showline:true,dtick:1},yaxis:{title:'Intervals (%)',showgrid:false,showline:true,rangemode:'tozero'},annotations:[{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'right',yanchor:'top',xshift:-10,text:'Meals',showarrow:false,font:{size:12,color:'#233448'}},{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'left',yanchor:'top',xshift:10,text:'Grazing',showarrow:false,font:{size:12,color:'#233448'}}],shapes:[{type:'line',xref:'x',yref:'paper',x0:mealGap/60,x1:mealGap/60,y0:0,y1:1,line:{color:'#d62728',dash:'dash',width:2}}]});
 }else if($('mealIPI')?._fullLayout){Plotly.relayout($('mealIPI'),{'shapes[0].x0':mealGap/60,'shapes[0].x1':mealGap/60,'annotations[0].x':Math.log10(mealGap/60),'annotations[1].x':Math.log10(mealGap/60)})}
 metrics.forEach((m,i)=>{const id='mealMetric'+i;$(id).dataset.metric=m;plotMetric(id,m,good,{height:250,margin:{l:55,r:12,t:65,b:42}})});
}


// Experimental conditional meal-initiation probability, one curve per recording.
const mealInitiationBin=10,mealInitiationHorizon=90,mealInitiationGap=60,mealInitiationMinimum=2;
const mealInitiationOutcomeKeys=['Meal_init_early_pct','Meal_init_meal_free_60_pct','Meal_init_rmst_90_min','Meal_init_mean_size'];
const mealInitiationExportKeys=[...mealInitiationOutcomeKeys,'Meal_init_intervals','Meal_init_risk_80'];
function mealInitiationIntervals(f){
 if(!secondsOK(f))return [];
 const out=[],gap=mealInitiationGap*1000,eventSource=mealEventSource(f);
 for(const rows of dynamicsSegments(f.rows)){
  if(!rows.length)continue;
  const meals=mealData({...f,rows},mealInitiationGap,mealInitiationMinimum,eventSource).meals||[],start=rows[0].t,censor=rows.at(-1).t-gap;
  for(let i=0;i<meals.length;i++){
   const a=meals[i],last=a.at(-1),next=meals[i+1]?.[0],riskStart=last+gap;
   if(a[0]-start<gap)continue;
   // The terminal buffer applies only when no next meal was observed.
   const event=finite(next)&&next>=riskStart,stop=event?next:censor;
   if(stop<riskStart||(!event&&stop===riskStart))continue;
   const hour=new Date(last).getUTCHours(),dark=(hour-circLightsOff+24)%24<12;
   out.push({size:a.length,phase:dark?'Dark':'Light',duration:(stop-last)/60000,event});
  }
 }
 return out;
}
// Conditional Kaplan-Meier event probability in each interval; ties process events before censoring.
function mealInitiationHazard(intervals,edges,minRisk=5){
 return edges.slice(0,-1).map((lo,i)=>{
  const hi=edges[i+1],atRisk=intervals.filter(o=>o.duration>=lo);
  const endpoints=atRisk.filter(o=>o.duration<hi).sort((a,b)=>a.duration-b.duration);
  let risk=atRisk.length,survival=1,events=0,censored=0;
  for(let j=0;j<endpoints.length;){
   const time=endpoints[j].duration;let d=0,c=0;
   while(j<endpoints.length&&endpoints[j].duration===time){if(endpoints[j++].event)d++;else c++}
   if(risk>0)survival*=1-d/risk;
   risk-=d+c;events+=d;censored+=c;
  }
  // A bin with only early censoring and no observed event is not evidence of zero probability.
  const estimable=risk>0||events>0&&survival===0;
  return {lo,hi,risk:atRisk.length,events,censored,probability:atRisk.length>=minRisk&&estimable?100*(1-survival):NaN};
 });
}
// Fixed 10-minute bins make scalar comparisons independent of the displayed window size.
// Fixed 10-minute bins, with identical fitting windows across the entire cohort.
function mealInitiationMetricBins(intervals){
 return mealInitiationHazard(intervals,Array.from({length:9},(_,i)=>10*(i+1)));
}
function mealInitiationSlope(bins,lo,hi){
 const a=bins.filter(b=>b.lo>=lo&&b.hi<=hi);
 if(a.length<3||a.length!==(hi-lo)/10||!a.every(b=>finite(b.probability)))return NaN;
 const x=a.map(b=>(b.lo+b.hi)/20),y=a.map(b=>b.probability),mx=mean(x),my=mean(y);
 const den=x.reduce((s,v)=>s+(v-mx)**2,0);
 return den>0?x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/den:NaN;
}
// Fixed-horizon Kaplan–Meier survival and restricted mean, conditional on reaching 1 min.
function mealInitiationSurvival(intervals,tau,minRisk=5,start=mealInitiationGap/60){
 const a=intervals.filter(o=>finite(o.duration)&&o.duration>=start).sort((a,b)=>a.duration-b.duration);
 if(a.length<minRisk||tau<start)return {survival:NaN,rmst:NaN};
 let risk=a.length,s=1,area=0,last=start,j=0;
 while(j<a.length&&a[j].duration<tau){
  const time=a[j].duration;area+=s*(time-last);last=time;
  let d=0,c=0;while(j<a.length&&a[j].duration===time){if(a[j++].event)d++;else c++}
  s*=1-d/risk;risk-=d+c;
  if(!risk&&s>0)return {survival:NaN,rmst:NaN};
 }
 return {survival:s,rmst:area+s*(tau-last)};
}
function mealInitiationMetrics(intervals){
 const early=mealInitiationHazard(intervals,[10,20,30]),s60=mealInitiationSurvival(intervals,60),s90=mealInitiationSurvival(intervals,90);
 return {Meal_init_early_pct:early.every(b=>finite(b.probability))?mean(early.map(b=>b.probability)):NaN,Meal_init_meal_free_60_pct:100*s60.survival,Meal_init_rmst_90_min:s90.rmst,Meal_init_mean_size:intervals.length?mean(intervals.map(o=>o.size).filter(finite)):NaN,Meal_init_intervals:intervals.length,Meal_init_risk_80:intervals.filter(o=>o.duration>=80).length};
}
const mealInitiationIntervalCache=new WeakMap();
function mealInitiationCohort(fs){
 const edges=[mealInitiationGap/60,10,20,30,40,50,60,70,80,90];
 const records=fs.filter(f=>!isBeam(f)&&secondsOK(f)).map(f=>{
  let intervals=mealInitiationIntervalCache.get(f.rows);
  if(!intervals){intervals=mealInitiationIntervals(f);mealInitiationIntervalCache.set(f.rows,intervals)}
  return {f,intervals,bins:mealInitiationHazard(intervals,edges),v:mealInitiationMetrics(intervals)};
 });
 return {records,edges};
}
// Pooled conditional KM slope with delete-one-recording jackknife uncertainty.
// Estimates are interval-weighted; no per-recording slope is exported.
function mealInitiationGroupSlope(records,lo,hi){
 const a=records.filter(r=>r.intervals.length),n=a.length;
 const estimate=rs=>mealInitiationSlope(mealInitiationMetricBins(rs.flatMap(r=>r.intervals)),lo,hi);
 const value=estimate(a);
 if(n<3||!finite(value))return {value:NaN,se:NaN,n};
 const leave=a.map((_,i)=>estimate(a.filter((_,j)=>j!==i)));
 if(!leave.every(finite))return {value,se:NaN,n};
 const mu=mean(leave),se=Math.sqrt((n-1)/n*leave.reduce((s,v)=>s+(v-mu)**2,0));
 return {value,se,n};
}
function mealInitiationView(fs){
 const {records,edges}=mealInitiationCohort(fs),good=fs.filter(f=>!isBeam(f)&&secondsOK(f));
 $('summary').textContent=good.length===fs.length?'':good.length+' of '+fs.length+' recordings have seconds-resolution timestamps';
 $('body').innerHTML='<h2>Meal initiation probability · Beta</h2><p class="stats-compact-note"><strong>When does the next meal begin?</strong> This analysis looks at how likely a mouse is to start another meal as time passes after eating. A meal contains at least two pellets, with a gap of at least one minute separating meals. We examine 10-minute intervals (the first is 1–10 minutes), up to 90 minutes.</p><div id="initCoverage" class="stats-compact-note" role="status"></div><div class="actions"><button id="initCSV">Download curve CSV</button><button id="initMetricsCSV">Download summary metrics CSV</button></div><div class="bandit-overview">'+plotDiv('initOverall')+plotDiv('initRMST')+'</div><div class="dashboard-grid bandit-metrics">'+['initEarly','initMealFree','initSize'].map(id=>'<div class="mini-card">'+plotDiv(id)+'</div>').join('')+'</div><p class="stats-compact-note">Each point represents one recording. Fewer recordings may contribute at longer waiting times; hover over the curve to see how many. Group comparisons are exploratory, and p-values are not corrected for multiple comparisons.</p><details><summary>Exploratory group slopes</summary><p class="stats-compact-note">Fixed windows: 10–60 and 60–90 min. Pooled interval-weighted conditional Kaplan–Meier slopes; 95% delete-one-recording jackknife t intervals. Not individual metrics.</p><div class="grid2">'+plotDiv('initSuppression')+plotDiv('initRecovery')+'</div></details><details><summary>Methods and interpretation</summary><p>Uses PelletTaken where available. Only meals with observed starts are used; an observed next qualifying meal is counted even at the end of a segment. If no next meal was observed, follow-up ends one meal gap before the segment ends. Histories do not cross restarts, concatenation boundaries, backwards timestamps or gaps over eight hours. Isolated pellets are not meals.</p><p>Curve bins require five meals at risk and estimable follow-up per recording. Curves average contributing recordings equally; pointwise 95% t intervals are descriptive. Early initiation averages the two conditional bins from 10–30 min. Meal-free probability at 60 min is Kaplan–Meier survival immediately before 60 min conditional on reaching 1 min. Restricted mean time to next meal estimates the waiting time beyond the initial 1-minute gap, capped at 90 minutes after meal end (0–89 min); higher values mean longer pauses. It integrates survival from 1 to 90 min; both survival metrics require five initial intervals and observed support through the horizon or survival reaching zero. Mean meal size refers to meals contributing post-meal intervals. Unobserved downtime may bias estimates. These behavioral measures do not establish physiological satiety.</p></details>';
 const x=edges.slice(0,-1).map((lo,i)=>(lo+edges[i+1])/2),exported=[],traces=[];
 for(const o of records)for(const b of o.bins)exported.push({filename:o.f.name,...o.f.meta,Window_start_min:b.lo,Window_end_min:b.hi,Meals_at_risk:b.risk,Meal_initiations:b.events,Censored:b.censored,Initiation_probability_pct:b.probability,Meal_gap_min:1,Minimum_meal_pellets:2});
 for(const g of dynamicsGroups(records)){
  const supported=x.map((_,i)=>g.a.filter(o=>finite(o.bins[i].probability))),samples=supported.map((a,i)=>a.map(o=>o.bins[i].probability)),n=samples.map(a=>a.length);
  if(!n.some(Boolean))continue;
  const c=seriesGroupColor(g.g,g.h),dash=['solid','dash','dot','dashdot'][gh?uniqueGroups(records.map(o=>o.f),gh,'secondary').indexOf(g.h)%4:0],y=samples.map(a=>a.length?mean(a):null),ci=samples.map(a=>a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):null),rgb=c.match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,0.18)';
  for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:y.map((v,i)=>ci[i]===null?null:Math.max(0,Math.min(100,v+sign*ci[i]))),line:{width:0},showlegend:false,hoverinfo:'skip',connectgaps:false,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})});
  traces.push({type:'scatter',mode:'lines+markers',x,y,customdata:supported.map((a,i)=>[a.length,g.a.length,a.reduce((s,o)=>s+o.bins[i].risk,0),edges[i],edges[i+1]]),name:g.name,line:{color:c,dash},marker:{size:5},connectgaps:false,hovertemplate:'%{customdata[3]}–%{customdata[4]} min<br>%{y:.2f}%<br>Recordings: %{customdata[0]}/%{customdata[1]}<br>Meals at risk: %{customdata[2]}<extra>%{fullData.name}</extra>'});
 }
 if(traces.length)plot('initOverall',traces,'Minutes since meal ended','Initiation probability (%)',{height:360,margin:{l:65,r:15,t:40,b:55},legend:{orientation:'h',y:1.05},yaxis:{title:'Initiation probability (%)',autorange:true,rangemode:'normal'},xaxis:{title:'Minutes since meal ended',range:[0,90]}});
 else $('initOverall').textContent='Insufficient data: five meals at risk per recording and bin are required.';
 for(const [id,key,label] of [['initRMST','Meal_init_rmst_90_min','Restricted mean time to next meal (min)'],['initEarly','Meal_init_early_pct','Early initiation (10–30 min, %)'],['initMealFree','Meal_init_meal_free_60_pct','Meal-free at 60 min (%)'],['initSize','Meal_init_mean_size','Mean preceding meal size (pellets)']]){
  if(records.some(o=>finite(o.v[key])))dynamicsScalar(id,records,key,label,id==='initRMST'?{height:360}:{});else $(id).textContent=label+' — insufficient data';
 }
 for(const [id,lo,hi] of [['initSuppression',10,60],['initRecovery',60,90]]){
  const gs=dynamicsGroups(records),data=[];
  for(const [i,g] of gs.entries()){
   const r=mealInitiationGroupSlope(g.a,lo,hi);
   if(!finite(r.value))continue;
   const ci=finite(r.se)?jStat.studentt.inv(.975,r.n-1)*r.se:null;
   data.push({type:'scatter',mode:'markers',x:[i],y:[r.value],marker:{color:seriesGroupColor(g.g,g.h),size:10},error_y:{type:'data',array:[ci],visible:ci!==null},text:[g.name+' (n='+r.n+')'],hovertemplate:'%{text}<br>%{y:.3g}<extra></extra>',showlegend:false});
  }
  if(data.length)plot(id,data,'','Slope (pp / 10 min)',{height:280,xaxis:{tickmode:'array',tickvals:gs.map((_,i)=>i),ticktext:gs.map(g=>esc(g.name))},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]});
  else $(id).textContent='Insufficient pooled follow-up for '+lo+'–'+hi+' min slope';
 }
 $('initCoverage').textContent=records.filter(o=>o.bins.some(b=>finite(b.probability))).length+' of '+good.length+' recordings contribute to the curve · '+records.reduce((n,o)=>n+o.intervals.length,0)+' post-meal intervals · RMST: '+records.filter(o=>finite(o.v.Meal_init_rmst_90_min)).length+'/'+good.length+' recordings';
 $('initCSV').disabled=!records.length;$('initCSV').onclick=()=>save('FEDViz_meal_initiation',exported);
 $('initMetricsCSV').disabled=!records.length;$('initMetricsCSV').onclick=()=>save('FEDViz_meal_initiation_metrics',records.map(o=>({filename:o.f.name,...o.f.meta,...analysisGroupExportFields(o.f),...o.v,Meal_gap_min:1,Minimum_meal_pellets:2})));
}
