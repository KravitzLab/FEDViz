let primaryGroupDisplay='Bars',secondaryGroupDisplay='Color';
// FEDViz — storage.js
let protocolSettings={};
let demoPreferenceBaseline=null;
// Sample recordings use a temporary preference registry. Keep the complete
// real-data snapshot so demo edits, exports and resets cannot contaminate it.
function beginDemoPreferences(){
 if(demoPreferenceBaseline)return;
 demoPreferenceBaseline=structuredClone(preferenceSnapshot());
 protocolSettings={};hiddenGroupFilters.clear();groupJoins.length=0;
 applyProtocolSettings(null);
 Object.assign(qc,qcDefaults);
}
function endDemoPreferences(){
 if(!demoPreferenceBaseline)return;
 const baseline=demoPreferenceBaseline;demoPreferenceBaseline=null;
 metricPrefs={};for(const k of Object.keys(colors))delete colors[k];
 restorePreferences(baseline);
 // Preserve the exact in-memory window, including legacy/null limits.
 Object.assign(slice,baseline.slice);
}

function restoredProtocol(name){
 // Older PRExp-only sessions were saved under the PR1 dataset key.
 const counts=protocolCounts();
 if(name!=='PR1'||counts.has('PR1')||!counts.has('PRExp'))return name;
 if(protocolSettings.PR1&&!protocolSettings.PRExp)protocolSettings.PRExp={...protocolSettings.PR1};
 return 'PRExp';
}
function captureProtocolSettings(){return {slice:{...slice},pellets:qc.pellets,hours:qc.hours,gx,gh,autoGroup,autoSex,circLightsOff,excludeCircadianGaps,fr1CommonDuration,banditSwitchMin,prRunMin}}
// Interactive switching and temporary cross-task collection intentionally use different defaults.
function savedProtocolSettings(task){return Object.hasOwn(protocolSettings,task)?protocolSettings[task]:null}
function applyProtocolSettings(p,temporary=false){
 Object.assign(slice,sliceDefaults,p?.slice||{});
 if(temporary)Object.assign(qc,qcDefaults,{pellets:p?.pellets??0,hours:p?.hours??0,excludeRTC:qc.excludeRTC});
 else{qc.pellets=p?.pellets??qcDefaults.pellets;qc.hours=p?p.hours:qcDefaults.hours}
 gx=temporary?(p?.gx||'Group'):(p?p.gx:'Group');gh=temporary?(p?.gh||''):(p?p.gh:'');
 autoGroup=temporary?(p?.autoGroup??true):(p?p.autoGroup:true);autoSex=temporary?(p?.autoSex??false):(p?p.autoSex:false);
 circLightsOff=Number.isFinite(p?.circLightsOff)?p.circLightsOff:18;
 excludeCircadianGaps=p?.excludeCircadianGaps===true;fr1CommonDuration=p?.fr1CommonDuration===true;
 banditSwitchMin=Number.isFinite(p?.banditSwitchMin)?Math.max(0,Math.round(p.banditSwitchMin)):1;
 prRunMin=Number.isFinite(p?.prRunMin)?Math.max(0,Math.round(p.prRunMin)):0;
}
function captureTemporaryProtocolState(){return {protocol:selectedProtocol,settings:captureProtocolSettings(),qc:{...qc},view,banditSwitchMin,prRunMin,alignmentDatasetRows,alignmentDatasetProtocol}}
function restoreTemporaryProtocolState(s){
 selectedProtocol=s.protocol;Object.assign(slice,s.settings.slice);Object.assign(qc,s.qc);
 ({gx,gh,autoGroup,autoSex,circLightsOff,excludeCircadianGaps,fr1CommonDuration}=s.settings);
 ({view,banditSwitchMin,prRunMin,alignmentDatasetRows,alignmentDatasetProtocol}=s);
 invalidateMetadataMetrics();resetColorLookup();
}

function preferenceSnapshot(){if(selectedProtocol)protocolSettings[selectedProtocol]=captureProtocolSettings();return {multivariate:multivariatePreferenceSnapshot(),discovery:discoveryPreferenceSnapshot(),protocolSettings,excludeCircadianGaps,fr1CommonDuration,uploadAbsoluteTime:$('uploadAbsoluteTime').checked,slice:{...slice},pellets:qc.pellets,hours:qc.hours,excludeRTC:qc.excludeRTC,banditSwitchMin,prRunMin,gx,gh,autoGroup,autoSex,primaryGroupDisplay,secondaryGroupDisplay,metricPrefs,statsHiddenMetrics,secondaryGroupColors:[...secondaryGroupColors],groupJoins:structuredClone(groupJoins),hiddenGroupFilters:[...hiddenGroupFilters].map(([k,v])=>[k,[...v]]),colors,groupOrders:[...groupOrders],mealGap,mealMinimum,mealBin,mealMax,learningBinTrials,learningBinReversals,learningBinRuns,learningCoveragePct,learningPRAlignment,dynamicsWindow,dynamicsCriterion,dynamicsPeakWindow,circLightsOff,pairMode,ref,comparePairs:[...comparePairs]}}
function savePreferences(){if(demoMode)return;try{localStorage.setItem(PREF_KEY,JSON.stringify(preferenceSnapshot()))}catch(e){}scheduleProjectAutosave()}
function restorePreferences(snapshot){
 try{
  const p=snapshot??JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(!p||typeof p!=='object')return;
  restoreStatsMetricPrefs(p.statsHiddenMetrics);restoreSecondaryColors(p.secondaryGroupColors);restoreGroupFilters(snapshot?p.hiddenGroupFilters:[]);restoreGroupJoins(snapshot?p.groupJoins:[]);
  restoreMultivariatePreferences(p.multivariate);restoreDiscoveryPreferences(p.discovery);protocolSettings=p.protocolSettings&&typeof p.protocolSettings==='object'?p.protocolSettings:{};excludeCircadianGaps=p.excludeCircadianGaps===true;fr1CommonDuration=p.fr1CommonDuration===true;$('uploadAbsoluteTime').checked=p.uploadAbsoluteTime===true;
  const v=p.slice||{},bounded=(x,min,max,def)=>Number.isFinite(x)?Math.min(max,Math.max(min,x)):def;
  slice.syncManual=v.syncManual===true;slice.syncMode=v.syncMode==='None'?'None':v.syncMode==='DateTime'&&finite(v.syncDay)?'DateTime':'ClockTime';slice.syncDay=finite(v.syncDay)?v.syncDay:null;slice.syncMinute=Math.round(bounded(v.syncMinute,0,1380,1080)/60)*60;
  slice.requireFull=v.requireFull!==false;slice.omitInitialBlock=v.omitInitialBlock===true;slice.omitFinalBlock=v.omitFinalBlock===true;
  for(const k of ['trial','time'])slice[k+'Edge']=(k==='time'?['First','Last','Window']:['First','Last']).includes(v[k+'Edge'])?v[k+'Edge']:null;
  if(slice.timeEdge==='Window')slice.trialEdge=null;
  if(syncActive()&&slice.trialEdge&&slice.timeEdge)slice.trialEdge=slice.timeEdge;
  slice.mode=slice.trialEdge?(slice.timeEdge?'Both':'Trials'):(slice.timeEdge?'Time':'All data');
  slice.trialN=Math.round(bounded(v.trialN,1,100000000,300));slice.trialMin=finite(v.trialMin)?Math.min(slice.trialN,Math.max(0,Math.round(v.trialMin))):null;slice.timeN=bounded(v.timeN,0.01,1000000,36);slice.timeMin=finite(v.timeMin)?Math.min(slice.timeN,Math.max(0,v.timeMin)):null;slice.timeStart=bounded(v.timeStart,0,Math.max(0,slice.timeN-.01),0);
  qc.pellets=Math.round(bounded(p.pellets,0,100000000,0));qc.hours=Math.round(bounded(p.hours,0,1000000,0));qc.excludeRTC=p.excludeRTC===true;banditSwitchMin=Math.round(bounded(p.banditSwitchMin,0,1000000,1));prRunMin=Math.round(bounded(p.prRunMin,0,1000000,0));for(const [task,settings] of Object.entries(protocolSettings))if(settings&&typeof settings==='object'&&/^Bandit/i.test(task)&&!Number.isFinite(settings.banditSwitchMin))settings.banditSwitchMin=banditSwitchMin;qc.switches=selectedSwitchMinimum();
  primaryGroupDisplay=p.primaryGroupDisplay==='Color'?'Color':'Bars';secondaryGroupDisplay=p.secondaryGroupDisplay==='Bars'?'Bars':'Color';if(typeof p.gx==='string')gx=p.gx;if(typeof p.gh==='string')gh=p.gh;autoGroup=p.autoGroup!==false;autoSex=p.autoSex===true;
  for(const mode of Object.keys(p.metricPrefs||{}).filter(k=>/^(?:FR1Analysis|(?:(?:Daily|Meal|BanditAnalysis|Correlations):)?(?:Bandit|FR1|PR1|PRExp|FREE_FEED|BEAM))$/.test(k)))if(Array.isArray(p.metricPrefs?.[mode]))metricPrefs[mode]=p.metricPrefs[mode].filter(x=>typeof x==='string');
  for(const mode of ['Bandit','FR1','PR1','FREE_FEED','BEAM'])if(!Array.isArray(metricPrefs[mode])){const legacy=[...(mode==='FR1'?['FR1Analysis']:[]),'BanditAnalysis:'+mode,'Correlations:'+mode,'Meal:'+mode,'Daily:'+mode].find(k=>Array.isArray(metricPrefs[k]));if(legacy)metricPrefs[mode]=[...metricPrefs[legacy]];}
  for(const [k,v] of Object.entries(p.colors||{}))if(!['__proto__','constructor','prototype'].includes(k)&&/^#[0-9a-f]{6}$/i.test(v))colors[k]=v;
  groupOrders.clear();for(const entry of Array.isArray(p.groupOrders)?p.groupOrders:[]){if(Array.isArray(entry)&&typeof entry[0]==='string'&&Array.isArray(entry[1]))groupOrders.set(entry[0],uniq(entry[1].filter(x=>typeof x==='string')))}
  dynamicsWindow=Math.round(bounded(p.dynamicsWindow,10,100,30)/5)*5;dynamicsCriterion=Math.round(bounded(p.dynamicsCriterion,50,100,80)/5)*5;dynamicsPeakWindow=Math.round(bounded(p.dynamicsPeakWindow,1,20,5));learningBinTrials=Math.round(bounded(p.learningBinTrials,25,300,50)/25)*25;learningBinReversals=Math.round(bounded(p.learningBinReversals,1,10,1));learningBinRuns=Math.round(bounded(p.learningBinRuns,1,20,1));learningCoveragePct=Math.round(bounded(p.learningCoveragePct,50,100,100)/5)*5;learningPRAlignment=p.learningPRAlignment==='trials'?'trials':'runs';mealGap=Math.round(bounded(p.mealGap,30,600,60)/30)*30;mealMinimum=Math.round(bounded(p.mealMinimum,2,10,2));mealBin=bounded(p.mealBin,1,50,10);mealMax=bounded(p.mealMax,.1,100000,1000);circLightsOff=Math.round(bounded(p.circLightsOff,0,23,18));
  pairMode=p.pairMode==='Select pairs'?'Select pairs':'Reference group';ref=typeof p.ref==='string'?p.ref:'';comparePairs=new Set(Array.isArray(p.comparePairs)?p.comparePairs.filter(x=>typeof x==='string'):[]);
 }catch(e){}
}
async function resetPreferences(){
 if(!await appConfirm('Restore default settings? Loaded recordings and exclusions will be retained.'))return;
 restoreMultivariatePreferences(null);restoreDiscoveryPreferences(null);excludeCircadianGaps=false;fr1CommonDuration=false;$('uploadAbsoluteTime').checked=false;Object.assign(slice,sliceDefaults);Object.assign(qc,qcDefaults);banditSwitchMin=1;prRunMin=0;primaryGroupDisplay='Bars';secondaryGroupDisplay='Color';gx='Group';gh='';autoGroup=true;autoSex=false;metricPrefs={};restoreStatsMetricPrefs(null);secondaryGroupColors.clear();hiddenGroupFilters.clear();groupJoins.length=0;protocolSettings={};groupOrders.clear();for(const k of Object.keys(colors))delete colors[k];
 learningBinTrials=50;learningBinReversals=1;learningBinRuns=1;learningCoveragePct=100;learningPRAlignment='runs';dynamicsWindow=30;dynamicsCriterion=80;dynamicsPeakWindow=5;mealGap=60;mealMinimum=2;mealBin=10;mealMax=1000;circLightsOff=18;pairMode='Reference group';comparePairs.clear();ref='';applyProtocolPreferences();applyDefaultSynchronization();
 if(!demoMode){
  try{localStorage.removeItem(PREF_KEY)}catch(e){}
  document.dispatchEvent(new Event('fedviz:restore-default-settings'));
  if(document.documentElement.dataset.theme==='light')$('themeToggle').click();
 }
 rememberMetadata();render();
}

const DATASET_DB='fedviz-last-dataset-v1';
let lastDatasetSessionName='',lastDatasetSessionBytes=null,lastDatasetSessionOrigin=null,currentDatasetId=null,datasetAvailable=false,datasetBusy=false,datasetQueue=Promise.resolve(),datasetDB=null;
function openDatasetDB(){
 if(!datasetDB)datasetDB=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('Browser storage unavailable'));return}
  const req=indexedDB.open(DATASET_DB,1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('cache')};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Browser storage blocked'));
 }).catch(e=>{datasetDB=null;throw e});
 return datasetDB;
}
async function datasetTransaction(mode,action){
 const db=await openDatasetDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('cache',mode),store=tx.objectStore('cache');let result;
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction cancelled'));
  try{action(store,v=>{result=v})}catch(e){try{tx.abort()}catch{}reject(e)}
 });
}
function readDatasetState(){return datasetTransaction('readonly',(store,done)=>{const r=store.get('state');r.onsuccess=()=>done(r.result)})}
function updateDatasetButtons(){
 const load=$('loadLastDataset'),forget=$('forgetLastDataset');
 if(!load||!forget)return;
 load.disabled=datasetBusy||!!files.length||!datasetAvailable;
 const loaded=files.length>0;
 $('saveSession').disabled=!loaded||datasetBusy||importInProgress();
 const sessionLabel=$('activeSessionName');if(sessionLabel){const name=loaded&&!demoMode?lastDatasetSessionName:'';sessionLabel.hidden=!name;$('activeSessionFilename').textContent=name;sessionLabel.title=name?'Current session: '+name:'';}
 $('lastDatasetRow').hidden=loaded||(!datasetAvailable&&!$('datasetCacheStatus').textContent);load.hidden=loaded; $('loadSampleData').hidden=loaded;
 $('alternateLoaders').hidden=loaded;
 forget.hidden=loaded||!datasetAvailable;forget.disabled=datasetBusy;
 $('datasetCacheStatus').hidden=loaded;
 $('clearBtn').hidden=!files.length;
 $('uploadActionsDivider').hidden=!files.length&&!datasetAvailable;
}
function sessionDetail(count,size){return (Number.isInteger(count)?count+' '+(count===1?'recording':'recordings'):'Recording count unavailable')+' · '+(Number.isFinite(size)?(size/1048576).toFixed(2)+' MB':'Size unavailable')}
function lastDatasetTitle(state){const sources=state.sources?.length?state.sources:state.meta?.map(m=>m.name)||[];const names=sources.map(n=>String(n).split(/[\\/]/).pop());return state.sessionName||('Unsaved: '+(names[0]||'Dataset')+(names.length>1?' + '+(names.length-1)+' more':''))}
function recoveryDetail(state){return sessionDetail(state.count,state.sessionBytes)+(state.pendingNamedAppend?' · New recordings not yet saved to the named session':'')}
function describeLastDataset(state){return lastDatasetTitle(state)+' · '+recoveryDetail(state)}
function datasetNotice(message,state=null){if(!state)$('lastDatasetRow').classList.remove('last-used-in-list');const el=$('datasetCacheStatus');el.textContent=message;if(state){const name=document.createElement('strong');name.className='last-session-filename';const filename=document.createElement('span');filename.className='session-filename-text';filename.textContent=lastDatasetTitle(state);name.append(filename);name.classList.add('session-filename-row');const badge=document.createElement('span');badge.className='last-used-badge';badge.textContent='Last used';name.append(badge);const detail=document.createElement('span');detail.className='session-open-detail';detail.textContent=recoveryDetail(state);el.replaceChildren(name,detail)}el.title=message;$('lastDatasetRow').hidden=!!files.length||(!datasetAvailable&&!message);}
// Old session files did not distinguish inferred IDs from confirmed IDs.
// Conservatively mark filename-derived legacy IDs as inferred unless supported by explicit metadata.
function restoredGeneratedMouseID(r,m){
 if(m&&Object.prototype.hasOwnProperty.call(m,'generatedMouseID'))return m.generatedMouseID??undefined;
 const v=String(m?.meta?.Mouse_ID||'').trim(),explicit=String(m?.meta?.id||r.baseMeta?.Mouse_ID||'').trim();
 if(!v||explicit===v)return undefined;
 return v===inferredMouseID(r.name)||v===r.name.replace(/\.csv$/i,'')?v:undefined;
}
// Approvals are scoped to the exact saved recording membership.
function mixedApprovalSnapshot(recordings=files){
 return [...approvedMixed].map(protocol=>({protocol,names:recordings.filter(f=>recordingProtocol(f)===protocol).map(f=>f.name).sort()})).filter(a=>a.names.length&&a.protocol.startsWith('Bandit mixed'));
}
function restoreMixedApprovals(saved,recordings=files){
 approvedMixed.clear();
 for(const a of Array.isArray(saved)?saved:[]){
  if(!a||typeof a.protocol!=='string'||!a.protocol.startsWith('Bandit mixed')||!Array.isArray(a.names))continue;
  const names=recordings.filter(f=>recordingProtocol(f)===a.protocol).map(f=>f.name).sort();
  if(names.length&&JSON.stringify(names)===JSON.stringify(a.names))approvedMixed.add(a.protocol);
 }
}
function metadataSnapshot(id){
 return {id,mixedApprovals:mixedApprovalSnapshot(),groupJoins:structuredClone(groupJoins),hiddenGroupFilters:[...hiddenGroupFilters].map(([k,v])=>[k,[...v]]),discovery:discoveryPreferenceSnapshot(),sessionName:lastDatasetSessionName,sessionBytes:lastDatasetSessionBytes,sessionOrigin:lastDatasetSessionOrigin,pendingNamedAppend,selectedProtocol,key:key.map(k=>({...k})),keyMsg,meta:files.map(f=>({name:f.name,meta:{...f.meta},status:f.status,generatedMouseID:f.generatedMouseID??null})),overrides:[...overrides],duplicateExclusions:[...duplicateReviewExclusions],sources:[...loadedSources],count:files.length};
}
function recordingSnapshot(f){
 const snapshot={name:f.name,rows:f.rows,baseMeta:{...f.baseMeta},sessionType:f.sessionType,secondsOK:f.secondsOK,contentFingerprint:f.contentFingerprint};
 if(f.preferGenotypeGrouping===true)snapshot.preferGenotypeGrouping=true;
 return snapshot;
}
function enqueueDataset(action){
 const run=datasetQueue.then(action);datasetQueue=run.catch(()=>{});return run;
}
let pendingNamedAppend=false;
// Weak row references avoid retaining a cleared dataset. Rows are immutable after publication.
let recoveryRecordingIdentity=null;
function recoveryIdentity(id,recordings){
 return {id,items:recordings.map(({rows,...header})=>({rows:new WeakRef(rows),length:rows.length,header:JSON.stringify(header)}))};
}
function sameRecoveryRecordings(previous,next){
 return !!previous&&previous.items.length===next.items.length&&previous.items.every((a,i)=>{const b=next.items[i];return a.rows.deref()===b.rows.deref()&&a.length===b.length&&a.header===b.header});
}
// Keep the portable JSON schema and exact encoding; avoid one enormous joined string.
function recordingJSONParts(recordings){
 const parts=['['];
 for(let i=0;i<recordings.length;i++){if(i)parts.push(',');parts.push(new Blob([JSON.stringify(recordings[i])]))}
 parts.push(']');return parts;
}
function recordingJSONSize(recordings){
 let bytes=2;
 for(let i=0;i<recordings.length;i++)bytes+=(i?1:0)+new Blob([JSON.stringify(recordings[i])]).size;
 return bytes;
}
function sessionJSONBlob(snapshot){
 const {recordings,...header}=snapshot;
 const prefix=JSON.stringify(header);
 return new Blob([prefix.slice(0,-1),',"recordings":',...recordingJSONParts(recordings),'}'],{type:'application/json'});
}
async function rememberDataset(sessionName='',sessionBytes=null,origin=null,{appended=false}={}){
 if(!files.length||demoMode)return;
 lastDatasetSessionName=typeof sessionName==='string'?sessionName:'';lastDatasetSessionOrigin=origin;
 pendingNamedAppend=!!(appended&&sessionName&&origin);
 const recordings=files.map(recordingSnapshot),previous=recoveryRecordingIdentity;
 const candidate=typeof WeakRef==='function'?recoveryIdentity(null,recordings):null;
 const reuse=!!candidate&&!!currentDatasetId&&currentDatasetId===previous?.id&&sameRecoveryRecordings(previous,candidate);
 const id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 currentDatasetId=id;
 lastDatasetSessionBytes=Number.isFinite(sessionBytes)?sessionBytes:recordingJSONSize(recordings);
 const state=metadataSnapshot(id);let rawId=id;
 try{
  await enqueueDataset(()=>datasetTransaction('readwrite',store=>{
   const write=()=>{store.put({id,recordings},'recordings');store.put(state,'state')};
   if(!reuse){write();return}
   // The state and raw recordings are written atomically. Another tab may own
   // recovery now, in which case explicit Save must write the full pair.
   const req=store.get('state');req.onsuccess=()=>{
    if(req.result?.id!==previous.id||(req.result.rawRecordingId||req.result.id)!==previous.rawId){write();return}
    rawId=previous.rawId;state.rawRecordingId=rawId;store.put(state,'state');
   };
  }));
  if(currentDatasetId===id)recoveryRecordingIdentity=candidate?{...candidate,id,rawId}:null;
  datasetAvailable=true;datasetNotice(describeLastDataset(state),state);
 }catch(e){if(currentDatasetId===id){currentDatasetId=null;recoveryRecordingIdentity=null}datasetNotice('Could not save dataset locally (storage unavailable or full).');try{datasetAvailable=!!(await readDatasetState())}catch{}}
 if(pendingNamedAppend)scheduleProjectAutosave();else resetProjectAutosave();
 updateDatasetButtons();if($('recentSessionList'))void refreshRecentSessions();
}
function rememberMetadata(){
 if(page===2)keyDownloadFeedback();
 scheduleProjectAutosave();
 if(!currentDatasetId||!files.length||demoMode)return;
 const state=metadataSnapshot(currentDatasetId);
 enqueueDataset(()=>datasetTransaction('readwrite',store=>{const r=store.get('state');r.onsuccess=()=>{if(r.result?.id===state.id){if(r.result.rawRecordingId)state.rawRecordingId=r.result.rawRecordingId;store.put(state,'state')}}})).catch(()=>datasetNotice('Could not save updated metadata locally.'));
}
async function loadLastDataset(){
 if(files.length||datasetBusy||!datasetAvailable)return;
 sessionLoadingRow=$('lastDatasetRow');datasetBusy=true;updateDatasetButtons();$('fileInput').disabled=true;$('keyInput').disabled=true;$('loadSampleData').disabled=true;datasetNotice('Loading saved dataset…');
 try{
  await sessionLoadingStage('Reading last used data…');
  await datasetQueue;
  const saved=await datasetTransaction('readonly',(store,done)=>{
   const a=store.get('recordings'),b=store.get('state');let n=0;
   const finish=()=>{if(++n===2)done({data:a.result,state:b.result})};a.onsuccess=finish;b.onsuccess=finish;
  });
  const {data,state}=saved||{};
  if(!data||!state||data.id!==(state.rawRecordingId||state.id)||!Array.isArray(data.recordings)||!data.recordings.length)throw Error('No saved dataset');
  const byName=new Map(state.meta.map(m=>[m.name,m]));
  const restored=[];let lastPaint=0;
  for(const r of data.recordings){if(performance.now()-lastPaint>80){await sessionLoadingStage('Restoring recordings ('+restored.length+'/'+data.recordings.length+')…');lastPaint=performance.now()}const m=byName.get(r.name);const f={...r,meta:{...(m?.meta||r.baseMeta)},status:m?.status||'No key',generatedMouseID:restoredGeneratedMouseID(r,m)};if(!isBeam(f))markCounterRestarts(f.rows);calc(f);restored.push(f)}
  // Pooling confirmation applies only to the currently loaded dataset.
  endDemoPreferences();
  const rememberedDiscovery=state.discovery??discoveryPreferenceSnapshot();
  approvedMixed.clear();resetCrossTaskDatasetState();restoreDiscoveryPreferences(rememberedDiscovery);restoreGroupFilters(state.hiddenGroupFilters);restoreGroupJoins(state.groupJoins);
  files=restored;restoreMixedApprovals(state.mixedApprovals);key=state.key||[];keyMsg=state.keyMsg||'';loadedSources=state.sources||[];logs=[];uploadWarnings=[];demoMode=false;focusTask='';idx=0;
  overrides.clear();for(const [name,value] of state.overrides||[])overrides.set(name,value);
  duplicateReviewExclusions.clear();for(const name of state.duplicateExclusions||[])duplicateReviewExclusions.add(name);
  lastDatasetSessionName=typeof state.sessionName==='string'?state.sessionName:'';lastDatasetSessionOrigin=state.sessionOrigin||null;lastDatasetSessionBytes=Number.isFinite(state.sessionBytes)?state.sessionBytes:recordingJSONSize(data.recordings);state.sessionBytes=lastDatasetSessionBytes;pendingNamedAppend=state.pendingNamedAppend===true&&!!lastDatasetSessionOrigin;currentDatasetId=state.id;selectedProtocol=restoredProtocol(state.selectedProtocol||'');protocolSignature=[...protocolCounts().keys()].sort().join('|');applyProtocolPreferences();applyDefaultSynchronization();page=0;await sessionLoadingStage('Rendering dataset…');render();resetProjectAutosave();if(pendingNamedAppend)projectAutosaveBaseline=null;datasetNotice(describeLastDataset(state),state);
 }catch(e){datasetNotice('Could not restore saved dataset. Please choose the original files.')}
 finally{datasetBusy=false;$('fileInput').disabled=false;$('keyInput').disabled=false;$('loadSampleData').disabled=!!files.length;updateDatasetButtons();if(pendingNamedAppend)scheduleProjectAutosave();endSessionLoading()}
}
async function forgetLastDataset(){
 if(datasetBusy||!await appConfirm('Remove the saved dataset from this browser? Currently loaded recordings will remain open.'))return;
 datasetBusy=true;updateDatasetButtons();
 try{await enqueueDataset(()=>datasetTransaction('readwrite',store=>{store.delete('recordings');store.delete('state')}));currentDatasetId=null;recoveryRecordingIdentity=null;datasetAvailable=false;datasetNotice('Saved dataset removed.')}
 catch(e){datasetNotice('Could not remove saved dataset.')}
 finally{datasetBusy=false;updateDatasetButtons()}
}
$('protocolSelect').oninput=e=>{const p=JSON.parse(e.target.dataset.protocols||'[]')[Number(e.target.value)]||'';e.target.setAttribute('aria-valuetext',p||'Choose session type');$('protocolTicks').querySelectorAll('button').forEach(b=>{const active=b.dataset.protocolIndex===e.target.value;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active))})};$('protocolSelect').onchange=e=>{const next=JSON.parse(e.target.dataset.protocols||'[]')[Number(e.target.value)]||'';if(!transitionProtocol(next))return;applyDefaultSynchronization();render();savePreferences();rememberMetadata()};
$('groupFilter').oninput=()=>{const query=$('groupFilter').value.trim().toLowerCase();quickGroupSelection=new Set(query?selectedFiles().filter(f=>f.name.toLowerCase().includes(query)).map(f=>f.name):[]);quickGroupAnchor=null;quickGroupUI()};$('groupName').oninput=quickGroupUI;
bind('assignGroup',()=>{const name=$('groupName').value.trim();if(name)applyQuickGroup(selectedFiles().filter(f=>quickGroupSelection.has(f.name)),()=>name)});
bind('groupByFolder',()=>applyQuickGroup(selectedFiles().filter(f=>groupFolder(f)),groupFolder));
bind('clearGroupSelection',()=>{quickGroupSelection.clear();quickGroupAnchor=null;quickGroupUI()});
bind('loadLastDataset',loadLastDataset);bind('forgetLastDataset',forgetLastDataset);
readDatasetState().then(async state=>{datasetAvailable=!!state;if(state){if(!Number.isFinite(state.sessionBytes)){const data=await datasetTransaction('readonly',(store,done)=>{const req=store.get('recordings');req.onsuccess=()=>done(req.result)});if(data?.id===state.id&&Array.isArray(data.recordings))state.sessionBytes=recordingJSONSize(data.recordings);}datasetNotice(describeLastDataset(state),state)}updateDatasetButtons()}).catch(()=>{datasetNotice('Local dataset storage unavailable.');updateDatasetButtons()});


const VIZ_FORMAT='FEDViz-session',VIZ_SCHEMA=1;
function sessionSnapshot(){
 return {format:VIZ_FORMAT,schema:VIZ_SCHEMA,appVersion:document.querySelector('.app-version').textContent.trim().replace(/^v\.?/i,''),created:new Date().toISOString(),preferences:preferenceSnapshot(),theme:document.documentElement.dataset.theme,view,page,picked:[...picked],demoMode,logs:[...logs],uploadWarnings:[...uploadWarnings],state:{...metadataSnapshot(null),sessionOrigin:undefined,pendingNamedAppend:undefined},recordings:files.map(recordingSnapshot)};
}
async function saveVizSession(){
 if(!files.length||datasetBusy||importInProgress())return;
 const now=new Date(),pad=n=>String(n).padStart(2,'0');
 const suggested='FEDViz_'+now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())+'_'+pad(now.getHours())+'-'+pad(now.getMinutes())+'-'+pad(now.getSeconds())+'.json';
 try{
  const blob=sessionJSONBlob(sessionSnapshot());
  if(document.getElementById('recentSessions')){await saveRecentSession(blob,suggested);return}
  if(typeof window.showSaveFilePicker==='function'){
   let handle;
   try{handle=await window.showSaveFilePicker({suggestedName:suggested,types:[{description:'FEDViz session',accept:{'application/json':['.json']}}]})}
   catch(e){if(e.name==='AbortError')return;if(e.name!=='SecurityError'&&e.name!=='NotAllowedError')throw e}
   if(handle){const writer=await handle.createWritable();await writer.write(blob);await writer.close();return}
  }
  const answer=await appPrompt('Save session as:',suggested);if(answer===null||!answer.trim())return;
  const name=answer.trim().replace(/[<>:"/\\|?*]/g,'-').replace(/\.(viz|json)$/i,'')+'.json';
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }catch(e){appAlert('Could not save session: '+e.message)}
}
const sessionNumericFields=['t','pr','pl','lc','rc','pc','bpc','fr','rt','pt','mt','activity','inactivity','battery','temperature','humidity','pressure','lux','reboot'];
function restoredSessionView(v){
 if(v==='Data Slicer')return 'Data Selection';
 return Array.from(document.querySelectorAll('.top-nav [data-panel="plots"][data-tab]')).some(b=>b.dataset.tab===v)?v:'Data Selection';
}
function captureSessionRollback(){
 return {files,key,keyMsg,loadedSources,logs,uploadWarnings,demoMode,demoPreferenceBaseline:structuredClone(demoPreferenceBaseline),focusTask,idx,currentDatasetId,selectedProtocol,protocolSignature,view,page,picked:[...picked],preferences:structuredClone(preferenceSnapshot()),protocol:captureTemporaryProtocolState(),approvals:[...approvedMixed],overrides:[...overrides],duplicates:[...duplicateReviewExclusions],quickSelection:[...quickGroupSelection],quickGroupAnchor,groupFilter:$('groupFilter').value,groupName:$('groupName').value,theme:document.documentElement.dataset.theme,lastDatasetSessionName,lastDatasetSessionBytes,lastDatasetSessionOrigin,pendingNamedAppend,datasetAvailable,projectAutosaveBaseline,projectAutosaveConflict};
}
function rollbackSessionLoad(old){
 ({files,key,keyMsg,loadedSources,logs,uploadWarnings,demoMode,demoPreferenceBaseline,focusTask,idx,currentDatasetId,selectedProtocol,protocolSignature,view,page,picked,quickGroupAnchor,lastDatasetSessionName,lastDatasetSessionBytes,lastDatasetSessionOrigin,pendingNamedAppend,datasetAvailable,projectAutosaveBaseline,projectAutosaveConflict}=old);
 approvedMixed.clear();for(const p of old.approvals)approvedMixed.add(p);
 overrides.clear();for(const [k,v] of old.overrides)overrides.set(k,v);
 duplicateReviewExclusions.clear();for(const n of old.duplicates)duplicateReviewExclusions.add(n);
 quickGroupSelection.clear();for(const n of old.quickSelection)quickGroupSelection.add(n);
 $('groupFilter').value=old.groupFilter;$('groupName').value=old.groupName;
 resetCrossTaskDatasetState();metricPrefs={};for(const k of Object.keys(colors))delete colors[k];
 restorePreferences(old.preferences);restoreTemporaryProtocolState(old.protocol);
 if(document.documentElement.dataset.theme!==old.theme)$('themeToggle').click();
 render();
}
function sessionDecodeContext(d){
 if(!d||d.format!==VIZ_FORMAT||d.schema!==VIZ_SCHEMA||!Array.isArray(d.recordings)||!d.recordings.length||!d.state||!Array.isArray(d.state.meta)||!d.preferences)throw Error('Not a supported FEDViz session file.');
 return {names:new Set(),meta:new Map(d.state.meta.map(m=>[m.name,m]))};
}
function decodeSessionRecording(r,{names,meta}){
 if(!r||typeof r.name!=='string'||names.has(r.name)||!Array.isArray(r.rows)||!r.rows.length||!r.baseMeta||typeof r.baseMeta!=='object')throw Error('Invalid recording in session.');
 names.add(r.name);
 const m=meta.get(r.name),rows=r.rows.map(o=>{
  if(!o||typeof o.e!=='string')throw Error('Invalid event row.');
  const row={...o};for(const k of sessionNumericFields)row[k]=finite(o[k])?o[k]:NaN;return row;
 });
 if(r.sessionType!=='BEAM')markCounterRestarts(rows);
 const f={name:r.name,rows,baseMeta:{...r.baseMeta},meta:{...(m?.meta||r.baseMeta)},status:m?.status||'No key',generatedMouseID:restoredGeneratedMouseID(r,m),sessionType:r.sessionType||'',secondsOK:r.secondsOK===true,contentFingerprint:r.contentFingerprint};if(r.preferGenotypeGrouping===true)f.preferGenotypeGrouping=true;calc(f);return f;
}
function decodeVizSession(d){const ctx=sessionDecodeContext(d);return d.recordings.map(r=>decodeSessionRecording(r,ctx))}
let sessionLoadingActive=false,sessionLoadingRow=null,sessionLoadingInline=null;
async function sessionLoadingStage(label){sessionLoadingActive=true;let el=$('tabLoading');if(sessionLoadingRow?.isConnected&&sessionLoadingRow.getClientRects().length){if(!sessionLoadingInline){sessionLoadingInline=document.createElement('div');sessionLoadingInline.className='session-inline-loading';sessionLoadingInline.setAttribute('role','status');sessionLoadingInline.setAttribute('aria-live','polite');sessionLoadingInline.innerHTML='<span></span><div class="tab-loading-track"><i></i></div>';sessionLoadingRow.append(sessionLoadingInline)}el.hidden=true;el=sessionLoadingInline}else if(sessionLoadingInline){sessionLoadingInline.remove();sessionLoadingInline=null}el.hidden=false;el.querySelector('span').textContent=label;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))}
function endSessionLoading(){sessionLoadingActive=false;$('tabLoading').hidden=true;sessionLoadingInline?.remove();sessionLoadingInline=null;sessionLoadingRow=null}
async function decodeVizSessionWithProgress(d){
 const ctx=sessionDecodeContext(d),restored=[];let lastPaint=0;
 for(const r of d.recordings){if(performance.now()-lastPaint>80){await sessionLoadingStage('Restoring recordings ('+restored.length+'/'+d.recordings.length+')…');lastPaint=performance.now()}restored.push(decodeSessionRecording(r,ctx))}
 return restored;
}
// Application dialogs follow the current theme instead of browser chrome.
function appDialog(message,{title='FEDViz',kind='confirm',initial='',accept='OK',className=''}={}){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='session-save-dialog app-dialog '+className;dialog.setAttribute('aria-label',title);
  const heading=document.createElement('h3');heading.textContent=title;
  const text=document.createElement('p');text.textContent=message;
  const form=document.createElement('form');form.method='dialog';
  let input=null;if(kind==='prompt'){input=document.createElement('input');input.type='text';input.value=initial;input.setAttribute('aria-label',message);form.append(input)}
  const actions=document.createElement('div');actions.className='session-replace-actions';
  if(kind!=='alert'){const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.onclick=()=>dialog.close('cancel');actions.append(cancel)}
  const ok=document.createElement('button');ok.type='submit';ok.className='session-replace-primary';ok.textContent=accept;actions.append(ok);form.append(actions);
  form.onsubmit=e=>{e.preventDefault();dialog.close('accept')};
  dialog.append(heading,text,form);document.body.append(dialog);
  dialog.addEventListener('close',()=>{const yes=dialog.returnValue==='accept',value=kind==='prompt'?(yes?input.value:null):yes;dialog.remove();resolve(value)},{once:true});
  dialog.showModal();if(input){input.focus();input.select()}else actions.firstElementChild.focus();
 });
}
function appConfirm(message){return appDialog(message)}
function appPrompt(message,initial){return appDialog(message,{kind:'prompt',initial,title:'Save session',accept:'Save'})}
function appAlert(message){return appDialog(message,{kind:'alert'})}
function confirmSessionReplacement(){
 if(document.querySelector('.session-replace-dialog'))return Promise.resolve(false);
 return appDialog('Replace current recordings and settings with this saved session?',{title:'Load saved session?',accept:'Load session',className:'session-replace-dialog'});
}
async function loadVizSession(file,row=null,sessionName=file?.name||'',origin=null){
 if(!file||datasetBusy)return;
 if(files.length&&!(await confirmSessionReplacement()))return;
 if(datasetBusy)return;
 sessionLoadingRow=row;datasetBusy=true;updateDatasetButtons();
 let old=null;
 try{
  await sessionLoadingStage('Reading session…');
  const raw=await file.text();
  await sessionLoadingStage('Parsing session…');
  const d=JSON.parse(raw);
  await sessionLoadingStage('Restoring recordings…');
  const restored=await decodeVizSessionWithProgress(d);
  const state=d.state;old=captureSessionRollback();
  if(d.demoMode===true)beginDemoPreferences();else endDemoPreferences();
  // Pooling confirmation applies only to the currently loaded dataset.
  approvedMixed.clear();resetCrossTaskDatasetState();
  files=restored;restoreMixedApprovals(state.mixedApprovals);key=Array.isArray(state.key)?state.key:[];keyMsg=typeof state.keyMsg==='string'?state.keyMsg:'';loadedSources=Array.isArray(state.sources)?state.sources.filter(x=>typeof x==='string'):[];logs=Array.isArray(d.logs)?d.logs.filter(x=>typeof x==='string'):[];uploadWarnings=Array.isArray(d.uploadWarnings)?d.uploadWarnings.filter(x=>typeof x==='string'):[];demoMode=d.demoMode===true;focusTask='';idx=0;currentDatasetId=null;
  overrides.clear();for(const pair of Array.isArray(state.overrides)?state.overrides:[])if(Array.isArray(pair)&&typeof pair[0]==='string'&&typeof pair[1]==='boolean')overrides.set(pair[0],pair[1]);
  duplicateReviewExclusions.clear();for(const name of Array.isArray(state.duplicateExclusions)?state.duplicateExclusions:[])if(typeof name==='string')duplicateReviewExclusions.add(name);
  quickGroupSelection.clear();quickGroupAnchor=null;$('groupFilter').value='';$('groupName').value='';
  metricPrefs={};for(const k of Object.keys(colors))delete colors[k];
  restorePreferences(d.preferences);
  selectedProtocol=restoredProtocol(typeof state.selectedProtocol==='string'?state.selectedProtocol:'');protocolSignature=[...protocolCounts().keys()].sort().join('|');applyProtocolPreferences();
  view=restoredSessionView(d.view);page=0; // Always open restored sessions on Load data.
  // Keep saved selections in the protocol preference registry; each view
  // filters them against its own available metrics during rendering.
  if(Array.isArray(d.picked)&&!Array.isArray(metricPrefs[metricPreferenceKey()]))metricPrefs[metricPreferenceKey()]=uniq(d.picked.filter(m=>typeof m==='string'));
  applyProtocolPreferences();
  if(['light','dark'].includes(d.theme)&&document.documentElement.dataset.theme!==d.theme)$('themeToggle').click();
  await sessionLoadingStage('Rendering session…');render();savePreferences();await sessionLoadingStage('Saving local cache…');await rememberDataset(sessionName,file.size,origin);if(!origin)sessionStatus('Imported '+sessionName+' into recovery storage. Use Save to keep a named session in Recent sessions.');return true;
 }catch(e){if(old){try{rollbackSessionLoad(old);savePreferences()}catch(rollbackError){console.error('Session rollback rendering failed',rollbackError)}}appAlert('Could not load session: '+e.message);return false}finally{datasetBusy=false;updateDatasetButtons();$('saveSession').disabled=!files.length;endSessionLoading()}
}


 // Named sessions are independent of the automatic last-dataset cache.
 let sessionListGeneration=0,sessionFolder=null,sessionFolderLabel='';
 const folderSupported=typeof window.showDirectoryPicker==='function';
 // Listing metadata only: never use this cache to authorize replacing, deleting
 // or opening files. Keep handles and small metadata, not parsed recordings.
 const folderSessionListingCaches=new WeakMap();
 function folderSessionListingCache(folder){
  let cache=folderSessionListingCaches.get(folder);
  if(!cache){cache={entries:new Map(),revision:0};folderSessionListingCaches.set(folder,cache)}
  return cache;
 }
 function forgetFolderSessionListing(folder,name){
  const cache=folderSessionListingCaches.get(folder);
  if(cache){cache.entries.delete(name);cache.revision++}
 }
 async function folderSessionListingEntry(handle,file,previous){
  if(previous&&Number.isFinite(file.lastModified)&&previous.size===file.size&&previous.modified===file.lastModified){
   try{if(await handle.isSameEntry(previous.handle))return {...previous,handle}}catch{}
  }
  const count=await folderSessionCount(file);
  // Do not retain failures: a transient read error must be retried next time.
  return count===null?null:{handle,size:file.size,modified:file.lastModified,count};
 }
 async function folderPermission(ask=false){if(!sessionFolder)return false;const options={mode:'readwrite'};return await sessionFolder.queryPermission(options)==='granted'||(ask&&await sessionFolder.requestPermission(options)==='granted')}
 async function writeSessionFile(folder,name,blob){const handle=await folder.getFileHandle(name,{create:true}),writer=await handle.createWritable();try{await writer.write(blob);await writer.close();forgetFolderSessionListing(folder,name)}catch(e){try{await writer.abort()}catch{}throw e}}
 // Inspect content, not just the extension. Use the same envelope as actual session import.
 async function folderSessionCount(file){
  try{
   const data=JSON.parse(await file.text());
   sessionDecodeContext(data);
   return data.recordings.length;
  }catch{return null}
 }
 async function folderFile(folder,name){
  try{return await (await folder.getFileHandle(name)).getFile()}
  catch(e){if(e.name==='NotFoundError')return null;throw e}
 }
 async function protectFolderSession(file){
  if(await folderSessionCount(file)===null)throw Error('That filename belongs to a file that is not a supported FEDViz session. Choose a different name.');
  const revision=await folderSessionRevision(file);
  if(!revision)throw Error('Could not verify the existing session. Choose a different name.');
  return revision;
 }
 async function folderFileUnchanged(folder,name,revision){
  const current=await folderFile(folder,name);
  return revision===null?!current:!!current&&await folderSessionRevision(current)===revision;
 }
 async function chooseSessionFolder(entry){
  try{
   const selected=await window.showDirectoryPicker({mode:'readwrite',startIn:'documents',id:'fedviz-session-folder'});
   // Selecting Documents authorizes creation of the dedicated subfolder; selecting another folder uses it directly.
   const folder=/^documents$/i.test(selected.name)?await selected.getDirectoryHandle('FEDViz',{create:true}):selected;
   if(entry){
    const existing=await folderFile(folder,entry.name);
    const revision=existing?await protectFolderSession(existing):null;
    if(existing&&!await appConfirm('Replace '+entry.name+' in this folder?'))return;
    await withFolderSessionLock(entry.name,async()=>{
     if(!await folderFileUnchanged(folder,entry.name,revision))throw Error('The file changed before it could be copied. No file was replaced.');
     await writeSessionFile(folder,entry.name,entry.blob);
    });
   }
   const folderLabel=/^documents$/i.test(selected.name)?selected.name+'\\'+folder.name:folder.name;
   await datasetTransaction('readwrite',store=>{store.put(folder,'session-folder');store.put(folderLabel,'session-folder-label')});
   sessionFolder=folder;sessionFolderLabel=folderLabel;updateSessionFolderButton();sessionStatus('');await refreshRecentSessions();
  }catch(e){if(e.name!=='AbortError')sessionStatus('Could not select folder: '+e.message)}
 }
 const sessionPrefix='named-session:';
 function sessionStatus(message){const el=$('recentSessionStatus');if(el)el.textContent=message}
 async function sessionCacheEntries(){
  return datasetTransaction('readonly',(store,done)=>{const entries=[];const upper=sessionPrefix.slice(0,-1)+String.fromCharCode(sessionPrefix.charCodeAt(sessionPrefix.length-1)+1),req=store.openCursor(IDBKeyRange.bound(sessionPrefix,upper,false,true));req.onsuccess=()=>{const cursor=req.result;if(!cursor){done(entries);return}if(typeof cursor.key==='string'&&cursor.key.startsWith(sessionPrefix))entries.push(cursor.value);cursor.continue()}})
 }
 // Keep access times separate from saved file modification times and session data.
 const sessionAccessKey='named-session-access';
 async function readSessionAccess(){return (await datasetTransaction('readonly',(store,done)=>{const req=store.get(sessionAccessKey);req.onsuccess=()=>done(req.result)}))||[]}
 async function sameSessionAccess(a,e){
  if(a.name!==e.name||a.location!==e.location)return false;
  if(e.location==='browser')return true;
  try{return !!a.folder&&await e.folder.isSameEntry(a.folder)}catch{return false}
 }
 async function recordSessionAccess(e,remove=false){
  const history=await readSessionAccess(),keep=[];
  for(const a of history)if(!await sameSessionAccess(a,e))keep.push(a);
  if(!remove)keep.push({name:e.name,location:e.location,...(e.folder?{folder:e.folder}:{}),opened:Date.now()});
  await datasetTransaction('readwrite',store=>store.put(keep,sessionAccessKey));
 }
 async function refreshRecentSessions(){
  const list=$('recentSessionList');if(!list)return;
  const generation=++sessionListGeneration;
  try{
   const entries=(await sessionCacheEntries()).map(e=>({...e,location:'browser'}));
   const folder=sessionFolder;
   let folderReadable=false;
   if(folder){
    const cache=folderSessionListingCache(folder),revision=cache.revision,next=new Map();
    try{
     folderReadable=await folderPermission();
     if(folderReadable)for await(const [name,handle] of folder.entries()){
      if(generation!==sessionListGeneration||folder!==sessionFolder)return;
      if(handle.kind!=='file'||!/\.(viz|json)$/i.test(name))continue;
      try{
       const file=await handle.getFile(),entry=await folderSessionListingEntry(handle,file,cache.entries.get(name));
       if(entry){next.set(name,entry);entries.push({name,...entry,location:'folder',folder})}
      }catch{}
     }
    }catch{}
    // Drop deleted or unreadable entries. Do not publish a superseded scan or
    // reintroduce an entry invalidated by a concurrent local save/delete.
    if(generation!==sessionListGeneration||folder!==sessionFolder)return;
    if(cache.revision===revision)cache.entries=next;
   }
   const access=await readSessionAccess();
   for(const e of entries){e.opened=0;for(const a of access)if(await sameSessionAccess(a,e))e.opened=Math.max(e.opened,a.opened||0)}
   const lastState=await readDatasetState().catch(()=>null);
   let lastEntry=null;
   if(lastState?.sessionName&&lastState.sessionOrigin&&!lastState.pendingNamedAppend)for(const e of entries){if(await sameSessionAccess({name:lastState.sessionName,...lastState.sessionOrigin},e)){lastEntry=e;break}}
   if(generation!==sessionListGeneration)return;
   // Only collapse recovery into a named row when its actual storage origin matches.
   $('lastDatasetRow').classList.toggle('last-used-in-list',!!lastEntry);
   list.replaceChildren();
   const location=$('sessionFolderLocation');location.replaceChildren();location.hidden=!folderSupported;
   if(folderSupported&&!sessionFolder){const choose=document.createElement('button');choose.type='button';choose.className='session-folder-link';choose.textContent='Choose save folder';choose.onclick=()=>chooseSessionFolder();location.append(choose)}
   if(folderSupported&&sessionFolder){const label=document.createElement('div');label.className='session-open-detail';label.textContent='Saving to: ';const change=document.createElement('button');change.type='button';change.className='session-folder-link';change.textContent=sessionFolderLabel||sessionFolder.name;change.title='Change save folder (browsers do not expose absolute filesystem paths)';change.onclick=()=>chooseSessionFolder();label.append(change);if(!folderReadable){const reconnect=document.createElement('button');reconnect.type='button';reconnect.className='session-folder-link';reconnect.textContent='Reconnect folder';reconnect.onclick=async()=>{try{if(!await folderPermission(true))throw Error('Permission denied');await refreshRecentSessions()}catch(e){sessionStatus(e.message)}};label.append(' · ',reconnect)}location.append(label)}
   entries.sort((a,b)=>Number(b===lastEntry)-Number(a===lastEntry)||Math.max(b.modified,b.opened)-Math.max(a.modified,a.opened)||a.name.localeCompare(b.name));
   const sessionSummary=$('recentSessionList')?.closest('details')?.querySelector('summary');if(sessionSummary)sessionSummary.textContent='Saved sessions ('+entries.length+')';
   if(!entries.length){const p=document.createElement('p');p.textContent='No named sessions saved yet.';list.append(p)}
   for(const e of entries){
    const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--border,#8884)';
    const info=document.createElement('button');info.type='button';info.className='session-open-link';info.title='Open '+e.name;
    const name=document.createElement('strong');const filename=document.createElement('span');filename.className='session-filename-text';filename.textContent=e.name;name.append(filename);name.classList.add('session-filename-row');
    if(e===lastEntry){const badge=document.createElement('span');badge.className='last-used-badge';badge.textContent='Last used';name.append(badge)}
    const detail=document.createElement('span');detail.className='session-open-detail';detail.textContent=new Date(e.modified).toLocaleString()+' · '+sessionDetail(e.count,e.size)+(e.handle?'':' · Browser');
    if(!Number.isInteger(e.count))void (async()=>{try{const blob=e.handle?await e.handle.getFile():e.blob;const data=JSON.parse(await blob.text());if(data.format!==VIZ_FORMAT||!Array.isArray(data.recordings))return;const count=data.recordings.length;if(generation===sessionListGeneration&&detail.isConnected)detail.textContent=new Date(e.modified).toLocaleString()+' · '+sessionDetail(count,e.size);if(!e.handle)await datasetTransaction('readwrite',store=>{const req=store.get(sessionPrefix+e.name);req.onsuccess=()=>{const old=req.result;if(old&&old.modified===e.modified&&old.size===e.size)store.put({...old,count},sessionPrefix+e.name)}})}catch{}})();
    info.append(name,detail);
    info.onclick=async()=>{try{const file=e.handle?await e.handle.getFile():e.blob,revision=e.handle?await folderSessionRevision(file):browserSessionRevision(e);if(await loadVizSession(file,block,e.name,{location:e.location,revision,...(e.folder?{folder:e.folder}:{})})){await recordSessionAccess(e);await refreshRecentSessions()}}catch(err){sessionStatus('Could not open session: '+err.message)}};
    const del=document.createElement('button');del.type='button';del.textContent='Delete';del.onclick=async()=>{
     try{
      let revision=null;
      if(e.handle){
       if(sessionFolder!==e.folder||!await folderPermission(true))throw Error('Folder access unavailable');
       const file=await folderFile(e.folder,e.name);
       if(!file||await folderSessionCount(file)===null){await refreshRecentSessions();return}
       revision=await folderSessionRevision(file);
       if(!revision)throw Error('Could not verify the session.');
      }
      if(!await appConfirm('Delete '+e.name+' from '+(e.handle?'the selected folder':'this browser')+'? Currently loaded data will remain open.'))return;
      if(e.handle){
       await withFolderSessionLock(e.name,async()=>{
        if(sessionFolder!==e.folder||!await folderFileUnchanged(e.folder,e.name,revision))throw Error('The file changed before deletion. No file was deleted.');
        await e.folder.removeEntry(e.name);forgetFolderSessionListing(e.folder,e.name);
       });
      }else await datasetTransaction('readwrite',store=>store.delete(sessionPrefix+e.name));
      if(lastDatasetSessionName===e.name&&lastDatasetSessionOrigin&&await sameSessionAccess({name:lastDatasetSessionName,...lastDatasetSessionOrigin},e)){lastDatasetSessionOrigin=null;projectAutosaveConflict=false;if(currentDatasetId)rememberMetadata();projectAutosaveStatus('Session deleted · Use Save to keep a new copy.');}await recordSessionAccess(e,true);sessionStatus('Deleted '+e.name);await refreshRecentSessions();
     }catch(err){sessionStatus('Could not delete session: '+err.message)}
    };
    const download=document.createElement('button');download.type='button';download.textContent='Download';download.onclick=async()=>{try{const blob=e.handle?await e.handle.getFile():e.blob;if(e.handle&&await folderSessionCount(blob)===null){await refreshRecentSessions();return}const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=e.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}catch(err){sessionStatus('Could not download session: '+err.message)}};
    const block=document.createElement('div');block.style.cssText='flex:1;min-width:140px;display:flex;flex-direction:column;align-items:stretch';block.append(info);if(!e.handle&&folderSupported){const link=document.createElement('button');link.type='button';link.className='session-folder-link';link.textContent='Copy to folder';link.title='Copy this browser session to a folder';link.onclick=()=>chooseSessionFolder(e);block.append(link)}row.append(block,download,del);list.append(row);
   }
  }catch(err){if(generation===sessionListGeneration)sessionStatus('Could not list local sessions: '+err.message)}
 }
 function sessionSaveChoice(name,canOverwrite){
  return new Promise(resolve=>{
   const dialog=document.createElement('dialog');dialog.className='session-save-dialog';dialog.setAttribute('aria-label','Save session');
   const title=document.createElement('h3');title.textContent='Save session';title.style.marginTop='0';
   const message=document.createElement('p');message.textContent=canOverwrite?'Overwrite '+name+' or save a copy with a new name?':'Save a new copy of '+name+' (original location unavailable for overwrite).';
   const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end';
   for(const [label,value] of [['Cancel','cancel'],['Rename','rename'],...(canOverwrite?[['Overwrite','overwrite']]:[])]){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{if(value==='overwrite'){dialog.replaceChildren();const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Saving '+name+'…';dialog.append(status);resolve({choice:value,dialog,status});}else dialog.close(value)};actions.append(b);
   }
   dialog.append(title,message,actions);document.body.append(dialog);dialog.addEventListener('close',()=>{const result=dialog.returnValue||'cancel';dialog.remove();resolve({choice:result})},{once:true});dialog.addEventListener('cancel',e=>{if(!actions.isConnected)e.preventDefault()});dialog.showModal();actions.firstElementChild.focus();
  });
 }
 async function saveRecentSession(blob,suggested){
  let origin=lastDatasetSessionOrigin,name='',overwrite=false,progress=null;
  if(lastDatasetSessionName){
   // A filename is not proof of origin: imported copies can have the same
   // name as an unrelated session in the configured folder or browser.
   const canOverwrite=!!origin?.revision&&!projectAutosaveConflict&&(origin.location==='browser'||(origin.location==='folder'&&!!origin.folder));
   const decision=await sessionSaveChoice(lastDatasetSessionName,canOverwrite),choice=decision.choice;if(choice==='cancel')return;progress=decision.dialog?decision:null;
   if(choice==='overwrite'){name=lastDatasetSessionName;overwrite=true}
  }
  if(!overwrite){
   const answer=await appPrompt('Save session as:',lastDatasetSessionName?lastDatasetSessionName.replace(/\.(viz|json)$/i,'')+'_copy.json':suggested);if(answer===null||!answer.trim())return;
   name=answer.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/\.(viz|json)$/i,'')+'.json';
   if(projectAutosaveConflict&&name===lastDatasetSessionName){appAlert('Choose a different name to keep the newer save.');return}
   origin=sessionFolder?{location:'folder',folder:sessionFolder}:{location:'browser'};
   if(origin.location==='folder'&&!await folderPermission()){let granted=false;try{granted=await folderPermission(true)}catch{}if(!granted){if(!await appConfirm('Session folder access is unavailable. Save this new session in browser storage instead?'))return;origin={location:'browser'}}}
  }
  try{
  if(origin.location==='folder'){
   const folder=origin.folder,options={mode:'readwrite'};if(!folder||!(await folder.queryPermission(options)==='granted'||await folder.requestPermission(options)==='granted'))throw Error('Folder access denied.');
   const existing=await folderFile(folder,name);
   const expected=existing?(overwrite?origin.revision:await protectFolderSession(existing)):null;
   if(!overwrite&&existing&&!await appConfirm('Replace existing session '+name+'?'))return;
   if(overwrite&&!existing&&!await appConfirm('Original session no longer exists. Save it again?'))return;
   const result=await withFolderSessionLock(name,async()=>{
    if(!await folderFileUnchanged(folder,name,expected))return null;
    await writeSessionFile(folder,name,blob);return folderSessionRevision(blob);
   });
   if(!result){if(overwrite)showProjectAutosaveConflict();else appAlert('The file changed before saving. No file was replaced. Choose a different name.');return}
   origin={...origin,revision:result};
  }else{
   const entries=await sessionCacheEntries(),existing=entries.find(e=>e.name===name),exists=!!existing;
   const expected=overwrite&&exists?origin.revision:browserSessionRevision(existing);
   if(!overwrite&&exists&&!await appConfirm('Replace existing session '+name+'?'))return;
   if(overwrite&&!exists&&!await appConfirm('Original session no longer exists. Save it again?'))return;
   const entry=newBrowserSessionEntry(name,blob,files.length);
   const written=await datasetTransaction('readwrite',(store,done)=>{const req=store.get(sessionPrefix+name);req.onsuccess=()=>{
    if(browserSessionRevision(req.result)!==expected){done(false);return}
    store.put(entry,sessionPrefix+name);done(true);
   }});
   if(!written){showProjectAutosaveConflict();return}
   origin={...origin,revision:entry.revision};
  }
  await rememberDataset(name,blob.size,origin);sessionStatus('Saved '+name+' to '+(origin.location==='folder'?'the selected folder':'browser storage')+'.');await refreshRecentSessions();
  if(progress){progress.status.textContent='Saved '+name;progress.dialog.classList.add('session-save-success');await new Promise(resolve=>setTimeout(resolve,1000));}
  }finally{if(progress?.dialog.open)progress.dialog.close();}
 }
 function updateSessionFolderButton(){const button=$('chooseSessionFolder');if(!button)return;button.hidden=!folderSupported;button.textContent=sessionFolder?'Change save folder':'Choose save folder';const disconnect=$('disconnectSessionFolder');if(disconnect)disconnect.hidden=!folderSupported||!sessionFolder;}
 function initRecentSessions(){
  updateSessionFolderButton();const button=$('chooseSessionFolder');if(button)button.onclick=()=>chooseSessionFolder();const disconnect=$('disconnectSessionFolder');if(disconnect)disconnect.onclick=async()=>{try{await datasetTransaction('readwrite',store=>{store.delete('session-folder');store.delete('session-folder-label')});if(sessionFolder)folderSessionListingCaches.delete(sessionFolder);sessionFolder=null;sessionFolderLabel='';updateSessionFolderButton();await refreshRecentSessions()}catch(e){sessionStatus(e.message)}};
  if(!$('recentSessions'))return;
  if(folderSupported)datasetTransaction('readonly',(store,done)=>{const req=store.get('session-folder'),label=store.get('session-folder-label');label.onsuccess=()=>done({handle:req.result,label:label.result})}).then(saved=>{sessionFolder=saved.handle||null;sessionFolderLabel=typeof saved.label==='string'?saved.label:'';updateSessionFolderButton();return refreshRecentSessions()}).catch(()=>refreshRecentSessions());else refreshRecentSessions();
 }
 initRecentSessions();

 // Compare the revision inside the same IndexedDB transaction as the write.
 // Old browser entries have a modification time and size but no revision token.
 function browserSessionRevision(e){return e?(e.revision||JSON.stringify([e.modified,e.size])):null}
 function newBrowserSessionEntry(name,blob,count){return {name,blob,modified:Date.now(),size:blob.size,count,revision:crypto.randomUUID()}}
 // Folder saves must also detect edits from outside the app. Read bounded chunks
 // rather than allocating a second full copy of a potentially large project.
 async function folderSessionRevision(file){
  if(!crypto.subtle)return null;
  const chunks=[],bytes=4*1024*1024;
  for(let offset=0;offset<file.size;offset+=bytes){
   const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.slice(offset,offset+bytes).arrayBuffer()));
   chunks.push(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join(''));
  }
  return file.size+':'+chunks.join('');
 }
 function withFolderSessionLock(name,fn){return navigator.locks?navigator.locks.request('fedviz-folder-session:'+name,fn):fn()}
 // Opening, restoring or explicitly saving a project establishes a clean baseline.
 // Navigation alone does not rewrite named sessions.
 var projectAutosaveTimer,projectAutosaveBusy=false,projectAutosaveEnabled=true,projectAutosaveBaseline=null,projectAutosaveConflict=false;
 try{projectAutosaveEnabled=localStorage.getItem('fedviz-project-autosave')!=='off'}catch{}
 function projectAutosaveStatus(message){const el=$('projectAutosaveStatus');if(el)el.textContent=message}
 function projectAutosaveSignature(){
  const {sessionBytes,sessionOrigin,pendingNamedAppend,...state}=metadataSnapshot(null);
  return JSON.stringify([state,preferenceSnapshot(),document.documentElement.dataset.theme]);
 }
 function showProjectAutosaveConflict(){
  projectAutosaveConflict=true;
  projectAutosaveStatus('Newer save found. Your edits are in this tab. Use Save to name a copy.');
 }
 function resetProjectAutosave(){
  clearTimeout(projectAutosaveTimer);projectAutosaveTimer=null;
  projectAutosaveBaseline=projectAutosaveSignature();projectAutosaveConflict=false;
  projectAutosaveStatus($('projectAutosave')?.checked?'':'Autosave off');
 }
 function scheduleProjectAutosave(){
  if(datasetBusy||!$('projectAutosave')?.checked||!files.length||demoMode||projectAutosaveConflict||projectAutosaveSignature()===projectAutosaveBaseline)return;
  projectAutosaveStatus('Changes pending');
  if(projectAutosaveTimer==null)projectAutosaveTimer=setTimeout(()=>{projectAutosaveTimer=null;runProjectAutosave()},60000);
 }
 async function runProjectAutosave(){
  if(!$('projectAutosave')?.checked||!files.length||demoMode||projectAutosaveConflict)return;
  if(datasetBusy||importInProgress()||projectAutosaveBusy||document.querySelector('dialog[open]')){
   if(projectAutosaveTimer==null)projectAutosaveTimer=setTimeout(()=>{projectAutosaveTimer=null;runProjectAutosave()},60000);
   return;
  }
  const signature=projectAutosaveSignature();
  if(signature===projectAutosaveBaseline)return;
  projectAutosaveBusy=true;
  const id=currentDatasetId,origin=lastDatasetSessionOrigin,name=lastDatasetSessionName;
  const current=()=>id===currentDatasetId&&origin===lastDatasetSessionOrigin&&!!files.length&&!datasetBusy&&!importInProgress()&&$('projectAutosave').checked;
  try{
   projectAutosaveStatus('Saving…');
   if(!id&&!origin){await rememberDataset(name);if(!currentDatasetId)throw Error('Local storage unavailable');projectAutosaveStatus('Recovery saved locally · Use Save to create a named session');return}
   const state=metadataSnapshot(id);
   if(name&&(origin?.location==='browser'||origin?.location==='folder')){
    const blob=sessionJSONBlob(sessionSnapshot()),count=files.length;
    let revision;
    if(origin.location==='browser'){
     const entry=newBrowserSessionEntry(name,blob,count);
     const result=await datasetTransaction('readwrite',(store,done)=>{const req=store.get(sessionPrefix+name);req.onsuccess=()=>{
      if(!current()){done('changed');return}
      if(!origin.revision||browserSessionRevision(req.result)!==origin.revision){done('conflict');return}
      store.put(entry,sessionPrefix+name);done('saved');
     }});
     if(result==='changed'||!current())return;
     if(result==='conflict'){showProjectAutosaveConflict();return}
     revision=entry.revision;
    }else{
     if(!navigator.locks||!origin.revision){projectAutosaveStatus('Folder Auto unavailable. Use Save to name a copy.');return}
     if(await origin.folder.queryPermission({mode:'readwrite'})!=='granted'){projectAutosaveStatus('Reconnect the folder to use Auto');return}
     const result=await withFolderSessionLock(name,async()=>{
      if(!current())return 'changed';
      const handle=await origin.folder.getFileHandle(name).catch(e=>{if(e.name==='NotFoundError')return null;throw e});
      if(!handle||await folderSessionRevision(await handle.getFile())!==origin.revision)return 'conflict';
      if(!current())return 'changed';
      revision=await folderSessionRevision(blob);
      const writer=await handle.createWritable({mode:'exclusive'});
      try{
       await writer.write(blob);
       if(!current()){await writer.abort();return 'changed'}
       if(await folderSessionRevision(await handle.getFile())!==origin.revision){await writer.abort();return 'conflict'}
       if(!current()){await writer.abort();return 'changed'}
       await writer.close();forgetFolderSessionListing(origin.folder,name);return 'saved';
      }catch(e){try{await writer.abort()}catch{}throw e}
     });
     if(result==='changed'||!current())return;
     if(result==='conflict'){showProjectAutosaveConflict();return}
    }
    origin.revision=revision;lastDatasetSessionBytes=blob.size;
    state.sessionBytes=blob.size;state.sessionOrigin={...origin};
    state.pendingNamedAppend=false;pendingNamedAppend=false;
   }
   const recovered=await enqueueDataset(()=>datasetTransaction('readwrite',(store,done)=>{const req=store.get('state');req.onsuccess=()=>{
    if(req.result?.id===id&&current()){if(req.result.rawRecordingId)state.rawRecordingId=req.result.rawRecordingId;store.put(state,'state');done(true)}
   }}));
   if(!current())return;
   if(recovered&&name&&origin)datasetNotice(describeLastDataset(state),state);
   if(name&&origin&&$('upload').classList.contains('active'))void refreshRecentSessions();
   projectAutosaveBaseline=signature;
   projectAutosaveStatus(name&&origin?'Saved locally':recovered?'Recovery saved locally · Use Save to create a named session':'Recovery now belongs to another tab. Use Save to name this project.');
   scheduleProjectAutosave();
  }catch(e){if(current())projectAutosaveStatus('Autosave incomplete: '+e.message)}
  finally{projectAutosaveBusy=false}
 }
 const projectAutosaveControl=$('projectAutosave');
 if(projectAutosaveControl){projectAutosaveControl.checked=projectAutosaveEnabled;projectAutosaveControl.onchange=()=>{try{localStorage.setItem('fedviz-project-autosave',projectAutosaveControl.checked?'on':'off')}catch{}if(projectAutosaveControl.checked){if(projectAutosaveConflict)showProjectAutosaveConflict();else{projectAutosaveStatus('');scheduleProjectAutosave()}}else{clearTimeout(projectAutosaveTimer);projectAutosaveTimer=null;projectAutosaveStatus('Autosave off')}}}

function transitionProtocol(next){if(next===selectedProtocol)return false;if(selectedProtocol)protocolSettings[selectedProtocol]=captureProtocolSettings();selectedProtocol=next;applyProtocolSettings(savedProtocolSettings(next));if(multiTask()&&!savedProtocolSettings(next)){const genotype= prefersGenotypeGrouping(selectedFiles());gx=genotype?'Genotype':'';gh='';autoGroup=genotype;autoSex=false}applyProtocolPreferences();return true}
