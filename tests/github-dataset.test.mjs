import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../core/github-dataset.js',import.meta.url),'utf8');
const normalize=v=>String(v||'').trim().replace(/\\/g,'/').replace(/^\.\//,'').replace(/\.csv$/i,'').toLowerCase();
const ctx=vm.createContext({URL,AbortController,DOMException,File,TextDecoder,TextEncoder,setTimeout,clearTimeout,normalizedKeyPath:normalize});
vm.runInContext(source+'\nthis.connector=githubDataset;this.qualify=githubPrepareKeyCandidate;this.folderRows=githubFolderRows;',ctx);
const {connector,qualify}=ctx;
const sha='a'.repeat(40),root='b'.repeat(40),sub='c'.repeat(40),inner='d'.repeat(40);
const repo='https://github.com/KravitzLab/FEDViz',api='https://api.github.com/repos/KravitzLab/FEDViz';
const rootFolder='examples/multiple-folders';
const paths=['Chow/M1.csv','Chow/day2/M2.csv','HFD/M1.csv','HFD/day2/M2.csv','Key.csv','ambiguous-key.csv','duplicate-control/copy.csv'];
const blob=p=>({path:p,type:'blob',mode:'100644',size:100,sha:'e'.repeat(40)});
const dir=(path,sha)=>({path,sha,type:'tree',mode:'040000'});
const files=[...paths.map(blob),blob('.hidden.csv'),blob('~$Key.xlsx'),blob('README.md'),{...blob('link.csv'),mode:'120000'},blob('Archive.zip'),blob('Key 2.xlsx')];
const response=(body,status=200,headers={})=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers});
function mock({fail,truncated=false,privateRepo=false}={}){
 const calls=[];
 const fetcher=async (url,opts)=>{
  calls.push({url,opts});assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  if(opts.signal.aborted)throw new DOMException('aborted','AbortError');
  const failure=fail?.(url);if(failure)return failure;
  if(url===api)return response({default_branch:'main',private:privateRepo});
  if([api+'/commits/main',api+'/commits/feature%2Fnew',api+'/commits/v1',api+'/commits/'+sha].includes(url))return response({sha,commit:{tree:{sha:root}}});
  if(url.startsWith(api+'/commits/'))return response({},404);
  if(url===api+'/git/trees/'+root)return response({tree:[dir('examples',sub)],truncated:false});
  if(url===api+'/git/trees/'+sub)return response({tree:[dir('multiple-folders',inner)],truncated:false});
  if(url===api+'/git/trees/'+inner+'?recursive=1')return response({tree:files,truncated});
  if(url===api+'/git/trees/'+root+'?recursive=1')return response({tree:files.map(f=>({...f,path:rootFolder+'/'+f.path})),truncated});
  if(url.startsWith('https://raw.githubusercontent.com/'))return response('DateTime,Event\n2026-01-01 18:00:00,Pellet\n');
  throw Error('Unexpected URL '+url);
 };
 return {fetcher,calls};
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('repository, tree, branch/tag/SHA and encoded ref URLs; rejects unrelated endpoints',()=>{
 assert.deepEqual(plain(connector.parseURL(repo+'.git/')),{owner:'KravitzLab',repo:'FEDViz',tail:[]});
 assert.deepEqual(plain(connector.parseURL(repo+'/tree/feature%2Fnew/examples/')), {owner:'KravitzLab',repo:'FEDViz',tail:['feature/new','examples']});
 for(const url of ['http://github.com/a/b','https://evil.test/a/b','https://github.com.evil.test/a/b','https://u@github.com/a/b','https://github.com/a/b/blob/main/x.csv','https://github.com/a/b/issues/14','https://github.com/a/b/tree'])assert.throws(()=>connector.parseURL(url));
});
test('root scan pins commit and retains nested paths; excludes symlinks and hidden/non-data files',async()=>{
 const m=mock(),plan=await connector.scan(repo,m);
 assert.equal(plan.ref,'main');assert.equal(plan.sha,sha);assert.equal(plan.scope,'github.com/KravitzLab/FEDViz/'+sha);
 assert.equal(plan.entries.length,9);assert.ok(plan.entries.every(e=>e.path.startsWith(rootFolder+'/')));
 assert.ok(plan.entries.some(e=>e.path.endsWith('/Key 2.xlsx')));
 assert.ok(plan.entries.some(e=>e.path.endsWith('/Archive.zip')));
});
test('folder scan resolves slash branch, tag, SHA and narrows tree before recursion',async()=>{
 for(const ref of ['feature/new','feature%2Fnew','v1',sha]){
  const m=mock(),plan=await connector.scan(repo+'/tree/'+ref+'/'+rootFolder,m);
  assert.equal(plan.ref,decodeURIComponent(ref));assert.equal(plan.folder,rootFolder);assert.equal(plan.entries.length,9);
  assert.ok(m.calls.some(c=>c.url===api+'/git/trees/'+inner+'?recursive=1'));
  assert.ok(!m.calls.some(c=>c.url===api+'/git/trees/'+root+'?recursive=1'));
 }
});
test('downloads pin raw URL, encode spaces, preserve full path and File adapter',async()=>{
 const m=mock(),plan=await connector.scan(repo,m),entries=plan.entries.filter(e=>/Key 2|Chow\/M1/.test(e.path));
 const wrappers=await connector.download(plan,entries,m);
 assert.equal(wrappers.length,2);assert.ok(wrappers.every(f=>f.webkitRelativePath.startsWith(plan.scope+'/')));
 assert.ok(m.calls.some(c=>c.url.includes('/'+sha+'/'+rootFolder+'/Key%202.xlsx')));
 assert.ok(wrappers[0].originalFile instanceof File);assert.ok((await wrappers[0].text()).includes('Pellet'));
 assert.ok((await wrappers[0].arrayBuffer()).byteLength>0);
});
test('Key qualification uses example root/folder/Key-directory paths, preserves scoped basename aliases',async()=>{
 const plan=await connector.scan(repo+'/tree/main/'+rootFolder,mock());
 const recordings=paths.slice(0,4).map(path=>({name:plan.scope+'/'+rootFolder+'/'+path}));
 const candidate={name:plan.scope+'/'+rootFolder+'/Key.csv',rows:paths.slice(0,4).map((filename,i)=>({filename,Group:i<2?'Chow':'HFD'})).concat([{filename:'M1.csv',Group:'Wrong'},{filename:rootFolder+'/HFD/M1.csv',Group:'HFD'}])};
 const warnings=[],rows=qualify(candidate,plan,recordings,warnings);
 assert.deepEqual(plain(rows.slice(0,4).map(r=>r.filename)),recordings.map(r=>r.name));
 assert.equal(rows[4].filename,'M1.csv');assert.equal(rows[4]._fedvizGitHubKeyScope,normalize(plan.scope));
 assert.equal(rows[5].filename,recordings[2].name);assert.equal(warnings.length,0);
});
test('conflicting root-relative and Key-directory paths are never guessed',async()=>{
 const plan=await connector.scan(repo+'/tree/main/'+rootFolder,mock());
 const warnings=[],rows=qualify({name:plan.scope+'/'+rootFolder+'/Key.csv',rows:[{filename:'Chow/M1.csv',Group:'Wrong'}]},plan,[{name:plan.scope+'/Chow/M1.csv'},{name:plan.scope+'/'+rootFolder+'/Chow/M1.csv'}],warnings);
 assert.equal(rows.length,0);assert.match(warnings[0],/ambiguous metadata path/);
});
test('private repository, missing ref and truncated tree fail closed',async()=>{
 await assert.rejects(connector.scan(repo,mock({privateRepo:true})),/Only public/);
 await assert.rejects(connector.scan(repo+'/tree/nope',mock()),/Could not resolve/);
 await assert.rejects(connector.scan(repo,mock({truncated:true})),/truncated/);
});
test('rate limits and server errors do not trigger shorter-ref retries',async()=>{
 for(const [status,headers,pattern] of [[403,{'x-ratelimit-remaining':'0'},/rate limit/],[429,{},/rate limit/],[503,{},/503/]]){
  const m=mock({fail:url=>url.includes('/commits/')?response({},status,headers):null});
  await assert.rejects(connector.scan(repo+'/tree/main/'+rootFolder,m),pattern);
  assert.equal(m.calls.filter(c=>c.url.includes('/commits/')).length,1);
 }
});
test('download 404, LFS pointer and oversized selections reject rather than return partial wrappers',async()=>{
 for(const [body,status,pattern] of [['',404,/404/],['version https://git-lfs.github.com/spec/v1\noid sha256:abc',200,/LFS pointer/]]){
  const m=mock({fail:url=>url.startsWith('https://raw.githubusercontent.com/')&&url.endsWith('/HFD/M1.csv')?response(body,status):null});
  const plan=await connector.scan(repo,m);
  await assert.rejects(connector.download(plan,plan.entries,m),pattern);
 }
 const m=mock(),plan=await connector.scan(repo,m);plan.entries[0].size=251*1024*1024;
 await assert.rejects(connector.download(plan,plan.entries,m),/250 MiB/);
});
test('cancellation is propagated and download timeout is actionable',async()=>{
 const m=mock(),plan=await connector.scan(repo,m),c=new AbortController();c.abort();
 await assert.rejects(connector.download(plan,plan.entries,{...m,signal:c.signal}),{name:'AbortError'});
 const fetcher=(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
 await assert.rejects(connector.scan(repo,{fetcher,timeout:5}),/timed out/);
});

// Barrett2024 live tree inspected at cb3a3c998ae19b16934fa7b0345abbdc9f79581e.
// Count/duplicate-shape fixture, not downloaded scientific data; the live test
// below it can exercise the actual pinned tree and raw downloads when online.
const barrettLabs={Andrews:14,CreedJeremy:9,DelevichKlappenbach:15,DelevichWestbrook:11,FobbsSC:18,FobbsWUSTL:8,KravitzCasey:10,Maloney:8,McCutcheon:6,Sutton:7};
const curatedRoot='Data/Fig4/CurratedData_Renamed';
function barrettFixture(){
 let id=0;const curated=[],flat=[];
 for(const [lab,n] of Object.entries(barrettLabs))for(const task of ['FR1','Free'])for(let i=0;i<n;i++){
  const name=`${lab}_${task}_FED${i}.CSV`,hash=(++id).toString(16).padStart(40,'0'),entry={size:100,sha:hash};
  curated.push({...entry,path:`${curatedRoot}/${lab}/${task}/${name}`});flat.push({...entry,path:`Data/Fig4/Filtered_${task}_Folders/${name}`});
 }
 return {curated,flat};
}
test('Barrett2024 tree shape: keep all 212 curated recordings, suppress 212 identical flat copies, and group ten labs rather than tasks',()=>{
 const {curated,flat}=barrettFixture(),zip={path:'Data/Fig4/Filtered_FR1_Folders.zip',sha:'f'.repeat(40),size:100},xlsx={path:'Data/Fig2/Fig2_TumbleSwap.xlsx',sha:'e'.repeat(40),size:100};
 const chosen=connector.defaults([...curated,...flat,zip,xlsx]);assert.equal(chosen.size,212);assert.ok(curated.every(e=>chosen.has(e)));assert.ok(flat.every(e=>!chosen.has(e)));assert.ok(!chosen.has(zip)&&!chosen.has(xlsx));
 const counts={};for(const e of chosen){const group=connector.groupForPath(e.path);counts[group]=(counts[group]||0)+1;assert.equal(connector.groupForPath(e.path,'1',curatedRoot),group)}
 assert.deepEqual(counts,Object.fromEntries(Object.entries(barrettLabs).map(([lab,n])=>[lab,n*2])));
 assert.equal([...chosen].filter(e=>e.path.includes('/FR1/')).length,106);assert.equal([...chosen].filter(e=>e.path.includes('/Free/')).length,106);
 assert.ok(connector.defaults([zip]).has(zip));assert.ok(connector.defaults([{path:'Key.xlsx',sha:'d'.repeat(40)}]).size===1);
});
test('real Barrett2024 header samples distinguish FED3, CASTLE, combined recordings and summary tables',()=>{
 const fields=s=>s.split(',').map(s=>s.trim().toLowerCase().replace(/[^a-z0-9]/g,''));
 const headers=[
  ['M_10_Andrews_FR1_fed00904262201.csv','MM:DD:YYYY hh:mm:ss,Library_Version,Session_type,Device_Number,Battery_Voltage,Motor_Turns,FR,Event,Active_Poke,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count,Retrieval_Time,InterPelletInterval,Poke_Time','recording'],
  ['F_106_Ames_FR1_WT11F.csv','MM:DD:YYYY hh:mm:ss,Library_Version,Session_type,Device_Number,Battery_Voltage,Motor_Turns,FR,Event,Active_Poke,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Random_Timeout_Duration,Retrieval_Time,InterPelletInterval,Poke_Time,Unnamed: 16','recording'],
  ['CASTLE_001_121224_00_.CSV','Timestamp,Temperature,ElapsedSecs,BatteryVoltage,DeviceNumber,LeftCount,LeftDur,RightCount,RightDur,LeftFeedCount,LeftFeedDur,FeedParadigm','other'],
  ['raw_data.csv','Sex,ID,Lab,Task,Filename,MM:DD:YYYY hh:mm:ss,Device_Number,Battery_Voltage,Motor_Turns,Session_Type,Event,Active_Poke,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Retrieval_Time,Concat_#,Mode,Library_Version,Poke_Time,Session_type,FR,Block_Pellet_Count,InterPelletInterval,Elapsed_Time,Binary_Pellets,Interpellet_Intervals,Binary_Left_Pokes,Binary_Right_Pokes,Correct_Poke,Random_Timeout_Duration,Unnamed: 16','other'],
  ['summary_data.csv','Sex,ID,Lab,Task,Filename,Duration_Hours,Pellet_Count,Retrieval_Time,Pellets per Hour','other'],
  ['Fig4C_stats_summary.csv','Filename,IPI,Task','other'],
  ['Fig1G_feeding_summary.csv','feedStart,feedEnd,feedDuration,filename,Device,Sex,Task,Filename','other'],
  ['Fig4D_summary_filtered.csv','Filename,Mean_MealSize,Count_MealSize,Task','other'],
  ['IC_Currated.csv',',Device_Number,Session_Type,Pellet_Count,Calories_Taken,,,Animal No.,Session_Type,H(3),Adjusted H(3)','other'],
  ['Key.csv','Filename,Mouse_ID,Group','key'],['animals.csv','Mouse_ID,Genotype,Sex','key'],['beam.csv','DateTime,Activity_Percent','recording']];
 for(const [name,header,want] of headers)assert.equal(connector.csvKind(fields(header),name),want,name);
});
test('folder-derived metadata preserves pinned Source and actual folder names; supports disabled and explicit grouping',()=>{
 const plan={owner:'KravitzLab',repo:'Barrett2024',sha:'c'.repeat(40),scope:'github.com/KravitzLab/Barrett2024/'+'c'.repeat(40),folder:curatedRoot,groupMode:'auto'};
 const name=plan.scope+'/'+curatedRoot+'/Andrews/FR1/M_10_Andrews_FR1_fed00904262201.csv';
 const rows=ctx.folderRows(plan,[{name}]);assert.equal(rows[0].Group,'Andrews');assert.equal(rows[0].Folder,curatedRoot+'/Andrews/FR1');assert.equal(rows[0].filename,name);assert.equal(rows[0].Source,'https://github.com/KravitzLab/Barrett2024/blob/'+plan.sha+'/'+curatedRoot+'/Andrews/FR1/M_10_Andrews_FR1_fed00904262201.csv');assert.equal(rows[0]._fedvizGitHubKeyScope,plan.scope.toLowerCase());
 assert.equal(ctx.folderRows({...plan,groupMode:'none'},[{name}]).length,0);assert.equal(ctx.folderRows({...plan,groupMode:'2'},[{name}])[0].Group,'FR1');
 const archived=ctx.folderRows(plan,[{name:plan.scope+'/Data/archive.zip/Chow/M1.csv'}])[0];assert.ok(archived.Source.endsWith('/Data/archive.zip'));
});
test('parallel downloads are bounded at six, maintain selected order, and report completion',async()=>{
 const m=mock(),plan=await connector.scan(repo,m);let active=0,peak=0,progress=[];
 const fetcher=async (url,opts)=>{active++;peak=Math.max(peak,active);try{await new Promise(r=>setTimeout(r,url.includes('Chow')?15:5));return await m.fetcher(url,opts)}finally{active--}};
 const downloaded=await connector.download(plan,plan.entries,{fetcher,onProgress:(e,n,total)=>progress.push([n,total])});assert.equal(peak,6);assert.deepEqual(plain(downloaded.map(f=>f.webkitRelativePath)),plain(plan.entries.map(e=>plan.scope+'/'+e.path)));assert.deepEqual(progress.map(x=>x[0]),Array.from({length:plan.entries.length},(_,i)=>i+1));
});
test('combined dataset guard rejects multiple row-level source or subject IDs, including late changes, but permits ordinary concatenated events',()=>{
 const common=['datetime','event','pelletcount'];
 const row={datetime:'2025-01-01 00:00:01',event:'Pellet',pelletcount:'1'};
 for(const field of ['filename','sourcefilename','sourcefile','recordingid','mouseid','animalid','subjectid','id']){
  const headers=[...common,field],first={...row,[field]:'A'},last={...row,[field]:'B'};
  assert.equal(connector.csvKind(headers,'record.csv'),'recording');
  assert.ok(connector.needsIdentityCheck(headers));
  assert.match(connector.combinedReason(headers,[first,...Array(1000).fill(first),last]),/combined dataset/);
  assert.equal(connector.combinedReason(headers,[first,{...row,[field]:''},{...row,[field]:'NA'},first]),'');
 }
 assert.equal(connector.combinedReason([...common,'concat','devicenumber'],[{...row,concat:'1',devicenumber:'2'},{...row,concat:'2',devicenumber:'2'}]),'');
 assert.equal(connector.combinedReason(['filename','mouseid','group'],[{filename:'a',mouseid:'A'},{filename:'b',mouseid:'B'}]),'');
 assert.equal(connector.csvKind([...common,'filename','binarypellets'],'single-mouse.csv'),'recording');
});

test('GitHub connector is off by default, remembers opt-in, resets, and tolerates blocked storage',()=>{
 const storage=new Map();
 function init({denied=false}={}){
  const listeners=new Map(),elements=new Map();let requests=0;
  const element=()=>({hidden:false,open:false,value:'',disabled:false,textContent:'',attrs:{},listeners:new Map(),setAttribute(k,v){this.attrs[k]=v},addEventListener(k,v){this.listeners.set(k,v)},replaceChildren(){},querySelectorAll(){return []}});
  const $=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
  const document={addEventListener:(k,v)=>listeners.set(k,v)};
  const localStorage={getItem:k=>{if(denied)throw Error('blocked');return storage.get(k)??null},setItem:(k,v)=>{if(denied)throw Error('blocked');storage.set(k,v)}};
  const c=vm.createContext({URL,AbortController,DOMException,File,TextDecoder,TextEncoder,setTimeout,clearTimeout,$,document,localStorage,Option:function(){},datasetBusy:false,sessionLoadingActive:false,importInProgress:()=>false,fetch:()=>{requests++;throw Error('unexpected network')}});
  vm.runInContext(source,c);
  const toggle=$('githubDatasetToggle'),panel=$('githubDatasetConnector'),input=$('githubDatasetURL');
  return {toggle,panel,input,scan:$('githubDatasetScan'),click:()=>toggle.listeners.get('click')(),reset:()=>listeners.get('fedviz:restore-default-settings')(),requests:()=>requests};
 }
 const a=init();assert.equal(a.panel.hidden,true);assert.equal(a.toggle.attrs['aria-pressed'],'false');assert.equal(a.scan.disabled,true);
 a.click();assert.equal(a.panel.hidden,false);assert.equal(a.panel.open,false);assert.equal(a.scan.disabled,false);assert.equal(a.toggle.attrs['aria-pressed'],'true');
 assert.equal(a.input.value,'https://github.com/KravitzLab/Barrett2024/tree/main/Data/Fig4/CurratedData_Renamed');assert.equal(a.requests(),0);const b=init();assert.equal(b.panel.hidden,false);assert.equal(b.toggle.attrs['aria-pressed'],'true');
 b.panel.open=true;b.input.value='https://github.com/KravitzLab/Barrett2024';b.reset();assert.equal(b.panel.hidden,true);assert.equal(b.panel.open,false);assert.equal(b.input.value,'https://github.com/KravitzLab/Barrett2024/tree/main/Data/Fig4/CurratedData_Renamed');assert.equal(b.scan.disabled,true);assert.equal(b.requests(),0);
 assert.equal(init().panel.hidden,true);const c=init({denied:true});assert.equal(c.panel.hidden,true);c.click();assert.equal(c.panel.hidden,false);c.click();assert.equal(c.panel.hidden,true);
});

 test('folder grouping labels show actual folder examples relative to the selected root',()=>{
 const entries=['Data/Fig4/Curated/Andrews/FR1/a.csv','Data/Fig4/Curated/Fobbs/Free/b.csv','Data/Fig4/Curated/Sutton/FR1/c.csv','Data/Fig4/Curated/Key.csv'].map(path=>({path}));
 const opts=connector.groupingOptions(entries,'Data/Fig4/Curated');
 assert.equal(opts.length,2);assert.equal(opts[0].value,'1');assert.match(opts[0].label,/Andrews, Fobbs \+1/);assert.match(opts[1].label,/FR1, Free|Free, FR1/);
 assert.equal(connector.groupingOptions([{path:'Key.csv'}]).length,0);
 });

test('duplicate audit identifies redundant copies and points to the preferred nested recording',()=>{
 const a={path:'Data/Lab/FR1/M1.csv',sha:'a'.repeat(40)},b={path:'Flat/M1.csv',sha:a.sha},c={path:'Data/Lab/FR1/M2.csv',sha:'b'.repeat(40)};
 const copies=connector.duplicateCopies([b,c,a]);assert.equal(copies.size,1);assert.equal(copies.get(b),a);assert.equal(copies.has(a),false);
});
