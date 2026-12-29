// FEDViz — core/events.js
// Yield a painted frame before synchronous analysis so loading feedback appears immediately.
let tabLoadGeneration=0;
document.querySelectorAll('.top-nav button[data-tab]').forEach(b=>b.onclick=()=>{
 if(datasetBusy||sessionLoadingActive)return;
 const generation=++tabLoadGeneration,tab=b.dataset.tab,nav=b.closest('.top-nav'),indicator=$('tabLoading');
 nav.querySelectorAll('.nav').forEach(el=>el.classList.toggle('tab-pending',el===b));
 indicator.hidden=false;indicator.querySelector('span').textContent='Loading '+b.textContent.trim()+'…';
 nav.setAttribute('aria-busy','true');
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(generation!==tabLoadGeneration)return;
  try{if(tab==='Upload')switchTab(0);else if(tab==='Key')switchTab(2);else{view=tab;switchTab(1)}}
  finally{requestAnimationFrame(()=>{if(generation!==tabLoadGeneration||sessionLoadingActive)return;indicator.hidden=true;nav.removeAttribute('aria-busy');nav.querySelectorAll('.tab-pending').forEach(el=>el.classList.remove('tab-pending'))})}
 }));
});$('fileInput').onchange=async e=>{let list=[...e.target.files];e.target.value='';await load(list)};let readingDroppedKey=false;
async function importKeyFile(f){if(!f||importInProgress()||datasetBusy||readingDroppedKey)return;readingDroppedKey=true;try{await readKey(f)}finally{readingDroppedKey=false}}
$('keyInput').onchange=async e=>{const f=e.target.files[0];e.target.value='';await importKeyFile(f)};
{const zone=$('keyDropZone');let depth=0;
 zone.ondragenter=e=>{e.preventDefault();depth++;if(!importInProgress()&&!datasetBusy&&!readingDroppedKey)zone.classList.add('drag-active')};
 zone.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect=importInProgress()||datasetBusy||readingDroppedKey?'none':'copy'};
 zone.ondragleave=e=>{if(--depth<=0){depth=0;zone.classList.remove('drag-active')}};
 zone.ondrop=async e=>{e.preventDefault();e.stopPropagation();depth=0;zone.classList.remove('drag-active');if(importInProgress()||datasetBusy||readingDroppedKey)return;const dropped=Array.from(e.dataTransfer.files||[]);if(dropped.length!==1||!/\.(csv|xlsx|xls)$/i.test(dropped[0].name)){appAlert('Please drop one metadata key in CSV or Excel format.');return}await importKeyFile(dropped[0])};
}bind('loadSampleData',demo);bind('clearBtn',async()=>{if(importInProgress()||!files.length||!await appConfirm('Clear loaded recordings? The last dataset remains saved locally.'))return;currentDatasetId=null;selectedProtocol='';protocolSignature='';quickGroupSelection.clear();$('groupFilter').value='';$('groupName').value='';files=[];approvedMixed.clear();resetCrossTaskDatasetState();loadedSources=[];key=[];logs=[];uploadWarnings=[];overrides.clear();duplicateReviewExclusions.clear();endDemoPreferences();hiddenGroupFilters.clear();groupJoins.length=0;demoMode=false;keyMsg='';focusTask='';idx=0;render()});bind('exportKey',()=>{if(importInProgress()||datasetBusy||!files.length)return;const rows=keyExportRows(files,archivalKeyRow);save('FEDViz_key',rows);keyDownloadFeedback(true,rows)});bind('addColumn',()=>{if(importInProgress())return;let k=$('newColumn').value.trim();if(!k||!files.length||norm(k)==='exclusionnotes'||cols().includes(k)||['filename','match_status','__proto__','constructor'].includes(k))return;pushMetadataUndo();files.forEach(f=>f.meta[k]='');$('newColumn').value='';render();rememberMetadata()});bind('deleteImportedKey',async()=>{if(importInProgress()||datasetBusy||!key.length||!await appConfirm('Delete the imported key and reset metadata edits for all loaded recordings? Recordings and QC exclusions will be retained.'))return;pushMetadataUndo();key=[];keyMsg='';$('keyInput').value='';files.forEach(f=>{resetRecordingMetadata(f);calc(f)});focusTask='';autoGroup=true;gh='';render();rememberMetadata()});bind('resetKey',async()=>{if(importInProgress()||!files.length||!await appConfirm('Reset metadata edits and remove the imported key?'))return;pushMetadataUndo();key=[];keyMsg='';overrides.clear();duplicateReviewExclusions.clear();files.forEach(f=>{resetRecordingMetadata(f);calc(f)});focusTask='';render();rememberMetadata()});{const zone=$('uploadSidebarOptions'),target=$('fedDropZone');let depth=0,reading=false;zone.ondragenter=e=>{e.preventDefault();depth++;target.classList.add('drag-active')};zone.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'};zone.ondragleave=e=>{if(--depth<=0){depth=0;target.classList.remove('drag-active')}};zone.ondrop=async e=>{e.preventDefault();depth=0;target.classList.remove('drag-active');if(reading||datasetBusy||importInProgress())return;reading=true;scanningFED=true;lockImportControls(true);importCancelled=false;setImportCancellable(true);uploadProgress('Reading dropped files and folders…','Searching subfolders');try{const list=await droppedRecordingFiles(e.dataTransfer);if(!list.length){uploadProgress('No recordings found','No CSV or ZIP files in the dropped items',1,1);return}await load(list,true)}catch(err){if(err.name==='AbortError')uploadProgress('Import cancelled','No new recordings added.',0,1);else uploadProgress('Unable to read dropped files',err.message)}finally{reading=false;scanningFED=false;setImportCancellable(false);if(!importingFED){lockImportControls(false);render();if(typeof updateDatasetButtons==='function')updateDatasetButtons()}}};}bind('metricsCSV',()=>saveMetricsExport());
function saveMetricsExport(){
 if(view==='Reinforcement Learning'){saveRLBetaMetrics(analyzed());return}if(view==='Daily Analysis'){dailyExport();return}
 const recordings=analyzed().filter(f=>view!=='Meal analysis'||secondsOK(f));const common=recordings.length&&recordings.every(isFR1)?new Map(fr1TotalRecords(recordings,true).map(f=>[f.name,summary(f).Total_pellets])):new Map(),commonHours=common.size?fr1CommonHours(recordings):NaN;
 const multivariate=['Correlational analyses','PCA'].includes(view);
 const values=multivariate?new Map(correlationMetricRows(recordings).map(({f,v})=>[f,v])):new Map();
 const learning=['Learning','Stats'].includes(view)&&recordings.length&&!recordings.every(isBeam)?selectedLearningMetricRows(recordings):new Map();
 // Stats reports the start of the source analysis unit, before the current time filter.
 // A combined BEAM mouse is an analysis unit, not an entry in the source-file list.
 const originalStarts=view==='Stats'?new Map((beamOnly()?selectedAnalysisUnits():files).map(f=>{
  const t=profile(f).first;return [f.name,finite(t)?new Date(t).toISOString():''];
 })):null;
 const includeMealInitiation=recordings.some(f=>!isBeam(f))&&(view==='Meal Initiation'||(view==='Stats'&&betaTestingEnabled)||multivariate);
 const initiationKeys=view==='Meal Initiation'?mealInitiationExportKeys:mealInitiationOutcomeKeys;
 const initiation=includeMealInitiation&&!multivariate?new Map(mealInitiationCohort(recordings).records.map(({f,v})=>[f,v])):new Map();
 const initiationFields=f=>{
  if(!includeMealInitiation||isBeam(f))return {};
  const metrics=multivariate?{}:Object.fromEntries(initiationKeys.map(k=>[k,initiation.get(f)?.[k]??NaN]));
  return {...metrics,Meal_init_gap_min:mealInitiationGap/60,Meal_init_minimum_pellets:mealInitiationMinimum};
 };
 save('FEDViz_metrics_recordings',recordings.map(f=>({...(multivariate?values.get(f):(isBeam(f)?beamStatsValues(f):summary(f))),...(common.has(f.name)?{FR1_common_duration_hours:commonHours,FR1_common_duration_pellets:common.get(f.name)}:{}),...(view==='Stats'?{...(secondsOK(f)?microstructureRecord(f).v:{}),...(learning.get(f)||{}),Original_recording_start:originalStarts.get(f.name)??'',Retained_duration_hours:finite(f.observedStart)&&finite(f.alignedEnd)?(f.alignedEnd-f.observedStart)/3600000:profile(f).minutes/60}:view==='Meal analysis'?microstructureRecord(f).v:view==='Learning'?learning.get(f)||{}:{}),...initiationFields(f),...analysisGroupExportFields(f),Meal_gap_s:secondsOK(f)?mealGap:'',Meal_minimum_pellets:secondsOK(f)?mealMinimum:'',Slice_mode:slice.mode,Synchronization_mode:slice.syncMode,Circadian_sync:syncActive(),Circadian_start_time:syncActive()?clockLabel(slice.syncMinute):'',Synchronization_date:slice.syncMode==='DateTime'?dateLabel(slice.syncDay):'',Aligned_start:finite(f.alignedStart)?new Date(f.alignedStart).toISOString().slice(0,19):'',Require_full_window:slice.requireFull&&slice.mode!=='All data',Trial_edge:modeTrials()?slice.trialEdge:'',Trial_limit:modeTrials()?(slice.trialN??'All'):'',Minimum_trials:modeTrials()?(slice.trialMin??(slice.requireFull?slice.trialN:0)):'',Time_edge:modeTime()?slice.timeEdge:'',Hours_limit:modeTime()?(slice.timeEdge==='Window'?slice.timeN-(slice.timeStart??0):(slice.timeN??'All')):'',Minimum_hours:modeTime()?(slice.timeEdge==='Window'?slice.timeN-(slice.timeStart??0):(slice.timeMin??(slice.requireFull?slice.timeN:0))):'',Window_start_hour:slice.timeEdge==='Window'?slice.timeStart:'',Window_end_hour:slice.timeEdge==='Window'?slice.timeN:'',Statistical_unit:isBeam(f)?'Mouse':'Recording',Independence_assumed:true,Recording_count:f.beamSources?.length??1,...(f.beamSources?{Source_files:f.beamSources.join('; '),Duplicate_samples_removed:f.beamDuplicateSamples}:{})})));
}
for(let [id,f] of [['pngZip','png'],['pdf','pdf']])bind(id,()=>{if(!busy)exportPlots(f)});



$('cancelFEDUpload').onclick=cancelFEDImport;

bind('undoKey',undoMetadata);bind('undoQC',undoMetadata);
