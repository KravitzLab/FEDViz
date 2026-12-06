// Cross-task beta: one observation per explicitly identified mouse.
let crossPCAGroup='Group';
let crossTaskMode='Correlations',crossTaskPicked=null,crossTaskPair=null,crossTaskData=null,crossTaskSelected=null;
function crossSelectedTasks(){const options=crossTaskProtocols();return crossTaskSelected===null?options:options.filter(p=>crossTaskSelected.has(p))}
function toggleCrossTask(task){if(!crossTaskProtocols().includes(task))return;if(crossTaskSelected===null)crossTaskSelected=new Set(crossTaskProtocols());if(crossTaskSelected.has(task))crossTaskSelected.delete(task);else crossTaskSelected.add(task);render()}
function crossTaskProtocols(){return [...protocolCounts().keys()].filter(p=>['BEAM','FR1','PR1','PRExp','FREE_FEED'].includes(p)||(/^Bandit/i.test(p)&&(!p.startsWith('Bandit mixed')||approvedMixed.has(p)))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
// Generated IDs are visible in Load Key but need an explicit opt-in for cross-task matching.
let crossAllowInferred=true;
function crossMouseID(f,allowInferred=crossAllowInferred){const m=String(f.meta.Mouse_ID||'').trim(),id=String(f.meta.id||'').trim();return m&&m!==f.generatedMouseID?m:id||(allowInferred?m:'')}

function crossMerge(tasks){
 const mice=new Map(),coverage=[];
 for(const {task,records,total} of tasks){const by=new Map();let missing=0,duplicates=0,inferred=0;
  for(const r of records){if(r.inferred)inferred++;if(!r.id){missing++;continue}if(!by.has(r.id))by.set(r.id,[]);by.get(r.id).push(r)}
  let retained=0;
  for(const [id,a] of by){if(a.length!==1){duplicates++;continue}const r=a[0];if(!mice.has(id))mice.set(id,{id,groups:new Set(),metadata:{},tasks:new Set(),v:{},sources:{}});const m=mice.get(id);if(r.group)m.groups.add(r.group);for(const [k,v] of Object.entries(r.meta||{})){if(!String(v??'').trim())continue;if(!Object.hasOwn(m.metadata,k))Object.defineProperty(m.metadata,k,{value:new Set(),enumerable:true});m.metadata[k].add(String(v).trim())}m.tasks.add(task);m.sources[task]=r.filename;for(const [k,v] of Object.entries(r.v))if(finite(v))m.v[task+' · '+k]=v;retained++}
  coverage.push({Task:task,Loaded:total,'After QC/filters':records.length,'Unique mice':retained,'Missing usable ID':missing,'Inferred IDs used':inferred,'Duplicate IDs omitted':duplicates});
 }
 const rows=[...mice.values()].map(m=>({...m,group:m.groups.size===1?[...m.groups][0]:m.groups.size>1?'Conflicting groups':'Unassigned'})).sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
 return {rows,coverage,metrics:uniq(rows.flatMap(r=>Object.keys(r.v)))};
}
function crossTaskCollect(){
 const original={protocol:selectedProtocol,settings:captureProtocolSettings(),qc:{...qc},gx,gh,autoGroup,autoSex,view,banditSwitchMin,alignmentDatasetRows,alignmentDatasetProtocol};
 const tasks=[],selectedTasks=crossSelectedTasks();
 try{for(const task of selectedTasks){
  selectedProtocol=task;
  const p=task===original.protocol?original.settings:Object.hasOwn(protocolSettings,task)?protocolSettings[task]:null;
  Object.assign(slice,sliceDefaults,p?.slice||{});Object.assign(qc,qcDefaults,{trials:p?.trials??0,hours:p?.hours??0,excludeRTC:original.qc.excludeRTC});
  gx=p?.gx||'Group';gh=p?.gh||'';autoGroup=p?.autoGroup??true;autoSex=p?.autoSex??false;circLightsOff=p?.circLightsOff??18;
  invalidateMetadataMetrics();resetColorLookup();qc.switches=selectedSwitchMinimum();
  const fs=selectedFiles();if(autoGroup)gx=defaultGroup(fs);if(autoSex)gh=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean)).size>1?'Sex':'';
  if(!p){Object.assign(slice,{syncMode:'None',syncManual:true,mode:'All data'});}else applyDefaultSynchronization(fs);view='Stats';const retained=analyzed();
  const values=task==='BEAM'?retained.map(f=>({f,v:beamStatsValues(f)})):correlationMetricRows(retained);
  const keys=new Set([...corePlotMetrics,...Object.keys(correlationExtraLabels),'BEAM_activity_Light','BEAM_activity_Dark','BEAM_inactivity_Light','BEAM_inactivity_Dark','BEAM_cosinor_mesor','BEAM_cosinor_range','BEAM_cosinor_R2']);
  tasks.push({task,total:task==='BEAM'?beamSourceGroups(fs).length:fs.length,records:values.map(({f,v})=>({id:crossMouseID(f),inferred:!!crossMouseID(f)&&!crossMouseID(f,false),group:String(f.meta.Group||'').trim(),filename:f.name,meta:f.meta,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_')||k.startsWith('PRExp_'))&&!/peak_ZT|lights_off/.test(k)))}))});
 }}finally{selectedProtocol=original.protocol;Object.assign(slice,original.settings.slice);Object.assign(qc,original.qc);gx=original.gx;gh=original.gh;autoGroup=original.autoGroup;autoSex=original.autoSex;circLightsOff=original.settings.circLightsOff;view=original.view;banditSwitchMin=original.banditSwitchMin;alignmentDatasetRows=original.alignmentDatasetRows;alignmentDatasetProtocol=original.alignmentDatasetProtocol;invalidateMetadataMetrics();resetColorLookup()}
 return crossMerge(tasks);
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
function crossTaskView(){
 const d=crossTaskData=crossTaskCollect();const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 const taskNames=crossSelectedTasks();
 const overlap=taskNames.flatMap((a,i)=>taskNames.slice(i+1).map(b=>({Task:a,'Compared with':b,'Matched Mouse IDs':d.rows.filter(r=>r.tasks.has(a)&&r.tasks.has(b)).length})));

 $('summary').textContent=d.rows.length+' unique mice · '+shared+' matched across tasks';
 const defaults=['Total_pellets','Accuracy','Learning_index_pp_per_100_trials','MedianBreakPoint','PRExp_median_breakpoint_FR','Meal_pct_outside','BEAM_activity_Dark'];
 if(crossTaskPicked===null)crossTaskPicked=new Set(d.metrics.filter(m=>defaults.includes(m.split(' · ')[1])));
 const body=$('body');body.innerHTML='<h2>Cross-task analysis <small style="color:var(--mute)">Beta</small></h2><p class="stats-compact-note">Exact Mouse_ID matching; repeated IDs within FED tasks are omitted. Inferred IDs are included by default; verify them against the Key before interpreting results. Eligible BEAM files are combined per mouse. Each task uses its own saved filters and QC settings; tasks without saved settings use all data without clock alignment. Group labels use the Key Group column.</p>'+ '<label style="display:flex;align-items:center;gap:6px;margin:8px 0"><input type="checkbox" id="crossAllowInferred" '+(crossAllowInferred?'checked':'')+'> Use inferred Mouse IDs from Load Key (verify identities before interpreting results)</label>'+table(d.coverage)+'<details '+(shared<10?'open':'')+'><summary>Mouse ID overlap between tasks</summary>'+table(overlap)+'<p class="stats-compact-note">IDs must match exactly across tasks. Review Mouse_ID in Load Key if overlap is low.</p></details><div class="actions" style="margin:12px 0"><button id="crossExport">Download merged metrics CSV</button><label><input type="radio" name="crossMode" value="Correlations" '+(crossTaskMode==='Correlations'?'checked':'')+'> Correlations</label><label><input type="radio" name="crossMode" value="Discovery" '+(crossTaskMode==='Discovery'?'checked':'')+'> Discovery</label><label><input type="radio" name="crossMode" value="PCA" '+(crossTaskMode==='PCA'?'checked':'')+'> PCA</label></div><div id="crossResult"></div>';
 $('crossAllowInferred').onchange=e=>{crossAllowInferred=e.target.checked;crossTaskPicked=null;render()};
 $('crossExport').disabled=!d.rows.length;$('crossExport').onclick=()=>crossTaskExport(d);
 body.querySelectorAll('[name="crossMode"]').forEach(b=>b.onchange=()=>{crossTaskMode=b.value;crossTaskDraw(d)});
 const panel=$('analysisFilters');panel.innerHTML='<h3>Cross-task metrics</h3><div class="actions"><button type="button" id="crossSelectAll" class="metric-bulk-action" style="font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585">Select all</button><button type="button" id="crossAllTasks">All tasks</button><button type="button" id="crossTopBehavior">Top 10 behavioral pairs</button><button type="button" id="crossClear" class="metric-bulk-action" style="font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585">Clear all</button></div>'+crossSelectedTasks().map(t=>'<details open><summary>'+esc(t)+'</summary><div class="metric-scroll">'+d.metrics.filter(m=>m.startsWith(t+' · ')).map(m=>'<label><input type="checkbox" data-cross="'+d.metrics.indexOf(m)+'" '+(crossTaskPicked.has(m)?'checked':'')+'> '+esc(axisLabel(m.slice(t.length+3)))+'</label>').join('')+'</div></details>').join('');
 panel.querySelectorAll('[data-cross]').forEach(b=>b.onchange=()=>{const m=d.metrics[+b.dataset.cross];if(b.checked)crossTaskPicked.add(m);else crossTaskPicked.delete(m);crossTaskDraw(d)});
 $('crossSelectAll').onclick=()=>{for(const m of d.metrics)crossTaskPicked.add(m);panel.querySelectorAll('[data-cross]').forEach(b=>b.checked=true);crossTaskDraw(d)};
 $('crossAllTasks').onclick=()=>{crossTaskSelected=null;crossTaskPicked=null;render()};
 $('crossTopBehavior').onclick=()=>{crossTaskMode='Discovery';discoveryOptions.behaviorOnly=true;discoveryOptions.crossOnly=true;discoveryOptions.top=10;discoveryOptions.combinedTop=true;crossTaskPicked=new Set(d.metrics.filter(crossBehaviorMetric));body.querySelector('[name="crossMode"][value="Discovery"]').checked=true;panel.querySelectorAll('[data-cross]').forEach(b=>b.checked=crossTaskPicked.has(d.metrics[+b.dataset.cross]));crossTaskDraw(d)};
 $('crossClear').onclick=()=>{for(const m of d.metrics)crossTaskPicked.delete(m);panel.querySelectorAll('[data-cross]').forEach(b=>b.checked=false);crossTaskDraw(d)};
 crossTaskDraw(d);
}
// Greedy complete-case recovery, with a two-metric fallback if greedy removal fails.
function crossPCASelection(allRows,requested){
 const eligible=(rows,m)=>{const a=rows.map(r=>r.v[m]).filter(finite);return a.length>=3&&a.some(v=>v!==a[0])};
 const base=requested.filter(m=>eligible(allRows,m)),complete=keys=>allRows.filter(r=>keys.every(m=>finite(r.v[m])));
 let keys=[...base],rows=[],result=null;
 const tryFit=(rs,ks)=>{if(rs.length<3||ks.length<2)return null;try{return computePCA(rs.map(r=>ks.map(m=>r.v[m])))}catch(e){return null}};
 while(keys.length>=2){
  rows=complete(keys);
  if(rows.length>=3){
   const varying=keys.filter(m=>eligible(rows,m));if(varying.length<keys.length){keys=varying;continue}
   result=tryFit(rows,keys);if(result)break;
   // A rank-one matrix cannot become rank two by merely deleting complete columns.
   break;
  }
  if(keys.length===2)break;
  const candidates=keys.map(m=>({m,n:complete(keys.filter(k=>k!==m)).length,coverage:allRows.filter(r=>finite(r.v[m])).length}));
  candidates.sort((a,b)=>b.n-a.n||a.coverage-b.coverage||a.m.localeCompare(b.m));
  keys=keys.filter(m=>m!==candidates[0].m);
 }
 if(!result){
  let best=null;
  for(let i=0;i<base.length;i++)for(let j=0;j<i;j++){
   const ks=[base[j],base[i]],rs=complete(ks);if(rs.length<3||best&&rs.length<=best.rows.length)continue;
   const fit=tryFit(rs,ks);if(fit)best={keys:ks,rows:rs,result:fit};
  }
  if(best){({keys,rows,result}=best);
   // Add back any compatible columns without sacrificing the recovered cohort.
   for(const m of base)if(!keys.includes(m)&&rows.every(r=>finite(r.v[m]))&&eligible(rows,m)){
    const ks=[...keys,m],fit=tryFit(rows,ks);if(fit){keys=ks;result=fit}
   }
  }
 }
 return {keys,rows,result,dropped:requested.filter(m=>!keys.includes(m))};
}

function crossTaskDraw(d){
 const el=$('crossResult');el.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));el.replaceChildren();
 if(crossSelectedTasks().length<2){el.textContent='Select at least two tasks to compare.';return}const ms=d.metrics.filter(m=>crossTaskPicked.has(m));if(ms.length<2){el.textContent='Select at least two metrics.';return}
 if(crossTaskMode==='Discovery'){crossDiscovery(d,ms,el);return}
 if(crossTaskMode==='PCA'){
  const {keys,rows,result:p,dropped}=crossPCASelection(d.rows,ms);
  if(!p){el.textContent='PCA unavailable: no two selected nonconstant, independent metrics share at least three complete mice.';return}
  const warning=dropped.length?'<p class="circadian-duration-warning" role="status" title="'+esc(dropped.map(crossLabel).join(' · '))+'">Warning: '+dropped.length+' of '+ms.length+' selected metrics dropped to enable PCA. <button type="button" id="crossPCADropped" style="font-size:11px">View dropped metrics</button></p>':'';
  el.innerHTML=warning+'<p class="stats-compact-note">Z-scored complete-case PCA · '+rows.length+' of '+d.rows.length+' mice · '+keys.length+' metrics.</p><div class="pca-grid">'+plotDiv('crossScores')+plotDiv('crossLoadings')+'</div><div class="actions"><button id="crossPCAScores">Download scores CSV</button><button id="crossPCALoadings">Download loadings CSV</button></div>';
  if(dropped.length)$('crossPCADropped').onclick=()=>appAlert('Metrics omitted from PCA:\\n\\n'+dropped.map(crossLabel).join('\\n'));
  const fields=uniq(['Group',...rows.flatMap(r=>Object.keys(r.metadata||{}))]).filter(k=>! /^(id|mouse_id|filename|file|exclude|session_type|match_status)$/i.test(k));if(!fields.includes(crossPCAGroup)&&crossPCAGroup!=='')crossPCAGroup='Group';const groupValue=r=>{if(!crossPCAGroup)return 'All mice';if(crossPCAGroup==='Group')return r.group;const v=r.metadata?.[crossPCAGroup];return v?.size===1?[...v][0]:v?.size>1?'Conflicting assignments':'Unassigned'};
  const controls=document.createElement('div');controls.className='actions';controls.innerHTML='<label>Color by '+sel('crossPCAGroup',['',...fields],crossPCAGroup)+'</label>';el.prepend(controls);$('crossPCAGroup').options[0].textContent='All mice';$('crossPCAGroup').onchange=e=>{crossPCAGroup=e.target.value;crossTaskDraw(d)};
  const scores=rows.map((r,i)=>({Mouse_ID:r.id,Group:r.group,Color_by:crossPCAGroup||'All mice',Color_group:groupValue(r),PC1:p.scores[i][0],PC2:p.scores[i][1]})),loads=keys.map((m,i)=>({Metric:m,PC1:p.components[0].weights[i],PC2:p.components[1].weights[i]})).sort((a,b)=>b.PC1**2+b.PC2**2-a.PC1**2-a.PC2**2);
  plot('crossScores',uniq(scores.map(r=>r.Color_group)).map(g=>{const a=scores.filter(r=>r.Color_group===g);return {type:'scatter',mode:'markers',name:esc(g)+' (n='+a.length+')',showlegend:true,x:a.map(r=>r.PC1),y:a.map(r=>r.PC2),text:a.map(r=>esc(r.Mouse_ID)),customdata:a.map(r=>({mouseID:r.Mouse_ID})),marker:{color:color(g),size:8},hovertemplate:'%{text}<br>PC1 %{x:.3g} · PC2 %{y:.3g}<extra></extra>'}}),'PC1 ('+p.components[0].variance.toFixed(1)+'%)','PC2 ('+p.components[1].variance.toFixed(1)+'%)',{height:400,showlegend:true,legend:{orientation:'h',x:.5,xanchor:'center',y:1.08,yanchor:'bottom'}});
  const top=loads.slice(0,8).reverse();plot('crossLoadings',['PC1','PC2'].map(k=>({type:'bar',orientation:'h',name:k,x:top.map(r=>r[k]),y:top.map(r=>esc(crossLabel(r.Metric)))})),'Loading coefficient','',{height:400,barmode:'group',margin:{l:165,r:10,t:35,b:50},yaxis:{automargin:true}});
  $('crossPCAScores').onclick=()=>save('FEDViz_cross_task_PCA_scores',scores);$('crossPCALoadings').onclick=()=>save('FEDViz_cross_task_PCA_loadings',loads);return;
 }
 const pairs=[];for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){const a=ms[j],b=ms[i],rows=d.rows.filter(r=>finite(r.v[a])&&finite(r.v[b])),fit=correlationFit(rows.map(r=>r.v[a]),rows.map(r=>r.v[b]));pairs.push({i,j,a,b,rows,fit,r:fit?Math.sign(fit.slope)*Math.sqrt(fit.r2):NaN})}
 el.innerHTML='<p class="stats-compact-note">Pearson correlations · pairwise available mice · uncorrected p-values. Select a cell to inspect.</p><div class="corr-heat-layout"><div class="corr-heat-main"><div id="crossHeat" class="corr-heat-scroll"></div><button id="crossPairsCSV">Download correlations CSV</button></div><aside class="corr-preview-side">'+plotDiv('crossScatter')+'</aside></div>';
 const t=document.createElement('table');t.className='corr-heat-table';t.style.tableLayout='fixed';const foot=t.createTFoot().insertRow();foot.append(document.createElement('th'));for(const m of ms){const th=document.createElement('th');th.textContent=crossLabel(m);th.title=m;th.style.cssText='writing-mode:vertical-rl;transform:rotate(180deg);height:130px;white-space:nowrap';foot.append(th)}
 const show=p=>{crossTaskPair=[p.a,p.b];const traces=uniq(p.rows.map(r=>r.group)).map(g=>{const a=p.rows.filter(r=>r.group===g);return {type:'scatter',mode:'markers',name:esc(g),x:a.map(r=>r.v[p.a]),y:a.map(r=>r.v[p.b]),text:a.map(r=>esc(r.id)),customdata:a.map(r=>({mouseID:r.id})),marker:{color:color(g),size:8},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra></extra>'}});if(p.fit){const x=p.rows.map(r=>r.v[p.a]),lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(x=>p.fit.intercept+p.fit.slope*x),showlegend:false,line:{color:'#8993a1'}})}plot('crossScatter',traces,crossLabel(p.a),crossLabel(p.b),{height:400,title:{text:'n='+p.rows.length+(p.fit?' · r='+p.r.toFixed(2)+' · p '+(p.fit.p<.001?'<0.001':p.fit.p.toFixed(3)):' · insufficient variation'),font:{size:12}}})};
 for(let i=0;i<ms.length;i++){const tr=t.createTBody().insertRow(),th=document.createElement('th');th.textContent=crossLabel(ms[i]);th.title=ms[i];tr.append(th);for(let j=0;j<ms.length;j++){const td=tr.insertCell();if(j>i){td.style.visibility='hidden';continue}if(i===j){td.textContent='—';continue}const p=pairs.find(p=>p.i===i&&p.j===j),b=document.createElement('button');b.className='corr-heat-cell';b.textContent=finite(p.r)?p.r.toFixed(2):'NA';b.title='n='+p.rows.length;b.onclick=()=>show(p);if(finite(p.r)){const end=p.r<0?[53,107,176]:[182,75,75];b.style.background='rgb('+end.map(x=>Math.round(245+(x-245)*Math.abs(p.r))).join(',')+')';b.style.color=Math.abs(p.r)>.68?'white':'#182333'}td.append(b)}}
 $('crossHeat').append(t);$('crossPairsCSV').onclick=()=>save('FEDViz_cross_task_correlations',pairs.map(p=>({Metric_X:p.a,Metric_Y:p.b,n:p.rows.length,r:p.r,p:p.fit?.p??NaN,P_adjustment:'None'})));const chosen=pairs.find(p=>crossTaskPair?.[0]===p.a&&crossTaskPair?.[1]===p.b)||pairs.filter(p=>finite(p.r)).sort((a,b)=>Math.abs(b.r)-Math.abs(a.r))[0]||pairs[0];if(chosen)show(chosen);
}

 // Discovery uses pairwise fixed complete cases and Holm correction over the entire tested family.
function crossBehaviorMetric(m){
 const k=m.split(' · ')[1]||'';
 if(k.startsWith('BEAM_'))return /^BEAM_(activity|inactivity|cosinor_(mesor|range|R2))/.test(k);
 return !/weight|temperature|humidity|pressure|battery|lux|coverage|recording_hours|observed_hours|missing_hours|duration_hours|lights_off/i.test(k);
}
let discoveryOptions={min:10,top:10,crossOnly:true,within:true,B:1000,significant:false,behaviorOnly:true,combinedTop:false};
function discoveryR(x,y,blocks){
 let xx=0,yy=0,xy=0;for(const ix of blocks){let a=0,b=0;for(const i of ix){a+=x[i];b+=y[i]}a/=ix.length;b/=ix.length;for(const i of ix){const u=x[i]-a,v=y[i]-b;xx+=u*u;yy+=v*v;xy+=u*v}}
 return xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):NaN;
}
function discoveryPairs(d,ms,o){
 const pairs=[];for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){
 const a=ms[j],b=ms[i];if(o.behaviorOnly&&(!crossBehaviorMetric(a)||!crossBehaviorMetric(b)))continue;if(o.crossOnly&&a.split(' · ')[0]===b.split(' · ')[0])continue;
 const matched=d.rows.filter(r=>finite(r.v[a])&&finite(r.v[b])&&(!o.within||!['Conflicting groups','Unassigned',''].includes(r.group)));
 let rows=matched;
 if(o.within){
  const counts=new Map();for(const row of matched)counts.set(row.group,(counts.get(row.group)||0)+1);
  rows=matched.filter(row=>counts.get(row.group)>1);
 }
 if(rows.length<o.min)continue;
 const x=rows.map(r=>r.v[a]),y=rows.map(r=>r.v[b]),g=new Map();rows.forEach((r,i)=>{const k=o.within?r.group:'All';if(!g.has(k))g.set(k,[]);g.get(k).push(i)});const blocks=[...g.values()];
 if(rows.length-blocks.length<2)continue;const r=discoveryR(x,y,blocks);if(finite(r))pairs.push({a,b,rows,x,y,blocks,r});
 }return pairs;
}
function discoveryHolm(pairs){const sorted=[...pairs].sort((a,b)=>a.p-b.p);let prev=0;sorted.forEach((p,i)=>{prev=Math.max(prev,Math.min(1,p.p*(sorted.length-i)));p.adjusted=prev});return pairs}
function discoveryRng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function discoveryPermutation(p,B,rng){
 // Fixed complete-case membership, shuffle y within each group; centered sums of squares are invariant.
 const x=p.x.slice(),y=p.y.slice();let xx=0,yy=0;
 for(const ix of p.blocks){const a=ix.reduce((s,i)=>s+x[i],0)/ix.length,b=ix.reduce((s,i)=>s+y[i],0)/ix.length;for(const i of ix){x[i]-=a;y[i]-=b;xx+=x[i]*x[i];yy+=y[i]*y[i]}}
 const denom=Math.sqrt(xx*yy),target=Math.abs(p.r)-1e-12;let hits=0;
 for(let k=0;k<B;k++){for(const ix of p.blocks)for(let j=ix.length-1;j>0;j--){const z=Math.floor(rng()*(j+1)),a=ix[j],b=ix[z],v=y[a];y[a]=y[b];y[b]=v}let dot=0;for(let i=0;i<x.length;i++)dot+=x[i]*y[i];if(Math.abs(dot/denom)>=target)hits++}
 return (hits+1)/(B+1);
}
function discoveryGroupValue(row,field){
 if(field==='Group')return row.group;
 const values=row.metadata?.[field];
 return values?.size===1?[...values][0]:values?.size>1?'Conflicting groups':'Unassigned';
}
function crossDiscovery(d,ms,el){
 const o=discoveryOptions;
 const fields=['Group',...uniq(d.rows.flatMap(r=>Object.keys(r.metadata||{}))).filter(k=>k!=='Group'&&d.rows.some(r=>r.metadata?.[k]?.size===1))];
 if(!fields.includes(o.groupField))o.groupField=fields.includes(gx)?gx:fields.includes('Genotype')&&d.rows.every(r=>r.group==='Unassigned')?'Genotype':'Group';
 const grouped=()=>({...d,rows:d.rows.map(r=>({...r,group:discoveryGroupValue(r,o.groupField)}))});
 el.innerHTML='<div class="actions" style="flex-wrap:wrap;gap:12px"><label>Minimum mice <select id="discMin">'+[5,10,15,20,30].map(n=>'<option '+(n===o.min?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label>Top results <select id="discTop">'+[5,10,20,50].map(n=>'<option '+(n===o.top?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label><input type="checkbox" id="discBehavior" '+(o.behaviorOnly?'checked':'')+'> Behavioral metrics only</label><label><input type="checkbox" id="discCombined" '+(o.combinedTop?'checked':'')+'> Rank by |r|</label><label><input type="checkbox" id="discCross" '+(o.crossOnly?'checked':'')+'> Different tasks only</label><label><input type="checkbox" id="discWithin" '+(o.within?'checked':'')+'> Control for </label><select id="discGroup" aria-label="Grouping variable">'+fields.map(k=>'<option value="'+esc(k)+'" '+(k===o.groupField?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></div><div class="actions" style="flex-wrap:wrap;gap:12px"><label>Permutations <select id="discB">'+[1000,10000,100000].map(n=>'<option '+(n===o.B?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button id="discRun">Run permutation tests</button><button id="discCancel" hidden>Cancel</button><label><input type="checkbox" id="discSig" disabled> Adjusted p ≤ 0.05 only</label><button id="discExport">Download ranked CSV</button></div><p id="discStatus" class="stats-compact-note" role="status"></p><div class="corr-heat-layout"><div id="discRanks"></div><aside>'+plotDiv('discScatter')+'</aside></div><details><summary>Methods</summary><p>Pearson r across matched mice; controlling for the selected metadata field centers both variables within each group and excludes unassigned/conflicting groups and groups with only one complete mouse for that pair. The minimum and reported n use the remaining mice. Each pair uses its own complete mice. Two-sided permutation tests shuffle one variable among those mice (within the selected group when enabled); plus-one p-values, fixed seed 2026, Holm adjustment over every eligible selected pair, not just displayed results. Holm controls family-wise error without assuming independent tests. No causal inference; results are exploratory. Group adjustment removes group mean differences, not other confounders.</p></details>';
 const root=$('discRanks'),status=$('discStatus'),run=$('discRun'),cancel=$('discCancel'),sig=$('discSig');let pairs=[],tested=false,running=false,stopped=false,chosen=null;
 const fmtP=x=>finite(x)?(x<.001?x.toExponential(2):x.toFixed(3)):'—';
 function show(p){chosen=p;const centered=(v)=>{const z=v.slice();if(o.within)for(const ix of p.blocks){const m=mean(ix.map(i=>v[i]));for(const i of ix)z[i]-=m}return z};const x=centered(p.x),y=centered(p.y),traces=uniq(p.rows.map(r=>r.group)).map(g=>{const ix=p.rows.map((r,i)=>r.group===g?i:-1).filter(i=>i>=0);return {type:'scatter',mode:'markers',name:esc(g),x:ix.map(i=>x[i]),y:ix.map(i=>y[i]),text:ix.map(i=>esc(p.rows[i].id)),customdata:ix.map(i=>({mouseID:p.rows[i].id})),marker:{color:color(g),size:8},hovertemplate:'%{text} · %{x:.3g}, %{y:.3g}<extra></extra>'}});const mx=mean(x),my=mean(y),den=x.reduce((s,v)=>s+(v-mx)**2,0),slope=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/den,lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>my+slope*(v-mx)),showlegend:false,line:{color:'#8993a1'}});plot('discScatter',traces,crossLabel(p.a)+(o.within?' (centered)':''),crossLabel(p.b)+(o.within?' (centered)':''),{height:400,title:{text:'r='+p.r.toFixed(3)+' · n='+p.rows.length+(tested?' · adjusted p='+fmtP(p.adjusted):''),font:{size:12}}})}
 function draw(){const visible=pairs.filter(p=>!o.significant||!tested||p.adjusted<=.05);root.replaceChildren();for(const sign of (o.combinedTop?[0]:[1,-1])){const h=document.createElement('h3');h.textContent=sign===0?'Strongest cross-task relationships':sign===1?'Top positive correlations':'Top negative correlations';root.append(h);const list=visible.filter(p=>!sign||sign*p.r>0).sort((a,b)=>sign?sign*(b.r-a.r):Math.abs(b.r)-Math.abs(a.r)||b.rows.length-a.rows.length).slice(0,o.top);if(!list.length){const p=document.createElement('p');p.textContent='No matching relationships.';root.append(p);continue}const t=document.createElement('table');t.style.width='100%';const header=t.createTHead().insertRow();for(const k of ['Relationship','r','n','Permutation p','Holm p']){const th=document.createElement('th');th.textContent=k;header.append(th)}const tb=t.createTBody();for(const p of list){const tr=tb.insertRow(),td=tr.insertCell(),b=document.createElement('button');b.type='button';b.style.cssText='text-align:left;white-space:normal;background:transparent;border:0;padding:3px;color:inherit;cursor:pointer';b.textContent=crossLabel(p.a)+' × '+crossLabel(p.b);b.onclick=()=>show(p);td.append(b);for(const v of [p.r.toFixed(3),p.rows.length,fmtP(p.p),fmtP(p.adjusted)])tr.insertCell().textContent=v}root.append(t)}
 const best=visible.slice().sort((a,b)=>Math.abs(b.r)-Math.abs(a.r))[0];if(best)show(chosen&&visible.includes(chosen)?chosen:best);else{$('discScatter').replaceChildren();chosen=null}
 status.textContent=(!pairs.length?'No eligible pairs. Check Mouse ID overlap, selected metrics, minimum mice and grouping assignments. ':'')+pairs.length+' eligible pairs'+(tested?' · '+pairs.filter(p=>p.adjusted<=.05).length+' survive Holm correction':' · '+(pairs.length*o.B).toLocaleString()+' pair permutations planned; approximately '+(pairs.reduce((n,p)=>n+p.rows.length,0)*o.B).toLocaleString()+' mouse-level operations')+(tested&&pairs.length/(o.B+1)>.05?' · More permutations may be needed for Holm p ≤ 0.05.':'');}
 function rebuild(){pairs=discoveryPairs(grouped(),ms,o);tested=false;chosen=null;sig.checked=false;sig.disabled=true;o.significant=false;run.disabled=!pairs.length;draw()}
 for(const [id,k] of [['discMin','min'],['discCross','crossOnly'],['discWithin','within'],['discBehavior','behaviorOnly'],['discCombined','combinedTop']])$(id).onchange=e=>{o[k]=e.target.type==='checkbox'?e.target.checked:+e.target.value;rebuild()};
 $('discGroup').onchange=e=>{o.groupField=e.target.value;rebuild()};
 $('discTop').onchange=e=>{o.top=+e.target.value;draw()};$('discB').onchange=e=>{o.B=+e.target.value;rebuild()};sig.onchange=e=>{o.significant=e.target.checked;draw()};
 $('discExport').onclick=()=>save('FEDViz_relationship_discovery',pairs.slice().sort((a,b)=>Math.abs(b.r)-Math.abs(a.r)).map(p=>({Metric_X:p.a,Metric_Y:p.b,n:p.rows.length,r:p.r,Permutation_p:p.p??'',Holm_p:p.adjusted??'',Tested_pairs:pairs.length,Group_centered:o.within,Group_field:o.within?o.groupField:'',Minimum_mice:o.min,Cross_task_only:o.crossOnly,Permutations:tested?o.B:'',Seed:tested?2026:''})));
 cancel.onclick=()=>{stopped=true};run.onclick=async()=>{if(running)return;running=true;stopped=false;tested=false;sig.disabled=true;sig.checked=false;o.significant=false;for(const p of pairs){delete p.p;delete p.adjusted}const controls=['discMin','discTop','discCross','discWithin','discGroup','discB','discRun','discExport','discBehavior','discCombined'];controls.forEach(id=>$(id).disabled=true);cancel.hidden=false;const rng=discoveryRng(2026),B=o.B;
 try{let last=performance.now();for(let i=0;i<pairs.length;i++){if(stopped||!root.isConnected)return;pairs[i].p=discoveryPermutation(pairs[i],B,rng);if(performance.now()-last>35){status.textContent='Testing '+(i+1)+' of '+pairs.length+' pairs…';await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}}if(stopped||!root.isConnected)return;discoveryHolm(pairs);tested=true;sig.disabled=false;draw()}finally{running=false;if(root.isConnected){if(!tested){for(const p of pairs){delete p.p;delete p.adjusted}draw();status.textContent+=' · Cancelled'}controls.forEach(id=>$(id).disabled=false);cancel.hidden=true}}};
 rebuild();
}
