// FEDViz public GitHub connector. All downloads and analysis remain in the browser.
// No token, proxy, archive extraction, CSV parsing or independent dataset state here.
const githubDataset = (() => {
 const apiRoot='https://api.github.com/repos/';
 const rawRoot='https://raw.githubusercontent.com/';
 const shaPattern=/^[a-f0-9]{40}$/i;
 const maxBytes=250*1024*1024, maxFiles=2000;
 const encPath=p=>p.split('/').map(encodeURIComponent).join('/');
 const validPart=p=>p&&p!=='.'&&p!=='..'&&!/[\\/\x00-\x1f\x7f]/.test(p);
 const allowed=p=>/\.(csv|zip|xlsx|xls)$/i.test(p)&&p.split('/').every(part=>validPart(part)&&!part.startsWith('.')&&part!=='__MACOSX'&&!part.startsWith('~$'));
 class HTTPError extends Error {constructor(status,message){super(message);this.status=status}}
 function parseURL(value){
  let url;try{url=new URL(String(value).trim())}catch{throw Error('Enter a public https://github.com/owner/repository URL.')}
  if(url.protocol!=='https:'||url.hostname!=='github.com'||url.port||url.username||url.password)throw Error('Use a public HTTPS github.com repository or folder URL.');
  let parts;try{parts=url.pathname.replace(/^\/+|\/+$/g,'').split('/').map(decodeURIComponent)}catch{throw Error('Invalid URL encoding.')}
  const [owner,repository,kind,...tail]=parts,repo=repository?.replace(/\.git$/i,'');
  if(!/^[a-z0-9][a-z0-9-]*$/i.test(owner||'')||!/^[a-z0-9_.-]+$/i.test(repo||'')||repo==='.'||repo==='..')throw Error('A GitHub owner and repository are required.');
  if(kind!==undefined&&(kind!=='tree'||!tail.length))throw Error('Use the repository home page or a /tree/ref/folder URL, not a file, issue or pull request.');
  if(tail.some(p=>!p||p==='.'||p==='..'||/[\\\x00-\x1f\x7f]/.test(p)))throw Error('Invalid ref or folder path.');
  if(tail.length>25)throw Error('The URL contains too many ref/folder segments. Use a shorter folder URL.');
  return {owner,repo,tail};
 }
 async function request(url,{fetcher=globalThis.fetch,signal,json=false,timeout=30000}={}){
  const controller=new AbortController();let timedOut=false;
  const cancel=()=>controller.abort();
  if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>{timedOut=true;cancel()},timeout);
  try{
   const response=await fetcher(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',...(json?{headers:{Accept:'application/vnd.github+json'}}:{})});
   if(!response.ok){
    const s=response.status,limited=s===429||(s===403&&response.headers?.get('x-ratelimit-remaining')==='0');
    if(limited){const reset=Number(response.headers?.get('x-ratelimit-reset'));throw new HTTPError(s,'GitHub rate limit reached.'+(reset>0?' Try again after '+new Date(reset*1000).toLocaleTimeString()+'.':' Try again later.')+' You can also download the data and use Browse files.')}
    if(s===403)throw new HTTPError(s,'GitHub denied this request (403); it may be restricted or temporarily rate-limited.');
    if(s===404)throw new HTTPError(s,'GitHub repository, ref or file not found (404). Check that it is public.');
    // GitHub can return 422 for an unresolved commit as well as for genuine
    // validation/abuse errors. Only retry a shorter ref when it says no commit.
    if(s===422&&json&&url.includes('/commits/')){let body;try{body=await response.json()}catch{}if(/^No commit found for SHA:/i.test(body?.message||''))throw new HTTPError(404,'GitHub ref not found.');}
    throw new HTTPError(s,'GitHub request failed (HTTP '+s+'). Try again or download the files manually.');
   }
   return await (json?response.json():response.arrayBuffer());
  }catch(e){
   if(timedOut)throw Error('GitHub request timed out. Try again or download the files manually.');
   if(signal?.aborted||e.name==='AbortError')throw new DOMException('Import cancelled','AbortError');
   if(e instanceof HTTPError)throw e;
   throw Error('Could not read GitHub response: '+e.message);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
 }
 async function scan(value,options={}){
  let {owner,repo,tail}=parseURL(value);const base=apiRoot+encodeURIComponent(owner)+'/'+encodeURIComponent(repo);
  const get=path=>request(base+path,{...options,json:true});
  const info=await get('');
  if(info.private||info.visibility==='private'||info.visibility==='internal')throw Error('Only public GitHub repositories are supported.');
  // Canonical owner/repo casing makes the same pinned source a stable path.
  if(typeof info.full_name==='string'&&info.full_name.toLowerCase()===(owner+'/'+repo).toLowerCase())[owner,repo]=info.full_name.split('/');
  let ref=info.default_branch,folder='',commit;
  if(!tail.length){if(!ref)throw Error('Repository has no default branch.');commit=await get('/commits/'+encodeURIComponent(ref))}
  else{
   // GitHub refs may contain slashes. Resolve the longest existing ref first;
   // only 404 is a reason to try a shorter ref, never rate limits or outages.
   for(let n=tail.length;n>=1;n--){
    const rest=tail.slice(n);if(!rest.every(validPart))continue;
    const candidate=tail.slice(0,n).join('/');
    try{commit=await get('/commits/'+encodeURIComponent(candidate));ref=candidate;folder=rest.join('/');break}
    catch(e){if(e.status!==404)throw e}
   }
   if(!commit)throw Error('Could not resolve the branch, tag or commit in this GitHub URL.');
  }
  const sha=commit.sha;let tree=commit.commit?.tree?.sha;
  if(!shaPattern.test(sha||'')||!shaPattern.test(tree||''))throw Error('GitHub did not return a valid commit and tree SHA.');
  // Descend only into the requested folder before listing recursively; do not
  // mistake a truncated repository tree for a complete dataset.
  for(const part of folder?folder.split('/'):[]){
   const listing=await get('/git/trees/'+tree);
   if(listing.truncated||!Array.isArray(listing.tree))throw Error('GitHub returned an incomplete folder listing.');
   const item=listing.tree.find(e=>e.path===part&&e.type==='tree');
   if(!item||!shaPattern.test(item.sha||''))throw Error('Folder not found at '+ref+': '+folder);
   tree=item.sha;
  }
  const listing=await get('/git/trees/'+tree+'?recursive=1');
  if(listing.truncated||!Array.isArray(listing.tree))throw Error('GitHub truncated this tree. Choose a smaller dataset folder or download it manually.');
  const scope='github.com/'+owner+'/'+repo+'/'+sha;
  const entries=listing.tree.filter(e=>e.type==='blob'&&['100644','100755'].includes(e.mode)&&typeof e.path==='string'&&allowed(e.path)).map(e=>({path:folder?folder+'/'+e.path:e.path,size:e.size,sha:e.sha})).sort((a,b)=>a.path.localeCompare(b.path));
  if(!entries.length)throw Error('No CSV, ZIP or Excel files found in this folder.');
  if(entries.length>maxFiles)throw Error('More than '+maxFiles+' candidate files. Choose a smaller folder.');
  return {owner,repo,ref,sha,folder,scope,entries};
 }
 // Only suppress redundant candidates in the default selection. The user can
 // still select any path, including a byte-identical recording or archive.
 const parent=path=>path.split('/').slice(0,-1).join('/');
 const depth=path=>parent(path).split('/').filter(Boolean).length;
 const keyName=path=>/(?:^|[^a-z0-9])(?:key|metadata)(?:[^a-z0-9]|$)/i.test(path.split('/').pop());
 const kind=path=>/\.zip$/i.test(path)?'archive':/\.xlsx?$/i.test(path)||keyName(path)?'key':'csv';
 function defaults(entries){
  const seen=new Set(),chosen=new Set(),loose=entries.some(e=>kind(e.path)==='csv');
  // Prefer original nested structure over flattened duplicate exports.
  for(const e of [...entries].sort((a,b)=>depth(b.path)-depth(a.path)||a.path.localeCompare(b.path))){
   const k=kind(e.path);
   if(k==='archive'&&loose||/\.xlsx?$/i.test(e.path)&&!keyName(e.path))continue;
   if(shaPattern.test(e.sha||'')&&seen.has(e.sha))continue;
   chosen.add(e);if(shaPattern.test(e.sha||''))seen.add(e.sha);
  }
  return chosen;
 }
 const taskFolder=name=>/^(?:fr\s*\d+|free(?:[ _-]?feed(?:ing)?)?|ff|pr(?:\d+|exp)?|bandit(?:[ _:-]?\d+){0,2}|beam)$/i.test(name);
 function groupForPath(path,mode='auto',root=''){
  const folders=parent(path).split('/').filter(Boolean),relative=root&&path.startsWith(root+'/')?folders.slice(root.split('/').length):folders;
  if(mode==='none')return '';
  if(mode==='auto'){
   let i=folders.length-1;while(i>0&&taskFolder(folders[i]))i--;
   return folders[i]||'';
  }
  const n=Number(mode);return Number.isInteger(n)&&n>0?(relative[n-1]||''):'';
 }
 // A multi-animal or multi-recording export must not become one recording.
 // Check explicit row-level identities, not device counters, concat markers or
 // arbitrary inferred IDs. Only inspect rows if the relevant header exists.
 const identityFields=['filename','file','sourcefilename','sourcefile','recordingfile','recordingfilename','recordingid','mouseid','animalid','subjectid','id'];
 function combinedReason(fields,rows=[]){
  const h=new Set(fields),event=h.has('event')||h.has('activitypercent');
  if(!event)return '';
  if(h.has('filename')&&h.has('lab')&&h.has('task'))return 'combined dataset (source filename, lab and task columns)';
  for(const field of identityFields){
   if(!h.has(field))continue;
   const seen=new Set();
   for(const row of rows){
    const value=String(row[field]??'').trim();
    if(!value||/^(?:na|n\/a|nan|null|unknown)$/i.test(value))continue;
    seen.add(value);if(seen.size>1)return 'combined dataset (multiple '+field+' values)';
   }
  }
  return '';
 }
 function needsIdentityCheck(fields){return fields.some(f=>identityFields.includes(f))}
 // Header classification only, using the application's normalized header names.
 // Actual parsing, fingerprinting, and metadata matching stay in upload.js.
 function csvKind(fields,path){
  const h=new Set(fields),time=['mmddyyyyhhmmss','datetime','timestamp','date'].some(x=>h.has(x));
  if(combinedReason(fields))return 'other';
  if(time&&h.has('activitypercent'))return 'recording';
  if(time&&h.has('event')&&['pelletcount','leftpokecount','rightpokecount','leftcount','rightcount','blockpelletcount','highprobpoke','activepoke','probright','probleft','motorturns','retrievaltime','sessiontype','devicenumber'].some(x=>h.has(x)))return 'recording';
  if(h.has('event')||h.has('activitypercent'))return 'other';
  // Statistics tables with an identifier are not automatically metadata Keys.
  if(h.has('filename')&&(h.has('lab')&&h.has('task')||['pelletsperhour','durationhours','feedstart','feedend','feedduration','meanmealsize','countmealsize','ipi','binarypellets','interpelletintervals'].some(x=>h.has(x))))return 'other';
  if(['filename','file','mouseid','id'].some(x=>h.has(x))&&(keyName(path)||['group','genotype','sex','strain','treatment','condition','exclude','dob','age','weight'].some(x=>h.has(x))))return 'key';
  return 'other';
 }
 async function download(plan,selected=plan.entries,options={}){
  const listed=new Set(plan.entries);
  if(!selected.length||selected.some(e=>!listed.has(e)))throw Error('Select files from the scanned dataset.');
  if(selected.reduce((sum,e)=>sum+(Number(e.size)||0),0)>maxBytes)throw Error('Selected files exceed 250 MiB. Select fewer files or download them manually.');
  const wrappers=new Array(selected.length),controller=new AbortController();let bytes=0,next=0,done=0,failure=null;
  const cancel=()=>controller.abort();if(options.signal?.aborted)cancel();else options.signal?.addEventListener('abort',cancel,{once:true});
  async function worker(){
   while(!controller.signal.aborted&&next<selected.length){
    const i=next++,entry=selected[i];
    try{
     const data=await request(rawRoot+encPath(plan.owner+'/'+plan.repo+'/'+plan.sha+'/'+entry.path),{...options,signal:controller.signal});
     bytes+=data.byteLength;if(bytes>maxBytes)throw Error('Downloaded files exceed 250 MiB. Select fewer files.');
     if(new TextDecoder().decode(data.slice(0,100)).startsWith('version https://git-lfs.github.com/spec/v1'))throw Error('Git LFS pointer. Download the actual file and use Browse files.');
     const name=entry.path.split('/').pop(),file=new File([data],name);
     wrappers[i]={name,webkitRelativePath:plan.scope+'/'+entry.path,originalFile:file,text:()=>file.text(),arrayBuffer:()=>file.arrayBuffer()};
     options.onProgress?.(entry,++done,selected.length);
    }catch(e){if(!failure&&!options.signal?.aborted)failure=e.name==='AbortError'?e:Error(entry.path+' — '+e.message);cancel()}
   }
  }
  try{await Promise.all(Array.from({length:Math.min(6,selected.length)},worker));if(options.signal?.aborted)throw new DOMException('Import cancelled','AbortError');if(failure)throw failure}
  finally{options.signal?.removeEventListener('abort',cancel)}
  return wrappers;
 }
 return {parseURL,scan,download,defaults,groupForPath,csvKind,combinedReason,needsIdentityCheck,kind,parent};
})();

// Qualify path-based Key rows using the same normalization as the local importer.
// Only exact repository-root, selected-folder or Key-directory paths are allowed.
// A basename or Mouse_ID remains an alias, scoped to the pinned repository ref.
function githubPrepareKeyCandidate(candidate,plan,recordings,warnings){
 const scope=normalizedKeyPath(plan.scope),prefix=plan.scope+'/',directory=candidate.name.slice(prefix.length).split('/').slice(0,-1).join('/');
 const paths=new Map();
 for(const f of recordings){const p=normalizedKeyPath(f.name);if(!paths.has(p))paths.set(p,[]);paths.get(p).push(f.name)}
 const rows=[];
 for(const row of candidate.rows){
  const qualified={...row,_fedvizGitHubKeyScope:scope};
  if(row.filename){
   const raw=String(row.filename).trim().replace(/\\/g,'/').replace(/^\.\//,'');
   if(raw.includes('/')){
    const possibilities=raw.startsWith('github.com/')?[raw]:[raw,...[directory,plan.folder].filter(Boolean).map(dir=>dir+'/'+raw)].map(path=>prefix+path);
    const hits=[...new Set(possibilities.flatMap(path=>paths.get(normalizedKeyPath(path))||[]))];
    if(hits.length>1){warnings.push(candidate.name+' — ambiguous metadata path: '+raw+' (not assigned).');continue}
    if(hits.length===1)qualified.filename=hits[0];
    // Otherwise preserve a scoped archive-relative alias for the existing matcher.
   }
  }
  rows.push(qualified);
 }
 return rows;
}

// Group only parsed recordings; exact scoped rows preserve real Key precedence.
function githubFolderRows(plan,recordings){
 if(plan.groupMode==='none')return [];
 return recordings.map(f=>{
  const relative=f.name.slice(plan.scope.length+1),archive=relative.match(/^.*?\.zip(?=\/)/i)?.[0]||relative,group=githubDataset.groupForPath(relative,plan.groupMode||'auto',plan.folder);
  return {filename:f.name,Group:group,Folder:githubDataset.parent(relative),Source:'https://'+plan.scope.split('/').slice(0,3).join('/')+'/blob/'+plan.sha+'/'+archive.split('/').map(encodeURIComponent).join('/'),_fedvizGitHubKeyScope:normalizedKeyPath(plan.scope)};
 });
}

function initGitHubDataset(){
 const panel=$('githubDatasetConnector'),toggle=$('githubDatasetToggle');if(!panel||!toggle)return;
 const input=$('githubDatasetURL'),importButton=$('githubDatasetImport'),status=$('githubDatasetStatus'),list=$('githubDatasetFiles'),groupMode=$('githubDatasetGrouping');
 let plan=null,busy=false,controller=null,enabled=false,scanTimer=null;
 const storage='fedviz-github-dataset-enabled';
 const setStatus=text=>{status.textContent=text;status.hidden=!text};
 const selected=()=>plan?Array.from(list.querySelectorAll('input[data-index]:checked'),el=>plan.entries[Number(el.dataset.index)]):[];
 const update=()=>{input.title=input.value.trim()===input.defaultValue?'Sample dataset: Figure 4 from Barrett et al. (2025), Current Biology.':'Public repository or folder URL. Scans automatically. Use a folder URL to limit the search.';const preview=$('githubDatasetGroupingPreview');if(preview){const counts=new Map();if(plan&&groupMode.value!=='none')for(const e of selected()){if(githubDataset.kind(e.path)==='key')continue;const g=githubDataset.groupForPath(e.path,groupMode.value,plan.folder)||'(no folder)';counts.set(g,(counts.get(g)||0)+1)}const groups=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));preview.textContent=groups.length?groups.length+' potential groups · '+groups.slice(0,4).map(([g,n])=>g+' ('+n+')').join(' · ')+(groups.length>4?' · …':''):'';preview.title=groups.map(([g,n])=>g+' ('+n+')').join('\n');}const count=$('githubDatasetCount');count.textContent=plan?selected().length+' / '+plan.entries.length+' files selected':'';input.disabled=!enabled||busy;importButton.disabled=!enabled||busy||!selected().length;groupMode.disabled=!enabled||busy||!plan;for(const el of list.querySelectorAll('input'))el.disabled=!enabled||busy};
 const reset=()=>{plan=null;list.replaceChildren();list.hidden=true;groupMode.replaceChildren(new Option('Group by: Auto','auto'),new Option('Group by: None','none'));update()};
 const blocked=()=>datasetBusy||sessionLoadingActive||importInProgress();
 function clearConnector(){clearTimeout(scanTimer);input.value=input.defaultValue;reset();setStatus('')}
 function show(on){
  enabled=on;panel.hidden=!on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent='GitHub connector'+(on?': On':'');
  try{localStorage.setItem(storage,on?'1':'0')}catch{}
  if(!on){$('fedUploadProgressHome').after($('fedUploadProgress'));clearTimeout(scanTimer);if(busy)controller?.abort();else clearConnector()}
  update();if(on)scheduleScan();
 }
 try{enabled=localStorage.getItem(storage)==='1'}catch{}
 show(enabled);
 toggle.addEventListener('click',()=>{if(!busy&&!blocked())show(!enabled)});
 document.addEventListener('fedviz:restore-default-settings',()=>show(false));
 function begin(){$('githubDatasetProgressSlot').append($('fedUploadProgress'));panel.dataset.importActive='true';busy=true;controller=new AbortController();scanningFED=true;importCancelled=false;lockImportControls(true);setImportCancellable(true);update()}
 function finish(refresh=false){delete panel.dataset.importActive;if(!enabled)$('fedUploadProgressHome').after($('fedUploadProgress'));busy=false;controller=null;scanningFED=false;setImportCancellable(false);lockImportControls(false);if(!enabled)clearConnector();if(refresh)render();if(typeof updateDatasetButtons==='function')updateDatasetButtons();update()}
 $('cancelFEDUpload').addEventListener('click',()=>controller?.abort());
 // Scan automatically when the connector is enabled; debounce URL edits.
 function scheduleScan(delay=650){
  clearTimeout(scanTimer);
  if(!enabled||panel.hidden||busy||plan)return;
  scanTimer=setTimeout(()=>{
   if(!enabled||panel.hidden||busy||plan)return;
   if(blocked()){scheduleScan();return}
   if(!input.value.trim())return;
   try{githubDataset.parseURL(input.value)}catch(e){setStatus(e.message);return}
   void scan();
  },delay);
 }
 input.addEventListener('input',()=>{reset();setStatus('');scheduleScan()});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!busy&&!blocked()){reset();setStatus('');scheduleScan(0)}}});
 groupMode.addEventListener('change',update);
 panel.addEventListener('change',e=>{if(e.target.matches('input[data-folder]')){for(const box of e.target.closest('details').querySelectorAll('input[data-index]'))box.checked=e.target.checked}for(const box of list.querySelectorAll('input[data-folder]')){const children=[...box.closest('details').querySelectorAll('input[data-index]')],n=children.filter(c=>c.checked).length;box.checked=n===children.length;box.indeterminate=n>0&&n<children.length}update()});
 async function scan(){
  if(!enabled||busy||blocked())return;
  reset();begin();setStatus('Scanning public GitHub repository…');uploadProgress('Scanning GitHub…','Resolving repository, ref and folder');
  try{
   plan=await githubDataset.scan(input.value,{signal:controller.signal});checkImportCancelled();
   const fragment=document.createDocumentFragment(),chosen=githubDataset.defaults(plan.entries),folders=new Map();
   const maxDepth=Math.max(...plan.entries.map(e=>githubDataset.parent(e.path.slice(plan.folder?plan.folder.length+1:0)).split('/').filter(Boolean).length));
   for(let i=1;i<=maxDepth;i++){
    const names=[...new Set(plan.entries.filter(e=>githubDataset.kind(e.path)!=='key').map(e=>githubDataset.groupForPath(e.path,String(i),plan.folder)).filter(Boolean))].sort();
    if(names.length)groupMode.add(new Option('Group by: Level '+i+' · '+names.slice(0,3).join(', ')+(names.length>3?' … ('+names.length+')':''),String(i)));
   }
   // Build the actual hierarchy, so a single checkbox can select an entire
   // experiment/lab, including its nested task folders.
   function getFolder(key){
    if(folders.has(key))return folders.get(key);
    const section=document.createElement('details'),summary=document.createElement('summary'),check=document.createElement('input'),label=document.createElement('span');
    check.type='checkbox';check.dataset.folder=key;check.setAttribute('aria-label','Select folder '+(key||'(selected root)'));check.addEventListener('click',e=>e.stopPropagation());
    const title=key.split('/').pop()||plan.repo;summary.append(check,label);section.append(summary);section.style.marginLeft=key===plan.folder||!key?'0':'12px';
    const root=key===plan.folder||!key,ancestor=root?null:getFolder(githubDataset.parent(key));
    if(ancestor)ancestor.section.append(section);else{fragment.append(section);section.open=true}
    const folder={section,check,label,title};folders.set(key,folder);return folder;
   }
   plan.entries.forEach((entry,i)=>{
    const folder=getFolder(githubDataset.parent(entry.path)),label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=chosen.has(entry);box.dataset.index=i;label.style.cssText='display:flex;align-items:flex-start;gap:6px;overflow-wrap:anywhere;padding-left:18px';label.title=entry.path;label.append(box,document.createTextNode(entry.path.split('/').pop()));folder.section.append(label);
   });
   for(const f of folders.values()){
    const children=[...f.section.querySelectorAll('input[data-index]')],n=children.filter(c=>c.checked).length;
    f.label.textContent=' '+f.title+' ('+children.length+')';f.check.checked=n===children.length;f.check.indeterminate=n>0&&n<children.length;
   }
   list.append(fragment);list.hidden=false;
   const detail=plan.entries.length+' candidates · '+chosen.size+' selected · '+plan.ref+' @ '+plan.sha.slice(0,12);
   setStatus('');uploadProgress('GitHub scan complete',detail,1,1);
  }catch(e){reset();setStatus(e.name==='AbortError'?'Scan cancelled.':e.message);uploadProgress(e.name==='AbortError'?'Scan cancelled':'GitHub scan failed',e.name==='AbortError'?'Existing recordings retained.':e.message,0,1)}finally{finish()}
 }
 importButton.addEventListener('click',async()=>{
  if(!enabled||busy||blocked()||!plan)return;
  const chosen=selected();if(!chosen.length)return;
  if(demoMode&&$('appendFEDData').checked){setStatus('Clear the synthetic sample before appending recordings.');return}
  begin();setStatus('Downloading selected files…');
  try{
   const files=await githubDataset.download(plan,chosen,{signal:controller.signal,onProgress:(entry,done,total)=>uploadProgress('Downloading GitHub files · '+done+' / '+total,entry.path,done,total)});
   checkImportCancelled();setStatus('Parsing and matching metadata…');
   // One call to the same importer as drag/drop and SSPsyGene. No data is
   // handed off until every selected remote file has downloaded successfully.
   await load(files,true,'',{...plan,groupMode:groupMode.value});
   setStatus($('fedUploadStatus').textContent+' · '+plan.ref+' @ '+plan.sha.slice(0,12));
  }catch(e){const message=e.name==='AbortError'?'Import cancelled. Existing recordings retained.':e.message;setStatus(message);uploadProgress(e.name==='AbortError'?'Import cancelled':'GitHub download failed',message,0,1)}finally{finish(true)}
 });
 reset();
 if(enabled)scheduleScan();
}
if(typeof document!=='undefined')initGitHubDataset();
