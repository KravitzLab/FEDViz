// FEDViz — analysis/fr1.js
function fr1Observation(f){const rows=f.rows.filter(r=>finite(r.t));if(!rows.length)return null;const start=finite(f.alignedStart)?f.alignedStart:rows.reduce((m,r)=>Math.min(m,r.t),Infinity),end=finite(f.alignedEnd)&&!modeTrials()?f.alignedEnd:rows.reduce((m,r)=>Math.max(m,r.t),-Infinity);return {start,duration:(end-start)/3600000,observedFrom:finite(f.observedStart)?Math.max(0,(f.observedStart-start)/3600000):0,pellets:rows.filter(r=>r.e==='Pellet').map(r=>(r.t-start)/3600000).sort((a,b)=>a-b),i:0}}
function fr1CommonHours(fs){const d=fs.map(fr1Observation).filter(Boolean).map(r=>r.duration).filter(v=>finite(v)&&v>=0);return d.length?Math.min(...d):0}
function fr1TotalRecords(fs,force=false){if(!force&&!fr1CommonDuration)return fs;const end=fr1CommonHours(fs);return fs.map(f=>{const r=fr1Observation(f);const v=r&&r.observedFrom<=end&&r.duration>=end-1e-10?r.pellets.filter(h=>h<=end+1e-10).length:NaN;return {...f,analysisValues:{...summary(f),Total_pellets:v}}})}
function fr1PelletChart(fs){
 const H=3600000,data=[],common=fr1CommonHours(fs);
 for(const g of uniqueGroups(fs,gx)){
  const sessions=fs.filter(f=>group(f,gx)===g).map(fr1Observation).filter(Boolean);
  if(!sessions.length)continue;
  const max=fr1CommonDuration?common:sessions.reduce((m,r)=>Math.max(m,r.duration),0),step=Math.max(1/60,Math.ceil(max*60/600)/60),x=Array.from({length:Math.floor(max/step)+1},(_,i)=>i*step);
  if(x[x.length-1]<max)x.push(max);
  const y=[],ns=[],lo=[],hi=[];
  for(const h of x){const counts=[];for(const r of sessions){while(r.i<r.pellets.length&&r.pellets[r.i]<=h)r.i++;if(h>=r.observedFrom-1e-10&&h<=r.duration+1e-10)counts.push(r.i)}const n=counts.length,m=n?mean(counts):null,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(counts.reduce((sum,v)=>sum+(v-m)**2,0)/(n-1)/n):NaN;y.push(m);ns.push(n);lo.push(finite(ci)?Math.max(0,m-ci):null);hi.push(finite(ci)?m+ci:null)}
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  data.push({x,y:lo,type:'scatter',mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:hi,type:'scatter',mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g});
  data.push({x,y,customdata:ns,type:'scatter',mode:'lines',name:g+' (n='+Math.min(...ns)+'–'+Math.max(...ns)+')',legendgroup:g,line:{color:c,width:2},hovertemplate:'%{x:.2f} h<br>%{y:.1f} pellets<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot('fr1Pellets',data,'Elapsed time (hours)','Mean cumulative pellets',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65}});
}
