// FEDViz — analysis/correlations.js
// Shared centering and regression primitives for pooled and stratified correlations.
function correlationCentered(values,blocks=[values.map((_,i)=>i)]){
 const out=values.slice();
 for(const ix of blocks){
  if(!ix.length)continue;
  // Center relative to an observed value first: identical decimals become exact zero.
  const origin=values[ix[0]],delta=ix.map(i=>values[i]-origin),m=mean(delta);
  for(let j=0;j<ix.length;j++)out[ix[j]]=delta[j]-m;
 }
 return out;
}
function correlationMoments(x,y){
 let xx=0,yy=0,xy=0;
 for(let i=0;i<x.length;i++){xx+=x[i]*x[i];yy+=y[i]*y[i];xy+=x[i]*y[i]}
 return {xx,yy,xy,r:xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):NaN};
}
function correlationLine(x,y){
 if(x.length!==y.length||x.length<2||!x.every(finite)||!y.every(finite)||x.every(v=>v===x[0])||y.every(v=>v===y[0]))return null;
 const mx=mean(x),my=mean(y),{xx,yy,xy,r}=correlationMoments(correlationCentered(x),correlationCentered(y));
 if(!(xx>0&&yy>0)||!finite(r))return null;
 const slope=xy/xx;return {r,slope,intercept:my-slope*mx};
}
function correlationFit(x,y){
 const n=x.length;if(n<3)return null;
 const fit=correlationLine(x,y);if(!fit)return null;
 const {r,slope,intercept}=fit,r2=r*r,p=r2>=1?0:jStat.beta.cdf(1-r2,(n-2)/2,.5);
 return {r2,p,slope,intercept};
}
// Retain only scalar fit summaries in the matrix; reconstruct a single pair on demand.
function correlationPairSummary(rows,a,b,sets,separate){
 const valid=rows.filter(r=>finite(r.v[a])&&finite(r.v[b]));
 const fits=sets.map(s=>{const v=separate?valid.filter(r=>r.g===s.name):valid;return {name:s.name,fit:correlationFit(v.map(r=>r.v[a]),v.map(r=>r.v[b])),n:v.length}});
 return {a,b,fits};
}
function correlationPairDetail(rows,p,separate){
 const valid=rows.filter(r=>finite(r.v[p.a])&&finite(r.v[p.b]));
 return {...p,valid,fits:p.fits.map(o=>({...o,x:(separate?valid.filter(r=>r.g===o.name):valid).map(r=>r.v[p.a])}))};
}
let correlationMode='pooled',correlationSelectedPair=null;
function correlationMatrix(fs,preserveSelection=false){
 if(!preserveSelection)correlationSelectedPair=null;
 const rows=correlationMetricRows(fs).map(r=>({...r,g:group(r.f,gx),h:group(r.f,gh,'secondary')})),available=new Set(correlationMetricNames()),ms=metricsWithFiniteValues(picked.filter(m=>available.has(m)),rows.map(r=>r.v)),groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh,'secondary');
 $('summary').textContent='';
 const body=$('body'),retainedPreview=body.querySelector('#corrPreview');if(retainedPreview)retainedPreview.remove();body.innerHTML='<p class="stats-compact-note"><strong>What is a correlation?</strong> Correlation measures whether two metrics tend to change together. Positive values mean both tend to increase together; negative values mean one tends to decrease as the other increases. Values near zero indicate little linear relationship. Pooled combines all groups; Separate groups calculates relationships within each group. Correlations do not establish causation. Tests assume independent recordings, and p-values are not corrected for multiple comparisons.'+(new Set(fs.map(f=>scopedMouseIdentity(f,{allowInferred:true})).filter(Boolean)).size<fs.filter(f=>scopedMouseIdentity(f,{allowInferred:true})).length?' Repeated Mouse_IDs detected.':'')+'</p><div class="actions"><label><input type="radio" name="corrMode" value="pooled" '+(correlationMode==='pooled'?'checked':'')+'> Pooled</label> <label><input type="radio" name="corrMode" value="separate" '+(correlationMode==='separate'?'checked':'')+'> Separate groups</label></div><div id="corrContent"></div>';
 body.querySelectorAll('[name="corrMode"]').forEach(el=>el.onchange=()=>{correlationMode=el.value;body.querySelectorAll('.js-plotly-plot').forEach(el=>{if(el.id!=='corrDetail')Plotly.purge(el)});correlationMatrix(fs,true)});
 const content=$('corrContent');if(ms.length<2){if(retainedPreview?.querySelector('#corrDetail')?._fullLayout)Plotly.purge(retainedPreview.querySelector('#corrDetail'));content.textContent='Select at least two metrics.';return}
 const separate=correlationMode==='separate',sets=separate?groups.map(g=>({name:g,rows:rows.filter(r=>r.g===g)})):[{name:'Pooled',rows}],pairs=new Map();
 for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){
  pairs.set(i+','+j,correlationPairSummary(rows,ms[j],ms[i],sets,separate));
 }
 const fmt=p=>!finite(p)?'NA':p<.001?'<0.001':p.toFixed(3);
 const signed=o=>o.fit?Math.sign(o.fit.slope)*Math.sqrt(o.fit.r2):null;
 function preview(id,p,large=false){
  const {a,b,valid,fits}=correlationPairDetail(rows,p,separate),traces=[];
  for(const g of groups){let legendShown=false;for(const [k,h] of hues.entries()){const v=valid.filter(r=>r.g===g&&r.h===h);if(v.length){traces.push(scatterMarkerTrace({x:v.map(r=>r.v[a]),y:v.map(r=>r.v[b]),ids:v.map(r=>r.f.name),idKey:'fedRecording',name:esc(g),legendgroup:g,marker:secondaryCircleMarker(color(g),k,{size:7,opacity:.85}),showlegend:large&&!legendShown}));legendShown=true}}}
  for(const o of fits){if(!o.fit)continue;traces.push(scatterFitTrace(o.x,o.fit,{color:separate?color(o.name):'#454545',width:2},{name:esc(o.name)+' fit',...(separate?{legendgroup:o.name}:{})}))}
  if(large){
   // Explicit bin counts: the bundled Plotly build supports bar traces.
   const bins=values=>{const lo=values.reduce((a,b)=>Math.min(a,b),Infinity),hi=values.reduce((a,b)=>Math.max(a,b),-Infinity),n=10,size=hi>lo?(hi-lo)/n:Math.max(.001,Math.abs(lo)*.05)/n,start=hi>lo?lo:lo-size*n/2;return {start,size,n,centers:Array.from({length:n},(_,i)=>start+(i+.5)*size)}};
   const counts=(values,b)=>{const out=Array(b.n).fill(0);for(const value of values)out[Math.max(0,Math.min(b.n-1,Math.floor((value-b.start)/b.size)))]++;return out};
   // Gaussian KDE in count units (density × group N × bin width).
   const kde=(values,b)=>{if(values.length<2)return null;const m=mean(values),sd=Math.sqrt(values.reduce((s,x)=>s+(x-m)**2,0)/(values.length-1));if(!(sd>0))return null;const bw=Math.max(b.size*.75,1.06*sd*values.length**(-.2)),grid=Array.from({length:101},(_,i)=>b.start+b.n*b.size*i/100),density=grid.map(x=>values.reduce((s,v)=>s+Math.exp(-.5*((x-v)/bw)**2),0)*b.size/(bw*Math.sqrt(2*Math.PI)));return {grid,density}};
   if(valid.length){const xb=bins(valid.map(r=>r.v[a])),yb=bins(valid.map(r=>r.v[b]));
    for(const g of groups){const v=valid.filter(r=>r.g===g);if(!v.length)continue;
     const base={type:'bar',marker:{color:color(g)},opacity:.32,showlegend:false,name:esc(g),legendgroup:g};
     traces.push({...base,x:xb.centers,y:counts(v.map(r=>r.v[a]),xb),width:xb.size*.94,orientation:'v',xaxis:'x',yaxis:'y2',hovertemplate:'Count: %{y}<extra>%{fullData.name}</extra>'});
     traces.push({...base,y:yb.centers,x:counts(v.map(r=>r.v[b]),yb),width:yb.size*.94,orientation:'h',xaxis:'x2',yaxis:'y',hovertemplate:'Count: %{x}<extra>%{fullData.name}</extra>'});
     const kx=kde(v.map(r=>r.v[a]),xb),ky=kde(v.map(r=>r.v[b]),yb),line={type:'scatter',mode:'lines',line:{color:color(g),width:2},showlegend:false,hoverinfo:'skip',legendgroup:g};
     if(kx)traces.push({...line,x:kx.grid,y:kx.density,xaxis:'x',yaxis:'y2'});
     if(ky)traces.push({...line,x:ky.density,y:ky.grid,xaxis:'x2',yaxis:'y'});

    }
   }
  }
  const label=fits.map(o=>{const line=esc(o.name)+': '+(o.fit?'r='+signed(o).toFixed(2)+' · p '+esc(fmt(o.fit.p)):'fit unavailable')+' · n='+o.n;return separate?'<span style="color:'+esc(color(o.name))+'">'+line+'</span>':line}).join('<br>');
  const ax=m=>({title:{text:axisLabel(m),font:{size:11}},showgrid:false,zeroline:false,showline:true,automargin:true});
  const extraTitleSpace=Math.max(0,groups.length-1)*15;
  $(id).dataset.helpMetric=b;$(id).dataset.helpXMetric=a;
  plotWithCode(id,traces,{height:(large?420:245)+extraTitleSpace,margin:{l:60,r:15,t:105+extraTitleSpace,b:55,autoexpand:false},font:{size:10},xaxis:{...ax(a),automargin:false},yaxis:{...ax(b),automargin:false},...(large?{barmode:'overlay',xaxis:{...ax(a),domain:[0,.76],automargin:false},yaxis:{...ax(b),domain:[0,.76],automargin:false},xaxis2:{domain:[.80,1],anchor:'y',showgrid:false,zeroline:false,showticklabels:false,fixedrange:true,rangemode:'tozero'},yaxis2:{domain:[.80,1],anchor:'x',showgrid:false,zeroline:false,showticklabels:false,fixedrange:true,rangemode:'tozero'}}:{}),title:{text:label,font:{size:11},y:0.91,yanchor:'top',xref:'paper',yref:'container'},showlegend:large,legend:{title:{text:'Group'},groupclick:'togglegroup',orientation:'h',x:.5,xanchor:'center',y:1.02,yanchor:'bottom'},uirevision:JSON.stringify([a,b])},{responsive:true,displaylogo:false},null,{nativeLegend:true});
 }
 content.innerHTML='<div class="corr-heat-layout"><div class="corr-heat-main">'+sets.map((s,i)=>'<h3>'+esc(s.name)+'</h3><div id="corrHeat'+i+'"></div>').join('')+'</div><aside id="corrPreview" class="corr-preview-side"><p>Click a heatmap cell to preview its scatterplot.</p><div id="corrDetail"></div></aside></div>';
 if(retainedPreview)$('corrPreview').replaceWith(retainedPreview);
 const labels=ms.map(axisLabel);
 function openCell(i,j){if(i===j)return;const p=pairs.get(Math.max(i,j)+','+Math.min(i,j)),box=$('corrPreview');if(!p||!box)return;correlationSelectedPair=[p.a,p.b];const key=Math.max(i,j)+','+Math.min(i,j);content.querySelectorAll('.corr-heat-cell').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pair===key)));const hint=box.querySelector('p');if(hint)hint.remove();preview('corrDetail',p,true)}
 function cellColor(v){if(v===null)return null;const a=Math.abs(v),end=v<0?[53,107,176]:[182,75,75];return 'rgb('+end.map(x=>Math.round(245+(x-245)*a)).join(',')+')'}
 sets.forEach((s,k)=>{
  const el=$('corrHeat'+k),wrap=document.createElement('div');wrap.className='corr-heat-scroll';
  const table=document.createElement('table');table.className='corr-heat-table';table.setAttribute('aria-label',s.name+' Pearson correlation matrix');
  const foot=table.createTFoot().insertRow();foot.append(document.createElement('th'));labels.forEach(label=>{const th=document.createElement('th');th.scope='col';th.title=label;const span=document.createElement('span');span.textContent=label;th.append(span);foot.append(th)});
  const legend=document.createElement('div');legend.className='corr-heat-legend';legend.innerHTML='<span>−1</span><span class="corr-heat-gradient"></span><span>+1</span><span> Pearson r</span>';
  const tbody=table.createTBody();
  labels.forEach((label,i)=>{const tr=tbody.insertRow(),th=document.createElement('th');th.scope='row';th.textContent=label;tr.append(th);labels.forEach((_,j)=>{
   if(i===0&&j>0&&ms.length>=3){if(j===1){const cell=tr.insertCell();cell.colSpan=ms.length-1;cell.className='corr-heat-legend-cell';cell.append(legend)}return}
   const td=tr.insertCell();if(j>i){td.style.visibility='hidden';td.setAttribute('aria-hidden','true');return}if(i===j){td.className='corr-heat-diagonal';td.textContent='—';return}
   const o=pairs.get(Math.max(i,j)+','+Math.min(i,j)).fits[k],v=signed(o),b=document.createElement('button');b.type='button';b.className='corr-heat-cell'+(v===null?' corr-heat-missing':'');b.textContent=v===null?'NA':v.toFixed(2);if(v!==null){b.style.background=cellColor(v);b.style.color=Math.abs(v)>.68?'#fff':'#182333'}
   const detail=labels[i]+' / '+labels[j]+' · '+s.name+' · r='+(v===null?'NA':v.toFixed(3))+' · n='+o.n+' · p '+fmt(o.fit?.p);b.title=detail;b.setAttribute('aria-label',detail);b.setAttribute('aria-pressed','false');b.dataset.pair=Math.max(i,j)+','+Math.min(i,j);b.onclick=()=>openCell(i,j);td.append(b);
  })});
  const cols=document.createElement('colgroup');for(let j=0;j<=ms.length;j++)cols.append(document.createElement('col'));table.prepend(cols);
  wrap.append(table);el.append(wrap);if(ms.length<3)el.append(legend);
  const resize=()=>{const w=wrap.clientWidth;if(!w)return;const labelWidth=Math.min(170,Math.max(75,w*.24)),cell=Math.max(1,(w-labelWidth-2*(ms.length+2))/ms.length),height=Math.max(5,Math.min(36,cell,Math.floor(520/ms.length)));cols.firstChild.style.width=labelWidth+'px';table.style.setProperty('--corr-cell-height',height+'px');table.style.setProperty('--corr-label-font',Math.max(7,Math.min(11,height*.65))+'px');table.classList.toggle('corr-hide-values',cell<39||height<17);table.classList.toggle('corr-compact-labels',cell<55);};
  resize();const observer=new ResizeObserver(()=>{if(!wrap.isConnected){observer.disconnect();return}resize()});observer.observe(wrap);
 });
 const selected=correlationSelectedPair?.map(m=>ms.indexOf(m));
 if(selected&&selected.every(i=>i>=0)&&selected[0]!==selected[1])openCell(...selected);
 else{let best=null,bestScore=-1;for(const [key,p] of pairs){for(const o of p.fits){if(!o.fit)continue;const score=Math.abs(signed(o));if(finite(score)&&score>bestScore){bestScore=score;best=key}}}const key=best??pairs.keys().next().value;if(key)openCell(...key.split(',').map(Number))}
}
