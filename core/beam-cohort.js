// BEAM source files stay intact for Key, QC and session persistence.
// Only explicitly identified mice are combined; no filename-based guesses.
const beamMergeCache=new WeakMap();
function beamExplicitID(f){return resolveMouseIdentity(f).id}
// Use the same numbered Behavior-line scope for BEAM and cross-task matching.
function recordingMouseScope(f){return sspKeyScope(f.beamSources?.[0]??f.name).split('.zip/').at(-1)}
function scopedMouseIdentity(f,options){const {id}=resolveMouseIdentity(f,options);return id?JSON.stringify([recordingMouseScope(f),id]):''}
function beamMouseLabel(f){const id=beamExplicitID(f),scope=recordingMouseScope(f);return scope?id+' · '+scope:id}
function beamSourceEligible(f){return !(overrides.get(f.name)??keyExcludes(f))&&!(key.length&&f.status==='Ambiguous')&&(!qc.excludeRTC||!rtcIssues(f).length)}
// Sweep sorted ranges; only compare genuinely overlapping source pairs.
// Keep the original series order for duplicate-sample provenance.
function* beamOverlappingSeries(series){
 const ordered=series.slice().sort((a,b)=>a.rows[0].t-b.rows[0].t);
 let active=[];
 for(const {rows} of ordered){
  active=active.filter(a=>a.at(-1).t>=rows[0].t);
  for(const a of active)yield [rows,a];
  active.push(rows);
 }
}
function beamMouseCohort(sources,primary=gx,secondary=gh){
 const by=new Map(),warnings=[],recordings=[],issues=[];let missing=0;
 for(const g of beamSourceGroups(sources)){if(!g.id){for(const f of g.sources){missing++;issues.push({reason:'Missing mouse ID',detail:'Assign an explicit Mouse_ID in Load Key before analysis',sources:[f.name]})}continue}by.set(g.id,g.sources)}
 if(missing)warnings.push(missing+' source file(s) omitted: explicit Mouse_ID required');
 const fields=uniq(['Group','Sex','Genotype','Strain',...String(primary||'').split(' ⊕ '),...String(secondary||'').split(' ⊕ ')]).filter(Boolean);
 for(const [identity,parts] of by){
  const [scope,id]=JSON.parse(identity),label=beamMouseLabel(parts[0]);
  const signature=JSON.stringify([identity,fields,parts.map(f=>[f.name,f.meta,f.status,f.generatedMouseID])]),old=beamMergeCache.get(parts[0]);
  if(old&&old.signature===signature&&parts.length===old.rows.length&&parts.every((f,i)=>f.rows===old.rows[i])){if(old.recording)recordings.push(old.recording);if(old.warning){warnings.push(old.warning);if(!old.recording)issues.push({reason:'BEAM merge conflict',detail:old.warning,sources:parts.map(f=>f.name)})}continue}
  const result={signature,rows:parts.map(f=>f.rows),recording:null,warning:''};
  const values=k=>uniq(parts.map(f=>String(f.meta[k]??'').trim()).filter(Boolean));
  const conflicts=fields.filter(k=>values(k).length>1);
  if(conflicts.length)result.warning=label+': conflicting metadata ('+conflicts.join(', ')+'); mouse omitted';
  else{
   const series=parts.map(f=>({f,rows:f.rows.filter(r=>finite(r.t)).slice().sort((a,b)=>a.t-b.t)})).filter(o=>o.rows.length);
   const seen=new Map(),rows=[],payload=r=>JSON.stringify(['activity','inactivity','battery','temperature','humidity','pressure','lux','reboot'].map(k=>finite(r[k])?r[k]:null));let conflict=false,duplicates=0;
   // Overlapping source ranges must agree at every observed timestamp in the overlap.
   for(const [a,b] of beamOverlappingSeries(series)){
    const lo=Math.max(a[0].t,b[0].t),hi=Math.min(a.at(-1).t,b.at(-1).t);
    const aa=new Map(a.filter(r=>r.t>=lo&&r.t<=hi).map(r=>[r.t,payload(r)])),bb=new Map(b.filter(r=>r.t>=lo&&r.t<=hi).map(r=>[r.t,payload(r)]));
    if(aa.size!==bb.size||[...aa].some(([t,x])=>bb.get(t)!==x)){conflict=true;break}
   }
   for(const {f,rows:rs} of series)for(const r of rs){const x=payload(r);if(seen.has(r.t)){if(seen.get(r.t)!==x)conflict=true;else duplicates++;continue}seen.set(r.t,x);rows.push({...r,concat:f.name})}
   if(conflict)result.warning=label+': conflicting or nonmatching overlapping timestamps; mouse omitted';
   else if(!rows.length)result.warning=label+': no valid timestamps; mouse omitted';
   else{
    rows.sort((a,b)=>a.t-b.t);
    const meta=Object.fromEntries(uniq(parts.flatMap(f=>Object.keys(f.meta))).filter(k=>values(k).length===1).map(k=>[k,values(k)[0]]));
    Object.assign(meta,{Mouse_ID:id,Session_type:'BEAM',Exclude:''});
    const name=scope?'BEAM mouse: '+identity:'BEAM mouse: '+id;
    const f={name,rows,meta,baseMeta:{...meta},sessionType:'BEAM',secondsOK:false,status:'Combined',beamSources:parts.map(p=>p.name),beamDuplicateSamples:duplicates};calc(f);result.recording=f;
    if(duplicates)result.warning=label+': '+duplicates+' identical overlapping samples counted once';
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
 function beamSourceGroups(sources=selectedFiles()){return groupRecordingSources(sources,scopedMouseIdentity).map(g=>({...g,label:g.id?beamMouseLabel(g.sources[0]):''}))}

 function selectedAnalysisUnits(){return beamOnly()?beamSelectedCohort().recordings:selectedFiles()}
 function beamUnitStatus(sources=selectedFiles()){
  const groups=beamSourceGroups(sources),cohort=beamMouseCohort(sources.filter(beamSourceEligible)),byID=new Map(cohort.recordings.map(f=>[scopedMouseIdentity(f),f]));
  return groups.map(g=>{const recording=byID.get(g.id),rs=recording?reasons(recording):uniq([...g.sources.flatMap(reasons),...cohort.issues.filter(o=>o.sources.some(n=>g.sources.some(f=>f.name===n))).map(o=>o.reason),...(!g.id?['Missing mouse ID']:[])]);return {...g,recording,excluded:!recording||excludedFile(recording),reasons:rs}});
 }

function beamAnalysisNote(){const a=beamSelectedCohort();return a.sourceCount+' eligible source files → '+a.recordings.length+' mice. Files are combined by explicit Mouse_ID within each known Behavior line before filtering.'+(a.warnings.length?' '+a.warnings.join(' · '):'')}

// A nonempty timed window can contain valid inactivity. Choice-only metrics
// determine their own eligibility; they must not remove the recording's totals.
function hasRetainedRecording(f,p=profile(f)){return f.rows.length>0&&(finite(p.first)||p.trials>0)}
function banditWithoutChoices(f,p=profile(f)){return isBandit(f)&&p.trials===0}
function analyzed(includeHidden=false){return active(includeHidden).filter(f=>meetsWindow(f)).map(f=>sliceFile(f)).filter(f=>hasRetainedRecording(f))}
