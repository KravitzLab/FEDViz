// FEDViz — core/selection.js
const modeTrials=f=>!(f?(isFreeFeed(f)||isBeam(f)):(freeFeedOnly()||beamOnly()))&&['Trials','Both'].includes(slice.mode),modeTime=()=>['Time','Both'].includes(slice.mode);
// Use the selected clock time on the first recording calendar day.
const SYNC_DAY=86400000,SYNC_MIN=60000;
function shortAlignmentSummary(fs){
 const durations=fs.map(f=>profile(f).minutes).filter(v=>finite(v)&&v>=0);
 const short=durations.filter(v=>v<24*60).length;
 return {short,total:durations.length,many:short>0&&short/durations.length>=0.25};
}
function defaultSynchronization(fs){
 if(fs.length&&beamOnly(fs))return 'ClockTime';
 const {short}=shortAlignmentSummary(fs);
 return short?'None':'ClockTime';
}
let alignmentDatasetRows=null,alignmentDatasetProtocol='';
function resetAlignmentForNewDataset(fs){
 const rows=fs.map(f=>f.rows);
 const changed=!alignmentDatasetRows||alignmentDatasetProtocol!==selectedProtocol||rows.length!==alignmentDatasetRows.length||rows.some((r,i)=>r!==alignmentDatasetRows[i]);
 if(changed){alignmentDatasetRows=rows;alignmentDatasetProtocol=selectedProtocol;if(!slice.syncManual&&shortAlignmentSummary(fs).many){slice.syncMode='None';slice.syncDay=null}}
}
function applyDefaultSynchronization(fs=selectedFiles()){
 if(beamOnly(fs))fs=beamMouseCohort(fs.filter(beamSourceEligible)).recordings;
 resetAlignmentForNewDataset(fs);
 if(!slice.syncManual&&fs.length){slice.syncMode=defaultSynchronization(fs);slice.syncDay=null;}
}
function syncActive(){return slice.syncMode!=='None'}
function clockLabel(minute){return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')}
function dateLabel(day){return finite(day)?new Date(day*SYNC_DAY).toISOString().slice(0,10):'No timestamp data'}
// Clock alignment always uses the first recording calendar day, never the next day.
function alignedBounds(f){
 const p=profile(f);let start=p.first,end=p.last;
 if(!syncActive())return {start,end};
 if(!finite(start)||!finite(end))return {start:NaN,end:NaN};
 const cutoff=Math.floor(start/SYNC_DAY)*SYNC_DAY+slice.syncMinute*SYNC_MIN;
 return {start:cutoff,end};
}
function alignedStart(f){return alignedBounds(f).start}
function alignedRows(f){
 if(!syncActive())return f.rows;
 const {start,end}=alignedBounds(f);return f.rows.filter(r=>finite(r.t)&&r.t>=start&&r.t<=end);
}
// Find block boundaries in the original recording before applying a time or trial cut.
function recordingBlocks(rows,pr){
 const blocks=[];let start=0,initial=false,prev=null,counter=null,rich='',pendingReset=false;
 const finish=(end,complete,marker=-1)=>{if(end>=start)blocks.push({start,end,initial,complete,marker})};
 for(let i=0;i<rows.length;i++){
  const r=rows[i],b=r.bpc,side=['Left','Right'].includes(r.rich)?r.rich:'';
  const restart=prev&&(r.concat!==prev.concat||r.e==='Startup'||(finite(r.t)&&finite(prev.t)&&r.t<prev.t));
  if(!prev||restart){if(prev)finish(i-1,false);start=i;initial=finite(b)&&b===0;counter=null;rich='';pendingReset=false}
  const reset=!restart&&counter!==null&&finite(b)&&b===0&&counter>0;
  const reversal=!pr&&!restart&&rich&&side&&side!==rich;
  const delayedReversal=reversal&&pendingReset;
  if(reset||reversal&&!delayedReversal){
   const reward=!pr&&r.e==='Pellet',cut=reward?i+1:i;
   finish(cut-1,true,i);
   start=cut;initial=true;counter=null;pendingReset=!pr&&reset&&!reversal;
  }
  if(delayedReversal)pendingReset=false;
  if(finite(b)){if(i===start&&b===0)initial=true;counter=b;if(b>0&&!reset)pendingReset=false}
  if(side)rich=side;prev=r;
 }
 if(rows.length)finish(rows.length-1,false);
 return blocks;
}
const recordingBlockCache=new WeakMap();
function blockIndex(f){
 const pr=isPR1(f),cached=recordingBlockCache.get(f.rows);
 if(cached&&cached.pr===pr)return cached;
 const value={pr,hasCounter:f.rows.some(r=>finite(r.bpc)),indices:new Map(f.rows.map((r,i)=>[r,i])),blocks:recordingBlocks(f.rows,pr)};
 recordingBlockCache.set(f.rows,value);return value;
}
function blockTrimEnabled(f){return (isBandit(f)||isPR1(f))&&(slice.omitInitialBlock||slice.omitFinalBlock)}
function trimIncompleteBlocks(f,rows,omitInitial=slice.omitInitialBlock,omitFinal=slice.omitFinalBlock){
 if(!rows.length||(!omitInitial&&!omitFinal)||(!isBandit(f)&&!isPR1(f)))return rows;
 const {hasCounter,indices,blocks:all}=blockIndex(f);
 if(!hasCounter)return rows;
 const first=indices.get(rows[0]),last=indices.get(rows.at(-1));
 const blocks=all.filter(b=>b.end>=first&&b.start<=last);
 if(!blocks.length)return rows;
 let lo=first,hi=last;
 if(omitInitial){const b=blocks.find(b=>b.initial&&b.start>=first);if(!b)return [];lo=b.start}
 if(omitFinal){const b=blocks.slice().reverse().find(b=>b.complete&&b.end<=last&&b.marker<=last);if(!b)return [];hi=isPR1(f)?b.marker:b.end}
 return lo<=hi?rows.filter(r=>{const i=indices.get(r);return i>=lo&&i<=hi}):[];
}
function computeRawSliceRows(f){
 if(slice.mode==='All data'&&!syncActive())return f.rows;
 const rows=alignedRows(f),{start,end}=alignedBounds(f),trialCount=rows.filter(choice).length,trialN=slice.trialN??trialCount,minutes=(slice.timeN??Infinity)*60;
 let n=0;
 return rows.filter(r=>{
   if(choice(r))n++;
   if(modeTrials(f)&&trialN<trialCount&&(slice.trialEdge==='First'?n>trialN:n<=trialCount-trialN))return false;
   if(!modeTime())return true;
   const elapsed=(slice.timeEdge==='First'?r.t-start:end-r.t)/60000;
   return finite(elapsed)&&elapsed>=0&&elapsed<=minutes;
 });
}
const selectionCache=new WeakMap(),sliceSourceRows=new WeakMap();
const perfCounts={selectionHits:0,selectionMisses:0,metricHits:0,metricMisses:0,metricMs:0,qcPlots:0,reversalHits:0,reversalMisses:0};
function selectionSignature(f){return JSON.stringify([slice.mode,slice.trialN,slice.trialEdge,slice.timeN,slice.timeEdge,slice.syncMode,slice.syncMinute,slice.syncDay,slice.omitInitialBlock,slice.omitFinalBlock,effectiveSession(f)])}
function selectionEntry(f){const key=selectionSignature(f),old=selectionCache.get(f);if(old&&old.key===key&&old.source===f.rows){perfCounts.selectionHits++;return old}perfCounts.selectionMisses++;const raw=computeRawSliceRows(f),rows=trimIncompleteBlocks(f,raw),entry={key,source:f.rows,raw,rows};selectionCache.set(f,entry);return entry}
function rawSliceRows(f){return selectionEntry(f).raw}
function sliceRows(f){return selectionEntry(f).rows}
const qcSliceCache=new WeakMap();
function qcSlice(f){
 if(slice.mode==='All data'&&!syncActive())return f;
 const key=JSON.stringify([slice.mode,slice.trialN,slice.trialEdge,slice.timeN,slice.timeEdge,slice.syncMode,slice.syncMinute,slice.syncDay,slice.omitInitialBlock,slice.omitFinalBlock,effectiveSession(f)]);
 const cached=qcSliceCache.get(f);if(cached&&cached.key===key&&cached.source===f.rows)return cached.value;
 const rows=rawSliceRows(f),value={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 qcSliceCache.set(f,{key,source:f.rows,value});return value;
}
function sliceFile(f,calculate=true){
 const rows=sliceRows(f),p=profile(f),{start,end}=alignedBounds(f);
 if(slice.mode==='All data'&&!syncActive()&&!blockTrimEnabled(f))return f;
 const entry=selectionEntry(f);let out=entry.preview;if(!out){out={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 let first=Math.max(p.first,start),last=Math.min(p.last,end);
 if(modeTime()){if(slice.timeEdge==='First')last=Math.min(last,start+slice.timeN*3600000);else first=Math.max(first,end-slice.timeN*3600000)}
 if(modeTrials(f)){
  const choices=alignedRows(f).filter(choice);
  if(choices.length>slice.trialN){
   if(slice.trialEdge==='Last')first=Math.max(first,choices[choices.length-slice.trialN].t);
   else last=Math.min(last,choices[slice.trialN].t);
  }
 }
 if(blockTrimEnabled(f)){const raw=rawSliceRows(f);if(rows[0]!==raw[0])first=rows[0]?.t??NaN;if(rows.at(-1)!==raw.at(-1))last=rows.at(-1)?.t??NaN;}
 out.alignedStart=first;out.observedStart=first;out.alignedEnd=last;
 sliceSourceRows.set(out,f.rows);entry.preview=out;}out.meta=f.meta;out.status=f.status;out.name=f.name; if(calculate){if(entry.metrics){perfCounts.metricHits++;out.m=entry.metrics.m;out.windows=entry.metrics.windows;out.prExp=entry.metrics.prExp}else{const t=performance.now();calc(out);perfCounts.metricMs+=performance.now()-t;perfCounts.metricMisses++;entry.metrics={m:out.m,windows:out.windows,prExp:out.prExp}}}return out;
}
// Eligibility uses the selected time/trial window before incomplete-block trimming.
// Metric exposure and retained rows still reflect the actual trimmed analysis.
function preBlockWindow(f){
 const p=profile(f),{start,end}=alignedBounds(f);
 let first=Math.max(p.first,start),last=Math.min(p.last,end);
 if(modeTime()){if(slice.timeEdge==='First')last=Math.min(last,start+slice.timeN*3600000);else first=Math.max(first,end-slice.timeN*3600000)}
 if(modeTrials(f)){
  const choices=alignedRows(f).filter(choice);
  if(choices.length>slice.trialN){
   if(slice.trialEdge==='Last')first=Math.max(first,choices[choices.length-slice.trialN].t);
   else last=Math.min(last,choices[slice.trialN].t);
  }
 }
 return {minutes:(last-first)/60000,trials:rawSliceRows(f).filter(choice).length};
}
function meetsWindow(f,checkLength=false){
 const p=profile(f),{start,end}=alignedBounds(f);
 if(syncActive()&&(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end))return false;
 if(!modeTime()&&!modeTrials(f))return !(slice.requireFull&&syncActive()&&(p.first>start||p.last<end));
 if(slice.requireFull&&syncActive()&&(p.first>start||p.last<end))return false;
 const w=preBlockWindow(f),strict=slice.requireFull||checkLength;
 const minHours=finite(slice.timeMin)?slice.timeMin:(strict?slice.timeN:0),minTrials=finite(slice.trialMin)?slice.trialMin:(strict?slice.trialN:0);
 if(modeTime()&&minHours>0&&(!finite(w.minutes)||w.minutes+1e-8<60*minHours))return false;
 if(modeTrials(f)&&minTrials>0&&w.trials<minTrials)return false;
 return true;
}

// BEAM source files stay intact for Key, QC and session persistence.
// Only explicitly identified mice are combined; no filename-based guesses.
const beamMergeCache=new WeakMap();
function beamExplicitID(f){return resolveMouseIdentity(f).id}
function beamSourceEligible(f){return !(overrides.get(f.name)??keyExcludes(f))&&!(key.length&&f.status==='Ambiguous')&&(!qc.excludeRTC||!rtcIssues(f).length)}
function beamMouseCohort(sources,primary=gx,secondary=gh){
 const by=new Map(),warnings=[],recordings=[],issues=[];let missing=0;
 for(const g of beamSourceGroups(sources)){if(!g.id){for(const f of g.sources){missing++;issues.push({reason:'Missing mouse ID',detail:'Assign an explicit Mouse_ID in Load Key before analysis',sources:[f.name]})}continue}by.set(g.id,g.sources)}
 if(missing)warnings.push(missing+' source file(s) omitted: explicit Mouse_ID required');
 const fields=uniq(['Group','Sex','Genotype','Strain',...String(primary||'').split(' ⊕ '),...String(secondary||'').split(' ⊕ ')]).filter(Boolean);
 for(const [id,parts] of by){
  const signature=JSON.stringify([id,fields,parts.map(f=>[f.name,f.meta,f.status,f.generatedMouseID])]),old=beamMergeCache.get(parts[0]);
  if(old&&old.signature===signature&&parts.length===old.rows.length&&parts.every((f,i)=>f.rows===old.rows[i])){if(old.recording)recordings.push(old.recording);if(old.warning){warnings.push(old.warning);if(!old.recording)issues.push({reason:'BEAM merge conflict',detail:old.warning,sources:parts.map(f=>f.name)})}continue}
  const result={signature,rows:parts.map(f=>f.rows),recording:null,warning:''};
  const values=k=>uniq(parts.map(f=>String(f.meta[k]??'').trim()).filter(Boolean));
  const conflicts=fields.filter(k=>values(k).length>1);
  if(conflicts.length)result.warning=id+': conflicting metadata ('+conflicts.join(', ')+'); mouse omitted';
  else{
   const series=parts.map(f=>({f,rows:f.rows.filter(r=>finite(r.t)).slice().sort((a,b)=>a.t-b.t)})).filter(o=>o.rows.length);
   const seen=new Map(),rows=[],payload=r=>JSON.stringify(['activity','inactivity','battery','temperature','humidity','pressure','lux','reboot'].map(k=>finite(r[k])?r[k]:null));let conflict=false,duplicates=0;
   // Overlapping source ranges must agree at every observed timestamp in the overlap.
   for(let i=0;i<series.length&&!conflict;i++)for(let j=0;j<i&&!conflict;j++){
    const a=series[i].rows,b=series[j].rows,lo=Math.max(a[0].t,b[0].t),hi=Math.min(a.at(-1).t,b.at(-1).t);if(lo>hi)continue;
    const aa=new Map(a.filter(r=>r.t>=lo&&r.t<=hi).map(r=>[r.t,payload(r)])),bb=new Map(b.filter(r=>r.t>=lo&&r.t<=hi).map(r=>[r.t,payload(r)]));
    if(aa.size!==bb.size||[...aa].some(([t,x])=>bb.get(t)!==x))conflict=true;
   }
   for(const {f,rows:rs} of series)for(const r of rs){const x=payload(r);if(seen.has(r.t)){if(seen.get(r.t)!==x)conflict=true;else duplicates++;continue}seen.set(r.t,x);rows.push({...r,concat:f.name})}
   if(conflict)result.warning=id+': conflicting or nonmatching overlapping timestamps; mouse omitted';
   else if(!rows.length)result.warning=id+': no valid timestamps; mouse omitted';
   else{
    rows.sort((a,b)=>a.t-b.t);
    const meta=Object.fromEntries(uniq(parts.flatMap(f=>Object.keys(f.meta))).filter(k=>values(k).length===1).map(k=>[k,values(k)[0]]));
    Object.assign(meta,{Mouse_ID:id,Session_type:'BEAM',Exclude:''});
    const name='BEAM mouse: '+id;
    const f={name,rows,meta,baseMeta:{...meta},sessionType:'BEAM',secondsOK:false,status:'Combined',beamSources:parts.map(p=>p.name),beamDuplicateSamples:duplicates};calc(f);result.recording=f;
    if(duplicates)result.warning=id+': '+duplicates+' identical overlapping samples counted once';
   }
  }
  beamMergeCache.set(parts[0],result);if(result.recording)recordings.push(result.recording);if(result.warning){warnings.push(result.warning);if(!result.recording)issues.push({reason:'BEAM merge conflict',detail:result.warning,sources:parts.map(f=>f.name)})}
 }
 return {recordings,warnings,issues,sourceCount:sources.length};
}
function beamSelectedCohort(){return beamMouseCohort(selectedFiles().filter(beamSourceEligible))}
 // Source groups retain provenance, including excluded sources and unresolved IDs.
 function groupRecordingSources(sources,identity,unresolvedKey=f=>f.name){
  const groups=new Map();
  for(const f of sources){const id=identity(f),k=id?'mouse:'+id:'unresolved:'+unresolvedKey(f);if(!groups.has(k))groups.set(k,{id,sources:[]});groups.get(k).sources.push(f)}
  return [...groups.values()];
 }
 function beamSourceGroups(sources=selectedFiles()){return groupRecordingSources(sources,beamExplicitID)}

 function selectedAnalysisUnits(){return beamOnly()?beamSelectedCohort().recordings:selectedFiles()}
 function beamUnitStatus(sources=selectedFiles()){
  const groups=beamSourceGroups(sources),cohort=beamMouseCohort(sources.filter(beamSourceEligible)),byID=new Map(cohort.recordings.map(f=>[beamExplicitID(f),f]));
  return groups.map(g=>{const recording=byID.get(g.id),rs=recording?reasons(recording):uniq([...g.sources.flatMap(reasons),...cohort.issues.filter(o=>o.sources.some(n=>g.sources.some(f=>f.name===n))).map(o=>o.reason),...(!g.id?['Missing mouse ID']:[])]);return {...g,recording,excluded:!recording||excludedFile(recording),reasons:rs}});
 }

function beamAnalysisNote(){const a=beamSelectedCohort();return a.sourceCount+' eligible source files → '+a.recordings.length+' mice. Files are combined by explicit Mouse_ID before filtering.'+(a.warnings.length?' '+a.warnings.join(' · '):'')}

function analyzed(){return active().filter(f=>meetsWindow(f)).map(f=>sliceFile(f)).filter(f=>profile(f).trials>0||((isBeam(f)||isFreeFeed(f)||isFR1(f)||isPR1(f)||view==='Meal analysis'||view==='Circadian'||view==='Daily Analysis'||view==='Behavioral Variability'||view==='Stats')&&f.rows.length>0))}
function emptyAnalysisReasons(fs){
 const counts=new Map(),add=k=>counts.set(k,(counts.get(k)||0)+1);
 for(const f of fs){
  const p=profile(f);
  if(!p.trials&&!isFreeFeed(f)&&!isBeam(f)){add('No Left/Right choice events in the original recording');continue}
  if(syncActive()){
   const {start,end}=alignedBounds(f);
   if(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end||
      (slice.requireFull&&(p.first>start||p.last<end))||!((isBeam(f)||isFreeFeed(f))?alignedRows(f).length:alignedRows(f).some(choice))){
    add('Circadian synchronization: no usable trials at the selected alignment time');continue;
   }
  }
  if(blockTrimEnabled(f)&&rawSliceRows(f).some(choice)&&!sliceRows(f).some(choice)){add('Data selection: no trials remain after incomplete-block trimming');continue}
  if(!meetsWindow(f)||!((isBeam(f)||isFreeFeed(f))?sliceRows(f).length:sliceRows(f).some(choice))){add('Data selection: requested hours/trials window is too short or not covered');continue}
  const rs=failures(f);
  if(rs.length){for(const reason of rs)add('Quality Control: '+reason);continue}
  if(overrides.get(f.name)??keyExcludes(f)){add(overrides.get(f.name)===true?'Manually excluded':'Excluded in metadata key');continue}
  add('No eligible data after filtering');
 }
 return [...counts];
}
function showEmptyAnalysis(){
 const beam=beamOnly(),fs=selectedAnalysisUnits(),reasons=emptyAnalysisReasons(fs);
 if(beam&&!fs.length)reasons.push(['No mergeable eligible mice; review source exclusions and Mouse_ID assignments',beamSourceGroups().length]);
 $('summary').textContent='0 of '+(beam?beamSourceGroups().length:fs.length)+(beam?' mouse units retained':' recordings retained');
 const alignment= reasons.some(([reason])=>reason.startsWith('Circadian synchronization'));
 const selection=alignment||reasons.some(([reason])=>reason.startsWith('Data selection'));
 const qcIssue=reasons.some(([reason])=>reason.startsWith('Quality Control')||reason.includes('excluded')||reason.includes('Excluded'));
 $('body').innerHTML='<h2>No eligible recordings</h2>'+((fs.length||beam)?'<p>Here is why recordings are not available in the current analysis:</p><ul>'+reasons.map(([reason,n])=>'<li><strong>'+n+' of '+(beam?beamSourceGroups().length:fs.length)+'</strong> — '+esc(reason)+'</li>').join('')+'</ul><p>QC reasons can overlap; alignment and selection are checked first.</p>':'<p>Select a task type on the Upload tab.</p>')+(alignment?'<p>For short behavioral sessions, turn off circadian synchronization to retain trials at their original recording times.</p>':'')+'<div class="actions">'+(alignment?btn('Turn off synchronization','emptyDisableSync'):'')+(selection?btn('Review data selection','emptySelection'):'')+(qcIssue?btn('Review quality control','emptyQC'):'')+(!fs.length?btn('Go to Upload','emptyUpload'):'')+'</div>';
 if($('emptyDisableSync'))bind('emptyDisableSync',()=>{slice.syncManual=true;slice.syncMode='None';savePreferences();render()});
 if($('emptySelection'))bind('emptySelection',()=>{view='Data Selection';render()});
 if($('emptyQC'))bind('emptyQC',()=>{view='Quality Control';render()});
 if($('emptyUpload'))bind('emptyUpload',()=>switchTab(0));
}
// Visualize exact retained rows; gray traces retain the original recorded values.
function selectionRawPreview(fs,eligible){
 const el=$('selectionRawPlot');if(!el)return;
 const beam=beamOnly(fs),endAligned=!syncActive()&&((modeTime()&&slice.timeEdge==='Last')||(!modeTime()&&modeTrials()&&slice.trialEdge==='Last'));
 const traces=[],allowed=new Set(eligible),hour=3600000;
 let xmin=Infinity,xmax=-Infinity;
 for(const [fileIndex,f] of fs.entries()){
  const p=profile(f),bounds=alignedBounds(f),anchor=syncActive()?(endAligned?bounds.end:bounds.start):(endAligned?p.last:p.first);
  if(!finite(anchor))continue;
  const retained=new Set(allowed.has(f)?sliceRows(f):[]),valid=f.rows.filter(r=>finite(r.t)),hasCounter=valid.some(r=>finite(r.pc)),x=[],y=[],rx=[],ry=[];
  let count=0,prev=null,prevValue=NaN,prevKept=false;
  if(beam){
   // Centered three-hour smoothing of hourly means, separately for retained and discarded segments.
   let bucket=null,segment=[];const flush=()=>{if(bucket){segment.push({t:bucket.t/bucket.n,v:bucket.sum/bucket.n,kept:bucket.kept,k:bucket.k});bucket=null}};
   const finish=()=>{flush();for(let i=0;i<segment.length;i++){const q=segment[i],neighbors=segment.slice(Math.max(0,i-1),i+2).filter(z=>Math.abs(z.k-q.k)<=1);const v=mean(neighbors.map(z=>z.v));x.push(q.t);y.push(q.kept?null:v);rx.push(q.t);ry.push(q.kept?v:null)}segment=[];x.push(null);y.push(null);rx.push(null);ry.push(null)};
   for(const r of valid){if(!finite(r.activity)||r.activity<0||r.activity>1)continue;const t=(r.t-anchor)/hour,k=Math.floor(t),kept=retained.has(r),split=prev&&(r.t<prev.t||r.t-prev.t>hour||kept!==prevKept);xmin=Math.min(xmin,t);xmax=Math.max(xmax,t);if(split)finish();else if(bucket&&bucket.k!==k)flush();if(!bucket)bucket={k,kept,t:0,sum:0,n:0};bucket.t+=t;bucket.sum+=100*r.activity;bucket.n++;prev=r;prevKept=kept}finish();
  }
  else 
  for(const r of valid){
   if(!hasCounter&&r.e==='Pellet')count++;
   const value=beam?(finite(r.activity)&&r.activity>=0&&r.activity<=1?100*r.activity:NaN):(hasCounter?r.pc:count);
   if(!finite(value))continue;
   const t=(r.t-anchor)/hour,kept=retained.has(r),split=prev&&(r.concat!==prev.concat||r.t<prev.t||(beam&&r.t-prev.t>hour));
   xmin=Math.min(xmin,t);xmax=Math.max(xmax,t);
   if(split){x.push(null);y.push(null);rx.push(null);ry.push(null)}
   // Keep transition boundaries even when a pellet counter is unchanged.
   if(beam||!prev||split||value!==prevValue||kept!==prevKept||r===valid.at(-1)){
    x.push(t);y.push(value);
    rx.push(t);ry.push(kept?value:null);
   }
   prev=r;prevValue=value;prevKept=kept;
  }
  const line={width:1.2,...(beam?{}:{shape:'hv'})},name=esc(f.name);
  if(!beam||y.some(v=>v!=null))traces.push({type:'scatter',mode:'lines',name,x,y,line:{...line,color:'#9ca3af'},opacity:.32,hoverinfo:'skip',connectgaps:false});
  if(!beam||ry.some(v=>v!=null))traces.push({type:'scatter',mode:'lines',name,x:rx,y:ry,line:{...line,color:palette[fileIndex%palette.length]},opacity:.85,connectgaps:false,hovertemplate:'%{fullData.name}<br>Hours: %{x:.2f}<br>'+ (beam?'Smoothed activity: %{y:.2f}%':'Pellets: %{y}')+'<extra></extra>'});
 }
 if(!traces.length){if(el._fullLayout)Plotly.purge(el);el.textContent='No readable recording timestamps.';return}
 // Shade only common time-window exclusions; trial and block cutoffs vary by recording.
 const lo=Math.min(0,xmin)-.2,hi=Math.max(0,xmax)+.2,shapes=[];
 const shade=(a,b)=>{a=Math.max(lo,a);b=Math.min(hi,b);if(b>a)shapes.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,fillcolor:'rgba(156,163,175,0.19)',line:{width:0},layer:'below'})};
 const alignmentTrims=syncActive();
 if(endAligned){if(modeTime())shade(xmin,-slice.timeN)}else{if(alignmentTrims)shade(xmin,0);if(modeTime()&&slice.timeEdge==='First')shade(slice.timeN,xmax)}
 const clockAxis=syncActive(),clockTicks=[],clockText=[];
 if(clockAxis){
  const span=hi-lo,step=span<=168?24:24*Math.ceil(span/144);
  for(let v=Math.ceil(lo/step)*step;v<=hi;v+=step){const day=Math.floor(v/24)+1;clockTicks.push(v);clockText.push(endAligned?(v===0?'End':v<0?Math.abs(v/24)+' d before end':'After end'):(day>=1?'Day '+day:'Before start'))}
 }
 const layout={shapes,height:320,margin:{l:64,r:18,t:14,b:48},showlegend:false,hovermode:'closest',xaxis:{title:clockAxis?'Recording day (aligned)':endAligned?'Hours relative to recording end':'Hours relative to recording start',...(clockAxis?{tickmode:'array',tickvals:clockTicks,ticktext:clockText}:{}),range:[Math.min(0,xmin)-.2,Math.max(0,xmax)+.2],showgrid:false,zeroline:true},yaxis:{title:beam?'Activity (%) · 3 h smoothed':'Cumulative pellet count',rangemode:'tozero',showgrid:false},font:{size:11}};
 const config={responsive:true,displayModeBar:false,displaylogo:false};
 // A shared night overlay is meaningful only on a common clock axis.
 const nightShapes=phase=>{const out=[],offset=((phase-slice.syncMinute/60)%24+24)%24;for(let t=offset+24*Math.floor((lo-offset-12)/24);t<hi;t+=24){const a=Math.max(lo,t),b=Math.min(hi,t+12);if(b>a)out.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,fillcolor:'rgba(5,15,48,0.48)',line:{width:0},layer:'below'})}return out};
 const nightLabel=$('selectionNightLabel');
 if(nightLabel){nightLabel.hidden=!clockAxis;nightLabel.style.display=clockAxis?'block':'none';nightLabel.textContent='Night: '+clockLabel(circLightsOff*60)+'–'+clockLabel(((circLightsOff+12)%24)*60)+' · Drag navy bands to adjust'}
 if(clockAxis)layout.shapes=[...nightShapes(circLightsOff),...shapes];
 el.onpointerdown=null;
 if(clockAxis)el.onpointerdown=e=>{
  if(e.button!==0||!el._fullLayout)return;
  const xa=el._fullLayout.xaxis,ya=el._fullLayout.yaxis,rect=el.getBoundingClientRect(),px=e.clientX-rect.left-xa._offset,py=e.clientY-rect.top-ya._offset;
  if(px<0||px>xa._length||py<0||py>ya._length)return;
  const x=xa.p2d(px),phase=((x+slice.syncMinute/60-circLightsOff)%24+24)%24;
  if(phase>=12)return;
  e.preventDefault();e.stopPropagation();el.setPointerCapture(e.pointerId);
  const initial=circLightsOff,startX=e.clientX,scale=(xa.range[1]-xa.range[0])/xa._length;
  let last=initial;
  const move=ev=>{if(ev.pointerId!==e.pointerId)return;last=((Math.round(initial+(ev.clientX-startX)*scale)%24)+24)%24;if(last===circLightsOff)return;circLightsOff=last;Plotly.relayout(el,{shapes:[...nightShapes(last),...shapes]});if(nightLabel)nightLabel.textContent='Night: '+clockLabel(last*60)+'–'+clockLabel(((last+12)%24)*60)+' · Drag navy bands to adjust'};
  const finish=ev=>{if(ev.pointerId!==e.pointerId)return;el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',finish);el.removeEventListener('pointercancel',finish);if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);savePreferences()};
  el.addEventListener('pointermove',move);el.addEventListener('pointerup',finish);el.addEventListener('pointercancel',finish);
 };
 // Replace the preview directly; interpolating null-separated traces can create misleading lines.
 Plotly.react(el,traces,layout,config);
}

// Choose readable ticks without widening the histogram's existing padded range.
function durationHistogramTicks(lo,hi,preferred){
 const span=hi-lo;if(!finite(span)||span<=0)return [lo,hi];
 let step=preferred;
 const count=()=>Math.floor(hi/step+1e-9)-Math.ceil(lo/step-1e-9)+1;
 if(count()<2){const target=span/3,power=10**Math.floor(Math.log10(target));step=[1,2,2.5,5,10].map(x=>x*power).filter(x=>x<=target).at(-1)||power;}
 const ticks=[];for(let i=Math.ceil(lo/step-1e-9);i<=Math.floor(hi/step+1e-9)&&ticks.length<100;i++)ticks.push(+((i*step).toPrecision(12)));
 return ticks.length>=2?ticks:[lo,hi];
}
function slicer(){
 const beam=beamOnly(),candidates=beam?beamSelectedCohort().recordings:selectedFiles().filter(f=>!qc.excludeRTC||!rtcIssues(f).length),fs=beam?candidates:candidates.filter(f=>!(overrides.get(f.name)??keyExcludes(f))),all=candidates.map(profile);
 const nt=maximum(all.map(p=>p.trials),1),hours=maximum(all.map(p=>p.minutes/60),0.01);
 const trialMax=Math.max(300,10*Math.ceil((slice.trialN??300)/10),10*Math.ceil(nt/10)),hourMax=Math.max(36,4*Math.ceil((slice.timeN??36)/4),4*Math.ceil(hours/4));
 if(modeTime()&&!finite(slice.timeMin))slice.timeMin=slice.requireFull?slice.timeN:0;
 if(modeTrials()&&!finite(slice.trialMin))slice.trialMin=slice.requireFull?slice.trialN:0;
 if(modeTime()||modeTrials())slice.requireFull=false;
 const firsts=all.map(p=>p.first).filter(finite),shortAlignment=shortAlignmentSummary(beam?candidates:selectedFiles());
 const alignmentWarning=shortAlignment.short+' of '+shortAlignment.total+' recordings are shorter than 24 h. Data before the selected time on the first recording day will be removed.';
 const hoursOnly=freeFeedOnly()||beamOnly();
 let windowUnit=hoursOnly?'time':slice.trialEdge&&!slice.timeEdge?'trial':'time';
 let windowEdge=slice[windowUnit+'Edge']||slice.timeEdge||slice.trialEdge||'';
 // Legacy combined filters remain intact until the user explicitly selects a single window.
 const options=[['First','From Start'],['Last','From End'],['','All Data']].map(([value,label])=>`<label><input type="radio" name="windowEdge" value="${value}" ${windowEdge===value?'checked':''}> ${label}</label>`).join('');
 $('summary').innerHTML='<h2 class="selection-title">Filter data</h2>';
 $('body').innerHTML=`
  <div class="selection-layout selection-flow selection-modern">

<div class="selection-filter-main">
<div class="selection-retained-overview"><div class="selection-preview selection-result selection-main-summary" role="status"><div><div class="selection-summary-heading"><strong id="sliceCounts"></strong><button type="button" id="selectionReset">Reset all filters</button></div><span id="sliceAverage"></span></div><progress id="sliceRetention" max="1" value="0" aria-label="Fraction of recordings retained"></progress></div><div class="selection-duration-preview"><div id="selectionDurationHistogram" title="Selected recording windows before partial-block omission"></div></div></div>

   <section class="selection-card selection-raw-preview"><div class="selection-plot-legend"><strong>Recording preview</strong><span><i style="background:#9ca3af"></i>Removed data</span></div><div id="selectionRawPlot"></div><small id="selectionRawRetention"></small><small id="selectionNightLabel" hidden style="margin-top:5px"></small></section>
   </div>
  </div>`;
 $('selectionSidebar').innerHTML=`   <aside class="selection-filter-sidebar selection-modern">

   <fieldset class="selection-card">
    
    <div class="alignment-row">
     <label class="selection-option"><input type="checkbox" id="sliceSync"> Start analysis at common clock time</label>
     <div class="selection-clock" id="selectionClock" hidden>
      <label class="clock-alignment-label" for="syncMinute"><span id="syncDirection"></span> <output id="syncMinuteValue"></output></label>
      <div id="syncSliders">
       <div class="range-control"><input type="range" id="syncMinute" min="0" max="1380" step="60" value="${slice.syncMinute}"></div>
       <div class="sync-clock-ticks" aria-hidden="true">${[0,6,12,18,23].map(h=>`<span style="left:${100*h/23}%">${clockLabel(h*60)}</span>`).join('')}</div>
      </div>
     </div>
    </div>
    ${shortAlignment.many?`<p class="circadian-duration-warning" role="status" style="margin:8px 0 0">${esc(alignmentWarning)}</p>`:''}
   </fieldset>
<fieldset class="selection-card selection-limit-stage">
    <legend>Filter data</legend>
    <div class="selection-window-grid"><div class="selection-window-controls"><div class="selection-window"><div class="edge-options" style="max-width:360px">${options}</div>
     <div id="windowUnits" class="edge-options" style="max-width:240px" ${hoursOnly?'hidden':''}><label><input type="radio" name="windowUnit" value="time" ${windowUnit==='time'?'checked':''}> Hours</label><label><input type="radio" name="windowUnit" value="trial" ${windowUnit==='trial'?'checked':''}> Trials</label></div>

     <p id="legacyWindowNote" class="selection-notes" hidden>Saved combined hours and trials filter is active. Select a window or unit to replace it with a single limit.</p>
    </div>
    </div><div class="selection-cutoff-sliders"><div id="hoursRange" class="hours-range"><div class="hours-range-label"><span>Min hours <output id="timeMinValue"></output></span><span>Max hours <output id="timeNValue"></output></span></div><div class="hours-range-track"><div class="hours-range-fill"></div><input type="range" id="timeMin" min="0" max="${hourMax}" step="4" value="${slice.timeMin??0}" aria-label="Minimum hours"><input type="range" id="timeN" min="0" max="${hourMax}" step="4" value="${slice.timeN??36}" aria-label="Maximum hours"></div></div><div id="trialsRange" class="hours-range"><div class="hours-range-label"><span>Min trials <output id="trialMinValue"></output></span><span>Max trials <output id="trialNValue"></output></span></div><div class="hours-range-track"><div class="hours-range-fill"></div><input type="range" id="trialMin" min="0" max="${trialMax}" step="10" value="${slice.trialMin??0}" aria-label="Minimum trials"><input type="range" id="trialN" min="0" max="${trialMax}" step="10" value="${slice.trialN??300}" aria-label="Maximum trials"></div></div></div><p id="shortCount" class="selection-notes" role="status"></p></div>
   </fieldset>
   ${selectedFiles().some(f=>isBandit(f)||isPR1(f))?`<fieldset class="selection-card selection-block-options"><legend>Handling partial blocks <span class="meal-warning-help" role="button" aria-haspopup="dialog" style="font-size:11px;cursor:help;color:var(--mute)" tabindex="0" title="Bandit: a complete block starts at a reward-side switch (or a known block start) and ends at the next block boundary. PR1: a complete run starts at zero and ends at a counter reset. These options omit partial blocks or runs only for analysis, after recording eligibility is checked. Recordings with no usable data remaining cannot be analyzed. Leave both unchecked to retain incomplete blocks." aria-label="Bandit: a complete block starts at a reward-side switch (or a known block start) and ends at the next block boundary. PR1: a complete run starts at zero and ends at a counter reset. These options omit partial blocks or runs only for analysis, after recording eligibility is checked. Leave both unchecked to retain incomplete blocks.">?</span></legend><div class="selection-block-checks"><label class="selection-option"><input type="checkbox" id="omitInitialBlock" ${slice.omitInitialBlock?'checked':''}> Omit incomplete block at start</label><label class="selection-option"><input type="checkbox" id="omitFinalBlock" ${slice.omitFinalBlock?'checked':''}> Omit incomplete block at end</label></div><p class="selection-notes" id="blockTrimNote"></p></fieldset>`:''}
</aside>`;
 function refresh(){
  const aligned=syncActive();
  $('selectionClock').hidden=!aligned;
  $('sliceSync').checked=aligned;
  $('syncMinute').disabled=!aligned||!firsts.length;
  $('syncMinuteValue').textContent=clockLabel(slice.syncMinute);$('syncDirection').textContent='Start time';
  $('trialsRange').hidden=!modeTrials();$('trialMin').disabled=$('trialN').disabled=!modeTrials();
  $('windowUnits').hidden=hoursOnly||!windowEdge;
  $('legacyWindowNote').hidden=slice.mode!=='Both';
  document.querySelectorAll('[name=windowEdge]').forEach(el=>el.checked=el.value===windowEdge);
  document.querySelectorAll('[name=windowUnit]').forEach(el=>el.checked=el.value===windowUnit);
  $('hoursRange').hidden=!modeTime();$('timeMin').disabled=$('timeN').disabled=!modeTime();
  if(modeTrials()&&slice.trialN===null)slice.trialN=trialMax;if(modeTime()&&slice.timeN===null)slice.timeN=hourMax;
  updateLimitRange('time','hoursRange');updateLimitRange('trial','trialsRange');
  const windowEligible=fs.filter(f=>meetsWindow(f)),eligible=windowEligible.filter(f=>!excludedFile(f));
  const retained=eligible.map(f=>{
   const selected=sliceFile(f,false),p=profile(selected);
   const minutes=finite(selected.observedStart)&&finite(selected.alignedEnd)?(selected.alignedEnd-selected.observedStart)/60000:p.minutes;
   const window=preBlockWindow(f);
   return {f,...p,minutes,windowMinutes:window.minutes,windowTrials:window.trials,hasData:p.trials>0||((isBeam(f)||isFreeFeed(f)||isFR1(f)||isPR1(f))&&selected.rows.length>0)};
  });
  const emptyAfterTrim=retained.filter(p=>!p.hasData&&rawSliceRows(p.f).length>0&&blockTrimEnabled(p.f)).length;
  $('sliceCounts').textContent=retained.length+' of '+fs.length+(beam?' mice included':' recordings included');$('sliceRetention').value=fs.length?retained.length/fs.length:0;
  const durations=retained.filter(p=>p.hasData).map(p=>p.minutes).filter(finite);
  const averageMinutes=mean(retained.map(p=>p.windowMinutes).filter(finite));
  const duration=finite(averageMinutes)?(averageMinutes<60?averageMinutes.toFixed(1)+' min':(averageMinutes/60).toFixed(1)+' h'):'';
  $('sliceAverage').textContent=retained.length
   ? (beam?'Average per mouse: ':'Average per recording: ')+((freeFeedOnly()||beamOnly())?duration:Math.round(mean(retained.map(p=>p.windowTrials)))+' trials'+(duration?' · '+duration:''))
   : '';
  if($('blockTrimNote')){const eligibleBlocks=fs.filter(f=>isBandit(f)||isPR1(f)),changed=eligibleBlocks.filter(f=>sliceRows(f).length<rawSliceRows(f).length).length,missing=eligibleBlocks.filter(f=>!f.rows.some(r=>finite(r.bpc))).length;$('blockTrimNote').textContent=(!slice.omitInitialBlock&&!slice.omitFinalBlock?'':changed+' recordings trimmed after hours/trials eligibility was checked.')+(missing?' '+missing+' recordings lack block counters and are left unchanged.':'')+(eligibleBlocks.some(isPR1)?' PR1 demand fits require completed runs.':'')}
  if(beam&&retained.length){const coverage=retained.map(o=>beamCoverage(sliceRows(o.f)));$('sliceAverage').textContent+=' · '+mean(coverage.map(c=>c.observed)).toFixed(1)+' h estimated observed';}
  const notes=[];if(emptyAfterTrim)notes.push(emptyAfterTrim+' included recording(s) have no usable data after block omission');const qcExcluded=windowEligible.length-eligible.length;if(qcExcluded)notes.push(qcExcluded+' '+(qcExcluded===1?'recording excluded':'recordings excluded')+' by Quality Control');if(!beam&&qc.excludeRTC&&candidates.length<selectedFiles().length)notes.push((selectedFiles().length-candidates.length)+' files excluded for possible RTC issues');const limits=[...(modeTime()?[(slice.timeMin??0)+'–'+slice.timeN+' hours']:[]),...(modeTrials()?[(slice.trialMin??0)+'–'+slice.trialN+' trials']:[])];
  let shortCount=0,noStart=0,otherWindow=0;
  const excludedNames={short:[],alignment:[],window:[]};
  for(const f of fs){
   const p=profile(f),{start,end}=alignedBounds(f),anchor=start;
   // Check the actual alignment point independently of window length and block trimming.
   if(aligned&&(!finite(anchor)||!finite(p.first)||!finite(p.last)||anchor>p.last)){noStart++;excludedNames.alignment.push(f.name);continue}
   if(meetsWindow(f,true))continue;
   if(limits.length){shortCount++;excludedNames.short.push(f.name)}
   else{otherWindow++;excludedNames.window.push(f.name)}
  }
  if(shortCount)notes.push(shortCount+' '+(shortCount===1?'recording has':'recordings have')+' less usable data than requested ('+limits.join(', ')+')');
  if(noStart)notes.push(noStart+' '+(noStart===1?'recording does':'recordings do')+' not span the selected alignment time');
  if(otherWindow)notes.push(otherWindow+' '+(otherWindow===1?'recording does':'recordings do')+' not meet the full-window requirements');
  if(aligned){const lost=fs.map(f=>{const p=profile(f),b=alignedBounds(f);return Math.max(0,((b.start-p.first)+(p.last-b.end))/3600000)}).filter(finite);if(lost.some(v=>v>=1))notes.push('Clock alignment removes '+mean(lost).toFixed(1)+' h per recording on average (before other filters).');}
  if(beam){const cohort=beamSelectedCohort();const low=retained.filter(o=>{const c=beamCoverage(sliceRows(o.f));return c.elapsed>0&&c.observed/c.elapsed<.75}).length;if(low)notes.push(low+' included mice have less than 75% estimated sampling coverage.');if(cohort.issues.length)notes.push(cohort.issues.length+' BEAM merge issue(s) — review Quality Control or Load Key.');}
  const noteEl=$('shortCount');noteEl.replaceChildren();
  const nameLists=new Map();
  if(shortCount)nameLists.set(notes.find(n=>n.includes('less usable data than requested')),excludedNames.short);
  if(noStart)nameLists.set(notes.find(n=>n.includes('not span the selected alignment time')),excludedNames.alignment);
  if(otherWindow)nameLists.set(notes.find(n=>n.includes('not meet the full-window requirements')),excludedNames.window);
  if(qcExcluded)nameLists.set(notes.find(n=>n.includes('by Quality Control')),windowEligible.filter(f=>!eligible.includes(f)).map(f=>f.name));
  if(!beam&&qc.excludeRTC&&candidates.length<selectedFiles().length)nameLists.set(notes.find(n=>n.includes('excluded for possible RTC issues')),selectedFiles().filter(f=>!candidates.includes(f)).map(f=>f.name));
  notes.forEach((note,i)=>{if(i)noteEl.append(document.createTextNode(' · '));const span=document.createElement('span');span.textContent=note;const names=nameLists.get(note);if(names?.length){span.className='filter-exclusion-trigger';span.tabIndex=0;span.setAttribute('aria-label',note+': '+names.join(', '));const popup=document.createElement('span');popup.className='filter-exclusion-popup';popup.setAttribute('role','tooltip');const heading=document.createElement('strong');heading.textContent='Excluded recordings';popup.append(heading);for(const filename of names){const line=document.createElement('span');line.textContent=filename;popup.append(line)}span.append(popup);span.addEventListener('click',()=>{span.focus();span.classList.toggle('show-exclusions')});span.addEventListener('blur',()=>span.classList.remove('show-exclusions'));span.addEventListener('keydown',e=>{if(e.key==='Escape'){span.classList.remove('show-exclusions');span.blur()}});}noteEl.append(span)});
  selectionRawPreview(fs,retained.map(p=>p.f));
  const hist=$('selectionDurationHistogram'),showTrials=!hoursOnly&&(windowUnit==='trial'),lengths=retained.map(p=>showTrials?p.windowTrials:p.windowMinutes/60).filter(v=>finite(v)&&v>=0);
  if(lengths.length){
   const min=Math.min(...lengths),max=Math.max(...lengths),half=showTrials?5:.5,lo=Math.max(0,Math.min(min,(min+max)/2-half)),hi=Math.max(max,lo+2*half),nBins=10,w=(hi-lo)/nBins,counts=Array(nBins).fill(0),centers=counts.map((_,i)=>lo+(i+.5)*w);
   for(const val of lengths)counts[Math.max(0,Math.min(nBins-1,Math.floor((val-lo)/w)))]++;
   const pad=Math.max((max-min)*.12,showTrials?1:.15),axisLo=Math.max(0,lo-pad),axisHi=hi+pad;
   Plotly.react(hist,[{type:'bar',x:centers,y:counts,width:w*.9,marker:{color:'#7796bb'},customdata:centers.map((_,i)=>[lo+i*w,lo+(i+1)*w]),hovertemplate:'%{customdata[0]:.2f}–%{customdata[1]:.2f} '+(showTrials?'trials':'h')+' · %{y} recordings<extra></extra>'}],{height:155,margin:{l:42,r:12,t:8,b:42},showlegend:false,xaxis:{title:showTrials?'Selected trials':'Analysis duration',type:'linear',range:[axisLo,axisHi],showgrid:false,...(showTrials?{tickformat:'d'}:{})},yaxis:{title:beam?'Mice':'Recordings',rangemode:'tozero',tickformat:'d',nticks:4,showgrid:false},shapes:[],font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
  }else{if(hist._fullLayout)Plotly.purge(hist);hist.textContent='No retained recordings.';}

  const totalMinutes=fs.reduce((s,f)=>s+(finite(profile(f).minutes)?profile(f).minutes:0),0),keptMinutes=durations.reduce((s,v)=>s+Math.max(0,v),0),totalTrials=fs.reduce((s,f)=>s+profile(f).trials,0),keptTrials=retained.reduce((s,p)=>s+p.trials,0);
  $('selectionRawRetention').textContent=(totalMinutes>0?Math.min(100,100*keptMinutes/totalMinutes).toFixed(1)+'% of recording time retained':'')+(totalTrials>0?' · '+(100*keptTrials/totalTrials).toFixed(1)+'% of trials retained':'');
 }
 $('selectionReset').onclick=()=>{Object.assign(slice,sliceDefaults,{syncManual:true,syncMode:'None',syncMinute:1080,syncDay:null,mode:'All data',trialEdge:null,timeEdge:null,omitInitialBlock:false,omitFinalBlock:false,requireFull:false});savePreferences();slicer()};

 function applyWindow(){slice.timeEdge=windowEdge&&windowUnit==='time'?windowEdge:null;slice.trialEdge=windowEdge&&windowUnit==='trial'?windowEdge:null;slice.mode=!windowEdge?'All data':windowUnit==='time'?'Time':'Trials';if(windowUnit==='time'&&slice.timeN==null)slice.timeN=36;if(modeTime()){if(!finite(slice.timeMin))slice.timeMin=0;if(!modeTrials())slice.requireFull=false;}if(windowUnit==='trial'&&slice.trialN==null)slice.trialN=300;if(modeTrials()&&!finite(slice.trialMin))slice.trialMin=0;slice.requireFull=false;savePreferences();refresh()}
 document.querySelectorAll('[name=windowEdge]').forEach(el=>el.onchange=()=>{windowEdge=el.value;applyWindow()});
 document.querySelectorAll('[name=windowUnit]').forEach(el=>el.onchange=()=>{windowUnit=el.value;applyWindow()});
 $('sliceSync').onchange=e=>{if(e.target.checked&&shortAlignment.many&&!(beam&&slice.mode==='All data')&&!confirm(alignmentWarning+'\n\nAlign anyway?')){e.target.checked=false;return}slice.syncManual=true;slice.syncMode=e.target.checked?'ClockTime':'None';if(syncActive()&&slice.trialEdge&&slice.timeEdge)slice.trialEdge=slice.timeEdge;savePreferences();refresh()};
 $('syncMinute').oninput=e=>{slice.syncManual=true;slice.syncMinute=+e.target.value;$('syncMinuteValue').textContent=clockLabel(slice.syncMinute)};
 $('syncMinute').onchange=refresh;
 for(const k of ['omitInitialBlock','omitFinalBlock'])if($(k))$(k).onchange=()=>{slice[k]=$(k).checked;savePreferences();refresh()};
 function updateLimitRange(unit,root){
  const minId=unit+'Min',maxId=unit+'N',hi=Math.max(1,slice[maxId]??(unit==='time'?36:300)),lo=Math.max(0,Math.min(slice[minId]??0,hi)),max=Number($(maxId).max);
  $(minId).value=lo;$(maxId).value=hi;$(minId+'Value').textContent=lo;$(maxId+'Value').textContent=hi;
  $(root).style.setProperty('--hours-lo',100*lo/max+'%');$(root).style.setProperty('--hours-hi',100*hi/max+'%');
  $(minId).style.zIndex=lo===hi&&hi===max?'3':'2';$(maxId).style.zIndex=lo===hi&&hi===max?'2':'3';
 }
 let previewTimer;
 const schedulePreview=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(()=>{if($('sliceCounts')&&view==='Data Selection'&&page===1)refresh()},180)};
 for(const [unit,root] of [['time','hoursRange'],['trial','trialsRange']]){
  const minId=unit+'Min',maxId=unit+'N',fallback=unit==='time'?36:300;
  for(const id of [minId,maxId]){
   $(id).oninput=e=>{const value=+e.target.value;if(id===minId)slice[minId]=Math.min(value,slice[maxId]??fallback);else slice[maxId]=Math.max(unit==='time'?4:10,value,slice[minId]??0);updateLimitRange(unit,root);schedulePreview()};
   $(id).onchange=()=>{clearTimeout(previewTimer);savePreferences();refresh()};
  }
  $(root).querySelector('.hours-range-track').addEventListener('pointerdown',e=>{
   if(e.target.matches('input'))return;
   const r=e.currentTarget.getBoundingClientRect(),max=+$(maxId).max,value=Math.max(0,Math.min(max,Math.round((e.clientX-r.left-8)/Math.max(1,r.width-16)*max/Number($(maxId).step))*Number($(maxId).step)));
   const id=Math.abs(value-(slice[minId]??0))<Math.abs(value-(slice[maxId]??fallback))?minId:maxId;const el=$(id);el.focus();el.value=value;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
  });
 }

 refresh();
}
function updateSummary(){const el=$('summary');if(beamOnly()){const units=beamUnitStatus(),n=units.filter(u=>u.excluded).length;el.textContent=view==='Quality Control'?n+' of '+units.length+' mouse units excluded':units.length-n+' of '+units.length+' mouse units included';return}if(view==='Quality Control'){const detail=qcReport(),scoped=selectedFiles(),excluded=scoped.filter(excludedFile).length,passed=scoped.length>0&&excluded===0&&scoped.every(f=>investigationWarnings(f).length===0);el.innerHTML='<h3 style="margin:0">'+excluded+' of '+scoped.length+' recordings excluded'+(passed?' <span class="qc-all-passed">- all files passed QC</span>':'')+'</h3>'+(detail?'<span class="qc-reasons">'+detail+'</span>':'')}else el.textContent=active().length+' of '+selectedFiles().length+' recordings included'}
function updateExcludeLink(){
 if(!$('excludeLink'))return;
 $('excludeLink').textContent=beamOnly()?'Excluded mouse units ('+beamUnitStatus().filter(u=>u.excluded).length+')':'Excluded ('+selectedFiles().filter(excludedFile).length+')';
 document.querySelectorAll('[data-review]').forEach(el=>{const f=files[el.dataset.review],failed=failures(f);el.checked=excludedFile(f);el.disabled=failed.length>0;el.parentElement.title=failed.length?f.name+' · '+failed.join(', '):f.name});
}
