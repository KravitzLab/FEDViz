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
  if(prev&&(recordingSequenceBoundary(prev,r)||r.t-prev.t>dynamicsGap)){if(run.length)out.push(run);run=[]}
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
 const groups=[];for(const g of uniqueGroups(records.map(o=>o.f),gx))for(const h of uniqueGroups(records.filter(o=>group(o.f,gx)===g).map(o=>o.f),gh,'secondary')){
  const a=records.filter(o=>group(o.f,gx)===g&&group(o.f,gh,'secondary')===h);if(a.length)groups.push({name:gh?g+' | '+h:g,g,h,a});
 }return groups;
}
function dynamicsScalar(id,records,key,label,extra={}){
 $(id).dataset.helpMetric=key;
 const gs=groupDisplayCells(records),data=[],ticks=[],names=[],hues=uniqueGroups(records.map(r=>r.f),gh,'secondary');
 for(const [i,o] of gs.entries()){const a=o.a.filter(r=>finite(r.v[key]));if(!a.length)continue;ticks.push(i);names.push(esc(o.name)+'<br>n='+a.length);
  data.push({type:'bar',x:[i],y:[mean(a.map(r=>r.v[key]))],marker:{color:o.c},opacity:.4,showlegend:false});
  for(const [hi,h] of hues.entries()){const sub=a.filter(r=>group(r.f,gh,'secondary')===h);if(!sub.length)continue;data.push({type:'scatter',mode:'markers',x:sub.map((_,j)=>i+((j*.61803399)%1-.5)*.25),y:sub.map(r=>r.v[key]),text:sub.map(r=>esc(r.f.name)),customdata:sub.map(r=>({fedRecording:r.f.name})),marker:groupMarker(sub.map(r=>color(group(r.f,gx))),h,hi,{size:8,opacity:.75}),showlegend:false,hovertemplate:'%{text}<br>%{y:.3g}<extra></extra>'});}
 }
 const test=recordingGroupTest(records.map(r=>({y:r.v[key],f:[group(r.f,gx),group(r.f,gh,'secondary')]})));plot(id,data,'',label,{height:300,margin:{l:65,r:15,t:test?48:20,b:65},xaxis:{tickmode:'array',tickvals:ticks,ticktext:names,showgrid:false,automargin:true},...extra,annotations:barTestAnnotations(test,false)});
}
function dynamicsCurve(id,records,x,get,labelX,labelY,extra={}){
 const {shadedCI=false,observedDash,fitTraces=[],...layout}=extra,traces=[];
 for(const [i,o] of dynamicsGroups(records).entries()){
  const legendgroup=JSON.stringify([o.g,o.h]);
  const samples=x.map((v,j)=>o.a.map(r=>get(r,v,j)).filter(finite)),n=samples.map(a=>a.length);
  if(!n.some(Boolean))continue;
  if(shadedCI){const ci=samples.map(a=>a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):NaN),rgb=seriesGroupColor(o.g,o.h).match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,.18)';for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:samples.map((a,i)=>finite(ci[i])?mean(a)+sign*ci[i]:null),line:{width:0},legendgroup,showlegend:false,hoverinfo:'skip',connectgaps:false,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})})}
  traces.push({type:'scatter',mode:'lines+markers',x,y:samples.map(a=>a.length?mean(a):null),customdata:n,legendgroup,name:o.name+' (n='+sampleSizeLabel(n.filter(v=>v>0))+')',line:{color:seriesGroupColor(o.g,o.h),dash:observedDash||['solid','dash','dot','dashdot'][gh?uniqueGroups(records.map(r=>r.f),gh,'secondary').indexOf(o.h)%4:0],...(observedDash?{width:2}: {})},marker:gh?groupMarker(color(o.g),o.h,uniqueGroups(records.map(r=>r.f),gh,'secondary').indexOf(o.h),{size:5}):{size:4},connectgaps:false,error_y:{type:'data',array:samples.map(a=>a.length>1?dynamicsSD(a)/Math.sqrt(a.length):null),visible:!shadedCI},hovertemplate:'%{x}<br>%{y:.3g}<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 traces.push(...fitTraces);
 plot(id,traces,labelX,labelY,{height:330,margin:{l:65,r:20,t:40,b:65},legend:{orientation:'h',x:.5,xanchor:'center',y:1.04,yanchor:'bottom',groupclick:'togglegroup'},...layout});
}
const dynamicsGrid=(ids)=>'<div class="dashboard-grid">'+ids.map(id=>'<div class="mini-card">'+plotDiv(id)+'</div>').join('')+'</div>';
