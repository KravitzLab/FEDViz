// FEDViz — core/ui.js
function metadataNumber(v){if(v==null)return NaN;const t=String(v).trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t))return NaN;const n=Number(t);return finite(n)?n:NaN}
// Metadata columns depend on the selected cohort, metadata cells and built-in metric names.
// Recheck these inputs at render boundaries, but keep the result if they are unchanged.
let metadataMetricCache=null,metadataMetricDirty=true;
const metadataReserved=new Set(['choicehistoryauc','id','mouseid','filename','file','matchstatus','exclude','group','genotype','sex','sessiontype','strain','deviceid']);
function invalidateMetadataMetrics(){metadataMetricDirty=true}
function metadataColumnInputs(scoped){
 const rows=scoped.map(f=>f.meta),builtIn=new Set();
 for(const f of scoped){for(const k of Object.keys(f.m||{}))builtIn.add(k);builtIn.add('Weight');for(const k of Object.keys(f.rl||{}))builtIn.add(k)}
 const columns=uniq(rows.flatMap(Object.keys)).filter(k=>!metadataReserved.has(norm(k))&&!builtIn.has(k));
 return {columns,rows};
}
function metadataColumnResult(scoped,previous){
 const {columns,rows}=metadataColumnInputs(scoped);
 // Capture the string values actually consumed by the classifier, including
 // missing cells. This catches in-place Key edits and asynchronous RL schemas.
 const cells=columns.map(k=>rows.map(r=>r[k]==null?'':String(r[k]).trim()));
 if(previous&&columns.length===previous.columns.length&&columns.every((k,i)=>k===previous.columns[i]&&cells[i].length===previous.cells[i].length&&cells[i].every((v,j)=>v===previous.cells[i][j])))return previous;
 const result=columns.filter((k,i)=>{
  let count=0,numeric=0;
  for(const v of cells[i]){if(!v||/^(na|n\/a|nan|null|none|missing|[-—])$/i.test(v))continue;count++;if(finite(metadataNumber(v)))numeric++}
  return count>0&&numeric/count>=0.8;
 });
 return {columns,cells,result};
}
function metadataMetrics(){
 if(metadataMetricCache&&!metadataMetricDirty)return metadataMetricCache.result;
 metadataMetricCache=metadataColumnResult(selectedAnalysisUnits(),metadataMetricCache);
 metadataMetricDirty=false;return metadataMetricCache.result;
}
const excluded=new Set(),colors={},defaultMetrics=['Total_pokes','Total_pellets','Accuracy','PeakAccuracy','Reversal_recovery_slope'],corePlotMetrics=new Set(["Left_Poke","Right_Poke","ChoiceHistory_AUC","Total_pokes","Total_pellets","PokesPerPellet","Daily_Pellets","Recording_hours","RetrievalTime","PokeTime","Median_inter_poke_interval_s","Accuracy","PeakAccuracy","Reversal_recovery_slope","Perseveration_choices","Trials_to_criterion","Reversal_criterion_attainment_pct","Reversal_new_side_attainment_pct","Win-stay","Lose-shift","MedianBreakPoint","MaxBreakPoint","Numberofblocks","Demand_alpha_FR","Demand_beta_FR","Meal_count","Meal_mean_size","Meal_mean_duration_s","Meal_pct_outside","Meal_median_IPI_s","Weight"]),allNames=()=>uniq([...selectedAnalysisUnits().flatMap(f=>Object.keys({...f.m,Weight:0})),...mealKeys,...(selectedFiles().some(isBandit)?["ChoiceHistory_AUC"]:[])].filter(m=>(corePlotMetrics.has(m)||m.startsWith('BEAM_')||m.startsWith('PRExp_'))).concat(metadataMetrics())).filter(m=>!/_Day$|_Night$/.test(m)&&(!nonSwitchingOnly()||!m.startsWith('PeakAccuracy')));let autoGroup=true,autoSex=false,picked=[...defaultMetrics],metricPrefs={},banditSwitchMin=1,view='Data Selection',keyMsg='',advancedX=[],advancedH=[],pairMode='Reference group',comparePairs=new Set(),statRows=[],revRows=[],busy=false;
function bind(id,fn){$(id).onclick=fn}
// Dismiss only when both pointer-down and click occur outside the dialog rectangle.
function bindDialogBackdrop(d,{handleCancel=false}={}){
 if(!d||d.dataset.dismissBound)return;
 d.dataset.dismissBound='1';
 let outsideDown=false;
 const outside=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
 d.addEventListener('pointerdown',e=>{outsideDown=outside(e)});
 d.addEventListener('click',e=>{if(outsideDown&&outside(e)&&d.open)d.close();outsideDown=false});
 d.addEventListener('close',()=>{outsideDown=false});
 if(handleCancel)d.addEventListener('cancel',e=>{e.preventDefault();if(d.open)d.close()});
}
function labelOf(f){return f.meta.Mouse_ID||f.name}
function keyRowShade(f,row,issues=failures(f)){const rs=excludedWithIssues(f,issues)?reasonsWithIssues(f,issues):[];row.classList.toggle("qc-excluded-row",rs.length>0);row.style.removeProperty("--qc-bg");row.style.removeProperty("--qc-border");row.removeAttribute("title");const notes=row.querySelector("[data-exclusion-notes]");if(notes){notes.textContent=rs.join("; ");notes.title=notes.textContent}if(!rs.length)return;const ps=rs.map(r=>qcColors[r]||["#cbd5e1","#f8fafc","#64748b"]);row.style.setProperty("--qc-bg",ps.length===1?ps[0][1]:"var(--qc-mixed-bg,#faf9fc)");row.style.setProperty("--qc-border",ps[0][0]);row.title="Excluded: "+rs.join(", ");}
function duplicateGroups(){
 const byContent=new Map();
 for(const f of files)if(f.contentFingerprint){
  if(!byContent.has(f.contentFingerprint))byContent.set(f.contentFingerprint,[]);
  byContent.get(f.contentFingerprint).push(f);
 }
 return [...byContent.values()].filter(group=>group.length>1);
}
let duplicateReviewCollapsed=false,duplicateReviewSignature="";
function duplicateReview(){
 const panel=$('duplicateReview'),groups=duplicateGroups();
 panel.hidden=!groups.length;
 if(!groups.length){panel.innerHTML='';duplicateReviewCollapsed=false;duplicateReviewSignature='';return}
 const signature=JSON.stringify(groups.map(g=>g.map(f=>f.name)));if(signature!==duplicateReviewSignature){duplicateReviewCollapsed=false;duplicateReviewSignature=signature}
 const included=f=>!(overrides.get(f.name)??keyExcludes(f));
 panel.innerHTML='<div class="duplicate-heading"><h3 id="duplicateTitle">Warning: Possible duplicate recordings</h3><button type="button" id="toggleDuplicateReview" aria-controls="duplicateDetails" aria-expanded="'+(!duplicateReviewCollapsed)+'">'+(duplicateReviewCollapsed?'Expand':'Minimize')+'</button></div>'
  +'<div id="duplicateDetails" '+(duplicateReviewCollapsed?'hidden':'')+'><p>These files contain identical data. '+(groups.some(g=>g.length>2)?'You can exclude any of them below. Otherwise, all will be analyzed as is.':'You can exclude one or both below. Otherwise, both will be analyzed as is.')+'</p>'
  +groups.map((group,i)=>'<fieldset><legend>Duplicate set '+(i+1)+'</legend>'+group.map(f=>{
    const id=files.indexOf(f);
    return '<label><input type="checkbox" data-duplicate-exclude="'+id+'" '+(included(f)?'':'checked')+'> Exclude this copy: <strong>'+esc(f.name)+'</strong></label>';
   }).join('')+'</fieldset>').join('')+'</div>';
 $('toggleDuplicateReview').onclick=()=>{duplicateReviewCollapsed=!duplicateReviewCollapsed;$('duplicateDetails').hidden=duplicateReviewCollapsed;$('toggleDuplicateReview').textContent=duplicateReviewCollapsed?'Expand':'Minimize';$('toggleDuplicateReview').setAttribute('aria-expanded',String(!duplicateReviewCollapsed))};
 panel.querySelectorAll('[data-duplicate-exclude]').forEach(el=>el.onchange=()=>{
   const id=+el.dataset.duplicateExclude,f=files[id];
   setExclude(f,el.checked,true);
   if(el.checked)duplicateReviewExclusions.add(f.name);
   rememberMetadata();uploadView();
   panel.querySelector('[data-duplicate-exclude="'+id+'"]')?.focus();
 });
}

let quickGroupSelection=new Set(),quickGroupAnchor=null;
function groupFolder(f){const parts=f.name.replace(/\\/g,'/').split('/');return parts.length>1?parts[parts.length-2]:''}
function quickGroupUI(){
 const scoped=selectedFiles(),panel=$('quickGroupBuilder');panel.hidden=!scoped.length||!!key.length;
 if(panel.hidden)return;
 const hasFolder=scoped.some(f=>!!groupFolder(f));
 $('groupByFolder').disabled=!hasFolder;
 $('groupByFolder').title=!hasFolder?'Requires at least one recording with a parent folder':'Use the immediate parent folder of each CSV as its Group';
 const names=new Set(scoped.map(f=>f.name));for(const name of quickGroupSelection)if(!names.has(name))quickGroupSelection.delete(name);
 const filter=$('groupFilter').value.trim().toLowerCase(),visible=scoped.filter(f=>f.name.toLowerCase().includes(filter));
 $('groupSelectionCount').textContent=quickGroupSelection.size+' selected';
 $('assignGroup').disabled=!quickGroupSelection.size||!$('groupName').value.trim();
 $('keyTable').querySelectorAll('[data-group-select]').forEach(el=>{const f=files[Number(el.dataset.groupSelect)];const selected=quickGroupSelection.has(f.name);el.setAttribute('aria-pressed',String(selected));el.closest('tr').classList.toggle('group-selected-row',selected);el.closest('tr').hidden=!f.name.toLowerCase().includes(filter)});
 const counts=new Map();for(const f of scoped){const g=String(f.meta.Group||'').trim()||'Unassigned';counts.set(g,(counts.get(g)||0)+1)}
 $('groupNames').innerHTML=[...counts.keys()].filter(g=>g!=='Unassigned').map(g=>'<option value="'+esc(g)+'"></option>').join('');
}

function bindQuickGroupSelection(){
 const table=$('keyTable');
 let drag=null;
 const visible=()=>[...table.querySelectorAll('[data-group-select]')].filter(el=>!el.closest('tr').hidden).map(el=>files[Number(el.dataset.groupSelect)].name);
 const nameOf=el=>files[Number(el.dataset.groupSelect)]?.name;
 const range=(a,b,base)=>{const names=visible(),i=names.indexOf(a),j=names.indexOf(b);quickGroupSelection=new Set(base);if(i>=0&&j>=0)for(const n of names.slice(Math.min(i,j),Math.max(i,j)+1))quickGroupSelection.add(n);quickGroupUI()};
 const select=(name,shift,add)=>{if(shift&&visible().includes(quickGroupAnchor)){range(quickGroupAnchor,name,add?quickGroupSelection:[]);return}if(add){if(quickGroupSelection.has(name))quickGroupSelection.delete(name);else quickGroupSelection.add(name)}else quickGroupSelection=new Set([name]);quickGroupAnchor=name;quickGroupUI()};
 table.onpointerdown=e=>{
  const el=e.target.closest('[data-group-select]');if(!el||e.button!==0||e.pointerType==='touch')return;
  const name=nameOf(el);if(!name)return;
  e.preventDefault();el.focus({preventScroll:true});
  const add=e.ctrlKey||e.metaKey,anchor=e.shiftKey&&visible().includes(quickGroupAnchor)?quickGroupAnchor:name,base=add?new Set(quickGroupSelection):new Set();
  select(name,e.shiftKey,add);drag={id:e.pointerId,anchor,base,startY:e.clientY,startX:e.clientX,moved:false};
  table.setPointerCapture(e.pointerId);
 };
 table.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(Math.abs(e.clientY-drag.startY)+Math.abs(e.clientX-drag.startX)>4)drag.moved=true;
  if(!drag.moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('tr')?.querySelector('[data-group-select]');
  if(target&&table.contains(target))range(drag.anchor,nameOf(target),drag.base);
  const box=table.getBoundingClientRect();
  if(e.clientY>box.bottom-25)table.scrollTop+=18;else if(e.clientY<box.top+25)table.scrollTop-=18;
 };
 const end=e=>{if(drag?.id===e.pointerId){drag=null;if(table.hasPointerCapture(e.pointerId))table.releasePointerCapture(e.pointerId)}};
 table.onpointerup=end;table.onpointercancel=end;table.onlostpointercapture=()=>{drag=null};
 table.onclick=e=>{const el=e.target.closest('[data-group-select]');if(el&&e.detail===0)select(nameOf(el),e.shiftKey,e.ctrlKey||e.metaKey);};
 table.onkeydown=e=>{const el=e.target.closest('[data-group-select]');if(!el)return;if(e.key===' '||e.key==='Enter'){e.preventDefault();select(nameOf(el),e.shiftKey,e.ctrlKey||e.metaKey)}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const items=[...table.querySelectorAll('[data-group-select]')].filter(b=>!b.closest('tr').hidden),next=items[items.indexOf(el)+(e.key==='ArrowDown'?1:-1)];if(next){next.focus();select(nameOf(next),e.shiftKey,e.ctrlKey||e.metaKey)}}};
}
async function applyQuickGroup(targets,groupFor){
 if(!targets.length)return;
 const changed=targets.some(f=>String(f.meta.Group||'').trim()&&f.meta.Group!==groupFor(f));
 if(changed&&!await appConfirm('Replace existing group assignments for these files?'))return;
 pushMetadataUndo(targets);for(const f of targets)f.meta.Group=groupFor(f);
 gx='Group';autoGroup=false;quickGroupSelection.clear();quickGroupAnchor=null;$('groupFilter').value='';savePreferences();render();rememberMetadata();
}
const rtcCache=new WeakMap();
function rtcIssues(f){
 const cached=rtcCache.get(f);if(cached?.rows===f.rows)return cached.issues;
 const earliest=Date.UTC(2015,0,1),latest=Date.now()+7*86400000,issues=[];
 let invalid=0,backward=0,outside=0,previous=NaN;
 for(const r of f.rows){if(!finite(r.t)){invalid++;continue}if(r.t<earliest||r.t>latest)outside++;if(finite(previous)&&r.t<previous)backward++;previous=r.t}
 if(invalid)issues.push(invalid+' invalid timestamps');
 if(backward)issues.push(backward+' backward timestamp transitions');
 if(outside)issues.push(outside+' timestamps before 2015 or more than 7 days in the future');
 rtcCache.set(f,{rows:f.rows,issues});return issues;
}
function renderLoadedKeyCoverage(){
 const panel=$('loadedKeyCoverage'),list=$('loadedKeyCoverageTasks');
 if(!key.length||!files.length){panel.hidden=true;panel.open=false;list.replaceChildren();return}
 const {total,byTask}=keyCoverage(files);
 $('loadedKeyCoverageSummary').textContent='Key: '+keyCoverageText(total);
 list.replaceChildren(...Array.from(byTask,([task,counts])=>{
  const item=document.createElement('li');
  item.textContent=task+': '+keyCoverageText(counts)+' · Genotype '+counts.genotype+'/'+counts.recordings;
  return item;
 }));
 panel.hidden=false;
}
function uploadView(){$('loadedRecordingsCard').inert=false;$('uploadPreviewCard').inert=false;renderLoadedKeyCoverage();const taskSummary=$('loadedTaskSummary');if(taskSummary)taskSummary.textContent=[...protocolCounts()].map(([p,n])=>p+': '+countLabel(n,'file')).join(' · ');$('loadedRecordingsCard').hidden=!files.length;$('quickstartGuide').hidden=!!files.length;duplicateReview();const warning=$('uploadWarning');warning.hidden=!uploadWarnings.length;warning.textContent=uploadWarnings.length?'Import warning: '+uploadWarnings[0]+(uploadWarnings.length>1?' · '+countLabel(uploadWarnings.length-1,'more warning'):''):'';warning.title=uploadWarnings.join('\n');
 $('clearBtn').disabled=!files.length;$('message').textContent=files.length?(demoMode?'Synthetic sample · ':'')+countLabel(files.length,'recording')+' loaded':'';$('message').className='upload-success';$('keyMessage').hidden=!logs.length;$('keyMessage').textContent=logs.join(' • ');$('loadSampleData').disabled=!!files.length;
 uploadPelletPreview();
 renderUploadRecordingTable(selectedFiles(),new Set(duplicateGroups().flat()));
 updateDatasetButtons();
}
function renderUploadRecordingTable(scoped,duplicates){
 $('uploadList').innerHTML=scoped.length?'<table><thead><tr><th>Filename</th><th>Session type</th><th>Trials</th><th>Hours</th><th>Warnings</th></tr></thead><tbody>'+scoped.map(f=>{
  const p=profile(f),warnings=[],details=[];
  if(duplicates.has(f)){warnings.push('Duplicate file');details.push('Identical CSV content in another loaded recording.')}
  const rtcDetails=rtcIssues(f),rtc=rtcDetails.length>0;
  if(rtc){warnings.push('Possible RTC issue');details.push(...rtcDetails)}
  const cls=rtc&&duplicates.has(f)?'upload-warning-both':rtc?'upload-warning-rtc':duplicates.has(f)?'upload-warning-duplicate':'';
  return '<tr class="'+cls+'" title="'+esc(details.join(' · '))+'"><td>'+esc(f.name)+'</td><td>'+esc(f.meta.Session_type||f.sessionType||'Unknown')+'</td><td>'+p.trials+'</td><td>'+(finite(p.minutes)?(p.minutes/60).toFixed(1):'—')+'</td><td>'+esc(warnings.join(' · '))+'</td></tr>'
 }).join('')+'</tbody></table>' :'';
}
// Read-only preview of uncommitted recordings. Never swap global dataset or protocol state.
function stagedUploadView(pending,append){
 const staged=append?[...files,...pending]:pending,counts=new Map();
 for(const f of staged){const p=recordingProtocol(f);counts.set(p,(counts.get(p)||0)+1)}
 const protocol=append&&counts.has(selectedProtocol)?selectedProtocol:[...counts.keys()].sort(compareProtocolOrder)[0],scoped=staged.filter(f=>recordingProtocol(f)===protocol);
 const card=$('loadedRecordingsCard');$('quickstartGuide').hidden=true;card.hidden=!staged.length;card.inert=true;$('uploadPreviewCard').inert=true;
 $('loadedTaskSummary').textContent='Importing · '+[...counts].map(([p,n])=>p+': '+countLabel(n,'file')).join(' · ');
 for(const id of ['loadedKeyCoverage','duplicateReview','keyMessage'])$(id).hidden=true;
 const duplicates=new Set(),seen=new Map();for(const f of staged)if(f.contentFingerprint){const previous=seen.get(f.contentFingerprint);if(previous){duplicates.add(previous);duplicates.add(f)}else seen.set(f.contentFingerprint,f)}
 renderUploadRecordingTable(scoped,duplicates);
 // Keep the existing graph unchanged until the completed dataset is rendered.

}
// Preview unfiltered, unsynchronized device counters on their recorded clock.
let uploadPreviewFocus=null;
function previewMouseLabel(f){return String(f.meta.Mouse_ID||f.meta.id||'').trim()||f.name.split(/[\\/]/).pop()}
function previewShortLabel(label){return label.length>26?label.slice(0,13)+'…'+label.slice(-10):label}
function uploadPreviewWarnings(scoped){
 const panel=$('uploadPreviewWarnings'),scope=new Set(scoped),groups=duplicateGroups().map(g=>g.filter(f=>scope.has(f))).filter(g=>g.length);
 if(!groups.some(g=>g.includes(uploadPreviewFocus)))uploadPreviewFocus=null;
 panel.hidden=!groups.length;
 panel.innerHTML=groups.length?'<strong>Warning: Possible duplicates</strong> (resolve below)<div class="preview-duplicate-list">'+groups.map(g=>'<div class="preview-duplicate-group">'+g.map((f,i)=>{const label=previewMouseLabel(f),same=g.filter(o=>previewMouseLabel(o)===label);return (i?'<span aria-hidden="true"> ↔ </span>':'')+'<button type="button" title="'+esc(f.name)+'" style="color:var(--duplicate-trace-'+(i%2?'purple':'red')+')" data-preview-duplicate="'+files.indexOf(f)+'" aria-pressed="'+(f===uploadPreviewFocus)+'">'+esc(previewShortLabel(label)+(same.length>1?' ('+(same.indexOf(f)+1)+')':''))+'</button>'}).join('')+'</div>').join('')+'</div>':'';
 panel.querySelectorAll('[data-preview-duplicate]').forEach(b=>b.onclick=()=>{const f=files[+b.dataset.previewDuplicate];uploadPreviewFocus=uploadPreviewFocus===f?null:f;uploadPelletPreview();panel.querySelector('[data-preview-duplicate="'+b.dataset.previewDuplicate+'"]')?.focus()});
 return groups;
}
document.addEventListener('click',e=>{if(uploadPreviewFocus&&!e.target.closest('[data-preview-duplicate],#uploadPreviewControls')){uploadPreviewFocus=null;uploadPelletPreview()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&uploadPreviewFocus){uploadPreviewFocus=null;uploadPelletPreview()}});
function computeUploadPreviewData(f,beam,elapsed){
  if(beam){
   // Time-weighted hourly activity, with no interpolation across missing bins.
   const H=3600000,rows=f.rows.filter(r=>finite(r.t)),start=rows.reduce((m,r)=>Math.min(m,r.t),Infinity),origin=elapsed?start:0,x=[],y=[];
   const bins=beamHourlyBins(rows,'activity',{origin});let previous=null;
   for(const [h,value] of [...bins].sort((a,b)=>a[0]-b[0])){
    if(previous!==null&&h>previous+1){x.push(null);y.push(null)}
    x.push(elapsed?h+.5:new Date((h+.5)*H).toISOString().slice(0,23).replace('T',' '));y.push(value);previous=h;
   }
   return {x,y,hasCounter:false};
  }
  let x=[],y=[],previous=null,prevSegment=null,prevTime=NaN;
  const valid=f.rows.filter(r=>finite(r.t)),hasCounter=valid.some(r=>finite(r.pc));
  let count=0,t0=valid.find(r=>!hasCounter||finite(r.pc))?.t;
  for(const r of valid){
   if(!hasCounter&&r.e==='Pellet')count++;
   const value=hasCounter?r.pc:count;
   if(!finite(value))continue;
   const split=previous!==null&&(r.concat!==prevSegment||r.t<prevTime);
   if(split){x.push(null);y.push(null)}
   const stamp=elapsed?(r.t-t0)/3600000:new Date(r.t).toISOString().slice(0,23).replace('T',' ');
   if(previous!==value||split||!x.length||r===valid[valid.length-1]){x.push(stamp);y.push(value)}
   previous=value;prevSegment=r.concat;prevTime=r.t;
  }
  return {x,y,hasCounter};
}
// Source rows are constructed before publication and replaced, not edited, on import.
 // Keep only the last requested axis/mode per row array; do not retain removed data.
const uploadPreviewDataCache=new WeakMap();
function cachedUploadPreviewData(f,beam,elapsed){
 const rows=f.rows,old=uploadPreviewDataCache.get(rows);
 if(old&&old.length===rows.length&&old.beam===beam&&old.elapsed===elapsed)return old.data;
 const data=computeUploadPreviewData(f,beam,elapsed);
 uploadPreviewDataCache.set(rows,{length:rows.length,beam,elapsed,data});
 return data;
}
// Reuse an already rendered preview only when its complete inputs are unchanged.
const uploadPreviewPlots=new WeakMap();
function sameUploadPreviewPlot(old,next){
 return !!old&&old.ready&&old.beam===next.beam&&old.elapsed===next.elapsed&&old.theme===next.theme&&old.width===next.width&&old.height===next.height&&old.items.length===next.items.length&&old.items.every((a,i)=>{const b=next.items[i];return a.f===b.f&&a.data===b.data&&a.name===b.name&&a.color===b.color&&a.focused===b.focused&&a.opacity===b.opacity});
}
function uploadPelletPreview(scopedFiles=null,staged=false){
 const all=Array.isArray(scopedFiles)?scopedFiles:selectedFiles(),el=$('uploadPelletPreview'),elapsed=!$('uploadAbsoluteTime').checked;
 $('uploadPreviewAxisLabel').textContent=elapsed?'Elapsed hours':'Date / time';
 const duplicateSets=staged?[]:uploadPreviewWarnings(all);if(staged)$('uploadPreviewWarnings').hidden=true;
 const focus=staged?null:uploadPreviewFocus;
 const scoped=all;$('uploadPreviewCard').hidden=!scoped.length;el.hidden=!scoped.length;$('uploadPreviewControls').hidden=!scoped.length;
 if(!scoped.length){uploadPreviewPlots.delete(el);if(el._fullLayout)Plotly.purge(el);el.innerHTML='';return}
 const beam=beamOnly(all);
 el.dataset.helpMetric=beam?'Activity (%)':'';
 const positions=new Map(all.map((f,i)=>[f,i])),ordered=focus?[...scoped.filter(f=>f!==focus),focus]:scoped;
 const focusGroup=focus?duplicateSets.find(g=>g.includes(focus)):null;
 const focusColor=focusGroup?getComputedStyle($('uploadPreviewWarnings')).getPropertyValue('--duplicate-trace-'+(focusGroup.indexOf(focus)%2?'purple':'red')).trim():'';
 const items=ordered.map(f=>{
  const focused=f===focus,muted=!!focus&&!focused;
  return {f,data:cachedUploadPreviewData(f,beam,elapsed),name:esc(previewMouseLabel(f)),color:muted?'#8b929c':focused?focusColor:palette[positions.get(f)%palette.length],focused,opacity:muted?.23:focused?1:.75};
 }).filter(item=>item.data.x.length);
 const next={beam,elapsed,theme:document.documentElement.dataset.theme,width:el.clientWidth,height:el.clientHeight,items,ready:false};
 const old=uploadPreviewPlots.get(el),layout=el._fullLayout;
 // Do not skip a redraw after manual zoom/pan or when the preview is hidden/resized.
 if(next.width>0&&next.height>0&&layout?.xaxis?.autorange===true&&layout?.yaxis?.autorange===true&&sameUploadPreviewPlot(old,next))return;
 const traces=items.map(({data,name,color:traceColor,focused,opacity:traceOpacity})=>{
  const {x,y,hasCounter}=data;
  if(beam){
   return {type:'scatter',mode:'lines+markers',name,x:x.slice(),y:y.slice(),connectgaps:false,line:{width:focused?2.8:1.4,color:traceColor},marker:{size:focused?4:3,color:traceColor},opacity:traceOpacity,hovertemplate:elapsed?'%{fullData.name}<br>Elapsed hour midpoint: %{x:.1f}<br>Hourly mean activity: %{y:.2f}%<extra></extra>':'%{fullData.name}<br>%{x|%Y-%m-%d %H:%M} (hour midpoint)<br>Hourly mean activity: %{y:.2f}%<extra></extra>'};
  }
  return {type:'scatter',mode:'lines',name:name+(hasCounter?'':' (Pellet events)'),x:x.slice(),y:y.slice(),connectgaps:false,line:{width:focused?2.8:1.2,shape:'hv',color:traceColor},opacity:traceOpacity,hovertemplate:elapsed?'%{fullData.name}<br>Elapsed hours: %{x:.2f}<br>Pellets: %{y}<extra></extra>':'%{fullData.name}<br>%{x|%Y-%m-%d %H:%M:%S}<br>Pellets: %{y}<extra></extra>'};
 });
 if(!traces.length){uploadPreviewPlots.delete(el);if(el._fullLayout)Plotly.purge(el);el.innerHTML='<p>No valid timestamps available for the recording preview.</p>';return}
 uploadPreviewPlots.set(el,next);
 const rendered=Plotly.react(el,traces,{height:290,margin:{l:60,r:16,t:12,b:32},font:{family:'Inter, Arial',size:11,color:'#21364c'},showlegend:false,hovermode:'closest',xaxis:{type:elapsed?'linear':'date',title:'',showgrid:false,automargin:true,autorange:true},yaxis:{title:beam?'Hourly mean activity (%)':'Cumulative pellet count',rangemode:'tozero',autorange:true,showgrid:false,automargin:true}},{responsive:true,displaylogo:false,displayModeBar:false});
 Promise.resolve(rendered).then(()=>{if(uploadPreviewPlots.get(el)===next){next.width=el.clientWidth;next.height=el.clientHeight;next.ready=true}},()=>{if(uploadPreviewPlots.get(el)===next)uploadPreviewPlots.delete(el)});
 return rendered;
}
function compactRecordingPath(name){
 const full=String(name),base=full.split(/[\\/]/).pop()||full,short=full.length>55?(base.length>55?base.slice(0,24)+'…'+base.slice(-26):'…/'+base):full;
 return '<div class="key-filename-cell" title="'+esc(full)+'"><span>'+esc(short)+'</span>'+(short!==full?'<details class="key-path-expand"><summary aria-label="Show full filename" title="Show full filename">…</summary><span class="key-full-path">'+esc(full)+'</span></details>':'')+'</div>';
}
function keyFilenameCell(f,i){
 if(key.length)return compactRecordingPath(f.name);
 const full=String(f.name),base=full.split(/[\\/]/).pop()||full,short=full.length>55?(base.length>55?base.slice(0,24)+'…'+base.slice(-26):'…/'+base):full,label=esc(short),expand=short!==full;
 const select=!key.length?'<button type="button" class="group-file-select" data-group-select="'+i+'" aria-pressed="false" title="Click or drag to select files">'+label+'</button>':'<span class="key-filename-short">'+label+'</span>';
 return '<div class="key-filename-cell" title="'+esc(full)+'">'+select+(expand?'<details class="key-path-expand"><summary aria-label="Show full filename" title="Show full filename">…</summary><span class="key-full-path">'+esc(full)+'</span></details>':'')+'</div>';
}
// Track download feedback by recording identity and actual export contents, not unrelated preference changes.
let keyDownloadRecords=[],keyDownloadBaseline='',keyDownloadCurrent='',keyDownloadTimer=0;
function keyDownloadFeedback(downloaded=false,exportRows=null){
 const button=$('exportKey'),status=$('keyDownloadStatus');if(!button||!status)return;
 const scoped=files;button.disabled=!scoped.length||importInProgress()||datasetBusy;
 if(!scoped.length){keyDownloadRecords=[];keyDownloadBaseline=keyDownloadCurrent='';status.hidden=true;return}
 const signature=JSON.stringify(exportRows??keyExportRows(scoped,archivalKeyRow));
 const same=scoped.length===keyDownloadRecords.length&&scoped.every((f,i)=>f===keyDownloadRecords[i]);
 if(!same){keyDownloadRecords=[...scoped];keyDownloadBaseline=keyDownloadCurrent=signature;clearTimeout(keyDownloadTimer);status.hidden=true;button.classList.remove('key-download-glow')}
 const changed=signature!==keyDownloadCurrent;keyDownloadCurrent=signature;
 if(downloaded){keyDownloadBaseline=signature;clearTimeout(keyDownloadTimer);button.classList.remove('key-download-glow');status.dataset.state='downloaded';status.textContent='✓ Key download started';status.hidden=false;keyDownloadTimer=setTimeout(()=>{if(status.dataset.state==='downloaded')status.hidden=true},2500);return}
 if(signature!==keyDownloadBaseline){clearTimeout(keyDownloadTimer);status.dataset.state='modified';status.textContent='Key modified · Download updated copy';status.hidden=false;if(changed){button.classList.remove('key-download-glow');void button.offsetWidth;button.classList.add('key-download-glow')}}
 else if(status.dataset.state==='modified'){status.hidden=true;button.classList.remove('key-download-glow')}
}
function keyView(){keyDownloadFeedback();const keyName=$('keyFilename');keyName.textContent=key.length?keyMsg:'';keyName.hidden=!keyName.textContent;$('deleteImportedKey').hidden=!key.length;$('clearBtn').disabled=!files.length;let c=cols(),scoped=selectedFiles();const fileIndices=new Map();files.forEach((f,i)=>{if(!fileIndices.has(f))fileIndices.set(f,i)});c=[...['Mouse_ID','Group','Exclude'].filter(k=>c.includes(k)),...c.filter(k=>!['Mouse_ID','Group','Exclude'].includes(k))];const issuesByFile=new Map(scoped.map(f=>[f,failures(f)]));const excludeIndex=c.indexOf('Exclude');const columnOrder=c.map((k,j)=>({k,j})).filter(({k})=>k!=='Exclude'&&norm(k)!=='exclusionnotes');const excludeHeading=excludeIndex<0?'':'<th class="key-exclude-heading">Exclude</th>';const excludeCell=(f,i)=>excludeIndex<0?'':'<td style="text-align:center"><input type="checkbox" style="width:16px;height:16px;vertical-align:middle;cursor:pointer" data-field="Exclude" aria-label="'+esc('Exclude '+f.name)+'" data-i="'+i+'" data-j="'+excludeIndex+'" '+(excludedWithIssues(f,issuesByFile.get(f))?'checked ':'')+(issuesByFile.get(f).length?'disabled title="'+esc('Excluded by QC: '+issuesByFile.get(f).join(', '))+'"':'')+'></td>';$('keyTable').innerHTML=scoped.length?'<table><thead><tr>'+excludeHeading+'<th>Filename</th>'+(key.length?'<th>Key match</th>':'')+columnOrder.map(({k})=>'<th>'+esc(k)+'</th>').join('')+'<th>ExclusionNotes</th></tr></thead><tbody>'+scoped.map(f=>[f,fileIndices.get(f)]).map(([f,i])=>'<tr>'+excludeCell(f,i)+'<td>'+keyFilenameCell(f,i)+'</td>'+(key.length?'<td>'+esc(f.status)+'</td>':'')+columnOrder.map(({k,j})=>'<td><div class="key-fit'+(k==='Mouse_ID'?' key-mouse-id':'')+'"><span aria-hidden="true">'+esc(f.meta[k])+'</span><input type="text" data-field="'+esc(k)+'" aria-label="'+esc(k+' '+f.name)+'" data-i="'+i+'" data-j="'+j+'" value="'+esc(f.meta[k])+'"></div></td>').join('')+'<td data-exclusion-notes style="min-width:130px;max-width:300px;white-space:normal;overflow-wrap:anywhere"></td></tr>').join('')+'</tbody></table>':'<p style="padding:15px">Choose FED3 recordings or load the synthetic sample to build your metadata key.</p>';$('keyTable').querySelectorAll('tbody tr').forEach((row,i)=>keyRowShade(scoped[i],row,issuesByFile.get(scoped[i])));$('keyQCReport').innerHTML=qcReport();$('keyTable').oninput=e=>{if(e.target.matches('.key-fit input'))e.target.previousElementSibling.textContent=e.target.value};$('keyTable').querySelectorAll('input[data-field]').forEach(el=>el.onchange=()=>{pushMetadataUndo([files[el.dataset.i]]);invalidateMetadataMetrics();files[el.dataset.i].meta[c[el.dataset.j]]=el.type==='checkbox'?(el.checked?'1':'0'):el.value.trim();if(c[el.dataset.j]==='Exclude'){const f=files[el.dataset.i];overrides.delete(f.name);duplicateReviewExclusions.delete(f.name);keyRowShade(files[el.dataset.i],el.closest('tr'));$('keyQCReport').innerHTML=qcReport()}focusTask='';if(c[el.dataset.j]==='Session_type'){calc(files[el.dataset.i]);render();}if(c[el.dataset.j]==='Group')quickGroupUI();rememberMetadata()});$('keyUploadStatus').hidden=!keyMsg;$('keyUploadStatus').textContent=keyMsg;$('keyUploadStatus').title=keyMsg;$('message').textContent=files.length?(demoMode?'Synthetic sample · ':'')+countLabel(files.length,'recording')+' loaded':'';$('message').className='upload-success';$('keyMessage').hidden=!logs.length;$('keyMessage').textContent=logs.join(' • ');$('loadSampleData').disabled=!!files.length;updateDatasetButtons();quickGroupUI();bindQuickGroupSelection();$('keyTable').querySelectorAll('.key-mouse-id input').forEach(el=>{el.title=el.value;el.addEventListener('input',()=>{el.title=el.value})})}
async function readKey(file){try{let rows;if(/\.csv$/i.test(file.name))rows=Papa.parse(await file.text(),{header:true,skipEmptyLines:'greedy'}).data;else rows=workbookKeyRows(await file.arrayBuffer());let next=rows.map(keyRow).map(({match_status,...r})=>r).filter(k=>k.filename||k.id||k.Mouse_ID);if(!next.length)throw Error('A filename, File, id or Mouse_ID column is required.');pushMetadataUndo();const firstKey=!key.length;key=next;const index=buildKeyMatchIndex(key,files);files.forEach(f=>{f.meta={...f.baseMeta};match(f,files,index);calc(f)});reconcileQCOverridesAfterKeyImport(firstKey);focusTask='';keyMsg=file.name;render();rememberMetadata()}catch(e){keyMsg=e.message;render()}}
function switchTab(n){page=n;render()}
function prefersGenotypeGrouping(fs){return fs.some(f=>f.preferGenotypeGrouping===true||/(?:^|[\\/])Behavior[\\/]\d+_[^\\/]+[\\/]\d+_(?:Bandit100_0|Bandit80_20|FR1|PR|BEAM)[\\/]L1[\\/]/i.test(f.name))}
function defaultGroup(fs){
 if(prefersGenotypeGrouping(fs))return 'Genotype';
 const levels=k=>new Set(fs.map(f=>String(f.meta[k]??'').trim()).filter(Boolean));
 return levels('Group').size<=1&&levels('Genotype').size===2?'Genotype':'Group';
}
function render(){updateUndoButtons();invalidateMetadataMetrics();resetColorLookup();if(page!==1){cancelRLFit();cancelClustering();stopQCPlots();$('body').querySelectorAll('.js-plotly-plot').forEach(el=>Plotly.purge(el));$('body').replaceChildren()}fillMissingMouseIDs(files);$('saveSession').disabled=!files.length||datasetBusy;reconcileProtocols();if(autoGroup&&selectedFiles().length)gx=defaultGroup(selectedFiles());const layout=document.querySelector('.layout'),empty=page!==0&&!files.length;layout.classList.toggle('no-recordings',empty);layout.classList.toggle('slicer-layout',!empty&&page===1&&view==='Data Selection');$('selectionSidebar').hidden=!(page===1&&view==='Data Selection');if($('selectionSidebar').hidden)$('selectionSidebar').replaceChildren();document.querySelectorAll('.top-nav button[data-tab]').forEach(el=>{let selected=el.dataset.tab===(page===2?'Key':page===1?view:'Upload');el.classList.toggle('active',selected);if(selected)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});$('upload').classList.toggle('active',page===0);$('keyPanel').classList.toggle('active',page===2&&!empty);$('plots').classList.toggle('active',page===1&&!empty);const emptyPanel=$('noRecordingsPanel');if(emptyPanel)emptyPanel.classList.toggle('active',empty);$('uploadSidebarOptions').style.display=page===0?'flex':'none';$('keySidebarOptions').style.display=page===2?'flex':'none';$('plotSidebarOptions').style.display=page===1?'block':'none';if(empty&&emptyPanel){cancelRLFit();cancelClustering();stopQCPlots();return}if(page===0){uploadView();return}if(page===2){keyView();if(key.length&&selectedFiles().length)$('keyUploadStatus').textContent=selectedFiles().filter(f=>f.status==='Matched').length+'/'+selectedFiles().length+' matched';return}sidebar();dashboard()}

// Session-local undo history; recording identity prevents applying old edits to a newly loaded dataset.
const metadataUndo=[];
function pushMetadataUndo(targets=files){
 const entries=targets.map(f=>({f,meta:{...f.meta},status:f.status,generatedMouseID:f.generatedMouseID,override:overrides.has(f.name)?overrides.get(f.name):undefined,duplicate:duplicateReviewExclusions.has(f.name)}));
 metadataUndo.push({entries,key:key.map(k=>({...k})),keyMsg,recordingCount:files.length});if(metadataUndo.length>30)metadataUndo.shift();updateUndoButtons();
}
function updateUndoButtons(){const ok=metadataUndo.some(s=>s.entries.length&&s.entries.every(e=>files.includes(e.f)));for(const id of ['undoKey','undoQC']){const b=$(id);if(b)b.disabled=!ok}}
function undoMetadata(){if(importInProgress()||datasetBusy)return;let s;while(metadataUndo.length){const a=metadataUndo.pop();if(a.entries.length&&a.entries.every(e=>files.includes(e.f))){s=a;break}}if(!s){updateUndoButtons();return}key=s.key;keyMsg=s.keyMsg;const previousFiles=key.length&&s.recordingCount<files.length?files.slice(0,s.recordingCount):null;const previousIndex=previousFiles?buildKeyMatchIndex(key,previousFiles):undefined,currentIndex=previousFiles?buildKeyMatchIndex(key,files):undefined;for(const e of s.entries){const f=e.f,old=effectiveSession(f);f.meta={...e.meta};f.status=e.status;f.generatedMouseID=e.generatedMouseID;if(e.override===undefined)overrides.delete(f.name);else overrides.set(f.name,e.override);if(e.duplicate)duplicateReviewExclusions.add(f.name);else duplicateReviewExclusions.delete(f.name);if(previousFiles?.includes(f))reconcileAppendedKey(f,previousFiles,files,previousIndex,currentIndex);if(old!==effectiveSession(f))calc(f)}render();rememberMetadata()}

// Keep the Data import sidebar aligned with the saved-session and preview cards.
{const top=document.querySelector('#upload .upload-top-grid'),side=document.querySelector('.layout>.side');if(top&&side){const sync=()=>{const height=top.getBoundingClientRect().height;if(height>0)side.style.setProperty('--upload-top-height',height+'px')};new ResizeObserver(sync).observe(top);sync();}}
