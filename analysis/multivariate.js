// Complete-cohort multivariate analysis: PCA, UMAP and average-linkage clustering.
let multivariateMethod='pca',umapNeighbors=15,umapSeed=2026;
function standardizedMatrix(matrix){
 const n=matrix.length;if(n<2||!matrix[0]?.length)throw Error('Too few observations or metrics.');
 const means=matrix[0].map((_,j)=>mean(matrix.map(r=>r[j]))),sd=means.map((m,j)=>Math.sqrt(matrix.reduce((s,r)=>s+(r[j]-m)**2,0)/(n-1)));
 if(sd.some(v=>!finite(v)||v<=0))throw Error('Nonconstant finite metrics required.');
 return matrix.map(r=>r.map((v,j)=>(v-means[j])/sd[j]));
}
function multivariateRandom(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function multivariateUMAP(z,neighbors,seed){
 if(z.length<5||neighbors<2||neighbors>=z.length)throw Error('UMAP requires at least five observations and fewer neighbors than observations.');
 if(typeof UMAP==='undefined'||typeof UMAP.UMAP!=='function')throw Error('The local UMAP library did not load.');
 return new UMAP.UMAP({nComponents:2,nNeighbors:neighbors,minDist:.1,random:multivariateRandom(seed)}).fit(z);
}
// Average linkage, Euclidean distances in the standardized original feature space.
// Pairwise distances update by cluster size (UPGMA); ties resolve by input order.
function averageLinkage(z){
 const n=z.length,active=Array.from({length:n},(_,i)=>({id:i,size:1,height:0,leaves:[i]})),merges=[],dist=new Map(),key=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)dist.set(key(i,j),Math.sqrt(z[i].reduce((s,v,k)=>s+(v-z[j][k])**2,0)));
 while(active.length>1){
  let ai=0,bi=1,best=Infinity;
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){const d=dist.get(key(active[i].id,active[j].id));if(d<best){best=d;ai=i;bi=j}}
  const a=active[ai],b=active[bi],c={id:n+merges.length,size:a.size+b.size,height:best,leaves:[...a.leaves,...b.leaves],left:a,right:b};
  for(const d of active)if(d!==a&&d!==b)dist.set(key(c.id,d.id),(a.size*dist.get(key(a.id,d.id))+b.size*dist.get(key(b.id,d.id)))/c.size);
  merges.push(c);active.splice(bi,1);active.splice(ai,1);active.push(c);
 }
 return {root:active[0],merges,order:active[0]?.leaves||[]};
}
function multivariateRows(fs){
 const available=new Set(correlationMetricNames()),requested=uniq(picked.filter(m=>available.has(m)));
 const rows=correlationMetricRows(fs).map(({f,v})=>({id:f.name,mouseID:f.meta.Mouse_ID||f.meta.id||'',g:group(f,gx),h:group(f,gh),v}));
 return fullCohortPCASelection(rows,requested,false);
}
function multivariateView(fs){
 if(multivariateMethod==='pca')pcaView(fs);else renderMultivariateAlternative(fs);
 const controls=document.createElement('div');controls.className='multivariate-controls';
 controls.innerHTML='<label for="multivariateMethod">Method</label><select id="multivariateMethod"><option value="pca">PCA</option><option value="umap">UMAP</option><option value="cluster">Hierarchical clustering</option></select>';
 if(multivariateMethod==='umap')controls.insertAdjacentHTML('beforeend','<label for="umapNeighbors">Neighbors</label><input type="number" id="umapNeighbors" min="2" max="'+Math.max(2,Math.min(100,fs.length-1))+'" value="'+Math.max(2,Math.min(umapNeighbors,fs.length-1))+'"><label for="umapSeed">Seed</label><input type="number" id="umapSeed" min="0" max="4294967295" value="'+umapSeed+'">');
 $('body').prepend(controls);$('multivariateMethod').value=multivariateMethod;$('multivariateMethod').onchange=e=>{multivariateMethod=e.target.value;dashboard()};
 if($('umapNeighbors'))$('umapNeighbors').onchange=e=>{umapNeighbors=Math.max(2,Math.min(100,fs.length-1,Math.round(Number(e.target.value)||15)));dashboard()};
 if($('umapSeed'))$('umapSeed').onchange=e=>{umapSeed=Math.max(0,Math.min(4294967295,Math.round(Number(e.target.value)||0)));dashboard()};
}
function renderMultivariateAlternative(fs){
 const {keys,rows,omitted}=multivariateRows(fs),isUMAP=multivariateMethod==='umap',method=isUMAP?'UMAP':'Hierarchical clustering';
 $('metricsCSV').style.display='none';$('summary').textContent=rows.length+' '+(beamOnly(fs)?'mice':'recordings')+' · '+keys.length+' metrics included';
 const note=omitted.length?'<details class="pca-warning"><summary>'+omitted.length+' selected metrics omitted to retain all observations</summary><ul>'+omitted.map(o=>'<li>'+esc(axisLabel(o.metric))+': '+esc(o.reason)+'</li>').join('')+'</ul></details>':'';
 const body=$('body'),min=isUMAP?5:3;
 if(rows.length<min||keys.length<2){body.innerHTML='<h2>Not enough eligible data</h2><p>'+method+' requires at least '+min+' observations and two nonconstant metrics with complete data. Select additional metrics or review filters. No observations are removed to enable analysis.</p>'+note;return}
 if(rows.length>500){body.innerHTML='<h2>Dataset too large for this exploratory view</h2><p>'+method+' currently supports up to 500 observations to keep browser computation manageable. PCA remains available.</p>'+note;return}
 const z=standardizedMatrix(rows.map(r=>keys.map(k=>r.v[k])));
 if(isUMAP){
  body.innerHTML='<p class="circadian-duration-warning"><strong>Explore cautiously.</strong> UMAP can make continuous variation look like distinct clusters. Neighborhood size and random seed can change the layout. Separation is not statistical evidence of distinct phenotypes.</p><p class="stats-compact-note">Euclidean distance · z-scored metrics · minimum distance 0.1 · no group labels used in fitting.</p>'+note+plotDiv('umapEmbedding')+'<button id="umapCSV">UMAP coordinates CSV</button>';
  const n=Math.max(2,Math.min(umapNeighbors,rows.length-1)),seed=umapSeed;let scores;
  try{scores=multivariateUMAP(z,n,seed)}catch(e){body.querySelector('#umapEmbedding').textContent=e.message;$('umapCSV').disabled=true;return}
  const traces=[],hues=uniq(rows.map(r=>r.h));
  for(const g of uniq(rows.map(r=>r.g)))for(const h of hues){const ids=rows.map((r,i)=>r.g===g&&r.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;traces.push(scatterMarkerTrace({name:esc(g+(gh?' · '+h:''))+' (n='+ids.length+')',x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),ids:ids.map(i=>rows[i].id),idKey:'fedRecording',marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.8},hovertemplate:'%{text}<extra>%{fullData.name}</extra>'}))}
  plot('umapEmbedding',traces,'UMAP 1','UMAP 2',{height:460});bind('umapCSV',()=>save('FEDViz_UMAP',rows.map((r,i)=>({filename:r.id,Mouse_ID:r.mouseID,Group:r.g,Secondary_group:r.h,UMAP1:scores[i][0],UMAP2:scores[i][1],Neighbors:n,Seed:seed,Min_distance:.1,Metrics:keys.join('; ')}))));
 }else{
  const tree=averageLinkage(z),order=tree.order,pos=new Map(order.map((v,i)=>[v,i])),labels=order.map(i=>rows[i].mouseID||rows[i].id),height=Math.min(1100,Math.max(360,order.length*15+100)),x=[],y=[];
  const walk=node=>{if(!node.left)return pos.get(node.id);const a=walk(node.left),b=walk(node.right);x.push(node.left.height,node.height,node.height,node.right.height,null);y.push(a,a,b,b,null);return (a+b)/2};walk(tree.root);
  body.innerHTML='<p class="circadian-duration-warning"><strong>Exploratory clustering.</strong> A dendrogram always produces branches; these do not establish statistically distinct phenotypes. Group labels do not affect clustering.</p><p class="stats-compact-note">Average linkage · Euclidean distance · z-scored metrics. Rows ordered by the clustering tree.</p>'+note+plotDiv('clusterHeatmap')+'<button id="clusterCSV">Clustered standardized metrics CSV</button><button id="clusterTreeCSV">Clustering merge tree CSV</button>';
  const heat={type:'heatmap',x:keys.map(k=>axisLabel(k)),y:order.map((_,i)=>i),z:order.map(i=>z[i]),text:labels.map((label,j)=>keys.map(()=>label+' · '+rows[order[j]].g)),colorscale:[[0,'#3268b5'],[.5,'#eeeeee'],[1,'#b54c59']],zmid:0,colorbar:{title:'z-score'},hovertemplate:'%{text}<br>%{x}: %{z:.2f}<extra></extra>',xaxis:'x2',yaxis:'y'};
  const dendro={type:'scatter',mode:'lines',x,y,line:{color:'#819ffc',width:1.4},hoverinfo:'skip',showlegend:false};
  plot('clusterHeatmap',[dendro,heat],'Distance','',{height,margin:{l:10,r:30,t:35,b:130},xaxis:{domain:[0,.22],autorange:'reversed',title:'Distance'},xaxis2:{domain:[.25,1],tickangle:-45,automargin:true},yaxis:{autorange:'reversed',tickmode:'array',tickvals:order.map((_,i)=>i),ticktext:labels,side:'right',showticklabels:order.length<=40,automargin:true},showlegend:false});
  bind('clusterCSV',()=>save('FEDViz_clustered_metrics',order.map((i,j)=>({Row:j+1,filename:rows[i].id,Mouse_ID:rows[i].mouseID,Group:rows[i].g,...Object.fromEntries(keys.map((k,l)=>[k,z[i][l]]))}))));
  bind('clusterTreeCSV',()=>save('FEDViz_cluster_tree',tree.merges.map(m=>({Cluster:m.id,Left:m.left.id,Right:m.right.id,Distance:m.height,Size:m.size}))));
 }
}
