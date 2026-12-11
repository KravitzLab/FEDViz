// Browse directory handles only; never recursively enumerate Behavior contents.
const sspTasks=['Bandit100_0','FR1','BEAM','Bandit80_20','PR'];
async function sspDrivePlan(line,rootName){
 const tasks=new Map(),keys=[],issues=[],archives=[];
 for await(const [name,entry] of line.entries()){
  if(entry.kind==='directory'){
   const task=sspTasks.find(t=>t.toLowerCase()===name.replace(/^\d+_/,'').toLowerCase());
   if(task){if(!tasks.has(task))tasks.set(task,[]);tasks.get(task).push({name,entry})}
  }else if(entry.kind==='file'&&/key.*\.xlsx$/i.test(name)&&!name.startsWith('~$')&&!name.startsWith('.'))keys.push({name,handle:entry,path:[rootName,line.name,name].join('/')});
 }
 for(const task of sspTasks){
  const dirs=tasks.get(task)||[];
  if(dirs.length!==1){issues.push(task+': '+(dirs.length?'multiple assay folders':'folder missing'));continue}
  const {name,entry}=dirs[0];
  try{
   const l1=await entry.getDirectoryHandle('L1');let count=0;
   for await(const [zip,handle] of l1.entries())if(handle.kind==='file'&&/\.zip$/i.test(zip)&&!zip.startsWith('.')){archives.push({name:zip,handle,path:[rootName,line.name,name,'L1',zip].join('/')});count++}
   if(!count)issues.push(task+': no L1 ZIP files');
  }catch(e){issues.push(task+': cannot open L1 ('+e.message+')')}
 }
 if(keys.length!==1)issues.push(keys.length?'Multiple Excel Keys found; import a Key manually.':'Excel Key not found; import a Key manually.');
 return {archives,keys:keys.length===1?keys:[],issues};
}
function initSSPDrive(){
 const el=id=>document.getElementById(id),toggle=el('sspDriveToggle'),picker=el('sspDriveFolder'),gene=el('sspDriveGene'),status=el('sspDriveStatus'),button=el('sspDriveImport'),warning=el('sspDriveWarning'),storage='fedviz-ssp-drive-enabled',quick=el('sspDriveQuick'),meter=el('sspDriveMeter'),quickStatus=el('sspDriveQuickStatus'),controls=el('sspDriveControls');
 let root=null,genes=new Map(),plan=null,generation=0,busy=false,enabled=false,selectedGene='',choosingFolder=false;
 const changeFolderValue='__change_behavior_folder__';
 const supported=typeof window.showDirectoryPicker==='function';
 const progressObserver=new MutationObserver(()=>{if(!busy)return;const p=el('fedUploadMeter');quickStatus.textContent=el('fedUploadStatus').textContent||'Importing…';meter.max=p.max;if(p.hasAttribute('value'))meter.value=p.value;else meter.removeAttribute('value')});progressObserver.observe(el('fedUploadProgress'),{subtree:true,childList:true,characterData:true,attributes:true});
 warning.hidden=supported;
 function options(values){const placeholder=new Option('Select gene','');placeholder.hidden=true;placeholder.disabled=true;gene.replaceChildren(new Option('Change folder…',changeFolderValue),placeholder);gene.value='';selectedGene='';const label=value=>value.replace(/^\d+_/,'');for(const value of [...values].sort((a,b)=>label(a).localeCompare(label(b),undefined,{numeric:true,sensitivity:'base'})||a.localeCompare(b,undefined,{numeric:true})))gene.add(new Option(label(value),value));gene.disabled=busy||!genes.size}
 function placeControls(){const connected=!!root&&genes.size>0;quick.hidden=!enabled;quick.dataset.connected=String(connected);const bolt=el('sspDriveBolt'),connection=connected?'Behavior folder connected':'Folder not connected';bolt.setAttribute('aria-label',connection);bolt.title=connection;controls.hidden=!connected;picker.hidden=connected;if(picker.parentNode!==quick)controls.after(picker);const brand=quick.querySelector('.ssp-brand'),label=picker.querySelector('.ssp-connect-label');if(connected){if(brand.parentNode!==quick)controls.before(brand)}else if(brand.parentNode!==picker)picker.append(brand);label.textContent='Connect to';picker.setAttribute('aria-label','Connect to SSPsyGene');picker.title='Select the "Behavior" folder';if(!supported)picker.title='Folder browsing requires Chrome or Edge. In Firefox, import L1 ZIPs and the Excel Key using the normal uploader.'}
 function clear(){generation++;root=null;genes=new Map();plan=null;options([]);button.disabled=true;status.textContent='';placeControls()}
 function show(on){enabled=on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent='SSPsyGene connector'+(on?': On':'');try{localStorage.setItem(storage,on?'1':'0')}catch{}placeControls()}
 function update(){button.disabled=busy||!plan?.archives.length;if(plan){button.title=plan.archives.length+' L1 ZIP archives · '+(plan.keys[0]?.name||'No automatic Key');status.textContent=plan.issues.join('; ')}}
 async function chooseGene(){selectedGene=gene.value;const id=++generation;plan=null;button.disabled=true;if(!genes.has(gene.value)){status.textContent='Select a gene.';return}status.textContent='Finding five tasks and Excel Key…';try{const found=await sspDrivePlan(genes.get(gene.value),root.name);if(id!==generation)return;plan=found;update()}catch(e){if(id===generation)status.textContent='Cannot list gene folder: '+e.message}}
 try{enabled=localStorage.getItem(storage)==='1'}catch{}clear();show(enabled);picker.disabled=!supported;
 document.addEventListener('fedviz:restore-default-settings',()=>{show(false);clear()});
 toggle.onclick=()=>{if(!busy)show(!enabled)};
 picker.onclick=async()=>{if(!supported||busy||choosingFolder)return;choosingFolder=true;const requestGeneration=generation;try{const handle=await window.showDirectoryPicker({mode:'read',id:'sspsygene-behavior'});if(!enabled||requestGeneration!==generation)return;if(handle.name!=='Behavior'){status.textContent='Error: Choose a folder named "Behavior"';return}clear();const id=generation;root=handle;status.textContent='Finding gene folders…';const found=new Map();for await(const [name,entry] of handle.entries())if(entry.kind==='directory'&&/^\d+_[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name))found.set(name,entry);if(id!==generation)return;genes=found;options(genes.keys());placeControls();status.textContent=genes.size?'':'No numbered gene folders found. Choose the Behavior folder.';if(genes.size===1){gene.value=genes.keys().next().value;await chooseGene()}}catch(e){if(e.name!=='AbortError')status.textContent='Cannot open folder: '+e.message}finally{choosingFolder=false}};
 gene.onchange=()=>{if(gene.value===changeFolderValue){gene.value=selectedGene;return picker.onclick()}return chooseGene()};
 button.onclick=async()=>{if(busy||datasetBusy||importInProgress()||sessionLoadingActive||!plan?.archives.length)return;busy=true;meter.hidden=false;meter.removeAttribute('value');quickStatus.textContent='Opening ZIP files…';picker.disabled=gene.disabled=button.disabled=true;try{const selected=[];for(const a of [...plan.archives,...plan.keys]){status.textContent='';quickStatus.textContent='Opening '+a.name+'…';const f=await a.handle.getFile();selected.push({name:f.name,webkitRelativePath:a.path,originalFile:f,text:()=>f.text(),arrayBuffer:()=>f.arrayBuffer()})}if(datasetBusy||importInProgress()||sessionLoadingActive){appAlert('Another import is active. Try again after it completes.');return}importCancelled=false;quickStatus.textContent='Importing recordings…';await load(selected,true,'Genotype')}catch(e){appAlert('SSPsyGene import failed: '+e.message)}finally{busy=false;meter.hidden=true;quickStatus.textContent='';picker.disabled=!supported;gene.disabled=!genes.size;update()}};
}
if(typeof document!=='undefined')initSSPDrive();
