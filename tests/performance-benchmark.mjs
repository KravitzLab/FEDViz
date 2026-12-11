import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile,appendFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
const engine=process.env.FEDVIZ_TEST_BROWSER||'chromium';
const targets=JSON.parse(process.env.FEDVIZ_PERF_TARGETS||'[]');
const sizes=[50,250,1000],repeats=3,rowsPerRecording=600;
assert.ok(targets.length>=2);
const browser=await ({chromium,firefox})[engine].launch({headless:true});
const results=[];
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
await mkdir('performance-results',{recursive:true});
async function bench(target,n){
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const errors=[],timings={};
 await context.route('**/*',r=>new URL(r.request().url()).origin===new URL(target.url).origin?r.continue():r.abort());
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(target.url,{waitUntil:'load',timeout:60000});
  await page.waitForFunction(()=>typeof render==='function'&&typeof refreshRecentSessions==='function');
  await page.getByText('No named sessions saved yet.',{exact:true}).waitFor({state:'attached'});
  await page.evaluate(({n,rowsPerRecording})=>{
   const t=Date.UTC(2025,0,1,18),csv=[];
   for(let i=0;i<n;i++){
    const lines=['DateTime,Event,Session_Type,Active_Poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count'];
    for(let j=0;j<rowsPerRecording;j++)lines.push([new Date(t+i*1000+j*60000).toISOString().slice(0,19),j%3?'Left':'Pellet','FR1','Left',Math.floor(j/3)+1,j-Math.floor(j/3),0].join(','));
    csv.push(new File([lines.join('\n')],'mouse-'+i+'.csv',{type:'text/csv'}));
   }
   window.perfFixture={csv,key:new File(['Filename,Mouse_ID,Group\n'+csv.map((f,i)=>f.name+',M'+i+','+(i%2?'A':'B')).join('\n')],'benchmark-key.csv',{type:'text/csv'})};
   $('projectAutosave').checked=false;
   Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});
  },{n,rowsPerRecording});
  const idle=()=>page.evaluate(async()=>{
   for(let i=0;i<3;i++){
    await new Promise(requestAnimationFrame);
    await Promise.all([...document.querySelectorAll('.js-plotly-plot')].flatMap(p=>p._promises||[]));
   }
  });
  const time=async(name,fn)=>{const t=performance.now();await fn();await idle();timings[name]=performance.now()-t};
  const tab=async name=>{
   await page.locator('.top-nav button[data-tab="'+name+'"]').click({timeout:60000});
   await page.waitForFunction(name=>document.querySelector('.top-nav button[data-tab="'+name+'"]')?.getAttribute('aria-current')==='page'&&!document.querySelector('.top-nav').hasAttribute('aria-busy'),name,{timeout:60000});
  };
  await time('import',()=>page.evaluate(()=>load(window.perfFixture.csv)));
  assert.equal(await page.evaluate(()=>files.length),n);
  assert.equal(await page.evaluate(()=>files.every(f=>f.m.Total_pellets===f.rows.length/3)),true);
  await time('key',()=>page.evaluate(()=>readKey(window.perfFixture.key)));
  assert.equal(await page.evaluate(()=>files.filter(f=>f.status==='Matched').length),n);
  await time('previewCold',()=>page.evaluate(()=>{$('uploadAbsoluteTime').checked=true;uploadPelletPreview()}));
  await time('previewWarm',()=>page.evaluate(()=>uploadPelletPreview()));
  await time('filterTab',()=>tab('Data Selection'));
  await time('filterUpdate',()=>page.evaluate(()=>{Object.assign(slice,{mode:'Trials',trialEdge:'First',timeEdge:null,trialN:100,trialMin:0,requireFull:false,omitInitialBlock:false,omitFinalBlock:false,syncMode:'None'});slicer()}));
  assert.equal(await page.evaluate(()=>files.every(f=>sliceRows(f).filter(choice).length===100)),true);
  await time('analysisTab',()=>tab('Analysis'));
  await time('returnToPreview',()=>tab('Upload'));
  await time('sessionSerialize',()=>page.evaluate(()=>{const snap=sessionSnapshot();window.perfSessionBlob=typeof sessionJSONBlob==='function'?sessionJSONBlob(snap):new Blob([JSON.stringify(snap)],{type:'application/json'})}));
  const sessionBytes=await page.evaluate(()=>window.perfSessionBlob.size);
  assert.ok(sessionBytes>0);
  await time('recoverySave',()=>page.evaluate(()=>rememberDataset('benchmark.json',window.perfSessionBlob.size,null)));
  assert.equal(await page.evaluate(async()=>{const state=await readDatasetState();return state.id===currentDatasetId&&state.count===files.length}),true);
  await time('recoverySaveAgain',()=>page.evaluate(()=>rememberDataset('benchmark.json',window.perfSessionBlob.size,null)));
  await time('recoveryLoad',()=>page.evaluate(async()=>{files=[];currentDatasetId=null;await loadLastDataset()}));
  assert.equal(await page.evaluate(()=>files.length),n);
  await time('namedAutosave',()=>page.evaluate(async()=>{
   const name='benchmark-autosave.json',blob=window.perfSessionBlob,entry={name,blob,modified:Date.now(),size:blob.size,count:files.length,revision:crypto.randomUUID()};
   await datasetTransaction('readwrite',store=>store.put(entry,'named-session:'+name));
   lastDatasetSessionName=name;lastDatasetSessionOrigin={location:'browser',revision:entry.revision};
   $('projectAutosave').checked=true;resetProjectAutosave();files[0].meta.Group='Autosave';
   await runProjectAutosave();$('projectAutosave').checked=false;
  }));
  assert.equal(await page.evaluate(async()=>{const e=(await sessionCacheEntries()).find(e=>e.name==='benchmark-autosave.json');return JSON.parse(await e.blob.text()).state.meta[0].meta.Group==='Autosave'}),true);
  await page.evaluate(()=>datasetTransaction('readwrite',store=>store.delete('named-session:benchmark-autosave.json')));
  const folderSupported=await page.evaluate(async()=>{
   if(!navigator.storage?.getDirectory)return false;
   const folder=await navigator.storage.getDirectory();if(!folder.queryPermission||await folder.queryPermission({mode:'readwrite'})!=='granted')return false;
   sessionFolder=folder;const snap=sessionSnapshot();
   snap.recordings=snap.recordings.slice(0,Math.min(10,snap.recordings.length));snap.state.meta=snap.state.meta.slice(0,snap.recordings.length);
   const blob=new Blob([JSON.stringify(snap)],{type:'application/json'});
   for(let i=0;i<10;i++){const handle=await folder.getFileHandle('benchmark-'+i+'.json',{create:true}),writer=await handle.createWritable();await writer.write(blob);await writer.close()}
   return true;
  });
  if(folderSupported){
   await time('sessionCold',()=>page.evaluate(()=>refreshRecentSessions()));
   assert.equal(await page.locator('#recentSessionList .session-open-link').count(),10);
   await time('sessionWarm',()=>page.evaluate(()=>refreshRecentSessions()));
  }
  const heap=await page.evaluate(()=>performance.memory?.usedJSHeapSize??null);
  assert.deepEqual(errors,[]);
  return {target:target.label,version:await page.locator('.app-version').textContent(),n,rowsPerRecording,timings,sessionBytes,heapBytes:heap};
 }finally{await context.close()}
}
try{
 for(const target of targets)await bench(target,10);
 for(const n of sizes)for(let i=0;i<repeats;i++){
  const shift=i%targets.length,ordered=[...targets.slice(shift),...targets.slice(0,shift)];
  for(const target of ordered){
   const result={repeat:i+1,...await bench(target,n)};results.push(result);
   await writeFile('performance-results/raw-'+engine+'.json',JSON.stringify(results,null,2));
   console.log(JSON.stringify(result));
  }
 }
 const summary=[],lines=['# FEDViz performance comparison ('+engine+')','','Median wall-clock milliseconds; alternating revisions, separate browser contexts. Timing warnings are advisory.','','| Recordings | Operation | Reference | Current | Change |','|---:|---|---:|---:|---:|'];
 const current=targets.at(-1);
 for(const n of sizes)for(const reference of targets.slice(0,-1)){
  const a=results.filter(r=>r.target===reference.label&&r.n===n),b=results.filter(r=>r.target===current.label&&r.n===n);
  for(const key of Object.keys(a[0].timings)){
   const x=a.map(r=>r.timings[key]).filter(Number.isFinite),y=b.map(r=>r.timings[key]).filter(Number.isFinite);if(x.length!==repeats||y.length!==repeats)continue;
   const before=median(x),after=median(y),pct=100*(after/before-1),warning=pct>25&&after-before>50;
   summary.push({n,operation:key,reference:reference.label,current:current.label,before,after,pct,warning});
   lines.push('| '+n+' | '+key+' ('+reference.label+') | '+before.toFixed(1)+' | '+after.toFixed(1)+' | '+pct.toFixed(1)+'%'+(warning?' ⚠':'')+' |');
   if(warning)console.log('::warning::'+n+' recordings '+key+' vs '+reference.label+': '+pct.toFixed(1)+'% slower');
  }
 }
 lines.push('','Heap measurements are optional browser estimates, not process RSS. Folder tests run only when OPFS permissions are available. Raw timings and heap estimates are in the artifact.');
 await writeFile('performance-results/summary-'+engine+'.json',JSON.stringify(summary,null,2));
 await writeFile('performance-results/summary-'+engine+'.md',lines.join('\n')+'\n');
 if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
}finally{await browser.close()}
