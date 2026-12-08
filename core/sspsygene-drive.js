// Discover SSPsyGene archive paths from a user-authorized local folder.
// No Box credentials, network requests, database, or alternate analysis path.
function sspDriveArchives(list){
 const out=[];
 for(const file of Array.from(list)){
  const path=file.webkitRelativePath||file.name,parts=path.split('/');
  if(!/\.zip$/i.test(file.name)||parts.some(p=>p.startsWith('.')||p==='__MACOSX'))continue;
  const i=parts.findIndex(p=>/^\d+_[A-Za-z0-9][A-Za-z0-9_-]*$/.test(p));
  if(i<0||parts.length!==i+4||!/^\d+_/.test(parts[i+1])||parts[i+2].toUpperCase()!=='L1')continue;
  out.push({file,path,gene:parts[i],assay:parts[i+1],folder:'L1'});
 }
 return out.sort((a,b)=>a.path.localeCompare(b.path,undefined,{numeric:true}));
}
function initSSPDrive(){
 const el=id=>document.getElementById(id),panel=el('sspDrivePanel'),toggle=el('sspDriveToggle'),picker=el('sspDriveFolder'),gene=el('sspDriveGene'),assay=el('sspDriveAssay'),folders=el('sspDriveFolders'),status=el('sspDriveStatus'),button=el('sspDriveImport'),storage='fedviz-ssp-drive-enabled';
 let catalog=[],busy=false;
 function show(on){panel.hidden=!on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent='SSPsyGene loader: '+(on?'On':'Off');try{localStorage.setItem(storage,on?'1':'0')}catch{}if(!on){catalog=[];picker.value='';rebuildGenes();status.textContent='Choose the Behavior folder in Box Drive.'}}
 function options(select,values,placeholder){select.replaceChildren(new Option(placeholder,''));for(const value of [...new Set(values)])select.add(new Option(value.replace(/^\d+_/,''),value));select.disabled=!values.length}
 function selected(){return catalog.filter(x=>x.gene===gene.value&&x.assay===assay.value)}
 function update(){const n=selected().length;button.disabled=busy||!n;status.textContent=catalog.length? n+' ZIP '+(n===1?'archive':'archives')+' selected · '+catalog.length+' discovered':'No matching L1 ZIP archives. Choose the SSPsyGene Behavior folder.'}
 function rebuildFolders(){folders.replaceChildren();update()}
 function rebuildAssays(){options(assay,catalog.filter(x=>x.gene===gene.value).map(x=>x.assay),'Select assay');if(assay.options.length===2)assay.selectedIndex=1;rebuildFolders()}
 function rebuildGenes(){options(gene,catalog.map(x=>x.gene),'Select gene');if(gene.options.length===2)gene.selectedIndex=1;rebuildAssays()}
 let enabled=false;try{enabled=localStorage.getItem(storage)==='1'}catch{}show(enabled);
 toggle.onclick=()=>show(panel.hidden);
 picker.onchange=()=>{if(busy)return;catalog=sspDriveArchives(picker.files);rebuildGenes();picker.value=''};
 gene.onchange=rebuildAssays;assay.onchange=rebuildFolders;
 button.onclick=async()=>{if(busy||datasetBusy||importInProgress()||sessionLoadingActive)return;const archives=selected();if(!archives.length)return;busy=true;picker.disabled=gene.disabled=assay.disabled=true;folders.querySelectorAll('input').forEach(x=>x.disabled=true);update();try{await load(archives.map(x=>x.file))}catch(e){appAlert('SSPsyGene import failed: '+e.message)}finally{busy=false;picker.disabled=false;gene.disabled=!catalog.length;assay.disabled=!gene.value;folders.querySelectorAll('input').forEach(x=>x.disabled=false);update()}};
}
if(typeof document!=='undefined')initSSPDrive();
