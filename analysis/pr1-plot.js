// FEDViz — analysis/pr1-plot.js
function prDemandChart(fs){
 const data=[],shapes=[],annotations=[],x=Array.from({length:120},(_,i)=>10**(2*i/119));
 for(const {g,h,name,a} of dynamicsGroups(fs.map(f=>({f})))){
  const legendKey=JSON.stringify([g,h]),dash=gh?['solid','dash','dot','dashdot','longdash','longdashdot'][uniqueGroups(fs,gh,'secondary').indexOf(h)%6]:'solid';
  const fits=a.map(({f})=>f.m).filter(m=>finite(m.Demand_alpha_FR)&&finite(m.Demand_beta_FR));
  if(!fits.length)continue;
  const c=seriesGroupColor(g,h),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.22)';
  const stats=x.map(p=>{const v=fits.map(m=>100/(1+(p/m.Demand_alpha_FR)**m.Demand_beta_FR)),m=mean(v),n=v.length,sem=n>1?Math.sqrt(v.reduce((s,q)=>s+(q-m)**2,0)/(n-1)/n):NaN;return {m,sem}});
  const alpha=mean(fits.map(m=>m.Demand_alpha_FR)),beta=mean(fits.map(m=>m.Demand_beta_FR));
  // The plotted curve is the mean of individual fits, so evaluate that curve at the mean alpha.
  if(alpha>=1&&alpha<=100){
   const yAlpha=mean(fits.map(m=>100/(1+(alpha/m.Demand_alpha_FR)**m.Demand_beta_FR)));
   shapes.push({type:'line',xref:'x',yref:'y',x0:alpha,x1:alpha,y0:0,y1:yAlpha,line:{color:c,width:1.5,dash:'dash'}});
   data.push({x:[alpha],y:[yAlpha],mode:'markers',showlegend:false,legendgroup:legendKey,marker:{color:c,size:7},hovertemplate:esc(name)+'<br>Mean α_FR = '+alpha.toFixed(2)+'<br>Mean β_FR = '+beta.toFixed(2)+'<extra></extra>'});
  }
  annotations.push({xref:'paper',yref:'paper',x:0.025,y:0.035,text:esc(name)+': α<sub>FR</sub> = '+alpha.toFixed(2),showarrow:false,xanchor:'left',yanchor:'bottom',align:'left',font:{size:11,color:c}});
  data.push({x,y:stats.map(v=>finite(v.sem)?v.m-v.sem:null),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:legendKey},{x,y:stats.map(v=>finite(v.sem)?v.m+v.sem:null),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:legendKey},{x,y:stats.map(v=>v.m),mode:'lines',name:name+' (n='+fits.length+')',legendgroup:legendKey,line:{color:c,width:2.8,dash},hovertemplate:'FR %{x:.2f}<br>Consumption %{y:.2f}%<br>Mean alpha '+alpha.toFixed(2)+'; beta '+beta.toFixed(3)+'<extra>%{fullData.name}</extra>'});
 }
 annotations.forEach((a,i)=>a.yshift=(annotations.length-1-i)*15);
 plot('prDemand',data,'Food Price (FR)','Normalized consumption (%)',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65},xaxis:{title:'Food Price (FR)',type:'log',range:[0,2],tickvals:[1,2,3,5,10,15,20,30,40,50,75,100],showgrid:true,gridcolor:'rgba(128,128,128,0.13)',gridwidth:1},shapes,annotations,yaxis:{title:'Normalized consumption (%)',range:[0,105],showgrid:false}});
}

function prExpReachChart(fs){
 const priced=fs.filter(f=>f.prExp?.endsFR.length),data=[];
 const runs=fs.reduce((n,f)=>n+f.m.Numberofblocks,0),pricedRuns=priced.reduce((n,f)=>n+f.prExp.endsFR.length,0);
 const fitCount=priced.filter(f=>finite(f.m.PRExp_alpha_FR)).length;
 $('prPriceNote').textContent=(priced.length
  ?'Each curve averages the percentage of completed runs reaching each logged poke cost, weighting recordings equally. Repeated prices count once per run. '+pricedRuns.toLocaleString()+'/'+runs.toLocaleString()+' runs had valid prices; '+fitCount+'/'+fs.length+' recordings had enough data to fit a half-reach price.'
  :'No completed runs with valid logged FR. If you opened a session saved before FR was retained, reimport the original CSVs. Pellet counts do not depend on logged price.');
 for(const {g,h,name,a} of dynamicsGroups(priced.map(f=>({f})))){
  const dash=gh?['solid','dash','dot','dashdot','longdash','longdashdot'][uniqueGroups(fs,gh,'secondary').indexOf(h)%6]:'solid';
  const records=a.map(({f})=>f.prExp);
  const x=[...new Set(records.flatMap(r=>r.prices))].sort((a,b)=>a-b),indices=records.map(()=>0);
  const y=x.map(p=>mean(records.map(({endsFR},i)=>{
   while(indices[i]<endsFR.length&&endsFR[indices[i]]<p)indices[i]++;
   return 100*(endsFR.length-indices[i])/endsFR.length;
  })));
  data.push({x,y,mode:'lines',name:name+' (n='+records.length+')',line:{color:seriesGroupColor(g,h),width:2.8,shape:'vh',dash},hovertemplate:'FR %{x}<br>Runs reaching price: %{y:.1f}%<extra>%{fullData.name}</extra>'});
 }
 const priceLabel='Logged food price (pokes)',reachLabel='Completed runs reaching price (%)';
 plot('prDemand',data,priceLabel,reachLabel,{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65},xaxis:{title:priceLabel,type:'log'},yaxis:{title:reachLabel,range:[0,105],showgrid:false}});
}
