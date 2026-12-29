// Browse directory handles only; never recursively enumerate Behavior contents.
const sspTasks=['Bandit100_0','FR1','BEAM','Bandit80_20','PR'];
const sspTaskLabels={Bandit100_0:'Bandit 100/0',FR1:'FR1',BEAM:'BEAM',Bandit80_20:'Bandit 80/20',PR:'PR'};
async function sspDrivePlan(line,rootName,selectedTasks=sspTasks){
 const requested=new Set(selectedTasks);
 const tasks=new Map(),keys=[],issues=[],archives=[];
 for await(const [name,entry] of line.entries()){
  if(entry.kind==='directory'){
   const task=sspTasks.find(t=>t.toLowerCase()===name.replace(/^\d+_/,'').toLowerCase());
   if(task&&requested.has(task)){if(!tasks.has(task))tasks.set(task,[]);tasks.get(task).push({name,entry})}
  }else if(entry.kind==='file'&&/key.*\.xlsx$/i.test(name)&&!name.startsWith('~$')&&!name.startsWith('.'))keys.push({name,handle:entry,path:[rootName,line.name,name].join('/')});
 }
 for(const task of sspTasks){
  if(!requested.has(task))continue;
  const dirs=tasks.get(task)||[];
  if(dirs.length!==1){issues.push(task+': '+(dirs.length?'multiple assay folders':'folder missing'));continue}
  const {name,entry}=dirs[0];
  try{
   const l1=await entry.getDirectoryHandle('L1');let count=0;
   for await(const [zip,handle] of l1.entries())if(handle.kind==='file'&&/\.zip$/i.test(zip)&&!zip.startsWith('.')){archives.push({task,name:zip,handle,path:[rootName,line.name,name,'L1',zip].join('/')});count++}
   if(!count)issues.push(task+': no L1 ZIP files');
  }catch(e){issues.push(task+': cannot open L1 ('+e.message+')')}
 }
 if(keys.length!==1)issues.push(keys.length?'Multiple Excel Keys found; import a Key manually.':'Excel Key not found; import a Key manually.');
 return {archives,keys:keys.length===1?keys:[],issues};
}
// Use only folder names, task choices and successful import durations locally.
const sspPreferenceKey='fedviz-ssp-drive-preferences-v1',sspFolderKey='ssp-behavior-folder';
function sspReadPreferences(raw){
 let saved={};try{saved=JSON.parse(raw)||{}}catch{}
 const genes=Array.isArray(saved.genes)?[...new Set(saved.genes.filter(v=>typeof v==='string'&&/^\d+_[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)))]:null;
 const tasks=Array.isArray(saved.tasks)?sspTasks.filter(task=>saved.tasks.includes(task)):[...sspTasks];
 const timings=Object.create(null);
 if(saved.timings&&typeof saved.timings==='object')for(const [signature,values] of Object.entries(saved.timings)){
  if(!signature||signature.split('|').some(task=>!sspTasks.includes(task))||!Array.isArray(values))continue;
  const valid=values.filter(value=>Number.isFinite(value)&&value>=.2&&value<=3600).slice(-5);
  if(valid.length)timings[signature]=valid;
 }
 return {genes,tasks,timings};
}
function sspTimingSignature(archives){const types=new Set(archives.map(a=>a.task));return sspTasks.filter(task=>types.has(task)).join('|')}
function sspRecordTiming(preferences,archives,seconds){
 const signature=sspTimingSignature(archives);
 if(!signature||!archives.length||!Number.isFinite(seconds)||seconds<=0)return false;
 const rate=Math.min(3600,Math.max(.2,seconds/archives.length));
 preferences.timings[signature]=[...(preferences.timings[signature]||[]),rate].slice(-5);
 return true;
}
// Estimate without opening potentially cloud-backed archives. BEAM calibration:
// 26 archives imported in under one minute; other task defaults are provisional.
function sspImportEstimate(archives,timings={}){
 if(!archives.length)return '';
 const samples=timings[sspTimingSignature(archives)]||[];
 let low=2,high=3;
 if(samples.length){
  const sorted=[...samples].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2),rate=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  low=Math.max(1,archives.length*rate*.7);high=Math.max(low+1,archives.length*rate*1.5);
 }else for(const a of archives){low+=1;high+=a.task==='BEAM'?2:3}
 const fmt=seconds=>{const n=Math.max(1,Math.round(seconds));return n<60?n+'s':Math.floor(n/60)+'m'+(n%60?' '+n%60+'s':'')};
 const round=(n,up)=>n<10?(up?Math.ceil(n):Math.floor(n)):(up?Math.ceil(n/5):Math.floor(n/5))*5;
 return '~'+fmt(round(low,false))+'–'+fmt(round(high,true));
}
function initSSPDrive(){
 const el=id=>document.getElementById(id),toggle=el('sspDriveToggle'),picker=el('sspDriveFolder'),gene=el('sspDriveGene'),status=el('sspDriveStatus'),button=el('sspDriveImport'),warning=el('sspDriveWarning'),storage='fedviz-ssp-drive-enabled',quick=el('sspDriveQuick'),meter=el('sspDriveMeter'),quickStatus=el('sspDriveQuickStatus'),controls=el('sspDriveControls'),menu=el('sspDriveMenu'),list=el('sspDriveGeneList'),estimate=el('sspDriveEstimate'),taskButton=el('sspDriveTasks'),taskMenu=el('sspDriveTaskMenu'),taskList=el('sspDriveTaskList');
 let preferences=sspReadPreferences(null);try{preferences=sspReadPreferences(localStorage.getItem(sspPreferenceKey))}catch{}
 let root=null,savedFolder=null,genes=new Map(),plan=null,generation=0,busy=false,enabled=false,choosingFolder=false,selected=new Set(),ordered=[],drag=null,selectedTasks=new Set(preferences.tasks);
 function writePreferences(){try{localStorage.setItem(sspPreferenceKey,JSON.stringify(preferences))}catch{}}
 function rememberGenes(){preferences.genes=ordered.filter(value=>selected.has(value));writePreferences()}
 function rememberTasks(){preferences.tasks=sspTasks.filter(task=>selectedTasks.has(task));writePreferences()}
 async function persistFolder(handle){try{await datasetTransaction('readwrite',store=>{if(handle)store.put(handle,sspFolderKey);else store.delete(sspFolderKey)})}catch{}}

 const supported=typeof window.showDirectoryPicker==='function',label=value=>value.replace(/^\d+_/,'');
 const progressObserver=new MutationObserver(()=>{if(!busy)return;const p=el('fedUploadMeter');quickStatus.textContent=el('fedUploadStatus').textContent||'Importing…';meter.max=p.max;if(p.hasAttribute('value'))meter.value=p.value;else meter.removeAttribute('value')});progressObserver.observe(el('fedUploadProgress'),{subtree:true,childList:true,characterData:true,attributes:true});
 warning.hidden=supported;
 function openMenu(open){if(open)openTaskMenu(false);menu.hidden=!open;gene.setAttribute('aria-expanded',String(open))}
 function openTaskMenu(open){if(open)openMenu(false);taskMenu.hidden=!open;taskButton.setAttribute('aria-expanded',String(open))}
 function renderTasks(){
  const names=sspTasks.filter(t=>selectedTasks.has(t)).map(t=>sspTaskLabels[t]);
  taskButton.textContent=(names.length===sspTasks.length?'All tasks':names.length===1?names[0]:names.length?names.length+' tasks':'No tasks')+' ▾';
  taskButton.title=names.join(', ')||'Choose tasks to import';
  for(const row of taskList.querySelectorAll('[data-task]')){
   const checked=selectedTasks.has(row.dataset.task);row.setAttribute('aria-checked',String(checked));row.firstChild.textContent=checked?'✓':'';
  }
 }
 function setTasks(values){selectedTasks=new Set(values);rememberTasks();renderTasks();chooseGenes()}
 for(const task of sspTasks){
  const entry=document.createElement('div');entry.className='ssp-task-entry';
  const row=document.createElement('button');row.type='button';row.className='ssp-task-row';row.dataset.task=task;row.setAttribute('role','checkbox');
  const check=document.createElement('span');check.className='ssp-gene-check';check.setAttribute('aria-hidden','true');row.append(check,document.createTextNode(sspTaskLabels[task]));
  row.onclick=()=>{const next=new Set(selectedTasks);next.has(task)?next.delete(task):next.add(task);setTasks(next)};
  const only=document.createElement('button');only.type='button';only.className='ssp-task-only';only.dataset.taskOnly=task;only.textContent='Only';only.setAttribute('aria-label','Import only '+sspTaskLabels[task]);only.onclick=()=>{setTasks([task]);openTaskMenu(false);taskButton.focus()};
  entry.append(row,only);taskList.append(entry);
 }
 taskButton.onclick=()=>{if(!busy)openTaskMenu(taskMenu.hidden)};
 el('sspDriveAllTasks').onclick=()=>setTasks(sspTasks);
 el('sspDriveNoTasks').onclick=()=>setTasks([]);
 el('sspDriveTaskDone').onclick=()=>{openTaskMenu(false);taskButton.focus()};
 renderTasks();
 function renderSelection(){
  const names=ordered.filter(value=>selected.has(value));
  gene.textContent=(names.length===1?label(names[0]):names.length?names.length+' genes':'Select genes')+' ▾';
  gene.title=names.map(label).join(', ')||'Select genes';
  el('sspDriveSelectAll').disabled=selected.size===ordered.length;el('sspDriveDeselectAll').disabled=selected.size===0;
  for(const row of list.children){
   const checked=selected.has(row.dataset.gene);row.setAttribute('aria-checked',String(checked));row.firstChild.textContent=checked?'✓':'';
  }
 }
 function options(values){
  selected=new Set();drag=null;ordered=[...values].sort((a,b)=>label(a).localeCompare(label(b),undefined,{numeric:true,sensitivity:'base'})||a.localeCompare(b,undefined,{numeric:true}));
  if(preferences.genes!==null)selected=new Set(ordered.filter(value=>preferences.genes.includes(value)));else if(ordered.length===1)selected.add(ordered[0]);
  list.replaceChildren();
  for(const value of ordered){
   const row=document.createElement('button');row.type='button';row.className='ssp-gene-row';row.dataset.gene=value;row.setAttribute('role','checkbox');
   const check=document.createElement('span');check.className='ssp-gene-check';check.setAttribute('aria-hidden','true');row.append(check,document.createTextNode(label(value)));list.append(row);
  }
  gene.disabled=taskButton.disabled=busy||!genes.size;renderSelection();renderTasks();openMenu(false);openTaskMenu(false);
 }
 function invalidatePlan(){generation++;plan=null;button.disabled=true;button.title='Select genes and tasks to import recordings';estimate.textContent=''}
 function setDragRange(index){
  const start=Math.min(drag.anchor,index),end=Math.max(drag.anchor,index);
  selected=new Set(drag.base);for(let i=start;i<=end;i++)drag.add?selected.add(ordered[i]):selected.delete(ordered[i]);renderSelection();
 }
 gene.onclick=()=>{if(!busy)openMenu(menu.hidden)};
 el('sspDriveDone').onclick=()=>{openMenu(false);gene.focus()};
 el('sspDriveSelectAll').onclick=()=>{selected=new Set(ordered);rememberGenes();renderSelection();chooseGenes()};
 el('sspDriveDeselectAll').onclick=()=>{selected.clear();rememberGenes();renderSelection();chooseGenes()};
 el('sspDriveChangeFolder').onclick=()=>{openMenu(false);chooseFolder(true)};
 document.addEventListener('pointerdown',e=>{if(!el('sspDrivePicker').contains(e.target))openMenu(false);if(!el('sspDriveTaskPicker').contains(e.target))openTaskMenu(false)});
 document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!menu.hidden){openMenu(false);gene.focus()}else if(!taskMenu.hidden){openTaskMenu(false);taskButton.focus()}});
 list.addEventListener('pointerdown',e=>{
  const row=e.target.closest('[data-gene]');if(busy||!row||e.pointerType!=='mouse'||e.button!==0)return;
  e.preventDefault();row.focus();invalidatePlan();drag={anchor:ordered.indexOf(row.dataset.gene),base:new Set(selected),add:!selected.has(row.dataset.gene),pointer:e.pointerId};setDragRange(drag.anchor);
 });
 list.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId||!(e.buttons&1))return;
  const row=e.target.closest('[data-gene]');if(row)setDragRange(ordered.indexOf(row.dataset.gene));
 });
 function finishDrag(e){if(drag&&drag.pointer===e.pointerId){drag=null;rememberGenes();chooseGenes()}}
 document.addEventListener('pointerup',finishDrag);document.addEventListener('pointercancel',finishDrag);window.addEventListener('blur',()=>{if(drag){drag=null;rememberGenes();chooseGenes()}});
 list.addEventListener('click',e=>{
  const row=e.target.closest('[data-gene]');if(!row||busy||e.detail!==0&&(!e.pointerType||e.pointerType==='mouse'))return;
  const value=row.dataset.gene;selected.has(value)?selected.delete(value):selected.add(value);rememberGenes();renderSelection();chooseGenes();
 });
 function placeControls(){const connected=!!root&&genes.size>0;quick.hidden=!enabled;quick.dataset.connected=String(connected);const bolt=el('sspDriveBolt'),connection=connected?'Behavior folder connected':'Folder not connected';bolt.setAttribute('aria-label',connection);bolt.title=connection;controls.hidden=!connected;picker.hidden=connected;if(picker.parentNode!==quick)controls.after(picker);const brand=quick.querySelector('.ssp-brand'),label=picker.querySelector('.ssp-connect-label');if(connected){if(brand.parentNode!==quick)controls.before(brand)}else if(brand.parentNode!==picker)picker.append(brand);label.textContent=savedFolder?'Reconnect to':'Connect to';picker.setAttribute('aria-label',savedFolder?'Reconnect to SSPsyGene':'Connect to SSPsyGene');picker.title=savedFolder?'Reconnect to your saved Behavior folder':'Select the "Behavior" folder';if(!supported)picker.title='Folder browsing requires Chrome or Edge. In Firefox, import L1 ZIPs and the Excel Key using the normal uploader.'}
 function clear(){generation++;root=null;genes=new Map();plan=null;options([]);button.disabled=true;estimate.textContent='';status.textContent='';placeControls()}
 function show(on){enabled=on;if(!on){openMenu(false);openTaskMenu(false)}toggle.setAttribute('aria-pressed',String(on));toggle.textContent='SSPsyGene connector'+(on?': On':'');try{localStorage.setItem(storage,on?'1':'0')}catch{}placeControls()}
 function update(){
  button.disabled=busy||!plan?.archives.length;
  if(plan){
   button.title=plan.archives.length+' L1 ZIP archives · '+(plan.keys.length?plan.keys.length+' Excel Key'+(plan.keys.length===1?'':'s'):'No automatic Key');
   status.textContent=plan.issues.join('; ');estimate.textContent=plan.archives.length?'Est. '+sspImportEstimate(plan.archives,preferences.timings):'';
  }else{button.title='Select genes to import recordings';estimate.textContent=''}
 }
 async function chooseGenes(){
  invalidatePlan();const id=generation,names=ordered.filter(value=>selected.has(value));if(!names.length){status.textContent='';return}
  const tasks=sspTasks.filter(task=>selectedTasks.has(task));if(!tasks.length){status.textContent='Select at least one task.';return}
  status.textContent='Finding tasks and Excel Keys…';estimate.textContent='Estimating…';
  const found={archives:[],keys:[],issues:[]};
  for(const name of names){
   try{
    const result=await sspDrivePlan(genes.get(name),root.name,tasks);if(id!==generation)return;
    found.archives.push(...result.archives);found.keys.push(...result.keys);found.issues.push(...result.issues.map(issue=>names.length>1?label(name)+': '+issue:issue));
   }catch(e){if(id!==generation)return;found.issues.push(label(name)+': cannot list folder ('+e.message+')')}
  }
  if(id!==generation)return;plan=found;update();
 }
 async function connectFolder(handle){
  clear();const id=generation;root=handle;status.textContent='Finding gene folders…';
  const found=new Map();
  for await(const [name,entry] of handle.entries())if(entry.kind==='directory'&&/^\d+_[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name))found.set(name,entry);
  if(id!==generation)return false;
  genes=found;options(genes.keys());placeControls();status.textContent=genes.size?'':'No numbered gene folders found. Choose the Behavior folder.';
  if(selected.size){if(preferences.genes===null)rememberGenes();await chooseGenes()}
  return root===handle;
 }
 async function restoreFolder(){
  if(!supported||!enabled||root||choosingFolder)return;
  const id=generation;let restoring=null;
  try{
   const handle=await datasetTransaction('readonly',(store,done)=>{const req=store.get(sspFolderKey);req.onsuccess=()=>done(req.result)});
   if(id!==generation||!enabled||root||choosingFolder||handle?.name!=='Behavior')return;
   savedFolder=handle;placeControls();
   const granted=await handle.queryPermission({mode:'read'});
   if(id!==generation||!enabled||root||choosingFolder)return;
   if(granted==='granted'){restoring=handle;await connectFolder(handle)}
  }catch(e){if(id===generation||restoring&&root===restoring){savedFolder=null;clear();status.textContent='Reconnect to the Behavior folder.'}}
 }
 async function chooseFolder(forcePicker=false){
  if(!supported||busy||choosingFolder)return;
  choosingFolder=true;const requestGeneration=generation;
  try{
   let handle;
   if(!forcePicker&&savedFolder){
    const previous=savedFolder;
    if(await previous.requestPermission({mode:'read'})!=='granted'){
     savedFolder=null;await persistFolder(null);placeControls();status.textContent='Folder access not granted. Choose the Behavior folder again.';return;
    }
    handle=previous;
   }else handle=await window.showDirectoryPicker({mode:'read',id:'sspsygene-behavior'});
   if(!enabled||requestGeneration!==generation)return;
   if(handle.name!=='Behavior'){status.textContent='Error: Choose a folder named "Behavior"';return}
   // Browser FileSystemDirectoryHandle objects can be saved in IndexedDB. Do
   // not persist plain test handles or request new permission in the background.
   if(typeof handle.queryPermission==='function'&&typeof handle.requestPermission==='function'){savedFolder=handle;await persistFolder(handle)}
   if(!enabled||requestGeneration!==generation)return;
   await connectFolder(handle);
  }catch(e){if(e.name!=='AbortError'){if(!root||!genes.size){savedFolder=null;clear()}placeControls();status.textContent='Cannot open folder: '+e.message}}
  finally{choosingFolder=false}
 }
 try{enabled=localStorage.getItem(storage)==='1'}catch{}clear();show(enabled);picker.disabled=!supported;restoreFolder();
 document.addEventListener('fedviz:restore-default-settings',()=>{show(false);preferences=sspReadPreferences(null);selectedTasks=new Set(sspTasks);savedFolder=null;try{localStorage.removeItem(sspPreferenceKey)}catch{}persistFolder(null);clear()});
 toggle.onclick=()=>{if(!busy){show(!enabled);if(enabled)restoreFolder()}};
 picker.onclick=()=>chooseFolder();
 button.onclick=async()=>{if(busy||datasetBusy||importInProgress()||sessionLoadingActive||!plan?.archives.length)return;const importedPlan=plan,importPreferences=preferences,started=performance.now();busy=true;openMenu(false);openTaskMenu(false);meter.hidden=false;meter.removeAttribute('value');quickStatus.textContent='Opening ZIP files…';picker.disabled=gene.disabled=taskButton.disabled=button.disabled=true;try{const batch=[];for(const a of [...importedPlan.archives,...importedPlan.keys]){status.textContent='';quickStatus.textContent='Opening '+a.name+'…';const f=await a.handle.getFile();batch.push({name:f.name,webkitRelativePath:a.path,originalFile:f,text:()=>f.text(),arrayBuffer:()=>f.arrayBuffer()})}if(datasetBusy||importInProgress()||sessionLoadingActive){appAlert('Another import is active. Try again after it completes.');return}importCancelled=false;quickStatus.textContent='Importing recordings…';const append=el('appendFEDData').checked,sourceBefore=append?loadedSources.length:0;await load(batch,true,'Genotype');
  if(preferences===importPreferences&&el('fedUploadStatus').textContent==='Import complete'&&loadedSources.length-sourceBefore===importedPlan.archives.length&&sspRecordTiming(preferences,importedPlan.archives,(performance.now()-started)/1000))writePreferences()}catch(e){appAlert('SSPsyGene import failed: '+e.message)}finally{busy=false;meter.hidden=true;quickStatus.textContent='';picker.disabled=!supported;gene.disabled=taskButton.disabled=!genes.size;update()}};
}
if(typeof document!=='undefined')initSSPDrive();
