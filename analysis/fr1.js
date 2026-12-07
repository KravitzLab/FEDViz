// FEDViz — analysis/fr1.js
const fr1Hour=3600000,fr1Tolerance=1e-10;
function fr1Observation(f){
 const rows=f.rows.filter(r=>finite(r.t));if(!rows.length)return null;
 const first=finite(f.observedStart)?f.observedStart:rows.reduce((m,r)=>Math.min(m,r.t),Infinity);
 const end=finite(f.alignedEnd)&&!modeTrials()?f.alignedEnd:rows.reduce((m,r)=>Math.max(m,r.t),-Infinity);
 const anchor=finite(f.clockAnchor)?f.clockAnchor:first;
 return {observedFrom:(first-anchor)/fr1Hour,observedTo:(end-anchor)/fr1Hour,pellets:rows.filter(r=>r.e==='Pellet').map(r=>(r.t-anchor)/fr1Hour).sort((a,b)=>a-b)};
}
function fr1CommonWindow(fs){
 const ranges=fs.map(fr1Observation).filter(r=>r&&r.observedTo>=r.observedFrom);
 if(!ranges.length)return null;
 const start=Math.max(...ranges.map(r=>r.observedFrom)),end=Math.min(...ranges.map(r=>r.observedTo));
 return end>start?{start,end}:null;
}
function fr1CommonHours(fs){const w=fr1CommonWindow(fs);return w?w.end-w.start:NaN}
function fr1TotalRecords(fs,force=false){
 if(!force&&!fr1CommonDuration)return fs;
 const w=fr1CommonWindow(fs);
 return fs.map(f=>{const r=fr1Observation(f),v=w&&r&&r.observedFrom<=w.start+fr1Tolerance&&r.observedTo>=w.end-fr1Tolerance?r.pellets.filter(h=>h>=w.start-fr1Tolerance&&h<=w.end+fr1Tolerance).length:NaN;return {...f,analysisValues:{...summary(f),Total_pellets:v}}});
}
function fr1PelletChart(fs){
 const data=[],common=fr1CommonDuration?fr1CommonWindow(fs):null;
 if(fr1CommonDuration&&!common){$('fr1Pellets').textContent='No shared recording time for an equal-duration comparison.';return}
 const observations=fs.map(f=>({f,r:fr1Observation(f)})).filter(o=>o.r&&o.r.observedTo>=o.r.observedFrom);
 if(!observations.length)return;
 const ranges=observations.map(o=>o.r);
 const start=common?common.start:Math.min(0,...ranges.map(r=>r.observedFrom)),max=common?common.end:Math.max(...ranges.map(r=>r.observedTo)),span=max-start;
 const step=Math.max(1/60,Math.ceil(span*60/600)/60);
 // Use the same grid for every group, including actual coverage boundaries.
 const x=uniq([...Array.from({length:Math.floor(span/step)+1},(_,i)=>start+i*step),max,...(!common?ranges.flatMap(r=>[r.observedFrom,r.observedTo]):[])]).sort((a,b)=>a-b);
 for(const g of uniqueGroups(fs,gx)){
  const sessions=observations.filter(o=>group(o.f,gx)===g).map(o=>o.r);
  if(!sessions.length)continue;
  for(const r of sessions){r.i=0;r.first=0;if(common)while(r.first<r.pellets.length&&r.pellets[r.first]<start-fr1Tolerance)r.first++;r.i=r.first}
  const y=[],ns=[],lo=[],hi=[];
  for(const h of x){const counts=[];for(const r of sessions){while(r.i<r.pellets.length&&r.pellets[r.i]<=h+fr1Tolerance)r.i++;if(h>=r.observedFrom-fr1Tolerance&&h<=r.observedTo+fr1Tolerance)counts.push(r.i-r.first)}const n=counts.length,m=n?mean(counts):null,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(counts.reduce((sum,v)=>sum+(v-m)**2,0)/(n-1)/n):NaN;y.push(m);ns.push(n);lo.push(finite(ci)?Math.max(0,m-ci):null);hi.push(finite(ci)?m+ci:null)}
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  data.push({x,y:lo,type:'scatter',mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:hi,type:'scatter',mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g});
  data.push({x,y,customdata:ns,type:'scatter',mode:'lines',name:g+' (n='+sampleSizeLabel(ns)+')',legendgroup:g,line:{color:c,width:2},hovertemplate:'%{x:.2f} h<br>%{y:.1f} pellets<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot('fr1Pellets',data,syncActive()?'Hours relative to '+(slice.syncMode==='DateTime'?dateLabel(slice.syncDay)+' ':'')+clockLabel(slice.syncMinute):'Elapsed time (hours)','Mean cumulative pellets',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65}});
}
