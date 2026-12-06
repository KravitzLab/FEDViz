// Cross-task beta: one observation per explicitly identified mouse.
let crossAnchorTask=null,crossAnchorMetric=null,crossDiscoveryScope='all';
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
  const values=correlationMetricRows(retained);
  const keys=new Set(crossTaskMetricNames());
  tasks.push({task,total:task==='BEAM'?beamSourceGroups(fs).length:fs.length,records:values.map(({f,v})=>({id:crossMouseID(f),inferred:!!crossMouseID(f)&&!crossMouseID(f,false),group:String(f.meta.Group||'').trim(),filename:f.name,meta:f.meta,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_')||k.startsWith('PRExp_'))&&!/peak_ZT|lights_off/.test(k)))}))});
 }}finally{restoreTemporaryProtocolState(original)}
 return crossMerge(tasks);
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
function resetCrossTaskDatasetState(){crossAnchorTask=null;crossAnchorMetric=null;crossDiscoveryScope='all'}
function crossBehaviorMetric(m){return isBehavioralMetric(m.split(' · ')[1]||'')}
function anchorCorrelations(d,anchor,min=5,scope='all'){
 if(!anchor||!crossBehaviorMetric(anchor))return [];
 const task=anchor.split(' · ')[0];
 return d.metrics.filter(m=>m!==anchor&&crossBehaviorMetric(m)&&(scope==='all'||(scope==='within'?m.split(' · ')[0]===task:m.split(' · ')[0]!==task))).flatMap(m=>{
  const rows=d.rows.filter(r=>finite(r.v[anchor])&&finite(r.v[m]));
  if(rows.length<min)return [];
  const fit=correlationFit(rows.map(r=>r.v[m]),rows.map(r=>r.v[anchor]));
  return fit&&finite(fit.r2)?[{a:anchor,b:m,rows,fit}]:[];
 }).sort((a,b)=>b.fit.r2-a.fit.r2||b.rows.length-a.rows.length||a.b.localeCompare(b.b));
}
// Two-sided pooled permutation tests, with fixed pairwise complete cases.
function crossPermutationRng(seed=2026){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function crossPermutationP(p,B,rng){
 const x=correlationCentered(p.rows.map(r=>r.v[p.b])),y=correlationCentered(p.rows.map(r=>r.v[p.a]));
 const {xx,yy,xy}=correlationMoments(x,y),denom=Math.sqrt(xx*yy),target=Math.abs(xy/denom)-1e-12;
 let hits=0;
 for(let k=0;k<B;k++){
  for(let j=y.length-1;j>0;j--){const z=Math.floor(rng()*(j+1)),v=y[j];y[j]=y[z];y[z]=v}
  let dot=0;for(let j=0;j<x.length;j++)dot+=x[j]*y[j];
  if(Math.abs(dot/denom)>=target)hits++;
 }
 return (hits+1)/(B+1);
}
function crossAdjustHolm(pairs){
 const ranked=pairs.slice().sort((a,b)=>a.permutationP-b.permutationP);let previous=0;
 ranked.forEach((p,i)=>{previous=Math.max(previous,Math.min(1,p.permutationP*(ranked.length-i)));p.holmP=previous});
 return pairs;
}
function crossTaskView(){
 const d=crossTaskCollect(),metrics=d.metrics.filter(crossBehaviorMetric),tasks=uniq(metrics.map(m=>m.split(' · ')[0]));
 const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 $('summary').textContent=d.rows.length+' unique mice · '+shared+' matched across tasks';
 $('analysisFilters').innerHTML='<section class="discovery-settings"><h3>Discovery settings</h3><label for="crossAnchorTask">Outcome task</label><select id="crossAnchorTask"></select><label for="crossAnchorMetric">Outcome metric (Y-axis)</label><select id="crossAnchorMetric"></select><label for="discScope">Search for relationships</label><select id="discScope"><option value="all">All tasks</option><option value="within">Within selected task</option><option value="across">Other tasks only</option></select><p>Behavioral metrics only · at least 5 matched mice.</p><button id="discExport" type="button" disabled>Download correlations CSV</button></section>';
 const body=$('body');
 body.innerHTML='<div class="discovery-heading"><h2>Relationship discovery</h2><p id="discOutcome"></p></div><div class="discovery-overview"><div id="discCounts" class="discovery-counts"></div><p id="discWarning"></p><p id="discStatus" class="stats-compact-note" role="status"></p></div><div id="discRanks" class="discovery-grid"></div><details><summary>Matching and methods</summary><p>Exact Mouse_ID matching; inferred IDs included (verify in Load Key). Repeated IDs within FED tasks are omitted; eligible BEAM files are combined per mouse. Each task uses its own saved filters and QC settings. Pairwise available mice (minimum 5); constant and nonbehavioral metrics excluded. Two-sided pooled permutation tests shuffle the selected outcome across matched mice and compare absolute Pearson r (equivalent to R²), using a fixed seed and plus-one p-values. Holm correction covers all eligible comparisons for the currently selected metric, not other metrics explored later. Tests assume exchangeable independent mice. Group differences or other confounders can drive correlations; no causal inference.</p>'+table(d.coverage)+'</details>';
 const taskSelect=$('crossAnchorTask'),metricSelect=$('crossAnchorMetric'),root=$('discRanks'),status=$('discStatus'),warning=$('discWarning'),exportButton=$('discExport'),scopeSelect=$('discScope');
 scopeSelect.value=crossDiscoveryScope;scopeSelect.options[2].disabled=tasks.length<2;if(tasks.length<2&&crossDiscoveryScope==='across'){crossDiscoveryScope='all';scopeSelect.value='all'};
 const options=(el,values,label)=>{el.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=label(v);el.append(o)}};
 options(taskSelect,tasks,t=>t);
 if(!tasks.includes(crossAnchorTask))crossAnchorTask=tasks[0]||null;
 taskSelect.value=crossAnchorTask||'';
 function chooseMetric(){const ms=metrics.filter(m=>m.startsWith(crossAnchorTask+' · '));options(metricSelect,ms,m=>axisLabel(m.slice(crossAnchorTask.length+3)));if(!ms.includes(crossAnchorMetric))crossAnchorMetric=ms[0]||null;metricSelect.value=crossAnchorMetric||''}
 const fmtP=p=>p<.001?p.toExponential(2):p.toFixed(3);
 let generation=0;
 async function draw(){
  const run=++generation,active=()=>run===generation&&root.isConnected;
  root.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));root.replaceChildren();
  exportButton.disabled=true;
  $('discOutcome').textContent=crossAnchorMetric?'What relates to '+crossLabel(crossAnchorMetric)+'?':'Choose an outcome in the left pane.';
  $('discCounts').replaceChildren();
  const pairs=anchorCorrelations(d,crossAnchorMetric,5,crossDiscoveryScope),n=pairs.length,B=Math.max(9999,20*n),rng=crossPermutationRng();
  warning.textContent=n?'With '+n+' comparisons, we would expect about '+(n*.05).toFixed(1)+' to have p ≤ 0.05 by chance alone if none of the relationships are real. Green plots pass correction for multiple comparisons. Check interesting findings against the literature or test them in a new dataset or experiment.':'Choose a task and metric with enough matched mice to explore relationships.';
  if(!n){status.textContent='No eligible relationships. Check Mouse IDs and available behavioral metrics.';return}
  status.textContent='Running permutation tests for '+n+' correlations…';
  await new Promise(resolve=>setTimeout(resolve,0));
  let last=performance.now();
  for(let i=0;i<n;i++){
   if(!active())return;
   pairs[i].permutationP=crossPermutationP(pairs[i],B,rng);
   if(performance.now()-last>35){status.textContent='Testing '+(i+1)+' of '+n+' correlations…';await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}
  }
  if(!active())return;
  crossAdjustHolm(pairs);
  const significant=pairs.filter(p=>p.holmP<=.05).length;
  $('discCounts').innerHTML='<div><strong>'+n+'</strong><span>Relationships tested</span></div><div><strong>'+significant+'</strong><span>Survive correction</span></div><div><strong>'+ (n*.05).toFixed(1)+'</strong><span>Expected by chance</span></div>';
  status.textContent='Ranked by R² · '+B.toLocaleString()+' permutations per comparison · Holm-adjusted p ≤ 0.05';
  exportButton.disabled=false;
  exportButton.onclick=()=>save('FEDViz_cross_task_discovery',pairs.map(p=>({Metric_X:p.b,Metric_Y:p.a,n:p.rows.length,R2:p.fit.r2,r:Math.sign(p.fit.slope)*Math.sqrt(p.fit.r2),Permutation_p:p.permutationP,Holm_p:p.holmP,Permutations:B,Tested_comparisons:n,Scope:crossDiscoveryScope,Seed:2026})));
  const pending=[];
  pairs.forEach((p,i)=>{
   const sig=p.holmP<=.05,card=document.createElement('section');card.className='discovery-card'+(sig?' discovery-significant':'');card.dataset.metric=p.b;
   const header=document.createElement('div');header.className='discovery-card-header';const label=document.createElement('strong');label.textContent=crossLabel(p.b);const note=document.createElement('span');note.className='discovery-p';note.textContent='Adjusted p = '+fmtP(p.holmP)+(sig?' · significant':'');note.title='Permutation p = '+fmtP(p.permutationP)+'; Holm-adjusted across '+n+' comparisons';header.append(label,note);card.append(header);
   const id='discPlot'+i;card.insertAdjacentHTML('beforeend',plotDiv(id));root.append(card);
   const traces=uniq(p.rows.map(r=>r.group)).map(g=>{const a=p.rows.filter(r=>r.group===g);return {type:'scatter',mode:'markers',name:esc(g),x:a.map(r=>r.v[p.b]),y:a.map(r=>r.v[p.a]),text:a.map(r=>esc(r.id)),customdata:a.map(r=>({mouseID:r.id})),marker:{color:color(g),size:6},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra></extra>'}});
   const x=p.rows.map(r=>r.v[p.b]),lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>p.fit.intercept+p.fit.slope*v),showlegend:false,line:{color:sig?'#29946c':'#8993a1'}});
   pending.push({id,p,traces});
  });
  // Build the entire grid before plotting so widths are measured after layout settles.
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!active())return;
  for(const {id,p,traces} of pending){
   const el=$(id);const short=m=>axisLabel(m.slice(m.indexOf(' · ')+3));
   const wrap=s=>String(s).split(/\\s+/).reduce((a,w)=>{if(!a.length||a[a.length-1].length+w.length+1>25)a.push(w);else a[a.length-1]+=' '+w;return a},[]).map(esc).join('<br>');
   plot(id,traces,wrap(short(p.b)),wrap(short(p.a)),{autosize:true,height:205,margin:{l:48,r:8,t:26,b:48},font:{family:'Inter, Arial',size:10,color:'#21364c'},showlegend:false,title:{text:'R²='+p.fit.r2.toFixed(3)+' · n='+p.rows.length,font:{size:11}}});
  }
 }
 taskSelect.onchange=()=>{crossAnchorTask=taskSelect.value;chooseMetric();draw()};
 metricSelect.onchange=()=>{crossAnchorMetric=metricSelect.value;draw()};
 scopeSelect.onchange=()=>{crossDiscoveryScope=scopeSelect.value;draw()};
 chooseMetric();draw();
}
