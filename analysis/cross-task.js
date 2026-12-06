// Discovery: one observation per uniquely matched mouse; inferred identity is optional.
let crossAnchorTask=null,crossAnchorMetric=null,crossDiscoveryScope='all',crossDiscoveryAdjustment='pooled',crossAdjustmentField='Group';
const crossDiscoveryCache=new Map();let crossDiscoveryAbort=null;
function crossTaskProtocols(){return [...protocolCounts().keys()].filter(p=>['BEAM','FR1','PR1','PRExp','FREE_FEED'].includes(p)||(/^Bandit/i.test(p)&&(!p.startsWith('Bandit mixed')||approvedMixed.has(p)))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
// Inferred IDs are included by default for compatibility; users can disable them.
let crossAllowInferred=true;
function crossMouseID(f,allowInferred=crossAllowInferred){return resolveMouseIdentity(f,{allowInferred}).id}

function crossMerge(tasks){
 const mice=new Map(),coverage=[];
 for(const {task,records,total} of tasks){const by=new Map();let missing=0,duplicates=0,inferred=0;
  for(const r of records){if(!r.id){missing++;continue}if(!by.has(r.id))by.set(r.id,[]);by.get(r.id).push(r)}
  let retained=0;
  for(const [id,a] of by){if(a.length!==1){duplicates++;continue}const r=a[0];if(!mice.has(id))mice.set(id,{id,groups:new Set(),metadata:{},tasks:new Set(),inferredTasks:new Set(),v:{},sources:{}});const m=mice.get(id);if(r.inferred){inferred++;m.inferredTasks.add(task)}if(r.group)m.groups.add(r.group);for(const [k,v] of Object.entries(r.meta||{})){if(!String(v??'').trim())continue;if(!Object.hasOwn(m.metadata,k))Object.defineProperty(m.metadata,k,{value:new Set(),enumerable:true});m.metadata[k].add(String(v).trim())}m.tasks.add(task);m.sources[task]=r.filename;for(const [k,v] of Object.entries(r.v))if(finite(v))m.v[task+' · '+k]=v;retained++}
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
  const values=correlationMetricRows(retained);
  const keys=new Set(crossTaskMetricNames());
  tasks.push({task,total:task==='BEAM'?beamSourceGroups(fs).length:fs.length,records:values.map(({f,v})=>({id:crossMouseID(f),inferred:!!crossMouseID(f)&&!crossMouseID(f,false),group:String(f.meta.Group||'').trim(),filename:f.name,meta:f.meta,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_')||k.startsWith('PRExp_'))&&!/peak_ZT|lights_off/.test(k)))}))});
 }}finally{restoreTemporaryProtocolState(original)}
 return crossMerge(tasks);
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
function resetCrossTaskDatasetState(){crossAnchorTask=null;crossAnchorMetric=null;crossDiscoveryScope='all';crossDiscoveryAdjustment='pooled';crossAdjustmentField='Group';crossAllowInferred=true;crossDiscoveryCache.clear();crossDiscoveryAbort?.abort();crossDiscoveryAbort=null}
function crossBehaviorMetric(m){return isBehavioralMetric(m.split(' · ')[1]||'')}
function discoveryGroupValue(r,field='Group'){
 if(field==='Group')return (r.groups instanceof Set?r.groups.size===1:!!r.group&&!['Unassigned','Conflicting groups'].includes(r.group))?r.group:'';
 const values=Object.hasOwn(r.metadata||{},field)?r.metadata[field]:null;
 return values instanceof Set&&values.size===1?[...values][0]:'';
}
function discoveryAdjustmentFields(rows){
 return uniq(['Group',...rows.flatMap(r=>Object.keys(r.metadata||{}))]).filter(k=>k==='Group'||(!/^(filename|id|mouse.?id|session.?type|exclude|match.?status|device.?id)$/i.test(k)&&(()=>{const v=rows.map(r=>discoveryGroupValue(r,k)).filter(Boolean);return v.length>=5&&new Set(v).size>=1&&new Set(v).size<=Math.floor(v.length/2)&&!v.every(x=>Number.isFinite(Number(x)))})()));
}
function discoveryBlocks(rows,adjusted,field='Group'){
 if(!adjusted)return [rows.map((_,i)=>i)];
 const by=new Map();rows.forEach((r,i)=>{const g=discoveryGroupValue(r,field);if(!by.has(g))by.set(g,[]);by.get(g).push(i)});
 return [...by.values()];
}
function discoveryPreferenceSnapshot(){return {task:crossAnchorTask,metric:crossAnchorMetric,scope:crossDiscoveryScope,adjustment:crossDiscoveryAdjustment,field:crossAdjustmentField,allowInferred:crossAllowInferred}}
function restoreDiscoveryPreferences(p){
 crossAnchorTask=typeof p?.task==='string'?p.task:null;crossAnchorMetric=typeof p?.metric==='string'?p.metric:null;
 crossDiscoveryScope=['all','within','across'].includes(p?.scope)?p.scope:'all';
 crossDiscoveryAdjustment=p?.adjustment==='group'?'group':'pooled';crossAdjustmentField=typeof p?.field==='string'&&p.field?p.field:'Group';crossAllowInferred=p?.allowInferred!==false;
}
function anchorCorrelations(d,anchor,min=5,scope='all',adjustment='pooled',field='Group'){
 if(!anchor||!crossBehaviorMetric(anchor))return [];
 const task=anchor.split(' · ')[0],adjusted=adjustment==='group';
 return d.metrics.filter(m=>m!==anchor&&crossBehaviorMetric(m)&&(scope==='all'||(scope==='within'?m.split(' · ')[0]===task:m.split(' · ')[0]!==task))).flatMap(m=>{
  let rows=d.rows.filter(r=>finite(r.v[anchor])&&finite(r.v[m]));
  if(adjusted){
   rows=rows.filter(r=>discoveryGroupValue(r,field));
   const counts=new Map();for(const r of rows)counts.set(discoveryGroupValue(r,field),(counts.get(discoveryGroupValue(r,field))||0)+1);
   rows=rows.filter(r=>counts.get(discoveryGroupValue(r,field))>=2);
  }
  const blocks=discoveryBlocks(rows,adjusted,field);
  if(rows.length<min||(adjusted&&rows.length-blocks.length<3))return [];
  const rawX=rows.map(r=>r.v[m]),rawY=rows.map(r=>r.v[anchor]);
  const varies=v=>blocks.some(ix=>ix.some(i=>v[i]!==v[ix[0]]));
  if(!varies(rawX)||!varies(rawY))return [];
  const x=adjusted?correlationCentered(rawX,blocks):rawX,y=adjusted?correlationCentered(rawY,blocks):rawY;
  const line=correlationLine(x,y);if(!line||!finite(line.r))return [];
  const fit={slope:line.slope,intercept:line.intercept,r2:line.r**2};
  const otherTask=m.split(' · ')[0],inferredCount=rows.filter(r=>r.inferredTasks?.has(task)||r.inferredTasks?.has(otherTask)).length;
  return [{a:anchor,b:m,rows,x,y,blocks,fit,inferredCount}];
 }).sort((a,b)=>b.fit.r2-a.fit.r2||b.rows.length-a.rows.length||a.b.localeCompare(b.b));
}
// Both pooled and group-adjusted tests use the same fixed complete cases and exchangeability blocks.
function crossPermutationJob(p){return {x:correlationCentered(p.x,p.blocks),y:correlationCentered(p.y,p.blocks),blocks:p.blocks}}
function crossPermutationP(p,B,rng){const j=crossPermutationJob(p);return crossPermutationKernel(j.x,j.y,j.blocks,B,rng)}
async function crossPermutationResults(jobs,B,active,progress,signal){
 if(!active()||signal.aborted)return null;
 const url=document.querySelector('script[data-discovery-permutation]')?.src;
 if(typeof Worker==='function'&&url){
  let worker;try{worker=new Worker(url)}catch(e){}
  if(worker){
   const result=await new Promise(resolve=>{
    let settled=false,timer;
    const finish=value=>{if(settled)return;settled=true;clearInterval(timer);signal.removeEventListener('abort',cancel);worker.terminate();resolve(value)};
    const cancel=()=>finish(null);
    signal.addEventListener('abort',cancel,{once:true});
    timer=setInterval(()=>{if(!active()||signal.aborted)cancel()},100);
    worker.onmessage=e=>{if(!active()||signal.aborted){cancel();return}if(e.data.type==='progress')progress(e.data.done);else if(e.data.type==='result')finish(e.data.values)};
    worker.onerror=e=>{e.preventDefault();finish(undefined)};
    worker.onmessageerror=()=>finish(undefined);
    try{worker.postMessage({jobs,B,seed:2026})}catch(e){finish(undefined)}
   });
   if(result!==undefined)return result;
  }
 }
 // Compatibility fallback if workers are unavailable: yield between tests.
 const rng=crossPermutationRng(),values=[];
 for(let i=0;i<jobs.length;i++){
  if(!active()||signal.aborted)return null;
  const j=jobs[i];values.push(crossPermutationKernel(j.x,j.y,j.blocks,B,rng));progress(i+1);
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 return values;
}
function discoveryPermutationCacheKey(jobs,B){return JSON.stringify([B,jobs])}
function crossAdjustHolm(pairs){
 const ranked=pairs.slice().sort((a,b)=>a.permutationP-b.permutationP);let previous=0;
 ranked.forEach((p,i)=>{previous=Math.max(previous,Math.min(1,p.permutationP*(ranked.length-i)));p.holmP=previous});
 return pairs;
}
function crossTaskView(){
 crossDiscoveryAbort?.abort();crossDiscoveryAbort=null;
 const d=crossTaskCollect(),metrics=d.metrics.filter(crossBehaviorMetric),tasks=uniq(metrics.map(m=>m.split(' · ')[0]));
 const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 $('summary').textContent='';
 $('analysisFilters').innerHTML='<section class="discovery-settings"><h3>Discovery settings</h3><label for="crossAnchorTask">Outcome task</label><select id="crossAnchorTask"></select><label for="crossAnchorMetric">Outcome metric (Y-axis)</label><select id="crossAnchorMetric"></select><label for="discScope">Search for relationships</label><select id="discScope"><option value="all">All tasks</option><option value="within">Within selected task</option><option value="across">Other tasks only</option></select><label for="discAdjustment">Account for experimental groups</label><select id="discAdjustment"><option value="pooled">Pooled (all mice)</option><option value="group">Group-adjusted (within groups)</option></select><label for="discAdjustmentField">Adjustment variable</label><select id="discAdjustmentField"></select><label class="discovery-inferred-option"><input type="checkbox" id="discInferred" '+(crossAllowInferred?'checked':'')+'> Include inferred Mouse IDs</label><p>Behavioral metrics only · at least 5 matched mice.</p><button id="discExport" type="button" disabled>Download correlations CSV</button></section>';
 const body=$('body');
 body.innerHTML='<div class="discovery-heading"><h2 id="discOutcome">Relationship discovery</h2><small id="discCohort"></small></div><div class="discovery-overview"><div id="discCounts" class="discovery-counts"></div><p id="discWarning"></p><p id="discStatus" class="stats-compact-note" role="status"></p></div><div id="discRanks" class="discovery-grid"></div><details><summary>Matching and methods</summary><p id="discTechnical"></p><p>Exact Mouse_ID matching; inferred IDs are optional and counted for each relationship (verify in Load Key). Repeated IDs within FED tasks are omitted; eligible BEAM files are combined per mouse. Each task uses its own saved filters and QC thresholds; the RTC exclusion preference applies to all tasks. Pairwise available mice (minimum 5); constant and nonbehavioral metrics excluded. Pooled tests shuffle the outcome across mice. Group-adjusted tests subtract each metric’s mean within the selected metadata factor and shuffle only within groups; mice with missing or conflicting group assignments and singleton groups are omitted, and at least three residual degrees of freedom (mice minus groups) are required. Both compare absolute Pearson r (equivalent to R²), use a fixed seed and plus-one permutation p-values. Holm correction covers eligible comparisons for the selected outcome, scope and adjustment, not other settings explored later. Tests assume independent mice exchangeable within permutation blocks. Group differences or other confounders can drive correlations; no causal inference.</p>'+table(d.coverage)+'</details>';
 const taskSelect=$('crossAnchorTask'),metricSelect=$('crossAnchorMetric'),root=$('discRanks'),status=$('discStatus'),warning=$('discWarning'),exportButton=$('discExport'),scopeSelect=$('discScope'),adjustmentSelect=$('discAdjustment'),inferredSelect=$('discInferred'),fieldSelect=$('discAdjustmentField');
 adjustmentSelect.value=crossDiscoveryAdjustment;
 scopeSelect.value=crossDiscoveryScope;scopeSelect.options[2].disabled=tasks.length<2;if(tasks.length<2&&crossDiscoveryScope==='across'){crossDiscoveryScope='all';scopeSelect.value='all'};
 const options=(el,values,label)=>{el.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=label(v);el.append(o)}};
 const adjustmentFields=discoveryAdjustmentFields(d.rows);if(!adjustmentFields.includes(crossAdjustmentField))crossAdjustmentField='Group';options(fieldSelect,adjustmentFields,t=>t);fieldSelect.value=crossAdjustmentField;fieldSelect.disabled=crossDiscoveryAdjustment!=='group';
 options(taskSelect,tasks,t=>t);
 if(!tasks.includes(crossAnchorTask))crossAnchorTask=tasks[0]||null;
 taskSelect.value=crossAnchorTask||'';
 function chooseMetric(){const ms=metrics.filter(m=>m.startsWith(crossAnchorTask+' · '));options(metricSelect,ms,m=>axisLabel(m.slice(crossAnchorTask.length+3)));if(!ms.includes(crossAnchorMetric))crossAnchorMetric=ms[0]||null;metricSelect.value=crossAnchorMetric||''}
 const fmtP=p=>p<.001?p.toExponential(2):p.toFixed(3);
 let generation=0;
 async function draw(){
  crossDiscoveryAbort?.abort();const controller=new AbortController();crossDiscoveryAbort=controller;
  const run=++generation,active=()=>run===generation&&root.isConnected&&!controller.signal.aborted;
  root.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));root.replaceChildren();
  exportButton.disabled=true;
  $('discOutcome').textContent=crossAnchorMetric?'What correlates with '+axisLabel(crossAnchorMetric.slice(crossAnchorMetric.indexOf(' · ')+3))+' in the '+crossAnchorTask+' task?':'Relationship discovery — choose an outcome in the left pane.';
  $('discCohort').textContent=d.rows.length+' mice · '+shared+' matched across tasks';
  $('discTechnical').textContent='';
  $('discCounts').replaceChildren();
  const adjusted=crossDiscoveryAdjustment==='group',pairs=anchorCorrelations(d,crossAnchorMetric,5,crossDiscoveryScope,crossDiscoveryAdjustment,crossAdjustmentField),n=pairs.length,B=Math.max(9999,20*n);
  warning.textContent=n?'This discovery tool examines many relationships in your data at once. In this analysis, we tested '+n+' relationships and expect about '+Number((n*.05).toFixed(1))+' to reach significance by chance alone (uncorrected p ≤ 0.05), even if none are real. Green plots show those that passed a correction for multiple comparisons, but even these should be treated as intriguing possibilities that need to be verified with new data or literature reports. '+(adjusted?'Adjustment removes average differences in '+crossAdjustmentField+', but other factors can still drive relationships.':'Group differences (e.g., chow vs HFD) can make two metrics look related even when they aren’t related within either group. Try Group-adjusted to explore within-group relationships.'):'Choose a task and metric with enough matched mice to explore relationships. Group-adjusted analyses also need sufficient mice with consistent group assignments.';
  if(!n){status.textContent='No eligible relationships. Check Mouse IDs and available behavioral metrics.';return}
  status.textContent='Running permutation tests for '+n+' correlations…';
  const jobs=pairs.map(crossPermutationJob),cacheKey=discoveryPermutationCacheKey(jobs,B);
  let values=crossDiscoveryCache.get(cacheKey);
  if(!values){
   values=await crossPermutationResults(jobs,B,active,done=>{if(active())status.textContent='Testing '+done+' of '+n+' correlations…'},controller.signal);
   if(!values||!active())return;
   if(cacheKey.length<=2000000){
    if(crossDiscoveryCache.size>=8)crossDiscoveryCache.delete(crossDiscoveryCache.keys().next().value);
    crossDiscoveryCache.set(cacheKey,values);
   }
  }
  if(!active())return;
  if(values.some(v=>!finite(v))){status.textContent='A permutation test was not estimable. Review the selected metrics.';return}
  pairs.forEach((p,i)=>p.permutationP=values[i]);
  crossAdjustHolm(pairs);
  const significant=pairs.filter(p=>p.holmP<=.05).length;
  $('discCounts').innerHTML='<span><strong>'+n+'</strong> tested</span><span><strong>'+significant+'</strong> significant after correction</span><span><strong>'+Number((n*.05).toFixed(1))+'</strong> expected by chance (uncorrected)</span>';
  status.textContent=(adjusted?'Adjusted for '+crossAdjustmentField:'Pooled')+' · Ranked by R²';
  $('discTechnical').textContent=B.toLocaleString()+' permutations per comparison · Holm-adjusted p ≤ 0.05. '+(adjusted?'Group adjustment removes average differences between groups, but other factors can still drive relationships.':'Group differences can also drive correlations. Try Group-adjusted to explore relationships within groups.');
  exportButton.disabled=false;
  exportButton.onclick=()=>save('FEDViz_cross_task_discovery',pairs.map(p=>({Metric_X:p.b,Metric_Y:p.a,n:p.rows.length,R2:p.fit.r2,r:Math.sign(p.fit.slope)*Math.sqrt(p.fit.r2),Permutation_p:p.permutationP,Holm_p:p.holmP,Permutations:B,Tested_comparisons:n,Scope:crossDiscoveryScope,Adjustment:crossDiscoveryAdjustment,Adjustment_variable:adjusted?crossAdjustmentField:'',Permutation_blocks:p.blocks.length,Inferred_mouse_IDs:p.inferredCount,Seed:2026})));
  const pending=[];
  for(let i=0;i<pairs.length;i++){
   if(!active())return;const p=pairs[i],sig=p.holmP<=.05,card=document.createElement('section');card.className='discovery-card'+(sig?' discovery-significant':'');card.dataset.metric=p.b;
   const header=document.createElement('div');header.className='discovery-card-header';const label=document.createElement('strong');label.textContent=crossLabel(p.b);const note=document.createElement('span');note.className='discovery-p';note.textContent='Adjusted p = '+fmtP(p.holmP)+(sig?' · significant':'')+(p.inferredCount?' · '+p.inferredCount+' inferred ID'+(p.inferredCount===1?'':'s'):'');note.title='Permutation p = '+fmtP(p.permutationP)+'; Holm-adjusted across '+n+' comparisons; '+p.inferredCount+' of '+p.rows.length+' mice use an inferred ID for a metric in this pair';header.append(label,note);card.append(header);
   const id='discPlot'+i;card.insertAdjacentHTML('beforeend',plotDiv(id));root.append(card);
   const plotGroup=r=>adjusted?discoveryGroupValue(r,crossAdjustmentField):r.group;
   const traces=uniq(p.rows.map(plotGroup)).map(g=>{
    const ix=p.rows.map((r,j)=>plotGroup(r)===g?j:-1).filter(j=>j>=0);
    return scatterMarkerTrace({name:esc(g),x:ix.map(j=>p.x[j]),y:ix.map(j=>p.y[j]),ids:ix.map(j=>p.rows[j].id),idKey:'mouseID',marker:{color:color(g),size:6},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra></extra>'});
   });
   traces.push(scatterFitTrace(p.x,p.fit,{color:sig?'#29946c':'#8993a1'}));
   pending.push({id,p,traces});
  }
  // Build the entire grid first, then progressively plot once card widths settle.
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!active())return;
  const short=m=>axisLabel(m.slice(m.indexOf(' · ')+3)),wrap=s=>String(s).split(/\s+/).reduce((a,w)=>{if(!a.length||a[a.length-1].length+w.length+1>25)a.push(w);else a[a.length-1]+=' '+w;return a},[]).map(esc).join('<br>');
  const axis=m=>wrap(short(m)+(adjusted?' (group-centered)':''));
  for(let i=0;i<pending.length;i++){
   if(!active())return;const {id,p,traces}=pending[i];
   plot(id,traces,axis(p.b),axis(p.a),{autosize:true,height:205,margin:{l:48,r:8,t:26,b:48},font:{family:'Inter, Arial',size:10,color:'#21364c'},showlegend:false,title:{text:'R²='+p.fit.r2.toFixed(3)+' · n='+p.rows.length,font:{size:11}}});
   if((i+1)%6===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
 }
 taskSelect.onchange=()=>{crossAnchorTask=taskSelect.value;chooseMetric();savePreferences();rememberMetadata();draw()};
 metricSelect.onchange=()=>{crossAnchorMetric=metricSelect.value;savePreferences();rememberMetadata();draw()};
 scopeSelect.onchange=()=>{crossDiscoveryScope=scopeSelect.value;savePreferences();rememberMetadata();draw()};
 adjustmentSelect.onchange=()=>{crossDiscoveryAdjustment=adjustmentSelect.value;fieldSelect.disabled=crossDiscoveryAdjustment!=='group';savePreferences();rememberMetadata();draw()};
 fieldSelect.onchange=()=>{crossAdjustmentField=fieldSelect.value;savePreferences();rememberMetadata();draw()};
 inferredSelect.onchange=()=>{crossAllowInferred=inferredSelect.checked;savePreferences();rememberMetadata();crossTaskView()};
 chooseMetric();draw();
}
