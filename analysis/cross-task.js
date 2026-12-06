// Cross-task beta: one observation per explicitly identified mouse.
let crossAnchorTask=null,crossAnchorMetric=null;
function crossTaskProtocols(){return [...protocolCounts().keys()].filter(p=>['BEAM','FR1','PR1','PRExp','FREE_FEED'].includes(p)||(/^Bandit/i.test(p)&&(!p.startsWith('Bandit mixed')||approvedMixed.has(p)))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
// Generated IDs are visible in Load Key but need an explicit opt-in for cross-task matching.
let crossAllowInferred=true;
function crossMouseID(f,allowInferred=crossAllowInferred){return resolveMouseIdentity(f,{allowInferred}).id}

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
 const original=captureTemporaryProtocolState();
 const tasks=[],selectedTasks=crossTaskProtocols();
 try{for(const task of selectedTasks){
  selectedProtocol=task;
  const p=task===original.protocol?original.settings:savedProtocolSettings(task);
  applyProtocolSettings(p,true);qc.excludeRTC=original.qc.excludeRTC;
  invalidateMetadataMetrics();resetColorLookup();qc.switches=selectedSwitchMinimum();
  const fs=selectedFiles();if(autoGroup)gx=defaultGroup(fs);if(autoSex)gh=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean)).size>1?'Sex':'';
  if(!p){Object.assign(slice,{syncMode:'None',syncManual:true,mode:'All data'});}else applyDefaultSynchronization(fs);view='Stats';const retained=analyzed();
  const values=task==='BEAM'?retained.map(f=>({f,v:beamStatsValues(f)})):correlationMetricRows(retained);
  const keys=new Set(crossTaskMetricNames());
  tasks.push({task,total:task==='BEAM'?beamSourceGroups(fs).length:fs.length,records:values.map(({f,v})=>({id:crossMouseID(f),inferred:!!crossMouseID(f)&&!crossMouseID(f,false),group:String(f.meta.Group||'').trim(),filename:f.name,meta:f.meta,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_')||k.startsWith('PRExp_'))&&!/peak_ZT|lights_off/.test(k)))}))});
 }}finally{restoreTemporaryProtocolState(original)}
 return crossMerge(tasks);
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
const discoveryRemoved=new Set();
function resetCrossTaskDatasetState(){crossAnchorTask=null;crossAnchorMetric=null;discoveryRemoved.clear()}
function crossBehaviorMetric(m){return isBehavioralMetric(m.split(' · ')[1]||'')}
function anchorCorrelations(d,anchor,min=5){
 if(!anchor||!crossBehaviorMetric(anchor))return [];
 const task=anchor.split(' · ')[0];
 return d.metrics.filter(m=>m.split(' · ')[0]!==task&&crossBehaviorMetric(m)).flatMap(m=>{
  const rows=d.rows.filter(r=>finite(r.v[anchor])&&finite(r.v[m]));
  if(rows.length<min)return [];
  const fit=correlationFit(rows.map(r=>r.v[anchor]),rows.map(r=>r.v[m]));
  return fit&&finite(fit.r2)?[{a:anchor,b:m,rows,fit}]:[];
 }).sort((a,b)=>b.fit.r2-a.fit.r2||b.rows.length-a.rows.length||a.b.localeCompare(b.b));
}
function crossTaskView(){
 const d=crossTaskCollect(),metrics=d.metrics.filter(crossBehaviorMetric),tasks=uniq(metrics.map(m=>m.split(' · ')[0]));
 const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 $('summary').textContent=d.rows.length+' unique mice · '+shared+' matched across tasks';
 $('analysisFilters').replaceChildren();
 const body=$('body');
 body.innerHTML='<h2>Cross-task discovery</h2><p>Choose a metric to discover its relationships with other tasks.</p><div class="actions"><label>Task <select id="crossAnchorTask"></select></label><label>Metric <select id="crossAnchorMetric"></select></label><button id="discRestore" type="button">Restore removed</button><button id="discExport" type="button">Download correlations CSV</button></div><p id="discStatus" class="stats-compact-note"></p><div id="discRanks" class="discovery-grid"></div><details><summary>Matching and methods</summary><p>Exact Mouse_ID matching; inferred IDs included (verify in Load Key). Repeated IDs within FED tasks are omitted; eligible BEAM files are combined per mouse. Each task uses its own saved filters and QC settings. Pearson correlations use pairwise available mice (minimum 5), excluding constant and nonbehavioral metrics. R² is pooled across groups; group differences can drive correlations. Results are exploratory, not corrected for multiple comparisons.</p>'+table(d.coverage)+'</details>';
 const taskSelect=$('crossAnchorTask'),metricSelect=$('crossAnchorMetric'),root=$('discRanks');
 const options=(el,values,label)=>{el.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=label(v);el.append(o)}};
 options(taskSelect,tasks,t=>t);
 if(!tasks.includes(crossAnchorTask))crossAnchorTask=tasks[0]||null;
 taskSelect.value=crossAnchorTask||'';
 function chooseMetric(){const ms=metrics.filter(m=>m.startsWith(crossAnchorTask+' · '));options(metricSelect,ms,m=>axisLabel(m.slice(crossAnchorTask.length+3)));if(!ms.includes(crossAnchorMetric))crossAnchorMetric=ms[0]||null;metricSelect.value=crossAnchorMetric||''}
 const key=p=>JSON.stringify([p.a,p.b]);
 function draw(){
  root.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));root.replaceChildren();
  const pairs=anchorCorrelations(d,crossAnchorMetric),visible=pairs.filter(p=>!discoveryRemoved.has(key(p)));
  $('discStatus').textContent=visible.length+' of '+pairs.length+' eligible correlations · ranked by R² · minimum 5 matched mice';
  $('discRestore').disabled=visible.length===pairs.length;$('discRestore').textContent='Restore removed ('+(pairs.length-visible.length)+')';
  $('discExport').disabled=!pairs.length;$('discExport').onclick=()=>save('FEDViz_cross_task_discovery',pairs.map(p=>({Metric_X:p.a,Metric_Y:p.b,n:p.rows.length,R2:p.fit.r2,r:Math.sign(p.fit.slope)*Math.sqrt(p.fit.r2),Removed:discoveryRemoved.has(key(p))})));
  if(!visible.length){root.textContent=pairs.length?'All relationships removed.':'No eligible relationships. Check Mouse IDs and available behavioral metrics.';return}
  visible.forEach((p,i)=>{
   const card=document.createElement('section');card.className='discovery-card';card.dataset.metric=p.b;
   const header=document.createElement('div');header.className='discovery-card-header';const rank=document.createElement('strong');rank.textContent=crossLabel(p.b);const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>{discoveryRemoved.add(key(p));draw()};header.append(rank,remove);card.append(header);
   const id='discPlot'+i;card.insertAdjacentHTML('beforeend',plotDiv(id));root.append(card);
   const traces=uniq(p.rows.map(r=>r.group)).map(g=>{const a=p.rows.filter(r=>r.group===g);return {type:'scatter',mode:'markers',name:esc(g),x:a.map(r=>r.v[p.a]),y:a.map(r=>r.v[p.b]),text:a.map(r=>esc(r.id)),customdata:a.map(r=>({mouseID:r.id})),marker:{color:color(g),size:8},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra></extra>'}});
   const x=p.rows.map(r=>r.v[p.a]),lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>p.fit.intercept+p.fit.slope*v),showlegend:false,line:{color:'#8993a1'}});
   plot(id,traces,crossLabel(p.a),crossLabel(p.b),{height:300,margin:{l:65,r:12,t:40,b:70},showlegend:false,title:{text:'R²='+p.fit.r2.toFixed(3)+' · n='+p.rows.length,font:{size:12}}});
  });
 }
 taskSelect.onchange=()=>{crossAnchorTask=taskSelect.value;chooseMetric();draw()};
 metricSelect.onchange=()=>{crossAnchorMetric=metricSelect.value;draw()};
 $('discRestore').onclick=()=>{for(const p of anchorCorrelations(d,crossAnchorMetric))discoveryRemoved.delete(key(p));draw()};
 chooseMetric();draw();
}
