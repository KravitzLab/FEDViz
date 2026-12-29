// FEDViz — core/upload.js
async function recordingFingerprint(raw){
 // Ignore BOM, newline style, and trailing blank lines, but retain every CSV field and its order.
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 try{
  const subtle=globalThis.crypto?.subtle;
  if(subtle){
   const digest=await subtle.digest('SHA-256',new TextEncoder().encode(text));
   return 'sha256:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
 }catch{}
 // Still compare exact content when Web Crypto is unavailable (for example, an offline copy).
 return 'text:'+text;
}
function folderRecordingFiles(list){return Array.from(list).filter(file=>/\.csv$/i.test(file.name)&&!(file.webkitRelativePath||file.name).split('/').some(part=>part==='__MACOSX'||part.startsWith('.')))}
function recordingUploadPath(file){return file.webkitRelativePath||file.name}
let loadedSources=[];
let uploadWarnings=[];

let importingFED=false,scanningFED=false,importCancelled=false;
function importInProgress(){return importingFED||scanningFED}
function lockImportControls(active){for(const id of ['fileInput','keyInput','clearBtn','loadSampleData','loadLastDataset','loadSession','vizInput','forgetLastDataset','resetKey','addColumn','saveSession','replaceFEDData','appendFEDData','githubDatasetImport','githubDatasetURL','githubDatasetGrouping','githubDatasetToggle']){const el=$(id);if(!el)continue;if(active){if(!el.hasAttribute('data-fed-import-lock')){el.dataset.fedImportLock=String(el.disabled);el.disabled=true}}else if(el.hasAttribute('data-fed-import-lock')){el.disabled=el.dataset.fedImportLock==='true';delete el.dataset.fedImportLock}}}
function checkImportCancelled(){if(importCancelled){const e=new Error('Import cancelled');e.name='AbortError';throw e}}
function setImportCancellable(active){$('cancelFEDUpload').hidden=!active;$('cancelFEDUpload').disabled=false}
function cancelFEDImport(){importCancelled=true;$('cancelFEDUpload').disabled=true;uploadProgress('Cancelling import…','Stopping after the current operation')}
const uploadYield=()=>new Promise(resolve=>setTimeout(resolve,0));
// Keep the UI responsive without imposing a timer delay for every recording.
// Each stage paints immediately, then yields at most once per 50 ms of work.
function uploadProgressBatch(interval=50,now=()=>performance.now()){
 let last=-Infinity;
 return (status,detail,done,total)=>{
  if(now()-last<interval)return null;
  uploadProgress(status,detail,done,total);
  return uploadYield().then(()=>{last=now()});
 };
}
// Throttle expensive previews independently of the lightweight progress indicator.
function uploadDisplayBatch(interval=500,now=()=>performance.now()){
 let last=now();return async (pending,append)=>{if(page!==0||!pending.length||now()-last<interval)return false;await stagedUploadView(pending,append);await uploadYield();last=now();return true};
}
function uploadProgress(status,detail='',done=null,total=1){
 const panel=$('fedUploadProgress'),meter=$('fedUploadMeter');if($('githubDatasetConnector').dataset.importActive!=='true')$('fedUploadProgressHome').after(panel);panel.hidden=false;
 $('fedUploadStatus').textContent=status;$('fedUploadDetail').textContent=detail;
 meter.max=Math.max(1,total);if(done===null)meter.removeAttribute('value');else meter.value=done;
}
// A dropped key must have identifier columns, must not be a FED event table,
// and must match at least one recording. Do not guess between multiple keys.
function shortcutKeyRows(rows){
 if(!Array.isArray(rows)||!rows.length)return [];
 const headers=new Set(Object.keys(rows[0]).map(norm));
 if(headers.has('event')||(headers.has('activitypercent')&&(headers.has('datetime')||headers.has('timestamp'))))return [];
 if(!['filename','file','mouseid','id'].some(k=>headers.has(k)))return [];
 return rows.map(keyRow).map(({match_status,...r})=>r).filter(r=>r.filename||r.Mouse_ID||r.id);
}
function shortcutKeyMatches(rows,recordings){
 const index=buildKeyMatchIndex(rows,recordings);
 return recordings.some(f=>keyMatches(f,rows,recordings,index)?.length===1);
}
// Independently matched SSPsyGene workbooks can be combined only across
// distinct line scopes. Competing workbooks within a line stay unresolved.
function combineSSPKeys(matchingKeys,warnings){
 const byScope=new Map();
 for(const k of matchingKeys){const scope=sspKeyScope(k.name);if(!byScope.has(scope))byScope.set(scope,[]);byScope.get(scope).push(k)}
 const unique=[];
 for(const [scope,keys] of byScope){if(keys.length===1)unique.push(keys[0]);else warnings.push(scope+' — multiple matching metadata Keys; choose one on Upload Key.')}
 return unique.length?{name:unique.map(k=>k.name).join(' + '),rows:unique.flatMap(k=>k.rows)}:null;
}
async function load(list,continuingDrop=false,preferredGroup='',githubPlan=null){
 if(datasetBusy||importingFED||scanningFED&&!continuingDrop)return;const append=$('appendFEDData').checked;if(demoMode&&append){appAlert('Clear the synthetic sample before appending recordings.');return}
 if(!continuingDrop)importCancelled=false;importingFED=true;lockImportControls(true);setImportCancellable(true);
 let pending=[],sources=[],jobs=[],keyCandidates=[],done=0,skipped=0;const previousWarnings=uploadWarnings,logStart=logs.length;uploadWarnings=[];let stagedDisplay=false;
 const names=new Set(append?files.map(f=>f.name):[]);
 const pathCollision='This filename or path is already in use. Use a unique filename or path to import this recording separately.';
 try{
  uploadProgress('Preparing import…',list.length+' selected files or archives');await uploadYield();checkImportCancelled();
  const scanProgress=uploadProgressBatch();
  for(let i=0;i<list.length;i++){
   const file=list[i],pause=scanProgress('Scanning files…',(i+1)+' / '+list.length+' · '+file.name,i,list.length);if(pause)await pause;checkImportCancelled();
   try{
    if(/\.zip$/i.test(file.name)){
     const z=await JSZip.loadAsync(file.originalFile||file),csv=Object.values(z.files).filter(item=>!item.dir&&/\.csv$/i.test(item.name)&&!item.name.includes('__MACOSX'));
     checkImportCancelled();if(!csv.length)throw Error('No CSV recordings found in ZIP');
     for(const item of csv)jobs.push({file,name:recordingUploadPath(file)+'/'+item.name,read:()=>item.async('string')});
    }else if(/\.csv$/i.test(file.name))jobs.push({file,name:recordingUploadPath(file),read:()=>file.text()});
    else if(continuingDrop&&/\.xlsx?$/i.test(file.name)){
     const rows=shortcutKeyRows(workbookKeyRows(await file.arrayBuffer()));
     if(!rows.length)throw Error('Not a valid metadata Key');
     keyCandidates.push({name:recordingUploadPath(file),rows});
    }else throw Error('Unsupported recording file; choose a FED CSV or ZIP');
   }catch(e){if(e.name==='AbortError')throw e;logs.push(file.name+' · '+e.message);uploadWarnings.push(file.name+' — '+e.message)}
  }
  const acceptedSources=new Set(),importProgress=uploadProgressBatch(),displayBatch=uploadDisplayBatch();
  for(const job of jobs){
   const pause=importProgress('Importing recordings · '+done+' / '+jobs.length,job.name,done,jobs.length);if(pause)await pause;checkImportCancelled();
   try{
    if(names.has(job.name))throw Error(pathCollision);
    const txt=await job.read();checkImportCancelled();
    if(continuingDrop){
     const header=Papa.parse(txt,{header:true,preview:1,skipEmptyLines:'greedy'}).meta.fields||[];
     const fields=header.map(norm);
     if(githubPlan){
      const kind=githubDataset.csvKind(fields,job.name);
      let reason=githubDataset.combinedReason(fields);
      if(!reason&&kind==='recording'&&githubDataset.needsIdentityCheck(fields)){
       // This applies to loose CSVs and CSV members of ZIP archives alike.
       const checked=Papa.parse(txt,{header:true,skipEmptyLines:'greedy',transformHeader:norm});
       reason=githubDataset.combinedReason(fields,checked.data);
      }
      if(reason||kind==='other'){
       const message=reason||'not an individual FED/BEAM recording or metadata Key';
       logs.push(job.name+' · skipped '+message);uploadWarnings.push(job.name+' — skipped '+message);skipped++;done++;continue;
      }
     }
     if(!fields.includes('event')&&!(fields.includes('activitypercent')&&(fields.includes('datetime')||fields.includes('timestamp')))&&fields.some(k=>['filename','file','mouseid','id'].includes(k))){
      const parsed=Papa.parse(txt,{header:true,skipEmptyLines:'greedy'});
      const rows=shortcutKeyRows(parsed.data);
      if(rows.length&&!parsed.errors.length){keyCandidates.push({name:job.name,rows});done++;continue}
     }
    }
    const f=parse(job.name,txt);f.contentFingerprint=await recordingFingerprint(txt);checkImportCancelled();
    if(names.has(job.name))throw Error(pathCollision);names.add(job.name);pending.push(f);acceptedSources.add(job.file);
   }catch(e){if(e.name==='AbortError')throw e;skipped++;logs.push(job.name+' · '+e.message);uploadWarnings.push(job.name+' — '+e.message)}
   done++;
   if(await displayBatch(pending,append))stagedDisplay=true;checkImportCancelled();
  }
  await uploadYield();checkImportCancelled();
  if(!append&&!pending.length){uploadProgress('No new recordings loaded',uploadWarnings.length?uploadWarnings[0]+' · Existing recordings retained.':'Existing recordings retained.',1,1);return}
  const sspImport=preferredGroup==='Genotype';
  if(sspImport)for(const k of keyCandidates){
   const scope=sspKeyScope(k.name);
   if(scope)k.rows=k.rows.map(row=>({...row,_fedvizSSPKeyScope:scope}));
  }
  // Keep GitHub keys bound to the repository snapshot, while using the shared
  // matching, merge, fingerprint and persistence pipeline below.
  if(githubPlan)for(const k of keyCandidates)k.rows=githubPrepareKeyCandidate(k,githubPlan,pending.length?pending:files,uploadWarnings);
  const scopedImport=sspImport||!!githubPlan;
  const combined=append?[...files,...pending]:pending,mergeExistingKey=append&&key.length>0,supplementOnly=mergeExistingKey&&!pending.length;
  const matchingKeys=keyCandidates.filter(k=>shortcutKeyMatches(k.rows,mergeExistingKey&&pending.length?pending:combined));
  let autoKey=null;
  if(matchingKeys.length===1){
   autoKey=matchingKeys[0];
  }else if(matchingKeys.length>1&&sspImport&&matchingKeys.every(k=>sspKeyScope(k.name))){
   autoKey=combineSSPKeys(matchingKeys,uploadWarnings);
  }else if(matchingKeys.length>1){uploadWarnings.push('Multiple matching metadata keys found — choose one on Upload Key.')}
  for(const k of keyCandidates.filter(k=>!matchingKeys.includes(k)))uploadWarnings.push(k.name+' — metadata key did not uniquely match a recording.');
  // A real (or ambiguous) Key always takes precedence over folder inference.
  if(githubPlan&&!autoKey&&!keyCandidates.length&&pending.length){
   const priorIndex=mergeExistingKey?buildKeyMatchIndex(key,combined):null;
   const targets=priorIndex?pending.filter(f=>keyMatches(f,key,combined,priorIndex,false)?.length===0):pending;
   const rows=githubFolderRows(githubPlan,targets);
   if(rows.length)autoKey={name:'GitHub folder groups ('+githubPlan.owner+'/'+githubPlan.repo+')',rows};
  }
  checkImportCancelled();setImportCancellable(false);
  sources=[...acceptedSources].map(file=>file.webkitRelativePath||file.name);
  if(!append){endDemoPreferences();hiddenGroupFilters.clear();groupJoins.length=0;currentDatasetId=null;selectedProtocol='';protocolSignature='';quickGroupSelection.clear();quickGroupAnchor=null;$('groupFilter').value='';$('groupName').value='';files=[];approvedMixed.clear();resetCrossTaskDatasetState();loadedSources=[];key=[];logs=logs.slice(logStart);overrides.clear();duplicateReviewExclusions.clear();demoMode=false;keyMsg='';focusTask='';idx=0;}
  const previousFiles=append&&!autoKey&&key.length&&pending.length?[...files]:[];
  let mergedKey=mergeExistingKey&&(autoKey||githubPlan&&pending.length)?mergeAppendedKeys(key,autoKey?.rows||[],files,pending,scopedImport,supplementOnly):null;
  if(supplementOnly&&mergedKey&&!mergedKey.newHits.size){
   uploadWarnings.push(autoKey.name+' — no unmatched recordings updated. To replace existing matches, use Upload Key.');
   autoKey=mergedKey=null;
  }
  const previousScopes=scopedImport?new Set(files.map(f=>recordingKeyScope(f.name))):null;
  files.push(...pending);
  const firstKey=!key.length;
  if(autoKey){key=mergedKey?mergedKey.rows:autoKey.rows;keyMsg=mergedKey?(keyMsg?keyMsg+' + ':'')+autoKey.name:autoKey.name;focusTask='';}else if(mergedKey)key=mergedKey.rows;
  if(key.length){
   let n=0;const all=files.length,added=new Set(pending),index=buildKeyMatchIndex(key,files),previousIndex=previousFiles.length?buildKeyMatchIndex(key,previousFiles):undefined;
   const matchProgress=uploadProgressBatch();
   for(const f of files){
    const pause=matchProgress('Matching metadata · '+n+' / '+all,f.name,n,all);if(pause)await pause;
    if(mergedKey){
     if(mergedKey.newHits.has(f)){
      const before=effectiveSession(f),hits=mergedKey.newHits.get(f);
      if(supplementOnly)applySupplementalKeyHit(f,hits[0]);else applyKeyHits(f,hits);
      if(effectiveSession(f)!==before)calc(f);
     }
    }
    else if(autoKey||added.has(f)){
     const before=effectiveSession(f);if(autoKey)f.meta={...f.baseMeta};
     applyKeyHits(f,keyMatches(f,key,files,index,!scopedImport||!!autoKey||appendAllowsUnscopedKey(f,previousScopes,true)));
     if(effectiveSession(f)!==before)calc(f);
    }
    else if(previousFiles.length){const before=effectiveSession(f);reconcileAppendedKey(f,previousFiles,files,previousIndex,index);if(effectiveSession(f)!==before)calc(f)}
    n++;
   }
  }
  if(autoKey&&!mergedKey)reconcileQCOverridesAfterKeyImport(firstKey);
  if(typeof fedAnalytics!=='undefined')fedAnalytics.record('import',pending);
  // A connector default belongs to the recordings, not to global grouping preferences.
  if(preferredGroup==='Genotype'){
   for(const f of pending)f.preferGenotypeGrouping=true;
   // A fresh connector import starts with Genotype, even if a previous dataset used a manual grouping.
   if(!append&&pending.length){gx='Genotype';autoGroup=true;for(const settings of Object.values(protocolSettings))if(settings&&typeof settings==='object'){settings.gx='Genotype';settings.autoGroup=true}}
  }
  loadedSources.push(...sources);uploadProgress('Updating analysis…',pending.length+' new recordings loaded');await uploadYield();render();
  if(pending.length||autoKey){uploadProgress('Saving dataset locally…','Keeping recordings available in this browser');await uploadYield();if(append&&lastDatasetSessionName)await rememberDataset(lastDatasetSessionName,null,lastDatasetSessionOrigin,{appended:true});else await rememberDataset()}
  const keyResult=autoKey?'Key: '+keyCoverageText(keyCoverage(files).total):preferredGroup&&pending.length?
   (key.length?'Key: '+keyCoverageText(keyCoverage(pending).total)+' for new recordings':'No Key matched the new recordings'):'';
  uploadProgress('Import complete',[...(append&&pending.length?[countLabel(pending.length,'recording')+' added']:[]),...(keyResult?[keyResult]:[]),...(skipped?[skipped+' skipped']:[]),...(uploadWarnings.length?[countLabel(uploadWarnings.length,'warning')]:[])].join(' · '),1,1);
 }catch(e){if(e.name==='AbortError'){uploadWarnings=previousWarnings;logs.length=logStart;if(stagedDisplay)uploadView();uploadProgress('Import cancelled','No new recordings added. Previously loaded data retained.',0,1)}else{uploadProgress('Import interrupted',e.message);console.error(e);render()}}
 finally{$('loadedRecordingsCard').inert=false;$('uploadPreviewCard').inert=false;importingFED=false;setImportCancellable(false);if(!scanningFED){lockImportControls(false);if(typeof updateDatasetButtons==='function')updateDatasetButtons()}}
}
// Capture directory entries synchronously during the drop event; read every batch of children.
async function droppedRecordingFiles(transfer){
 const items=Array.from(transfer.items||[]).filter(i=>i.kind==='file');
 const entries=items.map(i=>({entry:i.webkitGetAsEntry?.()||null,file:i.getAsFile()}));
 const fallback=Array.from(transfer.files||[]),out=[];
 const allowed=p=>/\.(csv|zip|xlsx|xls)$/i.test(p)&&!p.split('/').some(v=>v==='__MACOSX'||v.startsWith('.'));
 function add(file,path){if(file&&allowed(path))out.push({name:file.name,webkitRelativePath:path===file.name?'':path,text:()=>file.text(),arrayBuffer:()=>file.arrayBuffer(),originalFile:file})}
 async function walk(entry,path){checkImportCancelled();if(entry.name.startsWith('.')||entry.name==='__MACOSX')return;const full=path?path+'/'+entry.name:entry.name;if(entry.isFile){if(allowed(full))add(await new Promise((ok,fail)=>entry.file(ok,fail)),full);return}if(entry.isDirectory){const reader=entry.createReader();while(true){checkImportCancelled();const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail));checkImportCancelled();if(!batch.length)break;for(const child of batch)await walk(child,full)}}}
 if(entries.some(x=>x.entry)){for(const x of entries){if(x.entry)await walk(x.entry,'');else if(x.file)add(x.file,x.file.name)}}else for(const file of fallback)add(file,file.webkitRelativePath||file.name);
 checkImportCancelled();return out;
}
