// FEDViz — analysis/pca.js
function computePCA(matrix){
 const n=matrix.length,p=matrix[0].length;
 const centers=Array.from({length:p},(_,j)=>mean(matrix.map(r=>r[j])));
 const scales=centers.map((c,j)=>Math.sqrt(matrix.reduce((a,r)=>a+(r[j]-c)**2,0)/(n-1)));
 if(scales.some(v=>!finite(v)||v<=0))throw Error('PCA requires nonconstant metrics.');
 const z=matrix.map(r=>r.map((v,j)=>(v-centers[j])/scales[j]));
 const wide=n<p,svd=numeric.svd(wide?numeric.transpose(z):z),vectors=wide?svd.U:svd.V;
 const order=svd.S.map((v,i)=>i).sort((a,b)=>svd.S[b]-svd.S[a]);
 const total=svd.S.reduce((sum,v)=>sum+v*v,0);
 if(!(total>0)||svd.S[order[1]]<=svd.S[order[0]]*1e-10)throw Error('The selected data have fewer than two independent components.');
 const components=order.slice(0,2).map(k=>{
  const weights=vectors.map(row=>row[k]);
  const anchor=weights.reduce((best,v,i)=>Math.abs(v)>Math.abs(weights[best])?i:best,0);
  const sign=weights[anchor]<0?-1:1;
  return {weights:weights.map(v=>v*sign),variance:100*svd.S[k]**2/total};
 });
 const scores=z.map(row=>components.map(c=>numeric.dot(row,c.weights)));
 return {components,scores};
}
// Prioritize complete cohort coverage over the number of selected metrics.
function fullCohortPCASelection(rows,requested,fitPCA=true){
 const omitted=[],keys=[];
 for(const m of requested){
  const values=rows.map(r=>r.v[m]),missing=values.filter(v=>!finite(v)).length;
  if(missing)omitted.push({metric:m,reason:missing+' of '+rows.length+' recordings missing data'});
  else if(!values.length||!values.some(v=>v!==values[0]))omitted.push({metric:m,reason:'No variation across recordings'});
  else keys.push(m);
 }
 let result=null;
 if(fitPCA&&rows.length>=3&&keys.length>=2)try{result=computePCA(rows.map(r=>keys.map(m=>r.v[m])))}catch(e){}
 return {keys,rows,result,omitted};
}
// Shared presentation helpers; cohort selection remains specific to each analysis.
function pcaVarianceLabels(components){return components.map((c,i)=>'PC'+(i+1)+' ('+c.variance.toFixed(1)+'%)')}
function pcaScoreRows(rows,result,metadata){return rows.map((r,i)=>({...metadata(r,i),PC1:result.scores[i][0],PC2:result.scores[i][1]}))}
function pcaLoadingRows(keys,components){return keys.map((m,i)=>({Metric:m,PC1:components[0].weights[i],PC2:components[1].weights[i]})).sort((a,b)=>(b.PC1**2+b.PC2**2)-(a.PC1**2+a.PC2**2))}
function pcaLoadingTraces(loadings,label,colors=[]){
 const top=loadings.slice(0,8).reverse();
 return ['PC1','PC2'].map((k,i)=>({type:'bar',orientation:'h',name:k,x:top.map(r=>r[k]),y:top.map(r=>label(r.Metric)),...(colors[i]?{marker:{color:colors[i]}}:{})}));
}
function pcaScorePlot(id,traces,components,options){const labels=pcaVarianceLabels(components);plot(id,traces,labels[0],labels[1],options(labels))}
function pcaView(fs){
 const available=new Set(correlationMetricNames()),requested=uniq(picked.filter(m=>available.has(m))),recordings=correlationMetricRows(fs).map(({f,v})=>({id:f.name,mouseID:f.meta.Mouse_ID||f.meta.id||'',g:group(f,gx),h:group(f,gh),v}));
 const {keys:ms,rows:valid,result,omitted}=fullCohortPCASelection(recordings,requested);
 const noteHtml=omitted.length?'<details class="pca-warning"><summary>'+omitted.length+' selected metrics omitted to retain all recordings</summary><ul>'+omitted.map(o=>'<li>'+esc(axisLabel(o.metric))+': '+esc(o.reason)+'</li>').join('')+'</ul></details>':'';
 $('summary').textContent=(valid.length===fs.length?'':valid.length+' '+(beamOnly(fs)?(valid.length===1?'mouse':'mice'):(valid.length===1?'recording':'recordings'))+'. ')+ms.length+' '+(ms.length===1?'metric':'metrics')+' included in PCA';$('metricsCSV').style.display='none';
 if(!result){$('body').innerHTML='<p>PCA requires at least three recordings and two independent, nonconstant metrics with data for every recording. PCA excludes incomplete metrics rather than recordings.</p>'+noteHtml;return}
 $('body').innerHTML='<p class="pca-method"><strong>What is PCA?</strong> PCA summarizes many measurements in a two-dimensional plot, where recordings with similar overall profiles tend to appear near each other. The loadings plot shows which metrics contribute most strongly to these two axes (PC1 and PC2). You can choose different metrics to include on the sidebar. Metrics are standardized so different units can be compared and metrics with missing values for any recordings are omitted. Keep in mind that visual separation on a PCA plot does not necessarily demonstrate statistically distinct groups.</p>'+noteHtml+'<div class="pca-grid"><div>'+plotDiv('pcaScores')+'</div><div>'+plotDiv('pcaLoadings')+'</div></div><div class="actions"><button id="pcaScoresCSV">Download PCA scores CSV</button><button id="pcaLoadingsCSV">Download PCA loadings CSV</button></div>';
 const {components,scores}=result,groups=uniq(valid.map(o=>o.g)),hues=uniq(valid.map(o=>o.h)),traces=[];
 for(const g of groups)for(const h of hues){
  const ids=valid.map((o,i)=>o.g===g&&o.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;
  traces.push(scatterMarkerTrace({name:esc(g+(gh?' · '+h:''))+' (n='+ids.length+')',x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),ids:ids.map(i=>valid[i].id),idKey:'fedRecording',marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.75},hovertemplate:'%{text}<br>PC1: %{x:.3f}<br>PC2: %{y:.3f}<extra>%{fullData.name}</extra>'}));
 }
 $('pcaScores').dataset.helpMetric='PCA_PC2';$('pcaScores').dataset.helpXMetric='PCA_PC1';
 pcaScorePlot('pcaScores',traces,components,labels=>({height:400,margin:{l:65,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:labels[0],showgrid:false,zeroline:true,automargin:true},yaxis:{title:labels[1],showgrid:false,zeroline:true,automargin:true}}));
 const loadings=pcaLoadingRows(ms,components);
 $('pcaLoadings').dataset.helpXMetric='PCA_loadings';
 plot('pcaLoadings',pcaLoadingTraces(loadings,axisLabel,['#80b9ed','#3268b5']),'Loading coefficient','',{height:400,barmode:'group',margin:{l:115,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:'Loading coefficient',range:[-1,1],zeroline:true,showgrid:false},yaxis:{automargin:true,showgrid:false}});
 bind('pcaScoresCSV',()=>save('FEDViz_PCA_scores',pcaScoreRows(valid,result,o=>({filename:o.id,Mouse_ID:o.mouseID,Group:o.g,Secondary_group:o.h}))));
 bind('pcaLoadingsCSV',()=>save('FEDViz_PCA_loadings',loadings.map(o=>({...o,PC1_explained_pct:components[0].variance,PC2_explained_pct:components[1].variance}))));
}

