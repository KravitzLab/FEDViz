// FEDViz — analysis/reversals.js
function extendedReversals(rows){
 const a=trials(rows),out=[];
 for(let j=11;j<=a.length-11;j++){
  const before=a[j-1],after=a[j];
  if(!probabilityChoiceEligible(before)||!probabilityChoiceEligible(after)||before.rich===after.rich)continue;
  const core=a.slice(j-11,j+11);
  if(!core.every((r,i)=>probabilityChoiceEligible(r)&&r.concat===after.concat&&r.rich===(i<11?before.rich:after.rich)))continue;
  const v=Array(60).fill(null);
  for(let k=1;k<=30;k++){const r=a[j-k];if(!probabilityChoiceEligible(r)||r.concat!==after.concat||r.rich!==before.rich)break;v[30-k]=+(r.e===r.rich)}
  for(let k=0;k<30;k++){const r=a[j+k];if(!probabilityChoiceEligible(r)||r.concat!==after.concat||r.rich!==after.rich)break;v[30+k]=+(r.e===r.rich)}
  out.push(v);
 }
 return out;
}
function reversalBand(sessions){
 if(sessions.length<2)return null;
 const draws=2000,samples=Array.from({length:60},()=>[]);
 let state=20261128;
 function pick(){state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(state/4294967296*sessions.length)}
 for(let rep=0;rep<draws;rep++){
  const totals=new Float64Array(60),counts=new Uint32Array(60);
  for(let k=0;k<sessions.length;k++){const session=sessions[pick()];for(let j=0;j<60;j++){if(session.count[j]){totals[j]+=session.sum[j]/session.count[j];counts[j]++}}}
  for(let j=0;j<60;j++)if(counts[j])samples[j].push(totals[j]/counts[j]);
 }
 function percentile(v,q){const pos=(v.length-1)*q,i=Math.floor(pos);return v[i]+(pos-i)*(v[Math.min(i+1,v.length-1)]-v[i])}
 return samples.map((v,j)=>{if(sessions.filter(s=>s.count[j]>0).length<2||!v.length)return [null,null];v.sort((a,b)=>a-b);return [percentile(v,.025),percentile(v,.975)]});
}
const reversalProfiles=new WeakMap(),reversalIntervals=new Map();let reversalSerial=0;
function reversalProfile(rows){let value=reversalProfiles.get(rows);if(value)return value;const windows=extendedReversals(rows),sum=new Float64Array(60),count=new Uint32Array(60);for(const w of windows)for(let j=0;j<60;j++)if(w[j]!==null){sum[j]+=w[j];count[j]++}value={sum,count,id:++reversalSerial};reversalProfiles.set(rows,value);return value}
function cachedReversalBand(sessions){const key=sessions.map(s=>s.id).join(',');if(reversalIntervals.has(key)){perfCounts.reversalHits++;return reversalIntervals.get(key)}perfCounts.reversalMisses++;const band=reversalBand(sessions);if(reversalIntervals.size>=64)reversalIntervals.delete(reversalIntervals.keys().next().value);reversalIntervals.set(key,band);return band}
function revChart(fs){
 const bands=[],curves=[],indices=Array.from({length:60},(_,i)=>i).filter(i=>i!==29),x=indices.map(i=>i-30);
 for(const {g,h,name,a} of dynamicsGroups(fs.map(f=>({f})))){
  const legendKey=JSON.stringify([g,h]),dash=gh?['solid','dash','dot','dashdot','longdash','longdashdot'][uniqueGroups(fs,gh,'secondary').indexOf(h)%6]:'solid';
  const sessions=a.map(({f})=>reversalProfile(f.rows)).filter(s=>s.count.some(n=>n>0));
  if(!sessions.length)continue;
  const interval=cachedReversalBand(sessions),n=indices.map(j=>sessions.filter(r=>r.count[j]>0).length),y=indices.map((j,i)=>n[i]?mean(sessions.filter(r=>r.count[j]>0).map(r=>r.sum[j]/r.count[j])):null),c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  if(interval)bands.push({x,y:indices.map(j=>interval[j][0]),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:legendKey},{x,y:indices.map(j=>interval[j][1]),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:legendKey});
  curves.push({x,y,customdata:n,mode:'lines',name:name+' (n='+sessions.length+')',legendgroup:legendKey,line:{color:c,dash},hovertemplate:'Trial %{x}<br>Accuracy %{y:.3f}<br>Recordings %{customdata}<extra>%{fullData.name}</extra>'});
 }
 $('reversal').dataset.helpMetric='Reversal_probability';
 plot('reversal',[...bands,...curves],'Trial relative to switch','P(high-probability choice)',{xaxis:{title:'Trial relative to switch',range:[-10,10],autorange:false,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:'P(high-probability choice)',range:[0,1],autorange:false,showline:true,showgrid:false,zeroline:false,automargin:true},shapes:[chanceLine,{type:'line',xref:'x',x0:0,x1:0,yref:'paper',y0:0,y1:1,line:{color:'#d62728',width:1.5,dash:'dash'}}],legend:{orientation:'h',x:0.5,xanchor:'center',y:1.03,yanchor:'bottom'},margin:{l:75,r:30,t:52,b:55}});
}
