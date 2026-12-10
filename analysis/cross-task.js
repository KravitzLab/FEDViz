// Discovery: one observation per uniquely matched mouse; inferred identity is optional.
let crossAnchorTask=null,crossAnchorMetric=null,crossDiscoveryScope='all',crossGroupField='Group',crossAdjustField='';
const crossDiscoveryCache=new Map(),discoveryDismissals=new Map();let crossDiscoveryAbort=null;
function crossTaskProtocols(){return [...protocolCounts().keys()].filter(p=>['BEAM','FR1','PR1','PRExp','FREE_FEED'].includes(p)||(/^Bandit/i.test(p)&&(!p.startsWith('Bandit mixed')||approvedMixed.has(p)))).sort(compareProtocolOrder)}
// Use explicit subject IDs by default; plausible filename inference is opt-in.
let crossAllowInferred=false;
// Numbered Behavior lines are separate cohorts, even when they reuse short IDs.
function discoveryLineScope(name){return sspKeyScope(name).split('.zip/').at(-1)}
function discoveryMouseLabel(r){return r.scope?r.id+' · '+r.scope:r.id}
function discoveryBeamCohort(fs){
 // Partition before combining samples so one BEAM mouse cannot span known lines.
 const scopes=new Map();
 for(const f of fs){const scope=discoveryLineScope(f.name);if(!scopes.has(scope))scopes.set(scope,[]);scopes.get(scope).push(f)}
 let total=0;const recordings=[];
 for(const parts of scopes.values()){
  total+=beamSourceGroups(parts).length;
  recordings.push(...beamMouseCohort(parts.filter(beamSourceEligible)).recordings);
 }
 return {total,recordings};
}

function crossMerge(tasks){
 const mice=new Map(),coverage=[];
 for(const {task,records,total} of tasks){const by=new Map();let missing=0,duplicates=0,inferred=0;
  for(const r of records){if(!r.id){missing++;continue}const identity=JSON.stringify([r.scope||'',r.id]);if(!by.has(identity))by.set(identity,[]);by.get(identity).push(r)}
  let retained=0;
  for(const [identity,a] of by){if(a.length!==1){duplicates++;continue}const r=a[0];if(!mice.has(identity))mice.set(identity,{id:r.id,scope:r.scope||'',groups:new Set(),metadata:{},labelsByTask:new Map(),tasks:new Set(),inferredTasks:new Set(),v:{},sources:{}});const m=mice.get(identity);m.labelsByTask.set(task,{...r.meta,Group:r.group??r.meta?.Group});if(r.inferred){inferred++;m.inferredTasks.add(task)}if(r.group)m.groups.add(r.group);for(const [k,v] of Object.entries(r.meta||{})){if(!String(v??'').trim())continue;if(!Object.hasOwn(m.metadata,k))Object.defineProperty(m.metadata,k,{value:new Set(),enumerable:true});m.metadata[k].add(String(v).trim())}m.tasks.add(task);m.sources[task]=r.filename;for(const [k,v] of Object.entries(r.v))if(finite(v))m.v[task+' · '+k]=v;retained++}
  coverage.push({Task:task,Loaded:total,'After QC/filters':records.length,'Unique mice':retained,'Missing usable ID':missing,'Inferred IDs used':inferred,'Duplicate IDs omitted':duplicates});
 }
 const rows=[...mice.values()].map(m=>({...m,group:m.groups.size===1?[...m.groups][0]:m.groups.size>1?'Conflicting groups':'Unassigned'})).sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true})||a.scope.localeCompare(b.scope,undefined,{numeric:true}));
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
  const beam=task==='BEAM'?discoveryBeamCohort(fs):null;
  // Use task-tab alignment defaults with Discovery's already-scoped BEAM units.
  applyDefaultSynchronization(fs,beam?.recordings);view='Stats';
  const total=beam?.total??fs.length,retained=beam?beam.recordings.filter(f=>!excludedFile(f)&&meetsWindow(f)).map(f=>sliceFile(f)).filter(f=>hasRetainedRecording(f)):analyzed();
  const values=correlationMetricRows(retained);
  const keys=new Set(crossTaskMetricNames());
  tasks.push({task,total,records:values.map(({f,v})=>{
   const {id,provenance}=resolveMouseIdentity(f,{allowInferred:crossAllowInferred});
   return {id,scope:discoveryLineScope(f.beamSources?.[0]??f.name),inferred:!!id&&provenance==='inferred',group:String(f.meta.Group||'').trim(),filename:f.name,meta:f.meta,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_')||k.startsWith('PRExp_'))&&!/peak_ZT|lights_off/.test(k)))};
  })});
 }}finally{restoreTemporaryProtocolState(original)}
 return discoveryAddKeyOutcomes(crossMerge(tasks),uniq([...key.flatMap(k=>Object.keys(k)),...files.flatMap(f=>Object.keys(f.meta||{}))]));
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){const scoped=d.rows.some(r=>r.scope);save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,...(scoped?{Behavior_line:r.scope||''}:{}),Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
function resetCrossTaskDatasetState(){crossAnchorTask=null;crossAnchorMetric=null;crossDiscoveryScope='all';crossGroupField='Group';crossAdjustField='';crossAllowInferred=false;crossDiscoveryCache.clear();discoveryDismissals.clear();crossDiscoveryAbort?.abort();crossDiscoveryAbort=null}
function crossBehaviorMetric(m){return isBehavioralMetric(m.split(' · ')[1]||'')}
function discoveryGroupValue(r,field='Group'){
 if(field==='Group')return (r.groups instanceof Set?r.groups.size===1:!!r.group&&!['Unassigned','Conflicting groups'].includes(r.group))?r.group:'';
 const values=Object.hasOwn(r.metadata||{},field)?r.metadata[field]:null;
 return values instanceof Set&&values.size===1?[...values][0]:'';
}
function discoveryAdjustmentFields(rows){
 return uniq(['Group',...rows.flatMap(r=>Object.keys(r.metadata||{}))]).filter(k=>k==='Group'||(!/^(filename|id|mouse.?id|session.?type|exclude|match.?status|device.?id)$/i.test(k)&&(()=>{const v=rows.map(r=>discoveryGroupValue(r,k)).filter(Boolean);return v.length>=5&&new Set(v).size>=1&&new Set(v).size<=Math.floor(v.length/2)&&!v.every(x=>Number.isFinite(Number(x)))})()));
}
// Both display and statistical labels come from the tasks contributing the two values.
function discoveryPairTasks(a,b){
 const predictor=b.split(' · ')[0];
 return discoveryKeyMetric(a)?[predictor]:uniq([a.split(' · ')[0],predictor]);
}
function discoveryPairLabels(row,field,tasks){
 return tasks.map(task=>{
  const record=row.labelsByTask?.get(task);
  const value=Object.hasOwn(record||{},field)?String(record[field]??'').trim():'';
  return /^(na|n\/a|nan|null|missing|—|-)$/i.test(value)?'':value;
 });
}
function discoveryPairGroup(row,field,tasks){
 const labels=discoveryPairLabels(row,field,tasks);
 return labels[0]&&labels.every(v=>v===labels[0])?labels[0]:'';
}
function discoveryPlotGroup(row,field,tasks){
 if(!field)return 'All mice';
 const labels=uniq(discoveryPairLabels(row,field,tasks).filter(Boolean));
 return labels.length>1?'Conflicting labels':labels[0]||'Unassigned';
}
function discoveryStatFields(rows){
 const byTask=new Map();
 for(const row of rows)for(const [task,record] of row.labelsByTask){
  if(!byTask.has(task))byTask.set(task,new Map());
  for(const [key,v] of Object.entries(record)){
   const value=String(v??'').trim();if(!value||/^(na|n\/a|nan|null|missing|—|-)$/i.test(value))continue;
   const fields=byTask.get(task);if(!fields.has(key))fields.set(key,new Map());
   const counts=fields.get(key);counts.set(value,(counts.get(value)||0)+1);
  }
 }
 const available=new Set(['Group']);
 for(const fields of byTask.values())for(const [key,counts] of fields){
  if(/^(filename|id|mouse.?id|session.?type|exclude|match.?status|device.?id|dob)$/i.test(key))continue;
  const repeated=[...counts].filter(([,n])=>n>=2);
  if(repeated.length>=2&&(/^(group|genotype|sex)$/i.test(key)||repeated.some(([v])=>!Number.isFinite(Number(v)))))available.add(key);
 }
 return [...available];
}
function discoveryPairCohort(rows,field,tasks){
 if(!field)return {rows,blocks:[rows.map((_,i)=>i)],omitted:0};
 const labels=rows.map(r=>discoveryPairGroup(r,field,tasks)),counts=new Map(),by=new Map(),included=[];
 for(const label of labels)if(label)counts.set(label,(counts.get(label)||0)+1);
 rows.forEach((row,i)=>{
  const label=labels[i];if((counts.get(label)||0)<2)return;
  if(!by.has(label))by.set(label,[]);by.get(label).push(included.length);included.push(row);
 });
 return {rows:included,blocks:[...by.values()],omitted:rows.length-included.length};
}
function discoveryPreferenceSnapshot(){return {task:crossAnchorTask,metric:crossAnchorMetric,scope:crossDiscoveryScope,field:crossGroupField,adjustField:crossAdjustField,allowInferred:crossAllowInferred}}
function restoreDiscoveryPreferences(p){
 crossAnchorTask=typeof p?.task==='string'?p.task:null;crossAnchorMetric=typeof p?.metric==='string'?p.metric:null;
 crossDiscoveryScope=['all','within','across'].includes(p?.scope)?p.scope:'all';
 crossGroupField=typeof p?.field==='string'?p.field:'Group';crossAdjustField=typeof p?.adjustField==='string'?p.adjustField:'';crossAllowInferred=p?.allowInferred===true;
}
function discoveryCandidates(d,anchor,scope='all'){const task=anchor?.split(' · ')[0];if(discoveryKeyMetric(anchor))scope='all';return d.metrics.filter(m=>m!==anchor&&crossBehaviorMetric(m)&&(scope==='all'||(scope==='within'?m.split(' · ')[0]===task:m.split(' · ')[0]!==task)))}
function discoveryPairAssessment(d,anchor,m,min,field){
 const matched=d.rows.filter(r=>finite(r.v[anchor])&&finite(r.v[m])),tasks=discoveryPairTasks(anchor,m);
 const {rows,blocks,omitted}=discoveryPairCohort(matched,field,tasks);
 if(matched.length<min)return {reason:'insufficient',matched:matched.length};
 if(rows.length<min||(field&&(blocks.length<2||rows.length-blocks.length<3)))return {reason:'adjustment',matched:matched.length};
 const rawX=rows.map(r=>r.v[m]),rawY=rows.map(r=>r.v[anchor]);
 if(field&&[rawX,rawY].some(v=>!blocks.some(ix=>ix.some(i=>v[i]!==v[ix[0]]))))return {reason:'constant',matched:matched.length};
 const x=field?correlationCentered(rawX,blocks):rawX,y=field?correlationCentered(rawY,blocks):rawY,line=correlationLine(x,y);
 return !line||!finite(line.r)?{reason:'constant',matched:matched.length}:{rows,blocks,omitted,x,y,line,matched:matched.length};
}
function discoveryEligibility(d,anchor,min=5,scope='all',field=''){
 const candidates=discoveryCandidates(d,anchor,scope),out={available:d.rows.filter(r=>anchor&&finite(r.v[anchor])).length,candidates:candidates.length,maxMatched:0,insufficient:0,adjustment:0,constant:0,eligible:0};
 for(const m of candidates){const a=discoveryPairAssessment(d,anchor,m,min,field);out.maxMatched=Math.max(out.maxMatched,a.matched);out[a.reason||'eligible']++}return out;
}
function discoveryEmptyMessage(d,anchor,min=5,scope='all',field=''){const e=discoveryEligibility(d,anchor,min,scope,field),task=anchor?.split(' · ')[0],coverage=d.coverage?.find(c=>c.Task===task),messages=[];if(!anchor){messages.push('No usable behavioral outcome is available. Check that recordings remain after filters and QC, and that Mouse IDs are usable.')}else{messages.push(e.available+' mice have a valid value for '+axisLabel(anchor.split(' · ')[1])+'. Each correlation requires at least '+min+' mice with valid values for both metrics.');if(e.available<min)messages.push('Too few mice have a valid outcome. Try another outcome metric, review filters and QC, or use longer recordings if the metric requires more trials.');if(!e.candidates)messages.push('No other behavioral metrics are available in the selected search scope. Try All tasks or Same task.');else{if(e.insufficient)messages.push(e.insufficient+' of '+e.candidates+' candidate metrics have fewer than '+min+' matched mice (largest overlap: '+e.maxMatched+'). '+(scope==='within'?'Check metric availability within this task.':'Check that Mouse_ID values match across tasks, or try Same task.'));if(e.adjustment)messages.push(e.adjustment+' candidate metrics lack sufficient matched mice or groups after adjustment for '+field+'. Check the Key or change the adjustment.');if(e.constant)messages.push(e.constant+' candidate metrics have no variation in one or both variables among matched mice, so correlation cannot be calculated. Try a different metric.')}}if(coverage){messages.push('Selected task: '+coverage.Loaded+' loaded, '+coverage['After QC/filters']+' after QC/filters, '+coverage['Unique mice']+' unique usable mice.');if(coverage['Missing usable ID'])messages.push(coverage['Missing usable ID']+' recordings lack a usable Mouse ID. Check the Key or enable inferred Mouse IDs.');if(coverage['Duplicate IDs omitted'])messages.push(coverage['Duplicate IDs omitted']+' repeated Mouse IDs were omitted because matching is ambiguous. Review the Key.')}return messages.join(' ')}
function anchorCorrelations(d,anchor,min=5,scope='all',field=''){
 if(!anchor||(!crossBehaviorMetric(anchor)&&!d.keyMetrics?.includes(anchor)))return [];
 const task=anchor.split(' · ')[0];
 return discoveryCandidates(d,anchor,scope).flatMap(m=>{
  const otherTask=m.split(' · ')[0],tasks=discoveryPairTasks(anchor,m);
  const {reason,rows,blocks,omitted,x,y,line}=discoveryPairAssessment(d,anchor,m,min,field);if(reason)return [];
   const fit={slope:line.slope,intercept:line.intercept,r2:line.r**2};
  const inferredCount=rows.filter(r=>(discoveryKeyMetric(anchor)?r.inferredTasks?.size>0:r.inferredTasks?.has(task))||r.inferredTasks?.has(otherTask)).length;
  return [{a:anchor,b:m,rows,x,y,blocks,fit,inferredCount,omitted}];
 }).sort((a,b)=>b.fit.r2-a.fit.r2||b.rows.length-a.rows.length||a.b.localeCompare(b.b));
}
// Permutation blocks reflect the selected statistical adjustment, not display colors.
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
 crossDiscoveryAbort?.abort();crossDiscoveryAbort=null;$('analysisDownloads')?.querySelectorAll('[data-special-download]').forEach(b=>b.remove());
 const d=crossTaskCollect(),metrics=d.metrics.filter(crossBehaviorMetric),outcomes=[...metrics,...(d.keyMetrics||[])],tasks=uniq(outcomes.map(m=>m.split(' · ')[0]));
 const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 $('summary').textContent='';
 $('analysisFilters').innerHTML='<section class="discovery-settings"><h3>Discovery settings</h3><label for="crossAnchorTask">Task</label><select id="crossAnchorTask"></select><label for="crossAnchorMetric">Outcome metric</label><select id="crossAnchorMetric"></select><label for="discScope">Search for relationships</label><select id="discScope"><option value="all">All tasks</option><option value="within">Same task</option><option value="across">Other tasks</option></select><label for="discGroupField">Color points by</label><select id="discGroupField"></select><small>Colors use labels from the tasks in each plot and do not change the statistics.</small><div id="discGroupLegend" class="discovery-group-legend"></div><label for="discAdjustField">Account for group differences</label><select id="discAdjustField"></select><small>Choose a Key column such as Genotype to look for relationships within groups.</small><label class="discovery-inferred-option"><input type="checkbox" id="discInferred" '+(crossAllowInferred?'checked':'')+'> Include inferred Mouse IDs (verify in Key)</label><p>Choose a measurement to explore (including numeric Key columns). Discovery looks for behavioral metrics that vary with it across at least five matching mice.</p><button id="discExport" type="button" disabled>Download correlations CSV</button></section>';
 const body=$('body');
 body.innerHTML='<div class="discovery-heading"><h2 id="discOutcome">Relationship discovery</h2><small id="discCohort"></small></div><div class="discovery-overview"><div id="discCounts" class="discovery-counts"></div><p id="discWarning"></p><p id="discStatus" class="stats-compact-note" role="status"></p></div><div class="discovery-display-controls"><label>Sort by <select id="discSort"><option value="r2">R²</option><option value="p">Adjusted p-value</option><option value="n">Sample size</option></select></label><label>Show <select id="discLimit"><option value="12">Top 12</option><option value="24">Top 24</option><option value="all">All</option></select></label><label class="discovery-significant-filter"><input type="checkbox" id="discSignificantOnly"> Significant only</label><button type="button" id="discRestore" hidden>Restore dismissed</button><small id="discDisplayed" role="status"></small></div><div id="discRanks" class="discovery-grid"></div><details><summary>Matching and methods</summary><p id="discTechnical"></p><p>Exact Mouse_ID matching; explicit IDs are required by default. Recordings in numbered Behavior line folders match only within the same line, not across lines or with recordings outside those folders. Optional inferred IDs must have a plausible subject label, never a device number alone, and are counted for each relationship (verify in the Key). Repeated IDs within FED tasks are omitted; eligible BEAM files are combined per mouse. Each task uses its own saved filters and QC thresholds; the RTC exclusion preference applies to all tasks. Pairwise available mice (minimum 5); constant metrics and nonbehavioral predictors excluded. Numeric Key columns may be outcomes; missing, nonnumeric or conflicting values for a mouse are omitted, and all behavioral tasks are searched. Pooled tests shuffle the outcome across matched mice. Adjusted tests subtract each group’s average from both measurements and shuffle only within groups. Labels come from the tasks in that comparison; for a Key outcome, labels come from the behavioral task. Mice with missing or conflicting labels, and groups with just one matched mouse, are omitted. Adjusted tests need at least two groups and three more mice than groups. Both tests compare absolute Pearson r (equivalent to R²), use a fixed seed and plus-one permutation p-values. Holm correction covers eligible comparisons for the selected outcome, scope and adjustment, not other settings explored later. Tests assume independent, exchangeable mice. Group colors are descriptive only. Group differences or other confounders can drive correlations; no causal inference.</p>'+table(d.coverage)+'</details>';
 const taskSelect=$('crossAnchorTask'),metricSelect=$('crossAnchorMetric'),root=$('discRanks'),status=$('discStatus'),warning=$('discWarning'),exportButton=$('discExport'),scopeSelect=$('discScope'),inferredSelect=$('discInferred'),fieldSelect=$('discGroupField'),adjustSelect=$('discAdjustField');
 scopeSelect.value=crossDiscoveryScope;scopeSelect.options[2].disabled=uniq(metrics.map(m=>m.split(' · ')[0])).length<2;if(scopeSelect.options[2].disabled&&crossDiscoveryScope==='across'){crossDiscoveryScope='all';scopeSelect.value='all'};
 const options=(el,values,label)=>{el.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=label(v);el.append(o)}};
 const groupFields=['',...uniq([...discoveryAdjustmentFields(d.rows),...discoveryStatFields(d.rows)])];if(!groupFields.includes(crossGroupField))crossGroupField='Group';options(fieldSelect,groupFields,t=>t||'All mice');fieldSelect.value=crossGroupField;
 const statFields=['',...discoveryStatFields(d.rows)];
 if(crossAdjustField&&!statFields.includes(crossAdjustField))statFields.push(crossAdjustField);
 options(adjustSelect,statFields,t=>t?'Adjust for '+t:'None (pool all mice)');adjustSelect.value=crossAdjustField;
 const legend=$('discGroupLegend');
 function drawLegend(names,groupColor){
  legend.replaceChildren();
  for(const g of names){const row=document.createElement('div');row.className='fed-color-row';const swatch=document.createElement('span');swatch.style.cssText='display:inline-block;width:12px;height:12px;border-radius:3px;flex:none;background:'+groupColor(g);const label=document.createElement('span');label.textContent=g;row.append(swatch,label);legend.append(row)}
 }
 options(taskSelect,tasks,t=>t==='Key metadata'?'Key (numeric columns)':t);
 if(!tasks.includes(crossAnchorTask))crossAnchorTask=tasks.includes(selectedProtocol)?selectedProtocol:tasks[0]||null;
 taskSelect.value=crossAnchorTask||'';
 function chooseMetric(){const ms=outcomes.filter(m=>m.startsWith(crossAnchorTask+' · ')||discoveryKeyMetric(m));options(metricSelect,ms,m=>discoveryKeyMetric(m)?m.slice('Key metadata · '.length)+' (Key)':axisLabel(m.slice(crossAnchorTask.length+3)));if(!ms.includes(crossAnchorMetric)){const preferred=/^Bandit/i.test(crossAnchorTask)?'Accuracy':crossAnchorTask==='FR1'?'Total_pellets':crossAnchorTask==='PR1'||crossAnchorTask==='PRExp'?'MedianBreakPoint':crossAnchorTask==='BEAM'?'BEAM_activity_mean':'Total_pellets';const own=ms.filter(m=>m.startsWith(crossAnchorTask+' · '));crossAnchorMetric=own.find(m=>m===crossAnchorTask+' · '+preferred)||own[0]||ms[0]||null;}metricSelect.value=crossAnchorMetric||'';updateOutcomeScope()}
 function updateOutcomeScope(){scopeSelect.disabled=discoveryKeyMetric(crossAnchorMetric);if(scopeSelect.disabled){crossDiscoveryScope='all';scopeSelect.value='all'}}
 const fmtP=p=>p<.001?p.toExponential(2):p.toFixed(3);
 let generation=0,displayGeneration=0,refreshDisplay=()=>{};let dismissed=new Set();
 for(const id of ['discSort','discLimit','discSignificantOnly'])$(id).onchange=()=>refreshDisplay();$('discRestore').onclick=()=>{dismissed.clear();refreshDisplay()};
 async function draw(){
  crossDiscoveryAbort?.abort();const controller=new AbortController();crossDiscoveryAbort=controller;
  const run=++generation,active=()=>run===generation&&root.isConnected&&!controller.signal.aborted;
  root.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));root.replaceChildren();
  exportButton.disabled=true;refreshDisplay=()=>{};const dismissKey=JSON.stringify([crossAnchorMetric,crossDiscoveryScope,crossAllowInferred,crossAdjustField]);if(!discoveryDismissals.has(dismissKey))discoveryDismissals.set(dismissKey,new Set());dismissed=discoveryDismissals.get(dismissKey);$('discRestore').hidden=true;$('discDisplayed').textContent='';
  $('discOutcome').textContent=crossAnchorMetric?'What correlates with '+axisLabel(crossAnchorMetric.slice(crossAnchorMetric.indexOf(' · ')+3))+(discoveryKeyMetric(crossAnchorMetric)?' (from the Key)?':' in the '+crossAnchorTask+' task?'):'Relationship discovery — choose an outcome in the left pane.';
  $('discCohort').textContent=d.rows.length+' mice · '+shared+' matched across tasks';
  $('discTechnical').textContent='';
  $('discCounts').replaceChildren();legend.replaceChildren();
  const adjustment=crossAdjustField,pairs=anchorCorrelations(d,crossAnchorMetric,5,crossDiscoveryScope,adjustment),n=pairs.length,B=Math.max(9999,20*n);
  warning.innerHTML=n?'<b>Use this tool cautiously.</b> Discovery examines many relationships at once. In this run, it tested '+n+' relationships and expects about '+Number((n*.05).toFixed(1))+' to reach statistical significance by chance alone (uncorrected p ≤ 0.05), even if none of the relationships are real. Relationships that survive correction should still be interpreted cautiously and verified using independent data or published literature. The tool may also report relationships between metrics with overlapping data, like a relationship between left pokes and total pokes in the same task. Finally, look out for overall trends that reflect differences between experimental groups rather than relationships within each group.':'';
  if(!n){warning.textContent=(adjustment?'No relationships can be tested after adjusting for '+adjustment+'. ':'')+discoveryEmptyMessage(d,crossAnchorMetric,5,crossDiscoveryScope,adjustment);status.textContent='No eligible relationships. Expand Matching and methods for task-by-task coverage.';document.querySelector('.discovery-display-controls').hidden=true;return}document.querySelector('.discovery-display-controls').hidden=false;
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
  status.textContent='Ranked by R²';
  $('discTechnical').textContent=B.toLocaleString()+' permutations per comparison · Holm-adjusted p ≤ 0.05. '+(adjustment?'Adjusted for '+adjustment+'. Each point shows how far the mouse is from its group average.':'Group differences may drive correlations; coloring does not adjust the statistics.');
  exportButton.disabled=false;
  exportButton.onclick=()=>save('FEDViz_cross_task_discovery',pairs.map(p=>({Metric_X:p.b,Metric_Y:p.a,n:p.rows.length,R2:p.fit.r2,r:Math.sign(p.fit.slope)*Math.sqrt(p.fit.r2),Permutation_p:p.permutationP,Holm_p:p.holmP,Permutations:B,Tested_comparisons:n,Scope:crossDiscoveryScope,Group_color_by:crossGroupField,Adjusted_for:adjustment,Mice_omitted_for_adjustment:p.omitted,Permutation_blocks:p.blocks.length,Inferred_mouse_IDs:p.inferredCount,Seed:2026})));
  const labelsByPair=new Map(pairs.map(p=>{const tasks=discoveryPairTasks(p.a,p.b);return [p,p.rows.map(r=>discoveryPlotGroup(r,crossGroupField,tasks))]}));
  const groupNames=uniq([...labelsByPair.values()].flat()).sort((a,b)=>a.localeCompare(b));
  const groupColor=g=>Object.hasOwn(colors,g)?colors[g]:palette[Math.max(0,groupNames.indexOf(g))%palette.length];
  refreshDisplay=async()=>{if(!active())return;const displayRun=++displayGeneration,showing=()=>active()&&displayRun===displayGeneration;root.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));root.replaceChildren();const sort=$('discSort').value,limit=$('discLimit').value,eligible=pairs.filter(p=>!dismissed.has(p.b)&&(!$('discSignificantOnly').checked||p.holmP<=.05)).sort((a,b)=>sort==='p'?a.holmP-b.holmP||b.fit.r2-a.fit.r2:sort==='n'?b.rows.length-a.rows.length||b.fit.r2-a.fit.r2:b.fit.r2-a.fit.r2);const visible=limit==='all'?eligible:eligible.slice(0,+limit);const visibleGroups=new Set(visible.flatMap(p=>labelsByPair.get(p)));drawLegend(groupNames.filter(g=>visibleGroups.has(g)),groupColor);$('discDisplayed').textContent='Showing '+visible.length+' of '+n+' tested'+(dismissed.size?' · '+dismissed.size+' dismissed':'');$('discRestore').hidden=!dismissed.size;status.textContent='Ranked by '+(sort==='p'?'adjusted p-value':sort==='n'?'sample size':'R²');if(!visible.length){root.textContent=$('discSignificantOnly').checked&&!significant?'None of the '+n+' tested relationships survived Holm correction. Uncheck Significant only to see the exploratory results.':dismissed.size?'No remaining relationships match these display settings. Restore dismissed relationships or change the display filters.':'No relationships match the current display settings.';return}const pending=[];
  for(let i=0;i<visible.length;i++){
   if(!showing())return;const p=visible[i],sig=p.holmP<=.05,card=document.createElement('section');card.className='discovery-card'+(sig?' discovery-significant':'');card.dataset.metric=p.b;
   const header=document.createElement('div');header.className='discovery-card-header';const label=document.createElement('strong');label.textContent=crossLabel(p.b);const note=document.createElement('span');note.className='discovery-p';note.textContent='Adjusted p = '+fmtP(p.holmP)+(sig?' · significant':'')+(p.inferredCount?' · '+p.inferredCount+' inferred ID'+(p.inferredCount===1?'':'s'):'');note.title='Permutation p = '+fmtP(p.permutationP)+'; Holm-adjusted across '+n+' comparisons; '+p.inferredCount+' of '+p.rows.length+' mice use an inferred ID for a metric in this pair'+(adjustment?'; '+p.blocks.length+' groups, '+p.omitted+' matched mice omitted':'');const hide=document.createElement('button');hide.type='button';hide.className='discovery-dismiss';hide.textContent='×';hide.title='Dismiss relationship (display only)';hide.setAttribute('aria-label','Dismiss '+crossLabel(p.b));hide.onclick=()=>{dismissed.add(p.b);refreshDisplay()};header.append(label,note,hide);card.append(header);
   const id='discPlot'+i;card.insertAdjacentHTML('beforeend',plotDiv(id));root.append(card);
   const plotGroups=labelsByPair.get(p);
   const traces=uniq(plotGroups).map(g=>{
    const ix=plotGroups.map((label,j)=>label===g?j:-1).filter(j=>j>=0);
    return scatterMarkerTrace({name:esc(g),x:ix.map(j=>p.x[j]),y:ix.map(j=>p.y[j]),ids:ix.map(j=>discoveryMouseLabel(p.rows[j])),idKey:'mouseID',marker:{color:groupColor(g),size:6},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra>'+esc(g)+'</extra>'});
   });
   traces.push(scatterFitTrace(p.x,p.fit,{color:sig?'#29946c':'#8993a1'}));
   pending.push({id,p,traces});
  }
  // Build the entire grid first, then progressively plot once card widths settle.
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!showing())return;
  const short=m=>axisLabel(m.slice(m.indexOf(' · ')+3)),wrap=s=>String(s).split(/\s+/).reduce((a,w)=>{if(!a.length||a[a.length-1].length+w.length+1>25)a.push(w);else a[a.length-1]+=' '+w;return a},[]).map(esc).join('<br>');
  const axis=m=>wrap(short(m)+(adjustment?' (vs. group average)':''));
  for(let i=0;i<pending.length;i++){
   if(!showing())return;const {id,p,traces}=pending[i];
   plot(id,traces,axis(p.b),axis(p.a),{autosize:true,height:205,margin:{l:48,r:8,t:26,b:48},font:{family:'Inter, Arial',size:10,color:'#21364c'},showlegend:false,title:{text:'R²='+p.fit.r2.toFixed(3)+' · n='+p.rows.length,font:{size:11}}});
   if((i+1)%6===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  };await refreshDisplay();
 }
 taskSelect.onchange=()=>{crossAnchorTask=taskSelect.value;chooseMetric();savePreferences();rememberMetadata();draw()};
 metricSelect.onchange=()=>{crossAnchorMetric=metricSelect.value;updateOutcomeScope();savePreferences();rememberMetadata();draw()};
 scopeSelect.onchange=()=>{crossDiscoveryScope=scopeSelect.value;savePreferences();rememberMetadata();draw()};
 fieldSelect.onchange=()=>{crossGroupField=fieldSelect.value;savePreferences();rememberMetadata();crossTaskView()};
 adjustSelect.onchange=()=>{crossAdjustField=adjustSelect.value;savePreferences();rememberMetadata();draw()};
 inferredSelect.onchange=()=>{crossAllowInferred=inferredSelect.checked;savePreferences();rememberMetadata();crossTaskView()};
 chooseMetric();draw();collectSpecialDownloads();
}

// Numeric metadata is an outcome only, never a candidate behavioral predictor.
// Conflicting values across recordings of the same mouse are left missing.
function discoveryKeyMetric(m){return typeof m==='string'&&m.startsWith('Key metadata · ')}
function discoveryAddKeyOutcomes(d,columns){
 const fields=uniq(columns).filter(k=>! /^(filename|id|mouse.?id|session.?type|exclude|match.?status|device.?id|group|sex|genotype|dob)$/i.test(k));
 const metrics=[];
 for(const k of fields){
  const present=v=>String(v).trim()!==''&&!/^(na|n\/a|nan|null|missing|—|-)$/i.test(String(v).trim());
  const all=d.rows.flatMap(r=>[...(Object.hasOwn(r.metadata||{},k)?r.metadata[k]:[])].filter(present));
  if(!all.some(v=>Number.isFinite(Number(v))))continue;
  const metric='Key metadata · '+k;
  for(const r of d.rows){const values=uniq([...(Object.hasOwn(r.metadata||{},k)?r.metadata[k]:[])].filter(present).map(Number));if(values.length===1&&finite(values[0]))r.v[metric]=values[0]}
  metrics.push(metric);
 }
 return {...d,keyMetrics:metrics};
}
