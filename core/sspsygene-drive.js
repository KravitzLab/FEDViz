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
 const el=id=>document.getElementById(id),panel=el('sspDrivePanel'),toggle=el('sspDriveToggle'),picker=el('sspDriveFolder'),gene=el('sspDriveGene'),status=el('sspDriveStatus'),button=el('sspDriveImport'),warning=el('sspDriveWarning'),storage='fedviz-ssp-drive-enabled',quick=el('sspDriveQuick'),meter=el('sspDriveMeter'),quickStatus=el('sspDriveQuickStatus'),controls=el('sspDriveControls'),original=el('sspDriveControlHome');
 let root=null,genes=new Map(),plan=null,generation=0,busy=false;
 const supported=typeof window.showDirectoryPicker==='function';
 const progressObserver=new MutationObserver(()=>{if(!busy)return;const p=el('fedUploadMeter');quickStatus.textContent=el('fedUploadStatus').textContent||'Importing…';meter.max=p.max;if(p.hasAttribute('value'))meter.value=p.value;else meter.removeAttribute('value')});progressObserver.observe(el('fedUploadProgress'),{subtree:true,childList:true,characterData:true,attributes:true});
 warning.hidden=supported;
 function options(values){gene.replaceChildren(new Option('Select gene',''));for(const value of [...values].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})))gene.add(new Option(value.replace(/^\d+_/,''),value));gene.disabled=busy||gene.options.length===1}
 function placeControls(){const connected=!!root&&genes.size>0;quick.hidden=panel.hidden||!connected; (connected?quick:original).prepend(controls);panel.classList.toggle('ssp-connected',connected)}
 function clear(){generation++;root=null;genes=new Map();plan=null;options([]);button.disabled=true;status.textContent=supported?'Choose the Behavior folder in Box Drive.':'';placeControls()}
 function show(on){panel.hidden=!on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent='SSPsyGene loader: '+(on?'On':'Off');try{localStorage.setItem(storage,on?'1':'0')}catch{}placeControls()}
 function update(){button.disabled=busy||!plan?.archives.length;if(plan)status.textContent=plan.archives.length+' L1 ZIP archives · '+(plan.keys[0]?.name||'No automatic Key')+(plan.issues.length?' · '+plan.issues.join('; '):' · All five tasks found')}
 async function chooseGene(){const id=++generation;plan=null;button.disabled=true;if(!genes.has(gene.value)){status.textContent='Select a gene.';return}status.textContent='Finding five tasks and Excel Key…';try{const found=await sspDrivePlan(genes.get(gene.value),root.name);if(id!==generation)return;plan=found;update()}catch(e){if(id===generation)status.textContent='Cannot list gene folder: '+e.message}}
 let enabled=false;try{enabled=localStorage.getItem(storage)==='1'}catch{}clear();show(enabled);picker.disabled=!supported;
 toggle.onclick=()=>{if(!busy)show(panel.hidden)};
 picker.onclick=async()=>{if(!supported||busy)return;try{const handle=await window.showDirectoryPicker({mode:'read',id:'sspsygene-behavior'});if(panel.hidden)return;clear();const id=generation;root=handle;status.textContent='Finding gene folders…';const found=new Map();for await(const [name,entry] of handle.entries())if(entry.kind==='directory'&&/^\d+_[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name))found.set(name,entry);if(id!==generation)return;genes=found;options(genes.keys());placeControls();status.textContent=genes.size?genes.size+' gene folders found. Select a gene.':'No numbered gene folders found. Choose the Behavior folder.';if(genes.size===1){gene.selectedIndex=1;await chooseGene()}}catch(e){if(e.name!=='AbortError')status.textContent='Cannot open folder: '+e.message}};
 gene.onchange=chooseGene;
 button.onclick=async()=>{if(busy||datasetBusy||importInProgress()||sessionLoadingActive||!plan?.archives.length)return;busy=true;meter.hidden=false;meter.removeAttribute('value');quickStatus.textContent='Opening ZIP files…';picker.disabled=gene.disabled=button.disabled=true;try{const selected=[];for(const a of [...plan.archives,...plan.keys]){status.textContent='Opening '+a.name+'…';quickStatus.textContent='Opening '+a.name+'…';const f=await a.handle.getFile();selected.push({name:f.name,webkitRelativePath:a.path,originalFile:f,text:()=>f.text(),arrayBuffer:()=>f.arrayBuffer()})}if(datasetBusy||importInProgress()||sessionLoadingActive){appAlert('Another import is active. Try again after it completes.');return}importCancelled=false;quickStatus.textContent='Importing recordings…';await load(selected,true,'Genotype')}catch(e){appAlert('SSPsyGene import failed: '+e.message)}finally{busy=false;meter.hidden=true;quickStatus.textContent='';picker.disabled=!supported;gene.disabled=!genes.size;update()}};
}
if(typeof document!=='undefined')initSSPDrive();
