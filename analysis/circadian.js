// FEDViz — analysis/circadian.js
let circLightsOff=18;

const circCountMetrics=new Set(['Total_pokes','Total_pellets','Active_Pokes','Inactive_Pokes','LeftinTimeOut','Left Poke with Pellet','Right_Poke','Left_Poke','Numberofblocks','Meal_count','Meal_pellets_within','Meal_pellets_outside']);
const circBehaviorMetrics=new Set(['Accuracy','PeakAccuracy','Win-stay','Lose-shift','PokesPerPellet','RetrievalTime','PokeTime']);
const circMedianMetrics=new Set(['RetrievalTime','PokeTime','Meal_median_IPI_s']);
const circPRMetrics=new Set(['MedianBreakPoint','MaxBreakPoint','Numberofblocks','Demand_Q0_raw','Demand_alpha_raw','Demand_beta_raw','Demand_alpha_FR','Demand_beta_FR','PRExp_median_breakpoint_FR','PRExp_max_breakpoint_FR','PRExp_alpha_FR','PRExp_beta_FR','PRExp_median_run_pellets','PRExp_max_run_pellets','PRExp_priced_runs','PRExp_fit_R2']);
function circMetricSupported(m){return circCountMetrics.has(m)||circBehaviorMetrics.has(m)||mealKeys.includes(m)}
function circMetricLabel(m,phase=false){return axisLabel(m)+(circCountMetrics.has(m)?phase?' / 12 h':' / hour':'')}
const circProfileCache=new WeakMap();
function circProfile(f,metrics){const source=sliceSourceRows.get(f)??f.rows,key=JSON.stringify([metrics,excludeCircadianGaps,mealGap,mealMinimum,f.observedStart,f.alignedEnd,f.secondsOK]);const old=circProfileCache.get(f.rows);if(old&&old.key===key&&old.source===source)return old.value;const value=computeCircProfile(f,metrics);circProfileCache.set(f.rows,{key,source,value});return value}
const circGapCache=new WeakMap();
function circRecordingGaps(rows){
 const cached=circGapCache.get(rows);if(cached)return cached;
 const ranges=[];let previous;
 for(const r of rows){if(!finite(r.t))continue;if(finite(previous)&&r.t-previous>8*3600000)ranges.push([previous,r.t]);previous=r.t}
 // A clock reset can make source gaps overlap. Subtract the union, not each copy.
 const gaps=[];for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
  const last=gaps.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else gaps.push([a,b]);
 }
 circGapCache.set(rows,gaps);return gaps;
}
function circBounds(f){
 let first=Infinity,last=-Infinity;
 for(const r of f.rows)if(finite(r.t)){first=Math.min(first,r.t);last=Math.max(last,r.t)}
 return [finite(f.observedStart)?f.observedStart:first,finite(f.alignedEnd)?f.alignedEnd:last];
}
function circSelectedGaps(f,first,last){
 return circRecordingGaps(sliceSourceRows.get(f)??f.rows).filter(([a,b])=>a<last&&b>first);
}
function computeCircProfile(f,metrics){
 const H=3600000,rows=f.rows.filter(r=>finite(r.t));
 if(!rows.length)return null;
 const [first,last]=circBounds(f);
 if(last<=first||last-first>366*24*H)return null;
 const gaps=excludeCircadianGaps?circSelectedGaps(f,first,last):[];
 const bins=new Map();
 for(let h=Math.floor(first/H);h<=Math.floor(last/H);h++){
  const lo=Math.max(first,h*H),hi=Math.min(last,(h+1)*H);let exposure=(hi-lo)/H;for(const [a,b] of gaps)exposure-=Math.max(0,Math.min(hi,b)-Math.max(lo,a))/H;
  if(exposure>0)bins.set(h,{rows:[],exposure});
 }
 for(const r of rows){const h=Math.floor(r.t/H),b=bins.get(h)||(r.t===last?bins.get(h-1):null);if(b)b.rows.push(r)}
 const canClassifyPokes=rows.some(probabilityChoiceEligible);
 const clock=Array.from({length:24},()=>({exposure:0,sums:{},weights:{},samples:{}}));
 const mealHours=new Map(),behaviorHours=new Map(),prRunHours=new Map();
 const needBehavior=metrics.some(m=>['PeakAccuracy','Win-stay','Lose-shift'].includes(m)),needPR=metrics.some(m=>m!=='Numberofblocks'&&circPRMetrics.has(m)),needMeal=metrics.some(m=>mealKeys.includes(m));
 const hour=t=>{const h=Math.floor(t/H);return bins.has(h)?h:t===last&&bins.has(h-1)?h-1:h};
 // A PR run can span hours. Count it once, when its reset marks completion.
 const needPRCount=metrics.includes('Numberofblocks')&&isPR1(f);
 if(needPRCount)for(const {rows:run} of completedPRRuns(f.rows)){
  const start=run[0].t,end=run.at(-1).t;
  if(!finite(end)||end<first||end>last||gaps.some(([a,b])=>a<end&&b>start))continue;
  const h=hour(end);prRunHours.set(h,(prRunHours.get(h)||0)+1);
 }
 if(needMeal&&secondsOK(f)){
  const d=mealData(f),get=t=>{const h=hour(t);if(!mealHours.has(h))mealHours.set(h,{inside:0,outside:0,sizes:[],durations:[],ipi:[]});return mealHours.get(h)};
  for(const run of d.runs){const inside=run.length>=mealMinimum;for(const t of run)get(t)[inside?'inside':'outside']++;if(inside){const b=get(run[0]);b.sizes.push(run.length);b.durations.push((run.at(-1)-run[0])/1000)}}
  for(const o of d.intervals)get(o.t).ipi.push(o.dt);
 }
 if(needBehavior){
  const get=t=>{const h=hour(t);if(!behaviorHours.has(h))behaviorHours.set(h,{wins:0,stays:0,loss:0,shifts:0,peak:[]});return behaviorHours.get(h)};
  const a=trials(f.rows);
  for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(!eligibleChoicePair(x,y))continue;const b=get(y.t);if(x.reward){b.wins++;b.stays+=x.e===y.e}else{b.loss++;b.shifts+=x.e!==y.e}}
  for(const o of preReversalObservations(f.rows))if(finite(o.t))get(o.t).peak.push(o.value);
 }
 for(const [h,b] of bins){
  const a=b.rows,p=a.filter(choice),target=p.filter(probabilityChoiceEligible),correct=target.filter(r=>r.e===r.rich).length;
  // An observed idle hour contributes zero counts, but is not evidence of
  // accuracy or of which port was active when all logged pokes lack a side.
  const count=e=>a.reduce((n,r)=>n+(r.e===e),0),pellets=count('Pellet'),pokes=p.length+count('Poke');
  const countSides=target.length>0||(canClassifyPokes&&pokes===0);
  const v={Total_pokes:pokes,Total_pellets:pellets,Active_Pokes:countSides?correct:NaN,Inactive_Pokes:countSides?target.length-correct:NaN,Accuracy:target.length?correct/target.length:NaN,PokesPerPellet:pellets?(p.length+count('Poke'))/pellets:NaN,LeftinTimeOut:count('LeftinTimeOut'),'Left Poke with Pellet':count('LeftWithPellet'),Right_Poke:count('Right'),Left_Poke:count('Left')};
  const z=behaviorHours.get(h);if(needBehavior&&z)Object.assign(v,{'Win-stay':z.wins?z.stays/z.wins:NaN,'Lose-shift':z.loss?z.shifts/z.loss:NaN,PeakAccuracy:mean(z.peak)});
  if(needPR&&isPR1(f))Object.assign(v,isPRExp(f)?prExpSummary(a).metrics:prMetrics(a));
  if(needPRCount)v.Numberofblocks=prRunHours.get(h)||0;
  const meal=needMeal&&secondsOK(f)?(mealHours.get(h)||{inside:0,outside:0,sizes:[],durations:[],ipi:[]}):null;
  if(meal){const z=meal,n=z.inside+z.outside;Object.assign(v,{Meal_count:z.sizes.length,Meal_mean_size:mean(z.sizes),Meal_mean_duration_s:mean(z.durations),Meal_pellets_within:z.inside,Meal_pellets_outside:z.outside,Meal_pct_within:n?100*z.inside/n:NaN,Meal_pct_outside:n?100*z.outside/n:NaN,Meal_mean_IPI_s:mean(z.ipi)})}
  const out=clock[((h%24)+24)%24];out.exposure+=b.exposure;
  for(const m of metrics){
   if(circMedianMetrics.has(m)){
    const samples=out.samples[m]??=[];
    if(m==='Meal_median_IPI_s')for(const dt of meal?.ipi||[])samples.push(dt);
    else for(const r of a){const value=m==='RetrievalTime'?r.rt:r.pt;if(finite(value)&&(m==='RetrievalTime'?value>=0&&value<10:value>0&&value<1))samples.push(value)}
    continue;
   }
   if(m==='PokesPerPellet'){out.sums[m]=(out.sums[m]||0)+p.length+count('Poke');out.weights[m]=(out.weights[m]||0)+pellets;continue}
   if(!finite(v[m]))continue;
   const countMetric=circCountMetrics.has(m),den={Accuracy:target.length,'Win-stay':z?.wins,'Lose-shift':z?.loss,PeakAccuracy:z?.peak.length,Meal_pct_within:meal?meal.inside+meal.outside:0,Meal_pct_outside:meal?meal.inside+meal.outside:0,Meal_mean_size:meal?.sizes.length,Meal_mean_duration_s:meal?.durations.length,Meal_mean_IPI_s:meal?.ipi.length};
   const weight=countMetric?b.exposure:(den[m]??1);if(!(weight>0))continue;
   out.sums[m]=(out.sums[m]||0)+v[m]*(countMetric?1:weight);out.weights[m]=(out.weights[m]||0)+weight;
  }
 }
 return clock;
}
function circValue(b,m){return b?.samples?.[m]?median(b.samples[m]):b&&b.weights[m]>0?b.sums[m]/b.weights[m]:NaN}
function circadian(fs,embedded=false){
 $('metricsCSV').style.display='none';
 const metrics=embedded?['Total_pellets']:picked.filter(circMetricSupported);
 const target=embedded?$('taskCircadian'):$('body');target.innerHTML='<div class="circadian-row"><div class="circ-slider"><label for="circOff">Lights off (ZT12): <output id="circOffValue">'+String(circLightsOff).padStart(2,'0')+':00</output></label><input id="circOff" type="range" min="6" max="30" step="1" value="'+(circLightsOff<6?circLightsOff+24:circLightsOff)+'"><div class="circ-ticks"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span><span>02:00</span><span>06:00</span></div></div></div>'+metrics.map((m,i)=>'<div class="circadian-row">'+plotDiv('circMetric'+i)+phasePlotDiv('circMetric'+i+'Phase')+'</div>').join('')+(metrics.length?'':'<p>Select time-resolved metrics in Metrics to plot.</p>');
 const hasGaps=fs.some(f=>circSelectedGaps(f,...circBounds(f)).length>0);
 const profiles=fs.map(f=>({f,clock:circProfile(f,metrics)})).filter(o=>o.clock),hours=Array.from({length:25},(_,i)=>i+6);
 const slider=$('circOff');
 function drawCircadian(){
  const full=profiles.filter(({clock})=>clock.reduce((sum,b)=>sum+b.exposure,0)>=24-1e-9).length,short=profiles.length-full,invalid=fs.length-profiles.length;
  $('summary').innerHTML=(short?'<span class="circadian-duration-warning">Warning: '+short+' of '+fs.length+' files contain less than 24 hours of data.</span>':full+' of '+fs.length+' files contain at least 24 hours of data.')+(invalid?' <span class="circadian-duration-warning">'+invalid+' files omitted from circadian analysis: unusable timestamps or span exceeds 366 days.</span>':'');
  if(hasGaps){const gapControl=document.createElement('label');gapControl.style.cssText='display:flex;align-items:center;gap:6px;margin-top:5px;font-size:12px;color:var(--ink)';gapControl.innerHTML='<input type="checkbox" id="excludeCircGaps" '+(excludeCircadianGaps?'checked':'')+'> Omit suspected recording gaps (>8 h) from exposure';$('summary').append(gapControl);$('excludeCircGaps').onchange=e=>{excludeCircadianGaps=e.target.checked;savePreferences();circadian(fs,embedded)}}
  $('summary').append(document.createTextNode(' Day/night estimates require at least 9 hours of coverage across distinct clock hours per phase.'));
  $('body').style.setProperty('--circ-gap-spacing',hasGaps?'12px':'0px');
  target.querySelector('.circadian-row').style.marginTop='var(--circ-gap-spacing)';
  $('circCSV').onclick=()=>save('FED3_Circadian_hourly',profiles.flatMap(({f,clock})=>Array.from({length:24},(_,zt)=>{const h=(zt+circLightsOff+12)%24,b=clock[h];return {filename:f.name,...f.meta,...analysisGroupExportFields(f),ZT:zt,Clock_hour:h,Observed_hours:b.exposure,...Object.fromEntries(metrics.map(m=>[m==='Total_pokes'?'Pokes_per_hour':m==='Total_pellets'?'Pellets_per_hour':m+(circCountMetrics.has(m)?'_per_hour':''),circValue(b,m)]))}})));
  $('circCSV').disabled=!profiles.length||!metrics.length;
  metrics.forEach((metric,i)=>{
   const id='circMetric'+i,label=circMetricLabel(metric),traces=[];
   for(const g of uniqueGroups(profiles.map(o=>o.f),gx))for(const hue of uniqueGroups(profiles.filter(o=>group(o.f,gx)===g).map(o=>o.f),gh,'secondary')){
    const ps=profiles.filter(o=>group(o.f,gx)===g&&group(o.f,gh,'secondary')===hue),c=seriesGroupColor(g,hue),name=gh?g+' | '+hue:g;
    const stats=hours.map(h=>{const v=ps.map(o=>circValue(o.clock[h%24],metric)).filter(finite),m=mean(v),n=v.length,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/(n-1)/n):NaN;return {m,n,ci}});
    const rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.15)',dash=gh?['solid','dash','dot','dashdot'][uniqueGroups(profiles.map(o=>o.f),gh,'secondary').indexOf(hue)%4]:'solid';
    traces.push({x:hours,y:stats.map(v=>finite(v.ci)?v.m-v.ci:null),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:name},{x:hours,y:stats.map(v=>finite(v.ci)?v.m+v.ci:null),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:name},{x:hours,y:stats.map(v=>finite(v.m)?v.m:null),customdata:stats.map(v=>v.n),mode:'lines',name:name+' (n='+sampleSizeLabel(stats.map(v=>v.n))+')',legendgroup:name,line:{color:c,width:2,dash},text:hours.map(h=>String(h%24).padStart(2,'0')+':00'),hovertemplate:'Clock hour %{text}: %{y:.2f}<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
   }
   $(id).dataset.helpMetric=metric;$(id).dataset.helpContext='circHour';
   circPhasePlot(id+'Phase',profiles,metric,circMetricLabel(metric,true));
   plot(id,traces,'Clock time (hours)',label,{...(embedded?{height:Math.min(650,370+Math.max(0,traces.length/3-3)*18)}:{}),legend:{orientation:'h',x:.5,xanchor:'center',y:1.04,yanchor:'bottom',font:{size:embedded?9:11}},margin:{l:75,r:30,t:embedded?Math.min(240,55+Math.max(0,traces.length/3-2)*16):65,b:60},xaxis:{title:'Clock time (hours)',range:[6,30],tickmode:'array',tickvals:[6,10,14,18,22,26,30],ticktext:['06:00','10:00','14:00','18:00','22:00','02:00','06:00'],showgrid:false,showline:true,zeroline:false},yaxis:{title:label,rangemode:'tozero',showgrid:false,showline:true,zeroline:false},shapes:[circLightsOff-24,circLightsOff,circLightsOff+24].map(h=>[Math.max(6,h),Math.min(30,h+12)]).filter(([a,b])=>b>a).map(([x0,x1])=>({type:'rect',xref:'x',yref:'paper',x0,x1,y0:0,y1:1,fillcolor:'#999999',opacity:.15,line:{width:0},layer:'below'}))});
  });
 }
 bindPlotSliderRedraw(slider,()=>{circLightsOff=+slider.value%24;$('circOffValue').textContent=String(circLightsOff).padStart(2,'0')+':00'},drawCircadian);
}
// FED requires nine hours of coverage capped at one per clock hour.
// BEAM retains its existing nine eligible hourly-bin rule.
const circPhaseMinimumHours=9;
function circPhaseValue(o,metric,p){
 let sum=0,weight=0,coverage=0;const samples=[];
 for(let i=0;i<12;i++){
  const b=o.clock[(circLightsOff+12+p*12+i)%24];
  sum+=b.sums[metric]||0;weight+=b.weights[metric]||0;
  coverage+=Math.min(1,Math.max(0,b.exposure||0));
  for(const v of b.samples?.[metric]||[])samples.push(v);
 }
 if(isBeam(o.f)?weight<circPhaseMinimumHours:coverage<circPhaseMinimumHours-1e-9)return NaN;
 return circMedianMetrics.has(metric)?median(samples):weight>0?sum/weight*(circCountMetrics.has(metric)?12:1):NaN;
}
function phasePlotDiv(id){return '<div class="circ-phase-fit">'+plotDiv(id)+'</div>'}
function circPhaseLabelLayout(cells,width){
 const common=cells.length>1&&cells[0].g!==null&&cells[0].h!==null&&cells.every(c=>c.g===cells[0].g&&c.h!==null)?cells[0].g:null;
 const short=s=>s.length>24?s.slice(0,23)+'…':s,names=cells.map(c=>short(common?c.h:c.g!==null&&c.g===c.h?c.g:c.name));
 const left=width<380?48:60,right=8,cellWidth=Math.max(1,(width-left-right)/Math.max(1,cells.length)),barWidth=cellWidth/3;
 const tickFont=barWidth<18?8:barWidth<26?9:11,tickAngle=barWidth<36?-90:barWidth<47?-60:0;
 const groupFont=cellWidth<32?8:cellWidth<60?9:11,longest=Math.max(0,...names.map(s=>s.length*groupFont*.6));
 const groupAngle=longest+8<=cellWidth?0:longest*.5+groupFont+4<=cellWidth?-60:-90;
 const titleHeight=groupAngle?Math.ceil(longest*Math.sin(Math.abs(groupAngle)*Math.PI/180))+8:groupFont+6;
 return {common:common===null?null:short(common),names,left,right,tickFont,tickAngle,groupFont,groupAngle,titleHeight};
}
function circPhaseDecorations(cells,width,counts){
 const l=circPhaseLabelLayout(cells,width),top=28+l.titleHeight+(l.common?20:0),bottom=l.tickAngle?77:60;
 return {height:Math.max(370,285+top+bottom),margin:{l:l.left,r:l.right,t:top,b:bottom},tickangle:l.tickAngle,tickfont:{size:l.tickFont},
 ticktext:counts.map((n,i)=>(i%2?'Night':'Day')+(l.tickAngle?' · n='+n:'<br><span style="font-size:10px">n='+n+'</span>')),
 annotations:[...(l.common?[{xref:'paper',yref:'paper',x:.5,y:1,yshift:l.titleHeight+10,yanchor:'bottom',text:esc(l.common),showarrow:false,font:{size:12}}]:[]),...cells.map((cell,i)=>({x:i*3+.5,y:1,yshift:4,xref:'x',yref:'paper',yanchor:'bottom',text:esc(l.names[i]),hovertext:esc(cell.name),showarrow:false,textangle:l.groupAngle,font:{size:l.groupFont}}))]};
}
// Plotly resizes its drawing area automatically; also recalculate label angles
// when the chart column changes width (including sidebar and viewport changes).
function watchCircPhaseWidth(gd,cells,counts,initialWidth){
 gd._circPhaseObserver?.disconnect();
 if(typeof ResizeObserver==='undefined')return;
 let lastWidth=initialWidth;
 const observer=new ResizeObserver(()=>{
  if(!gd.isConnected){observer.disconnect();return}
  const width=gd.parentElement.clientWidth;if(!width||width===lastWidth||!gd._fullLayout)return;
  lastWidth=width;const d=circPhaseDecorations(cells,width,counts);
  const extra=(gd.layout.annotations||[]).filter(a=>a.name==='fedviz-synthetic-label');
  Plotly.relayout(gd,{width,autosize:false,height:d.height,margin:d.margin,'xaxis.tickangle':d.tickangle,'xaxis.tickfont':d.tickfont,'xaxis.ticktext':d.ticktext,annotations:[...d.annotations,...extra]});
 });
 gd._circPhaseObserver=observer;observer.observe(gd.parentElement);
}
function circPhasePlot(id,profiles,metric,label){
 $(id).dataset.helpMetric=metric;$(id).dataset.helpContext='circPhase';
 const groups=uniqueGroups(profiles.map(o=>o.f),gx),hues=uniqueGroups(profiles.map(o=>o.f),gh,'secondary'),data=[],ticks=[],counts=[],cells=groupDisplayCells(profiles);
 const gd=$(id),width=gd.parentElement.clientWidth||gd.clientWidth||360;const phase=(o,p)=>circPhaseValue(o,metric,p),crowded=multiTask()&&cells.length*2>=8;
 for(const [i,cell] of cells.entries())for(let p=0;p<2;p++){const x=i*3+p,vals=cell.a.map(o=>phase(o,p)).filter(finite);ticks.push(x);counts.push(vals.length);data.push({type:'bar',x:[x],y:[mean(vals)],marker:{color:cell.c},opacity:.45,showlegend:false,...(crowded?{error_y:{type:'data',array:[taskComparisonCI(vals)],visible:vals.length>1,thickness:1,width:3}}:{}),hovertemplate:(p?'Night':'Day')+' '+esc(cell.name)+': %{y:.2f}<extra></extra>'});}
 if(!crowded)for(const [i,cell] of cells.entries())for(const [j,o] of cell.a.entries()){const a=phase(o,0),b=phase(o,1),dx=((j*.61803399)%1-.5)*.25;if(!finite(a)&&!finite(b))continue;const g=group(o.f,gx),h=group(o.f,gh,'secondary'),hi=Math.max(0,hues.indexOf(h));data.push({type:'scatter',mode:'lines+markers',x:[i*3+dx,i*3+1+dx],y:[finite(a)?a:null,finite(b)?b:null],name:esc(o.f.name)+(gh?' · '+esc(h):''),customdata:[{fedRecording:o.f.name},{fedRecording:o.f.name}],showlegend:false,line:{color:seriesGroupColor(g,h),width:0.5},marker:groupMarker(color(g),h,hi,{size:8,opacity:.85}),opacity:.65});}
 // For BEAM environmental measurements, zoom to the observed paired values.
 // Keep a zero baseline for activity, inactivity and all existing FED plots.
 const zoom=profiles.length>0&&profiles.every(o=>isBeam(o.f))&&['temperature','humidity','pressure','lux','battery'].includes(metric);
 const values=zoom?profiles.flatMap(o=>[phase(o,0),phase(o,1)]).filter(finite):[];
 const lo=values.length?Math.min(...values):0,hi=values.length?Math.max(...values):0,pad=hi>lo?(hi-lo)*.15:Math.max(Math.abs(lo)*.025,.01);
 const phaseRange=values.length?{range:[lo-pad,hi+pad],autorange:false}:{rangemode:'tozero'};
 const d=circPhaseDecorations(cells,width,counts);
 plot(id,data,'',label,{width,autosize:false,height:d.height,margin:d.margin,xaxis:{tickmode:'array',tickvals:ticks,ticktext:d.ticktext,tickangle:d.tickangle,tickfont:d.tickfont,automargin:false,showgrid:false,zeroline:false},yaxis:{title:label,...phaseRange,showgrid:false,showline:true,zeroline:false},annotations:d.annotations,bargap:.25},{traceFaithful:true,paired:true,groups,colors:groups.map(color),label,secondary:gh?'secondary_group':null,rows:profiles.flatMap(o=>[0,1].map(p=>({filename:o.f.name,group:group(o.f,gx),secondary_group:group(o.f,gh,'secondary'),phase:p?'Night':'Day',value:phase(o,p)}))).filter(r=>finite(r.value))});
 watchCircPhaseWidth(gd,cells,counts,width);
}

