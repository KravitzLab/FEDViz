// Complete-cohort multivariate analysis: PCA, UMAP and average-linkage clustering.
let multivariateMethod='pca',umapNeighbors=15,umapSeed=2026,clusterLabels='filename';
function effectiveUmapNeighbors(n,requested=umapNeighbors){return Math.max(2,Math.min(100,n-1,Math.round(Number.isFinite(requested)?requested:15)))}
function multivariatePreferenceSnapshot(){return {method:multivariateMethod,neighbors:umapNeighbors,seed:umapSeed,labels:clusterLabels}}
function restoreMultivariatePreferences(p){
 multivariateMethod=['pca','umap','cluster'].includes(p?.method)?p.method:'pca';
 umapNeighbors=effectiveUmapNeighbors(101,p?.neighbors??15);
 umapSeed=Number.isInteger(p?.seed)&&p.seed>=0&&p.seed<=0xffffffff?p.seed:2026;
 clusterLabels=['filename','mouse','none'].includes(p?.labels)?p.labels:'filename';
}
function standardizedMatrix(matrix){
 const n=matrix.length;if(n<2||!matrix[0]?.length)throw Error('Too few observations or metrics.');
 const means=matrix[0].map((_,j)=>mean(matrix.map(r=>r[j]))),sd=means.map((m,j)=>Math.sqrt(matrix.reduce((s,r)=>s+(r[j]-m)**2,0)/(n-1)));
 if(sd.some(v=>!finite(v)||v<=0))throw Error('Metrics must have finite values and vary across recordings.');
 return matrix.map(r=>r.map((v,j)=>(v-means[j])/sd[j]));
}
function multivariateRows(fs){
 const available=new Set(correlationMetricNames()),requested=uniq(picked.filter(m=>available.has(m)));
 const rows=correlationMetricRows(fs).map(({f,v})=>({id:f.name,mouseID:f.meta.Mouse_ID||f.meta.id||'',g:group(f,gx),h:group(f,gh),v}));
 return fullCohortPCASelection(rows,requested,false);
}
function setMultivariatePlotDownloads(ready){
 $('pngZip').disabled=$('pdf').disabled=!ready;
}
function multivariateView(fs){
 if(multivariateMethod==='pca'){pcaView(fs);setMultivariatePlotDownloads(!!$('pcaScores'))}else renderMultivariateAlternative(fs);
 $('clusteringControls')?.remove();const controls=document.createElement('div');controls.id='clusteringControls';controls.className='multivariate-controls';
 controls.innerHTML='<label for="multivariateMethod">Analysis method</label><select id="multivariateMethod"><option value="pca">PCA</option><option value="umap">UMAP</option><option value="cluster">Hierarchical clustering</option></select>';
 if(multivariateMethod==='umap')controls.insertAdjacentHTML('beforeend','<label for="umapNeighbors">Neighbors '+clusterHelp('How many nearby recordings UMAP considers when building the map. Smaller values focus on small neighborhoods; larger values focus on broader patterns.')+' <output id="umapNeighborsValue">'+effectiveUmapNeighbors(fs.length)+'</output></label><input type="range" id="umapNeighbors" min="2" max="'+effectiveUmapNeighbors(fs.length,100)+'" value="'+effectiveUmapNeighbors(fs.length)+'"><div class="umap-seed-row"><span>Seed: '+umapSeed+' '+clusterHelp('UMAP uses randomness to arrange the points. The same seed and settings reproduce the same map. Regenerate tries a different layout using the same data. Patterns that change greatly across layouts should be interpreted cautiously.')+'</span><button type="button" id="umapRegenerate">Regenerate</button></div>');
 if(multivariateMethod==='cluster')controls.insertAdjacentHTML('beforeend','<label for="clusterLabels">Row labels '+clusterHelp('Nearby branches represent similar standardized behavioral profiles. Group colors are descriptive and do not affect clustering.')+'</label><select id="clusterLabels"><option value="filename">Filenames</option><option value="mouse">Mouse IDs</option><option value="none">Hide labels</option></select>');
 $('analysisFilters').prepend(controls);$('multivariateMethod').value=multivariateMethod;$('multivariateMethod').onchange=e=>{multivariateMethod=e.target.value;savePreferences();dashboard()};
 if($('umapNeighbors')){const slider=$('umapNeighbors');let timer=0,lastDrawn=Number(slider.value);const redraw=()=>{clearTimeout(timer);timer=0;if(!slider.isConnected||view!=='PCA'||multivariateMethod!=='umap'||umapNeighbors===lastDrawn)return;lastDrawn=umapNeighbors;renderMultivariateAlternative(fs,true)};slider.oninput=e=>{umapNeighbors=+e.target.value;$('umapNeighborsValue').textContent=e.target.value;if(!timer)timer=setTimeout(redraw,120)};slider.onchange=()=>{savePreferences();redraw()};$('umapRegenerate').onclick=()=>{umapSeed=(Math.imul(umapSeed,1664525)+1013904223)>>>0;savePreferences();const label=$('clusteringControls').querySelector('.umap-seed-row span');if(label?.firstChild)label.firstChild.textContent='Seed: '+umapSeed+' ';clearTimeout(timer);timer=0;lastDrawn=umapNeighbors;renderMultivariateAlternative(fs,true)}}
 if($('clusterLabels')){$('clusterLabels').value=clusterLabels;$('clusterLabels').onchange=e=>{clusterLabels=e.target.value;savePreferences();dashboard()}}
}
async function renderMultivariateAlternative(fs,plotsOnly=false){
 cancelClustering();
 setMultivariatePlotDownloads(false);
 const {keys,rows,omitted}=multivariateRows(fs),isUMAP=multivariateMethod==='umap',method=isUMAP?'UMAP':'Hierarchical clustering';
 $('metricsCSV').style.display='none';$('summary').textContent=countLabel(keys.length,'metric')+' included'+(rows.length!==fs.length?' · '+countLabel(rows.length,beamOnly(fs)?'mouse':'recording',beamOnly(fs)?'mice':'recordings'):'');
 const note=omitted.length?'<details class="pca-warning"><summary>'+omitted.length+' selected metrics omitted to retain all observations</summary><ul>'+omitted.map(o=>'<li>'+esc(axisLabel(o.metric))+': '+esc(o.reason)+'</li>').join('')+'</ul></details>':'';
 const body=$('body'),min=isUMAP?5:3;
 if(rows.length<min||keys.length<2){body.innerHTML='<h2>Not enough eligible data</h2><p>'+method+' requires at least '+min+' observations and two nonconstant metrics with complete data. Select additional metrics or review filters. No observations are removed to enable analysis.</p>'+note;return}
 if(rows.length>500){body.innerHTML='<h2>Dataset too large for this exploratory view</h2><p>'+method+' currently supports up to 500 observations to keep browser computation manageable. PCA remains available.</p>'+note;return}
 const z=standardizedMatrix(rows.map(r=>keys.map(k=>r.v[k]))),neighbors=effectiveUmapNeighbors(rows.length),seed=umapSeed;
 const reuse=plotsOnly&&isUMAP&&$('umapEmbedding')&&$('umapAssociations')&&$('umapCSV');
 if(!reuse&&isUMAP){body.innerHTML='<p class="pca-method"><strong>What is UMAP?</strong> UMAP turns many measurements into a 2D map, where nearby points tend to have similar profiles. Try moving the Neighbors slider to explore similarities at different scales. Be careful: even gradual differences can look like separate clusters, and changing the settings can change the map. Keep in mind that visual separation on a UMAP plot does not necessarily demonstrate statistically distinct groups.</p>'+note+'<div class="pca-grid"><div>'+plotDiv('umapEmbedding')+'</div><div><h3>Metric associations '+clusterHelp('These bars show how strongly each metric relates to each UMAP axis (Pearson correlation). Positive values mean the metric tends to increase along that axis; negative values mean it tends to decrease. The axes can change when the layout changes. Unlike PCA loadings, these are descriptive associations.')+'</h3>'+plotDiv('umapAssociations')+'</div></div><button id="umapCSV">UMAP coordinates CSV</button>';}
 if(!isUMAP)body.innerHTML='<p class="stats-compact-note" id="clusteringProgress" role="status">Calculating '+method+'…</p>';
 const target=isUMAP?$('umapEmbedding'):$('clusteringProgress'),request={};target._clusteringRequest=request;
 const download=isUMAP?$('umapCSV'):null;if(download)download.disabled=true;
 target.setAttribute('aria-busy','true');
 let result;try{result=await cachedClustering(isUMAP?'umap':'cluster',z,neighbors,seed)}catch(e){if(target.isConnected&&target._clusteringRequest===request){target.removeAttribute('aria-busy');if(!reuse)target.textContent=e.message;else target.title=e.message}return}
 if(!result||!target.isConnected||target._clusteringRequest!==request||page!==1||view!=='PCA'||(isUMAP!==(multivariateMethod==='umap')))return;
 target.removeAttribute('aria-busy');target.removeAttribute('title');
 if(isUMAP){
  const n=neighbors,scores=result;
  const traces=[],hues=uniq(rows.map(r=>r.h));
  for(const g of uniq(rows.map(r=>r.g)))for(const h of hues){const ids=rows.map((r,i)=>r.g===g&&r.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;traces.push(scatterMarkerTrace({name:esc(g+(gh?' · '+h:''))+' (n='+ids.length+')',x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),ids:ids.map(i=>rows[i].id),idKey:'fedRecording',marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.8},hovertemplate:'%{text}<extra>%{fullData.name}</extra>'}))}
  plot('umapEmbedding',traces,'UMAP 1','UMAP 2',{height:400,margin:{l:65,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'}});const assoc=umapMetricAssociations(z,scores,keys).slice(0,8).reverse();plot('umapAssociations',['r1','r2'].map((k,i)=>({type:'bar',orientation:'h',name:'UMAP '+(i+1),x:assoc.map(r=>r[k]),y:assoc.map(r=>axisLabel(r.m)),marker:{color:['#80b9ed','#3268b5'][i]}})),'Descriptive Pearson r','',{height:400,barmode:'group',margin:{l:115,r:15,t:38,b:55},xaxis:{range:[-1,1],title:'Descriptive Pearson r'},yaxis:{automargin:true},legend:{orientation:'h',y:1.08}});$('umapCSV').disabled=false;bind('umapCSV',()=>save('FEDViz_UMAP',rows.map((r,i)=>({filename:r.id,Mouse_ID:r.mouseID,Group:r.g,Secondary_group:r.h,UMAP1:scores[i][0],UMAP2:scores[i][1],Neighbors:n,Seed:seed,Min_distance:.1,Metrics:keys.join('; ')}))));
 }else{
  const tree=result,order=tree.order,pos=new Map(order.map((v,i)=>[v,i])),labels=order.map(i=>clusterLabels==='mouse'?(rows[i].mouseID||rows[i].id.split(/[\\/]/).pop()):rows[i].id.split(/[\\/]/).pop()),height=Math.max(280,Math.min(520,Math.floor(window.innerHeight*.65))),x=[],y=[];
  const walk=node=>{if(!node.left)return pos.get(node.id);const a=walk(node.left),b=walk(node.right);x.push(node.left.height,node.height,node.height,node.right.height,null);y.push(a,a,b,b,null);return (a+b)/2};walk(tree.root);
  body.innerHTML='<p class="pca-method"><strong>What is hierarchical clustering?</strong> This analysis groups recordings with similar measurement profiles on similar branches of a tree. Recordings that join at shorter distances are more similar. Group colors are added afterward and do not influence the generation of the tree. As with PCA and UMAP, apparent visual separation on the tree does not necessarily demonstrate statistically distinct groups.</p><p class="pca-method"><strong>For the heatmap:</strong> Each row is a recording and each column is a metric. Red means above the overall average for that metric, blue means below average, and white means near average. Click a cell to compare that recording with its group.</p>'+note+plotDiv('clusterHeatmap')+'<button id="clusterCSV">Clustered standardized metrics CSV</button><button id="clusterTreeCSV">Clustering merge tree CSV</button>';
  // The bundled Plotly basic build does not include heatmap traces. Render the
  // matrix with SVG scatter square markers, with explicit row/column coordinates.
  const maxZ=z.reduce((max,r)=>r.reduce((v,x)=>Math.max(v,Math.abs(x)),max),1),cols=keys.length,xx=[0,0],yy=[0,0],zz=[-maxZ,maxZ];
   // A single invisible scale trace supplies the colorbar.
  const heat={type:'scatter',mode:'markers',x:xx,y:yy,hoverinfo:'skip',marker:{symbol:'square',size:Math.max(2,(height-120)/order.length),opacity:0,color:zz,cmin:-maxZ,cmax:maxZ,colorscale:[[0,'#3268b5'],[.5,'#eeeeee'],[1,'#b54c59']],showscale:true,colorbar:{title:'z-score',thickness:12}},xaxis:'x2',yaxis:'y',showlegend:false,hovertemplate:'%{customdata.metric}<br>Value: %{customdata.raw:.4g}<br>z-score: %{customdata.z:.2f}<extra></extra>'};
  const dendro={type:'scatter',mode:'lines',x,y,line:{color:'#819ffc',width:1.4},hoverinfo:'skip',showlegend:false};
  const strip={type:'scatter',mode:'markers',x:order.map(()=>0),y:order.map((_,i)=>i),marker:{symbol:'square',size:Math.max(2,(height-120)/order.length),opacity:0,color:order.map(i=>color(rows[i].g))},xaxis:'x3',showlegend:false,hoverinfo:'skip'};
  const show=clusterLabels!=='none'&&order.length<=80,labelEnd=show?.34:.21;const rowFont=Math.max(6,Math.min(10,(height-120)/order.length*.85));
  const rowLabels=show?order.map((i,j)=>({xref:'paper',yref:'y',x:.16,y:j,text:esc(labels[j].length>30?labels[j].slice(0,27)+'…':labels[j]),hovertext:esc(rows[i].id),showarrow:false,xanchor:'left',yanchor:'middle',font:{size:rowFont,color:color(rows[i].g)}})):[];
   const shapes=[];order.forEach((i,j)=>shapes.push({type:'rect',xref:'x3',yref:'y',x0:-.5,x1:.5,y0:j-.5,y1:j+.5,fillcolor:color(rows[i].g),line:{width:0},layer:'below'}));
   const image={source:clusterRaster(z,order,cols,maxZ),xref:'x2',yref:'y',x:-.5,y:-.5,sizex:cols,sizey:order.length,xanchor:'left',yanchor:'top',sizing:'stretch',layer:'below',opacity:1};
  const heatLayout={height,shapes,images:[image],margin:{l:20,r:70,t:15,b:105},font:{family:'Inter, Arial',color:'#21364c'},xaxis:{domain:[0,.15],autorange:'reversed',title:{text:'Distance',standoff:4},anchor:'y',showgrid:false,zeroline:false},xaxis3:{domain:[labelEnd,labelEnd+.014],range:[-.5,.5],anchor:'y',visible:false},xaxis2:{domain:[labelEnd+.02,1],type:'linear',anchor:'y',tickmode:'array',tickvals:keys.map((_,i)=>i),ticktext:keys.map(k=>esc(axisLabel(k))),tickangle:-45,range:[-.5,cols-.5],automargin:true,showgrid:false,zeroline:false},yaxis:{anchor:'x',range:[order.length-.5,-.5],showticklabels:false,showgrid:false,zeroline:false},annotations:rowLabels,showlegend:false};
  const heatTraces=[dendro,strip,heat];const gd=$('clusterHeatmap');gd._fedMetricInspector=point=>inspectClusterMetric(rows,point);
  Promise.resolve(plotWithCode(gd,heatTraces,heatLayout,{responsive:true})).then(()=>{if(gd.isConnected){bindClusterColorScale(gd,heatTraces,heatLayout,maxZ,z,order,cols);bindClusterRasterInspection(gd,rows,keys,z,order)}});
  bind('clusterCSV',()=>save('FEDViz_clustered_metrics',order.map((i,j)=>({Row:j+1,filename:rows[i].id,Mouse_ID:rows[i].mouseID,Group:rows[i].g,...Object.fromEntries(keys.map((k,l)=>[k,z[i][l]]))}))));
  // Leaves use original input IDs, not dendrogram display row numbers.
  const leafRecording=node=>node.size===1?rows[node.id].id:'';
  bind('clusterTreeCSV',()=>save('FEDViz_cluster_tree',tree.merges.map(m=>({Cluster:m.id,Left:m.left.id,Right:m.right.id,Distance:m.height,Size:m.size,Left_recording:leafRecording(m.left),Right_recording:leafRecording(m.right)}))));
 }
 setMultivariatePlotDownloads(!!body.querySelector('.js-plotly-plot'));
 if(!reuse){collectSpecialDownloads();reportAnalyzedRecordings(fs)}
}

function clusterHelp(text){return '<button type="button" class="cluster-help" title="'+esc(text)+'" aria-label="'+esc(text)+'" onclick="this.nextElementSibling.showModal()">?</button><dialog class="cluster-help-dialog" aria-label="Analysis help"><p>'+esc(text)+'</p><form method="dialog" style="margin-top:12px;text-align:right"><button type="submit">Close</button></form></dialog>'}
function umapMetricAssociations(z,scores,keys){return keys.map((m,j)=>({m,r1:correlationLine(z.map(r=>r[j]),scores.map(r=>r[0]))?.r,r2:correlationLine(z.map(r=>r[j]),scores.map(r=>r[1]))?.r})).filter(r=>finite(r.r1)&&finite(r.r2)).sort((a,b)=>Math.max(Math.abs(b.r1),Math.abs(b.r2))-Math.max(Math.abs(a.r1),Math.abs(a.r2)))}

const clusteringCache=new Map();let activeClustering=null;
function cancelClustering(){if(activeClustering){activeClustering.cancel();activeClustering=null}}
async function cachedClustering(method,z,neighbors,seed){
 const key=JSON.stringify([method,z,method==='umap'?neighbors:0,method==='umap'?seed:0]);
 if(clusteringCache.has(key))return clusteringCache.get(key);
 const local=()=>method==='umap'?multivariateUMAP(z,neighbors,seed):averageLinkage(z);
 let result,worker;
 try{if(typeof Worker==='function')worker=new Worker(new URL('analysis/clustering-worker.js?v=1.53.65',document.baseURI))}catch{}
 if(worker){
  result=await new Promise((resolve,reject)=>{
   const finish=(value,error)=>{worker.terminate();if(activeClustering===job)activeClustering=null;error?reject(error):resolve(value)};
   const job={cancel:()=>finish(null)};activeClustering=job;
   worker.onmessage=e=>e.data.error?finish(undefined,new Error(e.data.error)):finish(e.data.result);
   worker.onerror=e=>{e.preventDefault();finish(undefined)};
   worker.onmessageerror=()=>finish(undefined);
   try{worker.postMessage({method,z,neighbors,seed})}catch{finish(undefined)}
  });
 }
 if(result===null)return null;
 if(result===undefined)result=local();
 if(key.length<=2000000){if(clusteringCache.size>=12)clusteringCache.delete(clusteringCache.keys().next().value);clusteringCache.set(key,result)}
 return result;
}

// Symmetric display-only contrast adjustment. The original z scores and tree never change.
function clusterHeatColor(v,limit){const t=Math.min(1,Math.abs(v)/limit),end=v<0?[50,104,181]:[181,76,89];return 'rgb('+end.map(c=>Math.round(238+(c-238)*t)).join(',')+')'}
function clusterRaster(z,order,cols,limit){
 const canvas=document.createElement('canvas');
 // Pre-expand each cell to prevent interpolation between neighboring z scores.
 const cellWidth=Math.max(1,Math.min(48,Math.floor(4096/cols))),cellHeight=Math.max(1,Math.min(24,Math.floor(4096/order.length)));
 canvas.width=cols*cellWidth;canvas.height=order.length*cellHeight;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 order.forEach((i,j)=>{for(let k=0;k<cols;k++){ctx.fillStyle=clusterHeatColor(z[i][k],limit);ctx.fillRect(k*cellWidth,j*cellHeight,cellWidth,cellHeight)}});
 return canvas.toDataURL('image/png');
}
function bindClusterRasterInspection(gd,rows,keys,z,order){
 const cell=e=>{
  const xa=gd._fullLayout?.xaxis2,ya=gd._fullLayout?.yaxis;if(!xa||!ya)return null;
  const rect=gd.getBoundingClientRect(),x=e.clientX-rect.left-xa._offset,y=e.clientY-rect.top-ya._offset;
  if(x<0||y<0||x>=xa._length||y>=ya._length)return null;
  const col=Math.round(xa.p2l(x)),row=Math.round(ya.p2l(y));
  if(col<0||row<0||col>=keys.length||row>=order.length)return null;
  const i=order[row],k=keys[col];return {fedRecording:rows[i].id,clusterMetric:k,z:z[i][col],raw:rows[i].v[k],label:rows[i].mouseID||rows[i].id};
 };
 // Plotly's drag layer can stop bubbling pointer events; inspect raster cells
 // in capture phase, before Plotly consumes them. Keep colorbar gestures separate.
 gd._fedRasterCell=cell;
 let down=null;
 const consume=e=>{if(e.cancelable)e.preventDefault();e.stopImmediatePropagation()};
 gd.addEventListener('pointerdown',e=>{if(e.button!==0)return;const p=cell(e);if(!p)return;down={id:e.pointerId,x:e.clientX,y:e.clientY};consume(e);try{gd.setPointerCapture(e.pointerId)}catch{}},true);
 gd.addEventListener('pointermove',e=>{const p=cell(e);if(p)gd.title=p.label+' · '+axisLabel(p.clusterMetric)+' · Value: '+Number(p.raw.toPrecision(5))+' · z-score: '+p.z.toFixed(2);else gd.removeAttribute('title');if(down?.id===e.pointerId)consume(e)},true);
 gd.addEventListener('pointerleave',()=>{gd.removeAttribute('title');if(!down||!gd.hasPointerCapture?.(down.id))down=null});
 gd.addEventListener('pointercancel',()=>{down=null},true);
 gd.addEventListener('pointerup',e=>{if(down?.id!==e.pointerId)return;const start=down;down=null;consume(e);const p=cell(e);if(p&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<8)inspectClusterMetric(rows,p)},true);
}
function bindClusterColorScale(gd,traces,layout,maxZ,z,order,cols){
 let limit=maxZ,start=null,frame=0,pending=maxZ,busy=false;
 const colorbar=()=>gd.querySelector('.colorbar');
 // Plotly's gradient and tick layers can be pointer-transparent. Hit-test the
 // entire visible colorbar rectangle, rather than only its SVG descendants.
 const hitBar=e=>{const bar=colorbar();if(!bar)return false;const r=bar.getBoundingClientRect();return e.clientX>=r.left-3&&e.clientX<=r.right+3&&e.clientY>=r.top-3&&e.clientY<=r.bottom+3};
 const sync=()=>{const bar=colorbar();if(bar){bar.style.cursor='ns-resize';bar.style.touchAction='none';bar.setAttribute('aria-label','Drag up to widen or down to narrow the symmetric z-score range. Double-click to reset.')}};
 const apply=async()=>{frame=0;if(busy||!gd.isConnected)return;busy=true;limit=pending;
  layout.images=[{...layout.images[0],source:clusterRaster(z,order,cols,limit)}];
  traces[2].marker={...traces[2].marker,cmin:-limit,cmax:limit,cauto:false};
  try{await plotWithCode(gd,traces,layout,{responsive:true})}finally{busy=false;sync();if(pending!==limit)schedule()}
 };
 const schedule=()=>{if(!frame&&!busy)frame=requestAnimationFrame(apply)};
 gd.addEventListener('pointerdown',e=>{const bar=colorbar();if(e.button!==0||!hitBar(e))return;e.preventDefault();e.stopImmediatePropagation();start={id:e.pointerId,y:e.clientY,limit,height:Math.max(80,bar.getBoundingClientRect().height)};try{gd.setPointerCapture(e.pointerId)}catch{}},true);
 gd.addEventListener('pointermove',e=>{gd.style.cursor=start||hitBar(e)?'ns-resize':'';if(!start||e.pointerId!==start.id)return;e.preventDefault();e.stopImmediatePropagation();pending=Math.max(.1,Math.min(maxZ*2,start.limit*Math.exp(-3*(e.clientY-start.y)/start.height)));schedule()},true);
 const finish=e=>{if(!start||e.pointerId!==start.id)return;start=null;schedule();e.stopImmediatePropagation()};
 gd.addEventListener('pointerup',finish,true);gd.addEventListener('pointercancel',finish,true);
 gd.addEventListener('dblclick',e=>{if(!hitBar(e))return;e.preventDefault();e.stopImmediatePropagation();pending=maxZ;schedule()},true);
 gd.addEventListener('pointerleave',()=>{if(!start)gd.style.cursor=''});
 sync();
}

function inspectClusterMetric(rows,point){
 const k=point.clusterMetric,selected=rows.find(r=>r.id===point.fedRecording);if(!selected||!finite(selected.v[k]))return;
 const dialog=$('recordingInspector'),panel=$('recordingInspectorPlot');
 dialog.classList.add('metric-inspector');
 $('recordingInspectorTitle').textContent=(selected.mouseID||selected.id.split(/[\\/]/).pop())+' · '+axisLabel(k);
 for(const node of panel.querySelectorAll('.js-plotly-plot'))Plotly.purge(node);panel.replaceChildren();
 if(!dialog.open)dialog.showModal();
 const note=document.createElement('p');note.className='stats-compact-note';note.textContent='Value: '+Number(selected.v[k].toPrecision(5))+' · z-score: '+point.z.toFixed(2)+' · '+selected.g+' · Outlined point = selected recording';panel.append(note);
 const node=document.createElement('div');panel.append(node);const traces=[],ticks=[],labels=[];
 const groups=uniq(rows.map(r=>r.g));let i=0;
 for(const g of groups)for(const h of uniq(rows.filter(r=>r.g===g).map(r=>r.h))){
  const a=rows.filter(r=>r.g===g&&r.h===h&&finite(r.v[k]));if(!a.length)continue;
  const j=i++,c=color(g),v=a.map(r=>r.v[k]);ticks.push(j);labels.push(esc(g+(gh?' · '+h:''))+'<br>n='+a.length);
  traces.push({type:'bar',x:[j],y:[mean(v)],marker:{color:c},opacity:.35,hoverinfo:'skip',showlegend:false});
  const offsets=a.map((_,l)=>j+((l*.61803399)%1-.5)*.28);
  traces.push({type:'scatter',mode:'markers',x:offsets,y:v,text:a.map(r=>esc(r.mouseID||r.id)),marker:{color:c,size:6,opacity:.65},hovertemplate:'%{text}<br>%{y:.4g}<extra></extra>',showlegend:false});
  const index=a.indexOf(selected);if(index>=0)traces.push({type:'scatter',mode:'markers',x:[offsets[index]],y:[v[index]],marker:{symbol:'circle',color:c,size:9,line:{color:document.documentElement.dataset.theme==='dark'?'#ffffff':'#233448',width:2}},name:'Selected recording',hovertemplate:'Selected: %{y:.4g}<extra></extra>',showlegend:false});
 }
 Plotly.newPlot(node,traces,{height:260,margin:{l:65,r:15,t:10,b:65},showlegend:false,xaxis:{tickmode:'array',tickvals:ticks,ticktext:labels,automargin:true,showgrid:false},yaxis:{title:axisLabel(k),automargin:true,showgrid:false,rangemode:'tozero'},font:{size:11}},{responsive:true,displayModeBar:false});
}
