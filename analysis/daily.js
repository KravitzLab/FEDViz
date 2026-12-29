// Daily analysis: 18:00–18:00 intervals, including partial edge days.
const DAILY_MS=86400000,DAILY_OFFSET=18*3600000,DAILY_MIN_RATE_HOURS=1,dailyCache=new WeakMap(),dailyGapCache=new WeakMap();
function dailyBounds(first,last){
 if(!finite(first)||!finite(last)||last<first)return [];
 const start=Math.floor((first-DAILY_OFFSET)/DAILY_MS)*DAILY_MS+DAILY_OFFSET,out=[];
 for(let t=start;t<last;t+=DAILY_MS){const lo=Math.max(t,first),hi=Math.min(t+DAILY_MS,last);if(hi>lo)out.push({start:lo,end:hi,day:out.length+1,clockStart:t,hours:(hi-lo)/3600000})}
 return out;
}
function dailyGaps(rows){
 const cached=dailyGapCache.get(rows);if(cached)return cached;
 const ranges=[];let prev=null;
 for(const r of rows){
  if(!finite(r.t))continue;
  if(prev&&r.t>prev.t&&(recordingSequenceBoundary(prev,r)||r.t-prev.t>dynamicsGap))ranges.push([prev.t,r.t]);
  prev=r;
 }
 const gaps=[];for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){const last=gaps.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else gaps.push([a,b])}
 dailyGapCache.set(rows,gaps);return gaps;
}
function dailyRecords(f){
 const p=profile(f);
 // Observation limits may fall between events; use the selection's limits, not its event span.
 const first=finite(f.observedStart)?f.observedStart:p.first,last=finite(f.alignedEnd)?f.alignedEnd:p.last;
 const source=sliceSourceRows.get(f)??f.rows;
 const signature=JSON.stringify([first,last,effectiveSession(f),f.secondsOK]),old=dailyCache.get(f.rows);
 if(old&&old.source===source&&old.signature===signature){for(const r of old.records)r.meta=f.meta;return old.records}
 const bounds=dailyBounds(first,last);
 // A timestamp exactly at 18:00 belongs to the new day, even if it is the
 // final observation. Keep measured events there, but not a status-only day.
 const boundaryOnly=finite(first)&&finite(last)&&last>=first&&(last-DAILY_OFFSET)%DAILY_MS===0&&f.rows.some(r=>r.t===last&&(choice(r)||/^(?:pellet|poke)|^(?:left|right)/i.test(r.e)));
 if(boundaryOnly)bounds.push({start:last,end:last,day:bounds.length+1,clockStart:last,hours:0});
 const bins=bounds.map(()=>[]);
 // Check original rows so clipping cannot hide a gap or restart crossing a day boundary.
 const gaps=bounds.length?dailyGaps(source):[];
 for(const r of bounds.length?f.rows:[]){
  if(!finite(r.t)||r.t<first||r.t>last)continue;
  const i=Math.floor((r.t-bounds[0].clockStart)/DAILY_MS);
  if(i>=0&&i<bins.length)bins[i].push(r);
 }
 const records=[];
 for(const [i,b] of bounds.entries()){
  // Retain observed events; subtract suspected missing time, not entire days.
  if(!bins[i].length)continue;
   const missing=gaps.reduce((s,[a,z])=>s+Math.max(0,Math.min(z,b.end)-Math.max(a,b.start)),0)/3600000,observed=Math.max(0,b.hours-missing);
  const r={...f,rows:bins[i],profile:null,observedStart:b.start,alignedStart:b.start,alignedEnd:b.end,dailyDay:b.day,dailyStart:b.start,dailyEnd:b.end};
  sliceSourceRows.set(r,source);registerTrialSource(r.rows,source);r.observedDurationHours=observed;r.dailyHours=observed;r.dailyMissingHours=missing;calc(r);records.push(r);
 }
 dailyCache.set(f.rows,{source,signature,records});return records;
}
function dailyDataset(fs){return fs.flatMap(dailyRecords)}
// Daily metrics come from the daily calculation, not recording-wide metadata.
const dailyPlotMetrics=['Pokes_per_hour','Pellets_per_hour','Meals_per_hour','PokesPerPellet','Accuracy','PeakAccuracy','Win-stay','Lose-shift','RetrievalTime','PokeTime','MedianBreakPoint','MaxBreakPoint','Demand_alpha_FR','Demand_beta_FR','PRExp_median_breakpoint_FR','PRExp_max_breakpoint_FR','PRExp_alpha_FR','PRExp_beta_FR','PRExp_median_run_pellets','PRExp_max_run_pellets','Meal_mean_size','Meal_mean_duration_s','Meal_pct_outside','Meal_median_IPI_s'];
function dailyRateAvailable(r){return r.dailyHours>=DAILY_MIN_RATE_HOURS}
function dailyValues(r){
 const m={...r.m,...mealMetrics(r)},h=r.dailyHours,ok=dailyRateAvailable(r);
 return {...m,...(!ok?{Daily_Pellets:NaN,Pokes_per_minute:NaN,All_pokes_per_minute:NaN,Pellets_per_minute:NaN}:{}),Pokes_per_hour:ok?m.Total_pokes/h:NaN,Pellets_per_hour:ok?m.Total_pellets/h:NaN,Meals_per_hour:ok?m.Meal_count/h:NaN};
}
function dailyMetricNames(records){const available=new Set();for(const r of records)for(const [m,v] of Object.entries(dailyValues(r)))if(finite(v))available.add(m);return dailyPlotMetrics.filter(m=>available.has(m)&&(!freeFeedOnly()||!/poke|accuracy|win.stay|lose.shift|breakpoint|demand/i.test(m)))}
function dailyBuckets(records,metrics,primary,secondary){
 const buckets=new Map(),wanted=new Set(metrics);
 for(const r of records){
  const g=group(r,primary),h=group(r,secondary,'secondary'),values=dailyValues(r);
  if(!buckets.has(g))buckets.set(g,new Map());
  const byDay=buckets.get(g);if(!byDay.has(r.dailyDay))byDay.set(r.dailyDay,[]);
  const v={};for(const m of wanted)if(finite(values[m]))v[m]=values[m];
  byDay.get(r.dailyDay).push({filename:r.name,g,h,v,hours:r.dailyHours});
 }
 return buckets;
}
let dailyRawOverride=null,dailyRawDayCount=null;
function dailySEM(values){if(values.length<2)return null;const m=mean(values);return Math.sqrt(values.reduce((s,v)=>s+(v-m)**2,0)/(values.length-1)/values.length)}
function dailyAnalysis(fs){
 const records=dailyDataset(fs),days=uniq(records.map(r=>r.dailyDay)).sort((a,b)=>a-b),short=records.filter(r=>!dailyRateAvailable(r)).length;
 const gapNotice=records.some(r=>r.dailyMissingHours>0)?'<p class="stats-compact-note">Days with recording interruptions retain observed events; suspected missing time is subtracted from duration. Rates require at least 1 observed hour.</p>':'';
  const shortNotice=short?'<p class="daily-insufficient" role="status">'+short+' partial recording-day'+(short===1?' has':'s have')+' less than 1 hour of coverage. Counts are kept in the CSV, but rates are not calculated.</p>':'';
 if(dailyRawDayCount!==days.length){dailyRawDayCount=days.length;dailyRawOverride=null}
 const dailyShowRaw=dailyRawOverride??(days.length<5);
 if(days.length<2){
  $('summary').textContent=records.length+' recording-days';
  $('metricsCSV').disabled=!records.length;
  $('pngZip').disabled=$('pdf').disabled=true;
  $('body').innerHTML='<p class="daily-insufficient" role="status">Daily Analysis requires at least 2 daily windows (6 pm–6 pm). Only '+days.length+' daily '+(days.length===1?'window is':'windows are')+' available in the current selection.</p>' +shortNotice+gapNotice;
  return;
 }
 const available=new Set(dailyMetricNames(records)),metrics=['Recording_hours',...picked.filter(m=>available.has(m))],groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh,'secondary'),buckets=dailyBuckets(records,metrics,gx,gh),cells=groupDisplayCells(records,r=>r);
 $('summary').textContent=records.length+' recording-days'+(new Set(records.map(r=>r.name)).size===fs.length?'':' · '+new Set(records.map(r=>r.name)).size+' of '+fs.length+' recordings');
 $('metricsCSV').disabled=!records.length;
 $('pngZip').disabled=$('pdf').disabled=!records.length||!metrics.length;
 $('body').innerHTML=shortNotice+gapNotice+'<div class="actions" style="margin-bottom:8px"><label><input type="checkbox" id="dailyShowRaw" '+(dailyShowRaw?'checked':'')+'> Show individual recordings</label></div>'+(!records.length?'<p>No eligible days in the current selection.</p>':!metrics.length?'<p>Select a daily metric to plot.</p>':'<div class="dashboard-grid daily-metrics">'+metrics.map((m,i)=>'<div class="mini-card">'+plotDiv('dailyMetric'+i)+'</div>').join('')+'</div>');
 $('dailyShowRaw').onchange=e=>{dailyRawOverride=e.target.checked;dashboard()};
 const tickStep=Math.max(1,Math.ceil(days.length/12)),ticks=days.filter((_,i)=>i%tickStep===0||i===days.length-1);
 for(const [i,m] of metrics.entries()){
  const data=[],rows=[],annotations=[];
  for(const [gi,cell] of cells.entries()){
   const g=cell.name,c=cell.c,byDay=days.map(d=>(cell.g===null?groups:[cell.g]).flatMap(key=>buckets.get(key)?.get(d)||[]).filter(r=>(cell.h===null||r.h===cell.h)&&finite(r.v[m])));
   const offset=(gi-(cells.length-1)/2)*.8/cells.length;
   byDay.forEach((a,di)=>{if(!a.length)return;annotations.push({xref:'x',yref:'paper',x:days[di]+offset,y:0,yshift:-5,yanchor:'top',showarrow:false,text:'n='+a.length,font:{size:10}})});
   const means=byDay.map(a=>a.length?mean(a.map(r=>r.v[m])):null);
   data.push({type:'bar',x:days.map(d=>d+offset),y:means,customdata:byDay.map(a=>[a.length,a.length?mean(a.map(r=>r.hours)):null,a.length?Math.min(...a.map(r=>r.hours)):null,a.length?Math.max(...a.map(r=>r.hours)):null]),width:.75/cells.length,name:g,marker:{color:m==='Recording_hours'?means.map(v=>finite(v)&&v<23.99?'#8a8f98':c):c},opacity:.75,error_y:{type:'data',array:byDay.map(a=>dailySEM(a.map(r=>r.v[m]))),visible:true,color:c,thickness:1.4,width:2},hovertemplate:'%{fullData.name}<br>Mean: %{y:.3g}<br>n=%{customdata[0]}<br>Mean observed hours: %{customdata[1]:.2f}<br>Range: %{customdata[2]:.2f}–%{customdata[3]:.2f} h<extra></extra>'});
   for(const [hi,h] of hues.entries()){
    const x=[],y=[],text=[],customdata=[],primaryColors=[];
    for(const [di,a] of byDay.entries())for(const [j,r] of a.entries())if(r.h===h){
     const v=r.v[m];if(dailyShowRaw){x.push(days[di]+offset+((j*.61803399)%1-.5)*.45/cells.length);y.push(v);primaryColors.push(color(r.g));customdata.push({fedRecording:r.filename});text.push(esc(r.filename)+' · Day '+days[di]+' · '+r.hours.toFixed(2)+' h')}
     rows.push({filename:r.filename,group:r.g,day:days[di],hours:r.hours,value:v,...(gh?{secondary_group:h}:{})});
    }
    if(dailyShowRaw&&x.length)data.push({type:'scatter',mode:'markers',x,y,text,customdata,showlegend:false,marker:groupMarker(primaryColors,h,hi,{size:6,opacity:.85}),hovertemplate:'%{text}<br>%{y:.3g}<extra></extra>'});
   }
  }
  $('dailyMetric'+i).dataset.metric=m;$('dailyMetric'+i).dataset.helpMetric=m;$('dailyMetric'+i).dataset.helpContext='daily';
  plot('dailyMetric'+i,data,'Day',axisLabel(m),{height:330,barmode:'overlay',margin:{l:60,r:12,t:45,b:70},annotations,legend:{orientation:'h',y:1.04,yanchor:'bottom'},xaxis:{title:'Day',tickmode:'array',tickvals:ticks,ticktext:ticks.map(d=>String(d)),tickangle:0,ticklabelposition:'outside',ticklen:20,tickcolor:'rgba(0,0,0,0)',ticks:'outside',showgrid:false},yaxis:{title:axisLabel(m),showgrid:false,rangemode:'tozero',...(m==='Recording_hours'?{range:[0,25],tickmode:'array',tickvals:[0,12,24]}:m.includes('Accuracy')?{range:[0,1]}:{})},shapes:m==='Recording_hours'?[{type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:24,y1:24,line:{color:'#4ea3ff',width:2,dash:'dash'}}]:m.includes('Accuracy')?[chanceLine]:[]},{traceFaithful:true,daily:true,showRaw:dailyShowRaw,groups,colors:groups.map(color),label:axisLabel(m),rows,secondary:gh?'secondary_group':null});
 }
}
function dailyExport(){const records=dailyDataset(analyzed());save('FEDViz_daily_metrics_'+plotDownloadStamp(),records.map(r=>({...summary(r),...dailyValues(r),...analysisGroupExportFields(r),filename:r.name,Day:r.dailyDay,Observed_hours:r.dailyHours,Suspected_missing_hours:r.dailyMissingHours,Rate_status:dailyRateAvailable(r)?'Available':'Not calculated: less than 1 hour of coverage',Day_start:new Date(r.dailyStart).toISOString().slice(0,19),Day_end:new Date(r.dailyEnd).toISOString().slice(0,19)})))}
