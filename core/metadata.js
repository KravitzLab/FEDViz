// FEDViz — core/metadata.js
// Excel can keep stale rows on hidden or very hidden archive sheets.
function workbookKeyRows(buffer){
 const workbook=XLSX.read(buffer);
 const hidden=new Set((workbook.Workbook?.Sheets||[]).filter(sheet=>sheet.Hidden>0).map(sheet=>sheet.name));
 return workbook.SheetNames.filter(name=>!hidden.has(name)).flatMap(name=>XLSX.utils.sheet_to_json(workbook.Sheets[name],{raw:false}));
}
function normalizedKeyPath(v){return String(v||'').trim().replace(/\\/g,'/').replace(/^\.\//,'').replace(/\.csv$/i,'').toLowerCase()}
// ZIP imports prepend the archive path to the full member path. Only remove
// that container prefix; arbitrary directory suffixes are not interchangeable.
function archiveRelativeKeyPath(path){
 const boundary=path.indexOf('.zip/');
 return boundary<0?'':path.slice(boundary+5);
}
const keyDailyPath=r=>normalizedKeyPath(r.name).replace(/_20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])$/,'');
const keyIDToken=k=>String(k.Mouse_ID||k.id||'').trim().toLowerCase();
// The connector's line directory (not a task or archive) bounds workbook aliases.
const sspKeyScope=path=>normalizedKeyPath(path).match(/^(?:.*?\/)?behavior\/\d+_[^/]+(?=\/)/)?.[0]||'';
// Public GitHub keys are bound to the immutable commit recorded in the path.
const githubKeyScope=path=>normalizedKeyPath(path).match(/^github\.com\/[^/]+\/[^/]+\/[a-f0-9]{40}(?=\/)/)?.[0]||'';
const recordingKeyScope=path=>githubKeyScope(path)||sspKeyScope(path);
const connectorKeyScope=row=>row._fedvizGitHubKeyScope||row._fedvizSSPKeyScope||'';
// Batch-local structural lookup. Read mutable metadata identities at match time.
function buildKeyMatchIndex(entries,recordings){
 const named=new Map(),ids=new Map(),patterns=[],paths=new Map(),stems=new Map(),aliases=new Map(),dailyPaths=new Map(),dailyAliases=new Map(),beamPaths=new Map(),beamBases=new Map();
 const add=(map,k,v)=>{let a=map.get(k);if(!a)map.set(k,a=[]);a.push(v)};
 for(const k of entries){
  if(k.filename){add(named,normalizedKeyPath(k.filename),k);continue}
  if(!(k.id||k.Mouse_ID))continue;
  const id=keyIDToken(k);if(!id)continue;
  const item={k,order:patterns.length};add(ids,id,item);
  const escaped=id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  patterns.push({...item,id,pattern:new RegExp('(?:^|[^a-z0-9])'+escaped+'(?:$|[^a-z0-9])','i')});
 }
 const simpleIDs=new Map(),complexIDs=[];
 for(const item of patterns){if(/^[a-z0-9]+$/.test(item.id))add(simpleIDs,item.id,item);else complexIDs.push(item)}
 for(const r of recordings){
  const p=normalizedKeyPath(r.name),d=keyDailyPath(r);
  add(paths,p,r);add(stems,stem(r.name),r);add(aliases,archiveRelativeKeyPath(p),r);
  add(dailyPaths,d,r);add(dailyAliases,archiveRelativeKeyPath(d),r);
  if(isBeam(r)){add(beamPaths,d,r);add(beamBases,d.split('/').pop(),r)}
 }
 return {named,ids,simpleIDs,complexIDs,paths,stems,aliases,dailyPaths,dailyAliases,beamPaths,beamBases,scoped:entries.some(connectorKeyScope)};
}
function keyMatches(f,entries,recordings,index=buildKeyMatchIndex(entries,recordings),allowUnscoped=true){
 const path=normalizedKeyPath(f.name),base=path.split('/').pop(),scope=index.scoped?recordingKeyScope(path):'';
 const visible=k=>connectorKeyScope(k)?connectorKeyScope(k)===scope:allowUnscoped;
 const at=(p,exact=false)=>{
  const matches=index.named.get(p)||[];
  if(!index.scoped&&(allowUnscoped||exact))return matches;
  return matches.filter(k=>exact&&!connectorKeyScope(k)||visible(k));
 };
 const peers=(matches,peers)=>matches.every(connectorKeyScope)?peers.filter(r=>recordingKeyScope(r.name)===scope):peers;
 // A direct recording path takes precedence over an archive-relative alias.
 // A full internal path shared by multiple archives needs a qualified Key.
 function archiveHits(path,daily=false){
  const relative=archiveRelativeKeyPath(path);
  if(!relative.includes('/'))return [];
  const hits=at(relative);
  if(!hits.length)return [];
  const paths=daily?index.dailyPaths:index.paths,aliases=daily?index.dailyAliases:index.aliases;
  if(peers(hits,paths.get(relative)||[]).some(r=>r!==f))return [];
  return peers(hits,aliases.get(relative)||[]).some(r=>r!==f&&(!daily||keyDailyPath(r)!==path))?null:hits;
 }
 let hits=at(path,path.includes('/'));
 if(hits.length){
  if(path.includes('/')?(index.paths.get(path)||[]).length>1:peers(hits,index.stems.get(base)||[]).length>1)return null;
  return hits;
 }
 hits=archiveHits(path);
 if(hits===null||hits.length)return hits;
 // Fall back to a basename only when the Key deliberately has no directory.
 hits=at(base);
 if(hits.length){
  if(peers(hits,index.stems.get(base)||[]).length>1)return null;
  return hits;
 }
 // BEAM daily exports append YYYYMMDDHH to a stable recording name.
 // Preserve a stable basename Key, but if it specifies a directory, keep it.
 if(isBeam(f)){
  const dailyPath=keyDailyPath;
  const stable=dailyPath(f);
  // Use original identities, not metadata already overwritten by a Key.
  const identity=r=>String(r.baseMeta?.Mouse_ID||r.baseMeta?.id||(!r.generatedMouseID&&!r.baseMeta?(r.meta?.Mouse_ID||r.meta?.id):'')||'').trim().toLowerCase();
  const compatible=(matches,peers)=>{
   // Multiple Key rows already signal ambiguity to the caller; never choose one.
   if(matches.length>1)return matches;
   const ids=new Set(peers.map(identity).filter(Boolean));
   for(const k of matches){const id=String(k.Mouse_ID||k.id||'').trim().toLowerCase();if(id)ids.add(id)}
   return ids.size<=1?matches:null;
  };
  const stablePeers=[...(index.beamPaths.get(stable)||[])];
  if(!stablePeers.includes(f))stablePeers.push(f);
  if(stable!==path){
   hits=at(stable,stable.includes('/'));
   if(hits.length)return compatible(hits,peers(hits,stablePeers));
   hits=archiveHits(stable,true);
   if(hits===null)return null;
   if(hits.length)return compatible(hits,peers(hits,stablePeers));
   hits=at(stable.split('/').pop());
   if(hits.length){
    const same=peers(hits,[...(index.beamBases.get(stable.split('/').pop())||[])]);
    if(!same.includes(f))same.push(f);
    if(new Set(same.map(dailyPath)).size>1)return null;
    return compatible(hits,same);
   }
  }
 }
 const known=new Set([f.meta.Mouse_ID,f.meta.id].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
 const ordered=items=>items.sort((a,b)=>a.order-b.order).map(o=>o.k);
 const visibleItems=items=>!index.scoped&&allowUnscoped?items:items.filter(o=>visible(o.k));
 const explicit=visibleItems([...known].flatMap(id=>index.ids.get(id)||[]));
 if(explicit.length)return ordered(explicit);
 const parts=new Set(base.split(/[^a-z0-9]+/).filter(Boolean));
 const simple=[...parts].flatMap(id=>index.simpleIDs.get(id)||[]);
 return ordered(visibleItems([...simple,...index.complexIDs.filter(o=>o.pattern.test(base))]));
}
function match(f,recordings=files,index){if(!key.length)return;applyKeyHits(f,keyMatches(f,key,recordings,index))}
function applyKeyHits(f,hits){f.status=hits===null||hits.length>1?'Ambiguous':hits.length===1?'Matched':'Unmatched';if(hits?.length===1){const {filename,_fedvizSSPKeyScope,_fedvizGitHubKeyScope,...meta}=hits[0];Object.assign(f.meta,meta);if(String(meta.Mouse_ID||meta.id||'').trim()){f.meta.Mouse_ID=String(meta.Mouse_ID||meta.id).trim();delete f.generatedMouseID}}}

// A legacy, unscoped workbook may be reused automatically only within the same known connector scope.
function appendAllowsUnscopedKey(f,previousScopes,sspImport){
 return !sspImport||previousScopes.size===1&&previousScopes.has(recordingKeyScope(f.name))&&!previousScopes.has('');
}
// Merge a separately imported Key without changing recordings already matched.
function mergeAppendedKeys(oldKey,newKey,oldFiles,newFiles,sspImport=false,supplementOnly=false){
 const oldIndex=buildKeyMatchIndex(oldKey,oldFiles),newIndex=buildKeyMatchIndex(newKey,supplementOnly?oldFiles:newFiles),newHits=new Map(),qualified=new Map(),combined=[...oldFiles,...newFiles],previousScopes=new Set(oldFiles.map(f=>recordingKeyScope(f.name)));let combinedIndex;
 const identity=r=>r.filename?'file:'+(recordingKeyScope(r.filename)?'':connectorKeyScope(r))+'|'+normalizedKeyPath(r.filename):'id:'+connectorKeyScope(r)+'|'+keyIDToken(r);
 const pin=(f,hit)=>{const row={...hit,filename:f.name};qualified.set(identity(row),row)};
 for(const f of oldFiles)if(f.status==='Matched'){const hits=keyMatches(f,oldKey,oldFiles,oldIndex);if(hits?.length===1)pin(f,hits[0])}
 const targets=supplementOnly?oldFiles.filter(f=>f.status!=='Matched'):newFiles;
 for(const f of targets){
  let hits=keyMatches(f,newKey,supplementOnly?oldFiles:newFiles,newIndex);
  if(supplementOnly&&hits?.length!==1)continue;
  if(!supplementOnly&&hits?.length===0)hits=keyMatches(f,oldKey,combined,combinedIndex??=buildKeyMatchIndex(oldKey,combined),appendAllowsUnscopedKey(f,previousScopes,sspImport));
  newHits.set(f,hits);if(hits?.length===1)pin(f,hits[0]);
 }
 const occupied=new Set(oldKey.map(identity)),merged=[...oldKey];
 for(const r of newKey)if(!occupied.has(identity(r)))merged.push(r);
 // Exact recording paths override original aliases only when a unique scoped match exists.
 return {rows:[...merged.filter(r=>!qualified.has(identity(r))),...qualified.values()],newHits};
}
function applySupplementalKeyHit(f,hit){
 const incoming=importedKeyFields(hit),base=f.baseMeta||{};
 for(const [k,v] of Object.entries(incoming)){
  const current=f.meta[k];
  // Don't overwrite fields already edited in Key. A generated ID is not an edit.
  if(k==='Mouse_ID'&&current===f.generatedMouseID||current===base[k]||!Object.hasOwn(f.meta,k)){
   f.meta[k]=v;if(k==='Mouse_ID')delete f.generatedMouseID;
  }
 }
 f.status='Matched';
}

// Count matched recordings separately from those with a usable grouping value.
function keyCoverage(recordings){
 const empty=()=>({recordings:0,matched:0,ambiguous:0,unmatched:0,genotype:0});
 const total=empty(),byTask=new Map();
 for(const f of recordings){
  const task=recordingProtocol(f);
  if(!byTask.has(task))byTask.set(task,empty());
  const status=f.status==='Matched'?'matched':f.status==='Ambiguous'?'ambiguous':'unmatched';
  for(const scope of [total,byTask.get(task)]){
   scope.recordings++;
   scope[status]++;
   if(String(f.meta?.Genotype??'').trim())scope.genotype++;
  }
 }
 return {total,byTask};
}
function keyCoverageText(counts){
 return counts.matched+'/'+counts.recordings+' matched · '+counts.ambiguous+' ambiguous · '+counts.unmatched+' unmatched';
}

function importedKeyFields(row){
 const {filename,_fedvizSSPKeyScope,_fedvizGitHubKeyScope,...fields}=row;
 const id=String(fields.Mouse_ID||fields.id||'').trim();
 if(id)fields.Mouse_ID=id;
 return fields;
}
// Appending can make an old ZIP alias ambiguous, or yield its relative path to
// a newly loaded exact path. Remove only the cells still carrying old Key data.
function reconcileAppendedKey(f,previousRecordings,recordings,previousIndex,currentIndex){
 if(f.status!=='Matched')return;
 const previous=keyMatches(f,key,previousRecordings,previousIndex);
 if(previous?.length!==1)return;
 const current=keyMatches(f,key,recordings,currentIndex);
 if(current?.length===1&&current[0]===previous[0])return;
 const inherited=importedKeyFields(previous[0]),edited=new Set();
 for(const [field,value] of Object.entries(f.meta)){
  if(field==='Mouse_ID'&&value===f.generatedMouseID)continue;
  const expected=Object.hasOwn(inherited,field)?inherited[field]:f.baseMeta[field];
  if(value!==expected)edited.add(field);
 }
 for(const field of Object.keys(inherited)){
  if(edited.has(field))continue;
  if(Object.hasOwn(f.baseMeta,field))f.meta[field]=f.baseMeta[field];
  else delete f.meta[field];
  if(field==='Mouse_ID')delete f.generatedMouseID;
 }
 // Do not let the removed Mouse_ID or id seed a fallback to another Key row.
 const next=keyMatches(f,key,recordings,currentIndex);
 f.status=next===null||next.length>1?'Ambiguous':next.length===1?'Matched':'Unmatched';
 if(next?.length===1)for(const [field,value] of Object.entries(importedKeyFields(next[0]))){
  if(edited.has(field))continue;
  f.meta[field]=value;
  if(field==='Mouse_ID')delete f.generatedMouseID;
 }
}

function keyRow(r){let out={},canonical={exclude:'Exclude',id:'id',group:'Group',filename:'filename',file:'filename',mouseid:'Mouse_ID',sessiontype:'Session_type',sex:'Sex',genotype:'Genotype',strain:'Strain',weight5friday:'Weight5_Friday',weightbaseline:'Weight_Baseline',weightfinal:'Weight_Final',weightgain:'Weight_gain',weightgainpct:'Weight_gain_pct'};for(let [k,v] of Object.entries(r)){let n=norm(k);if(n&&n!=='exclusionnotes'&&n!=='fedvizsspkeyscope'&&n!=='fedvizgithubkeyscope'&&v!=null&&String(v).trim())out[canonical[n]||k.replace(/\$/g,'').trim()]=String(v).trim()}return out}

// Prefer explicit identifiers. Strip only recognizable recording dates, task labels and FED device prefixes when a subject label remains.
function plausibleInferredMouseID(filename){
 const base=String(filename||'').split(/[\\/]/).pop().replace(/\.csv$/i,'');
 let id=base.replace(/(^|[_ -])(?:20\d{2}[-_]\d{2}[-_]\d{2}|20\d{6}|\d{6})(?=$|[_ -])/g,'$1').replace(/(^|[_ -])(?:FR1|PR1|PRexp|PR|ProgRev|Bandit\d*|FREE_FEED)(?=$|[_ -])/gi,'$1').replace(/[_ -]+$/,'').replace(/[_ -]{2,}/g,'_');
 const subject=id.replace(/^FED\d+[_ -]+/i,'');
 // A device number, date or run number alone is not a reliable animal identifier.
 if(subject&&/[a-z]/i.test(subject)&&/\d/.test(subject)&&!/^(?:FED|BEAM)[_ -]*\d+(?:[_ -]+\d+)*$/i.test(subject)&&!/^(?:WT|HET|KO|CTRL|HFD|CHOW|M|F)$/i.test(subject))return subject;
 return '';
}
// Keep a filename label for display; it is not necessarily a usable subject ID.
function inferredMouseID(filename){return plausibleInferredMouseID(filename)||String(filename||'').split(/[\\/]/).pop().replace(/\.csv$/i,'');}
function resetRecordingMetadata(f){f.meta={...f.baseMeta};f.status='No key';delete f.generatedMouseID;}
function fillMissingMouseIDs(recordings){
 let index;
 for(const f of recordings){
  if(String(f.meta.Mouse_ID||'').trim()&&f.meta.Mouse_ID!==f.generatedMouseID)continue;
  const explicit=String(f.meta.id||'').trim();
  // Restore explicit key IDs even when an older session marked the same value as generated.
  const hits=key.length&&(f.status==='Matched'||!recordingKeyScope(f.name))?keyMatches(f,key,recordings,index??=buildKeyMatchIndex(key,recordings)):[];
  const keyID=hits?.length===1?String(hits[0].Mouse_ID||hits[0].id||'').trim():'';
  if(keyID||explicit){f.meta.Mouse_ID=keyID||explicit;delete f.generatedMouseID;continue}
  // Repeated IDs are expected across tasks. Cross-task matching rejects duplicates within a task.
  // Keep BEAM inference conservative: never concatenate generated IDs.
  const guess=inferredMouseID(f.name);
  f.meta.Mouse_ID=guess;f.generatedMouseID=guess;
 }
}

// The reusable Key records editable metadata across every loaded task.
// Keep deliberate exclusion decisions, but not failures from active QC filters.
function archivalKeyRow(f){
 const {filename:ignoredFilename,match_status:ignoredStatus,Exclude='',...meta}=f.meta;
 const exclude=overrides.has(f.name)?(overrides.get(f.name)?'Yes':'No'):Exclude;
 const row={filename:f.name,Session_type:'',Group:'',Exclude:exclude,Mouse_ID:'',...meta};
 for(const k of Object.keys(row))if(norm(k)==='exclusionnotes')delete row[k];
 const issues=failures(f);
 row.ExclusionNotes=excludedWithIssues(f,issues)?reasonsWithIssues(f,issues).join('; '):'';
 // Do not turn a display-only fallback into a verified subject ID on reimport.
 if(row.Mouse_ID===f.generatedMouseID)row.Mouse_ID='';
 return row;
}

// One identity policy; callers explicitly choose whether inferred identities are acceptable.
function resolveMouseIdentity(f,{allowInferred=false}={}){
 const mouse=String(f.meta?.Mouse_ID||'').trim(),id=String(f.meta?.id||'').trim();
 if(mouse&&mouse!==f.generatedMouseID)return {id:mouse,provenance:'explicit'};
 if(id)return {id,provenance:'explicit'};
 if(mouse&&allowInferred){const subject=plausibleInferredMouseID(f.name);if(subject&&mouse===subject)return {id:mouse,provenance:'inferred'}}
 return {id:'',provenance:mouse?'inferred':'missing'};
}
