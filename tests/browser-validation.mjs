import {checkDemoPreferences} from './demo-preferences.mjs';
import {checkDiscoverySubjectScope} from './discovery-subject-scope.mjs';
import {checkScopedAndSupplementalKeys} from './scoped-key-import.mjs';
import {checkGitHubDataset} from './github-dataset-browser.mjs';
import { chromium, firefox } from 'playwright';
import assert from 'node:assert/strict';
import {checkExtendedReference,checkScaleAndRecovery} from './extended-reference.mjs';
import {checkCircadianMedians,checkCircadianPRRuns,checkCircadianIdlePokes} from './circadian-estimators.mjs';
import {checkBanditRestarts} from './bandit-restarts.mjs';
import {checkSSPDriveKey} from './ssp-drive-key.mjs';
import {checkWorkbookKeyVisibility} from './workbook-key-visibility.mjs';
import {checkBeamOriginalStart} from './beam-original-start.mjs';
import {checkBeamExcludedSourceQC,checkQCExclusionSummary,checkQCWarningSessionChange} from './qc-consistency.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const base = process.env.FEDVIZ_TEST_URL || 'http://127.0.0.1:8000/';
await mkdir('test-results', {recursive:true});
const engine = process.env.FEDVIZ_TEST_BROWSER || 'chromium';
assert.ok(['chromium','firefox'].includes(engine), `Unsupported browser: ${engine}`);
const browser = await ({chromium, firefox})[engine].launch({headless:true});
const failures=[], results=[];
const scope=process.env.FEDVIZ_TEST_SCOPE||'full';
assert.ok(['full','scientific'].includes(scope),'Unknown validation scope: '+scope);
const scientificChecks=new Set([
 'Shared in-app scientific validation suite',
 'Synthetic data uses isolated default filters and QC',
 'Discovery matches Mouse IDs across tasks only within the same Behavior line',
 'Independent Python oracle: behavioral metrics across adversarial trial windows',
 'Extended independent numerical references',
 'Stylesheets load and theme switches preserve responsive layout',
 'Mobile task picker toggles multiple datasets',
 'Between filter reuses hour handles and persists exact offsets',
 'Probable FED restarts split Bandit sequences without inventing reversals',
 'BEAM dated source files match a single undated key row',
 'RL worker preserves optimizer outputs and cancellation',
 'BEAM QC survives excluding a mouse source',
 'QC rule exclusions agree across Key and analysis',
 'SSPsyGene imports report per-task Key coverage and default to Genotype',
 'SSPsyGene Key aliases stay scoped and supplemental Keys apply without replacing edits',
 'QC warnings follow Key session-type changes'
]);
function advisory(name,fn){
 try{fn()}catch(e){
  if(e.code!=='ERR_ASSERTION')throw e;
  const message=String(e.message||e);
  results.push({name,status:'WARN',error:message});
  console.warn('WARN',name,message);
 }
}
async function check(name, fn){
 if(scope==='scientific'&&!scientificChecks.has(name)){results.push({name,status:'SKIP',reason:'Scientific-only run'});return}
 for(let attempt=1;attempt<=2;attempt++){
  try { await fn(); results.push({name,status:'PASS',attempt}); console.log('PASS',name); return; }
  catch(e){
   // Retry only explicit transport failures, never assertion or generic timeout failures.
   if(attempt===1&&! (e.code==='ERR_ASSERTION')&&/net::ERR_CONNECTION_RESET|net::ERR_CONNECTION_REFUSED|NS_ERROR_NET_RESET|NS_ERROR_CONNECTION_REFUSED/.test(String(e.message))){results.push({name,status:'WARN',error:'Transient connection failure; retrying: '+e.message});console.warn('WARN retry',name,e.message);continue}
   failures.push(name);results.push({name,status:'FAIL',error:String(e.stack||e)});console.error('FAIL',name,e);return;
  }
 }
}
async function fresh(width=1440,height=1000){
 const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
 await context.route('**/*', route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Plot rendering failed/i.test(m.text()))errors.push(m.text())});
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>typeof runScientificValidation==='function'&&typeof render==='function');
 return {context,page,errors};
}
async function tab(page,name){
 const button=page.locator('.top-nav button[data-tab="'+name+'"]');
 await button.click();
 await page.waitForFunction(name=>document.querySelector('.top-nav button[data-tab="'+name+'"]')?.getAttribute('aria-current')==='page'&&!document.querySelector('.top-nav').hasAttribute('aria-busy'),name);
 await page.evaluate(async()=>{const plots=[...document.querySelectorAll('#body .js-plotly-plot')];await Promise.all(plots.map(p=>p._promises?Promise.all(p._promises):Promise.resolve()));});
}
try{
 await check('Recording point inspector uses Bandit switches and PR pellet runs',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    const bandit=parse('bandit.csv','DateTime,Event,Session_Type,Left_Poke_Count,Right_Poke_Count,Pellet_Count,High_Prob_Poke,Prob_Left,Prob_Right\n2025-01-01 18:00:00,Left,Bandit,1,0,0,Left,100,0\n2025-01-01 18:00:01,Right,Bandit,1,1,0,Right,0,100');
    const pr=parse('pr.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count,Block_Pellet_Count\n2025-01-01 18:00:00,Left,PR1,1,0,0\n2025-01-01 18:00:01,Pellet,PR1,1,1,1\n2025-01-01 18:00:02,Pellet,PR1,2,2,2');
    files=[bandit,pr];Object.assign(slice,sliceDefaults,{syncMode:'None'});selectedProtocol=recordingProtocol(bandit);
    const read=async f=>{inspectRecordingPoint(f.name);const el=$('recordingInspectorPlot').querySelector('.js-plotly-plot');await Promise.all(el?._promises||[]);const v={x:el?.layout?.xaxis?.title?.text,y:el?.layout?.yaxis?.title?.text,traces:el?.data?.map(t=>t.name),pellets:el?.data?.[0]?.y};$('recordingInspector').close();return v};
    return {bandit:await read(bandit),pr:await read(pr)};
   });
   assert.equal(result.bandit.x,'Trial');assert.deepEqual(result.bandit.traces,['Programmed P(left reward)','P(left choice), 10 trials']);
   assert.equal(result.pr.y,'Pellets / block');assert.deepEqual(result.pr.pellets,[1,2]);assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Between filter reuses hour handles and persists exact offsets',async()=>{
  const {page,context}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    const f=parse('middle.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:00,Left,FR1,1,0\n2025-01-01 19:00:00,Pellet,FR1,1,1\n2025-01-02 00:00:00,Pellet,FR1,2,2\n2025-01-02 01:00:00,Left,FR1,3,2');
    files=[f];selectedProtocol='FR1';page=1;view='Data Selection';Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});slicer();
    const radio=document.querySelector('[name=windowEdge][value=Window]');radio.click();
    const enter=(id,value)=>{const out=$(id);out.dispatchEvent(new MouseEvent('dblclick'));const input=out.querySelector('input');input.value=value;input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))};enter('timeNValue',6);enter('timeMinValue',1);
    const before=[slice.timeStart,slice.timeN,sliceRows(f).length,$('timeMinLabel').textContent,$('timeNLabel').textContent];
    const prefs=preferenceSnapshot();Object.assign(slice,sliceDefaults);restorePreferences(prefs);
    return {before,restored:[slice.timeEdge,slice.timeStart,slice.timeN]};
   });
   assert.deepEqual(result,{before:[1,6,2,'Start hour','End hour'],restored:['Window',1,6]});
  }finally{await context.close()}
 });
 await check('Quickstart guide arrow respects reduced motion and empty-state visibility',async()=>{
  const {page,context}=await fresh();
  try{
   const arrow=page.locator('.quickstart-guide-arrow');
   await arrow.waitFor({state:'visible'});
   assert.equal(await arrow.getAttribute('aria-hidden'),'true');
   assert.equal(await arrow.evaluate(el=>getComputedStyle(el).animationName),'quickstartPoint');
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await arrow.evaluate(el=>getComputedStyle(el).animationName),'none');
   await page.locator('#quickstartGuide').evaluate(el=>el.hidden=true);
   assert.equal(await arrow.isVisible(),false);
  }finally{await context.close()}
 });
 await check('Public GitHub dataset connector preserves paths, keys and existing data',()=>checkGitHubDataset({fresh}));
 await check('Discovery matches Mouse IDs across tasks only within the same Behavior line',()=>checkDiscoverySubjectScope({fresh,tab}));
 await check('Task comparison Welch annotations cover all displayed bar pairs',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    const records=[['A',[1,2,3]],['B',[10,11,12]],['C',[1,2,3]]].flatMap(([primary,ys])=>ys.map(y=>({primary,secondary:'All',y})));
    const pairs=taskComparisonWelch(records,['A','B','C'],['All'],false);
    const annotations=taskComparisonWelchAnnotations(pairs);
    return {pairs,annotations,expected:welchTest([1,2,3],[10,11,12]).p};
   });
   assert.equal(result.pairs.length,3);assert.equal(result.pairs[0].p,result.expected);assert.equal(result.pairs[1].p,1);
   assert.notEqual(result.annotations[0].font.color,result.annotations[1].font.color);
   assert.equal(new Set(result.annotations.map(a=>a.yshift)).size,3);assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Task comparison keeps meal-ineligible recordings exportable and task groups separate',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const state=await page.evaluate(()=>{
    selectedProtocol='Tasks:'+JSON.stringify(['FR1','Bandit100']);gx='';gh='';
    const make=(name,sessionType)=>{const f=parse(name,'DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00,Left,'+sessionType+',1,0\n2025-01-01 18:01,Pellet,'+sessionType+',1,1');f.secondsOK=false;return f};
    const fs=[make('fr.csv','FR1'),make('bandit.csv','Bandit100')];files=fs;
    $('body').innerHTML='<div id="taskMeals"></div>';
    $('metricsCSV').disabled=false;
    mealAnalysis(fs,false,true);
    return {groups:uniqueGroups(fs,gx),secondary:uniqueGroups(fs,gh,'secondary'),csvEnabled:!$('metricsCSV').disabled,warning:$('taskMeals').textContent.includes('lack seconds resolution'),excluded:$('taskMeals').textContent.includes('fr.csv')};
   });
   assert.equal(state.groups.length,2);assert.deepEqual(state.secondary,['All']);assert.ok(state.csvEnabled&&state.warning&&state.excluded);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('PR one-bin learning shows descriptive curve and initializes once',async()=>{
  const {page,context}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    selectedProtocol='PR1';gx='Group';gh='';picked=['MedianBreakPoint'];learningPRAlignment='runs';learningBinRuns=1;learningCoveragePct=100;
    const f=parse('PR1.csv','DateTime,Event,Session_Type,Block_Pellet_Count,Pellet_Count,Left_Poke_Count\n2025-01-01 00:00:00,Status,PR1,0,0,0\n2025-01-01 00:00:01,Pellet,PR1,1,1,1\n2025-01-01 00:00:02,Status,PR1,0,1,1');f.meta.Group='A';
    const prior=drawSecondaryLearning;let draws=0;
    drawSecondaryLearning=(...args)=>{draws++;return prior(...args)};
    try{learningView([f]);return {draws,note:$('learnBreakpointCoverage').textContent,index:$('learnBreakpointIndex').textContent}}finally{drawSecondaryLearning=prior}
   });
   assert.equal(result.draws,1);assert.match(result.note,/Available runs shown/);assert.match(result.index,/At least two complete bins/);
   await page.waitForFunction(()=>$('learnBreakpointCurve').data?.some(t=>t.y?.includes(1)));
  }finally{await context.close()}
 });
 await check('Stylesheets load and theme switches preserve responsive layout',async()=>{
  for(const width of [1440,390]){
   const {page,context,errors}=await fresh(width,900);
   try{
    const snapshot=()=>page.evaluate(()=>({theme:document.documentElement.dataset.theme,darkDisabled:document.getElementById('darkStyles').disabled,styles:[...document.querySelectorAll('link[rel="stylesheet"]')].map(l=>({url:l.getAttribute('href'),loaded:!!l.sheet})),width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,nav:document.querySelector('.top-nav').getBoundingClientRect().width,background:getComputedStyle(document.body).backgroundColor}));
    const dark=await snapshot();
    assert.equal(dark.theme,'dark');
    assert.equal(dark.darkDisabled,false);
    assert.ok(dark.styles.every(s=>s.loaded));
    await page.screenshot({path:'test-results/css-dark-'+width+'.png'});
    await page.locator('#appSettings > summary').click();await page.locator('#themeToggle').click();await page.locator('#appSettings > summary').click();
    const light=await snapshot();
    assert.equal(light.theme,'light');
    assert.equal(light.darkDisabled,true);
    assert.notEqual(light.background,dark.background);
    advisory('Theme navigation width',()=>assert.ok(Math.abs(light.nav-dark.nav)<=2,'Theme changes navigation width'));
    assert.ok(light.scroll<=light.width+2,'Unexpected horizontal page overflow');
    await page.screenshot({path:'test-results/css-light-'+width+'.png'});
    await page.locator('#appSettings > summary').click();await page.locator('#themeToggle').click();await page.locator('#appSettings > summary').click();
    assert.equal((await snapshot()).theme,'dark');
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('Shared in-app scientific validation suite',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const suite=await page.evaluate(()=>[...runScientificValidation(),...validationIndependentReferences()]);
   await writeFile('test-results/scientific-validation.json',JSON.stringify(suite,null,2));
   assert.ok(suite.length>=125,'Validation suite unexpectedly empty or truncated');
   assert.deepEqual(suite.filter(r=>r.Status!=='PASS'),[]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 
 await check('RL worker preserves optimizer outputs and cancellation',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    const input={data:Array.from({length:240},(_,i)=>({right:i%3===0?1:0,reward:i%5<2?1:0,reset:i===0||i===120})),unknown:2,invalid:1};
    const expected=rlFitKernel(input),worker=new Worker(rlWorkerURL);
    let actual;try{actual=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.result);worker.onerror=e=>reject(Error(e.message));worker.postMessage(input)})}finally{worker.terminate()}
    const rows=[];rlTrialDataCache.set(rows,input);
    const controller=new AbortController(),completed=await rlFitBatch([rows],controller.signal);
    const cached={v:rlBetaCache.get(rows),predictions:rlBetaPredictions.get(rows)};
    const canceledRows=[];rlTrialDataCache.set(canceledRows,input);
    const cancel=new AbortController(),pending=rlFitBatch([canceledRows],cancel.signal);cancel.abort();
    const canceled=await pending;
    return {expected,actual,cached,completed,canceled,stale:rlBetaCache.has(canceledRows)};
   });
   assert.ok(result.expected.v,'fixture must be eligible');
   assert.deepEqual(result.actual,result.expected);assert.deepEqual(result.cached,result.expected);
   assert.equal(result.completed,true);assert.equal(result.canceled,false);assert.equal(result.stale,false);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 for(const [name,verify] of [
  ['BEAM QC survives excluding a mouse source',checkBeamExcludedSourceQC],
  ['QC rule exclusions agree across Key and analysis',checkQCExclusionSummary],
  ['QC warnings follow Key session-type changes',checkQCWarningSessionChange]
 ])await check(name,async()=>{
  const {page,context,errors}=await fresh();
  try{await verify(page,tab);assert.deepEqual(errors,[]);}
  finally{await context.close()}
 });
 await check('Independent Python oracle: behavioral metrics across adversarial trial windows',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const fixtures=JSON.parse(await readFile('test-results/scientific-reference.json','utf8'));
   const actual=await page.evaluate(fixtures=>{
    const out=[];
    for(const f of fixtures){
     const recording=parse(f.name,f.csv);
     for(const c of f.cases){
      Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,mode:c.mode,trialEdge:c.edge??null,trialN:c.limit??300,requireFull:false,omitInitialBlock:false,omitFinalBlock:false});
      const result=sliceFile(recording);
      out.push({name:f.name,mode:c.mode,edge:c.edge??null,metrics:Object.fromEntries(Object.keys(c.expected).map(k=>[k,finite(result.m[k])?result.m[k]:null]))});
     }
    }
    return out;
   },fixtures);
   await writeFile('test-results/scientific-reference-actual.json',JSON.stringify(actual,null,2));
   const mismatches=[];let i=0;
   for(const f of fixtures)for(const c of f.cases){const a=actual[i++];for(const [k,v] of Object.entries(c.expected)){const q=a.metrics[k];if(v===null?q!==null:q===null||Math.abs(q-v)>1e-9*Math.max(1,Math.abs(v)))mismatches.push({name:f.name,mode:c.mode,edge:c.edge,metric:k,expected:v,actual:q})}}
   await writeFile('test-results/scientific-reference-mismatches.json',JSON.stringify(mismatches,null,2));
   assert.deepEqual(mismatches,[]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });

 await check('Extended independent numerical references',async()=>{const {page,context}=await fresh();try{await checkExtendedReference(page)}finally{await context.close()}});
 await check('Scale and session round trip benchmarks',async()=>{const {page,context}=await fresh();try{await checkScaleAndRecovery(page)}finally{await context.close()}});
 await check('Unchanged upload previews skip redraws without hiding data or metadata changes',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    const csv='DateTime,Event,Session_Type,Active_Poke,Pellet_Count,Left_Poke_Count\n2025-01-01 18:00:00,Left,FR1,Left,0,1\n2025-01-01 18:00:01,Pellet,FR1,Left,1,1';
    await load([new File([csv],'preview.csv')]);
    const el=$('uploadPelletPreview');await Promise.all(el._promises||[]);
    await uploadPelletPreview();await new Promise(requestAnimationFrame);
    const original=Plotly.react;let calls=0;
    Plotly.react=function(...args){if(args[0]===el)calls++;return original.apply(this,args)};
    try{
     await uploadPelletPreview();const unchanged=calls;
     files[0].meta.Mouse_ID='Renamed';await uploadPelletPreview();const renamed=el.data[0].name;
     $('uploadAbsoluteTime').checked=true;await uploadPelletPreview();const absolute=el._fullLayout.xaxis.type==='date';
     await Plotly.relayout(el,{'xaxis.autorange':false,'xaxis.range':['2025-01-01 18:00:00','2025-01-01 18:00:02']});
     const before=calls;await uploadPelletPreview();const zoomRedrawn=calls===before+1;
     return {unchanged,renamed,absolute,zoomRedrawn,shape:el.data[0].line.shape,values:el.data[0].y};
    }finally{Plotly.react=original}
   });
   assert.deepEqual(result,{unchanged:0,renamed:'Renamed',absolute:true,zoomRedrawn:true,shape:'hv',values:[0,1]});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Batched imports preserve cancellation, progress and existing data',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    let now=0;const batch=uploadProgressBatch(50,()=>now);
    const first=batch('Stage','first',0,100);if(!first)return {error:'no initial yield'};await first;
    now=49;const skipped=batch('Stage','skipped',1,100)===null;
    now=50;const second=batch('Stage','second',2,100);if(!second)return {error:'no periodic yield'};await second;
    const progress=$('fedUploadDetail').textContent==='second';
    const csv=i=>'DateTime,Event,Session_Type,Active_Poke,Pellet_Count,Left_Poke_Count\n2025-01-01 18:00:00,Left,FR1,Left,0,1\n2025-01-01 18:00:01,Pellet,FR1,Left,1,1\n2025-01-01 18:00:'+String(2+i%50).padStart(2,'0')+',Status,FR1,Left,1,1';
    const old=parse('existing.csv',csv(0));files=[old];selectedProtocol='FR1';
    $('appendFEDData').checked=false;
    const list=Array.from({length:100},(_,i)=>new File([csv(i)],'cancel-'+i+'.csv'));
    const before=files;
    let previewNow=0;const displayBatch=uploadDisplayBatch(500,()=>previewNow);previewNow=499;const early=await displayBatch([parse('staged.csv',csv(1))],false);previewNow=500;const shown=await displayBatch([parse('staged.csv',csv(1))],false);const stagedSafe=!early&&shown&&files===before&&selectedProtocol==='FR1'&&$('loadedRecordingsCard').inert&&$('uploadList').textContent.includes('staged.csv');uploadView();
    // Cancel during the first explicit stage yield, before commit of pending data.
    const pending=load(list);cancelFEDImport();await pending;
    const retained=files===before&&files[0]===old&&$('fedUploadStatus').textContent==='Import cancelled'&&!importInProgress();
    await load(list.slice(0,5));
    return {skipped,progress,retained,stagedSafe,imported:files.length,complete:$('fedUploadStatus').textContent==='Import complete',counts:files.every(f=>f.m.Total_pellets===1)};
   });
   assert.deepEqual(result,{skipped:true,progress:true,retained:true,stagedSafe:true,imported:5,complete:true,counts:true});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Folder grouping supports a single immediate parent folder',async()=>{
  const {page,context}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Key');
   await page.evaluate(()=>{selectedFiles().forEach((f,i)=>{f.name='outer.zip/experiment/Control/M'+i+'.csv';f.meta.Group=''});render()});
   const button=page.locator('#groupByFolder');assert.ok(await button.isEnabled());
   await button.click();await page.waitForFunction(()=>selectedFiles().every(f=>f.meta.Group==='Control'));
   assert.equal(await page.evaluate(()=>groupFolder({name:'outer.zip/experiment/Control/M1.csv'})),'Control');
   assert.equal(await page.evaluate(()=>groupFolder({name:'M1.csv'})),'');
  }finally{await context.close()}
 });
 await check('Quick grouping automatically selects only current filename matches',async()=>{
  const {page,context}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Key');
   const search=page.locator('#groupFilter'),name=await page.evaluate(()=>selectedFiles()[0].name);
   await search.fill(name);
   assert.deepEqual(await page.evaluate(()=>[...quickGroupSelection]),await page.evaluate(q=>selectedFiles().filter(f=>f.name.toLowerCase().includes(q.toLowerCase())).map(f=>f.name),name));
   await search.fill('no-matching-recordings-123456');assert.equal(await page.evaluate(()=>quickGroupSelection.size),0);
   await search.fill(name);await search.fill('');assert.equal(await page.evaluate(()=>quickGroupSelection.size),0);
   assert.equal(await page.locator('#assignGroup').isDisabled(),true);
  }finally{await context.close()}
 });
 await check('Key download is prominent and reflects metadata edits',async()=>{
  const {page,context}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   await tab(page,'Key');
   const button=page.getByRole('button',{name:'Download Key (CSV)'});
   assert.ok(await button.isVisible());assert.ok(await page.locator('#keySidebarOptions #exportKey').count()===1);
   assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll('#keyTable input[data-field="Group"]')).every(el=>el.getAttribute('aria-label')==='Group '+files[Number(el.dataset.i)].name)),'Key rows retain original recording indices');
   assert.ok(await page.evaluate(()=>{const t=document.querySelector('#keyTable table');return t.rows[0].cells[0].textContent==='Exclude'&&Array.from(t.tBodies[0].rows).every(row=>{const el=row.cells[0].querySelector('input[data-field="Exclude"]');if(!el)return false;const f=files[Number(el.dataset.i)];return el.checked===!!excludedFile(f)&&el.disabled===!!failures(f).length})}),'Key exclusion column and QC state remain aligned');
   const group=page.locator('#keyTable input[data-field="Group"]').first();await group.fill('Download feedback test');await group.press('Tab');
   await page.locator('#keyDownloadStatus').filter({hasText:'Key modified'}).waitFor();
   const promise=page.waitForEvent('download');await button.click();const download=await promise;assert.equal(download.suggestedFilename(),'FEDViz_key.csv');
   await page.locator('#keyDownloadStatus').filter({hasText:'Key download started'}).waitFor();
  }finally{await context.close()}
 });
 await check('Minimum pellets uses reward events across FED tasks and resets legacy trial thresholds',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});Object.assign(qc,qcDefaults);
    banditSwitchMin=0;prRunMin=0;
    const csv=task=>['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count','2025-01-01 08:00:01,Left,'+task+',1,100','2025-01-01 08:00:02,Left,'+task+',2,100','2025-01-01 08:00:03,Pellet,'+task+',2,101'].join('\n');
    const results=['FR1','PR1','PRExp','Bandit80','FREE_FEED'].map((task,i)=>{
     const f=parse('fixture'+i+'.csv',csv(task));files=[f];selectedProtocol=recordingProtocol(f);
     qc.pellets=1;const equal=!failures(f).includes('Too few pellets');
     qc.pellets=2;return [task,equal,failures(f).includes('Too few pellets')];
    });
    applyProtocolSettings({trials:50,hours:0},true);const legacy=qc.pellets;
    applyProtocolSettings({pellets:7,hours:0},true);return {results,legacy,saved:qc.pellets};
   });
   assert.deepEqual(result,{results:['FR1','PR1','PRExp','Bandit80','FREE_FEED'].map(t=>[t,true,true]),legacy:0,saved:7});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Key download round-trips all tasks without turning QC filters into Key exclusions',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const recording=(name,task,minute,morePellets=false)=>{
    const body=['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count',
     '2025-01-01 08:'+minute+':01,Left,'+task+',1,0',
     '2025-01-01 08:'+minute+':02,Pellet,'+task+',1,1',
     '2025-01-01 22:'+minute+':01,Left,'+task+',2,1',
     '2025-01-01 22:'+minute+':02,Pellet,'+task+',2,2'];
    if(morePellets)body.push('2025-01-01 22:'+minute+':03,Pellet,'+task+',2,3','2025-01-01 22:'+minute+':04,Pellet,'+task+',2,4');
    return {name,mimeType:'text/csv',buffer:Buffer.from(body.join('\n'))};
   };
   await page.locator('#fileInput').setInputFiles([recording('FED001.csv','Bandit80','00'),recording('FED002.csv','FR1','01'),recording('FED003.csv','FR1','02'),recording('FED004.csv','Bandit80','03',true)]);
   await page.waitForFunction(()=>files.length===4&&!importInProgress());
   await tab(page,'Key');
   const load=async(name,buffer)=>{
    await page.locator('#keyInput').setInputFiles({name,mimeType:'text/csv',buffer});
    await page.waitForFunction(n=>keyMsg===n,name);
   };
   await load('master.csv',Buffer.from('filename,Mouse_ID,Group,DOB\nFED001.csv,001,Control,2024-01-01\nFED002.csv,002,HFD,2024-01-02\nFED003.csv,,HFD,2024-01-03\nFED004.csv,004,Control,2024-01-04\n'));
   const choose=async n=>{
    const target=()=>page.locator('#protocolTicks button').filter({hasText:n});if(await target().getAttribute('aria-pressed')!=='true')await target().click();for(const label of await page.locator('#protocolTicks button[aria-pressed="true"]').allTextContents()){if(!label.includes(n))await page.locator('#protocolTicks button').filter({hasText:label}).click();}
    await page.waitForFunction(n=>selectedProtocol.startsWith(n),n);
   };
   await choose('FR1');
   await page.getByRole('checkbox',{name:'Exclude FED003.csv'}).check();
   await page.locator('#keyDownloadStatus').filter({hasText:'Key modified'}).waitFor();
   await tab(page,'Quality Control');
   await choose('Bandit');
   const setRange=async(id,v)=>page.locator('#'+id).evaluate((el,value)=>{
    el.value=String(value);if(+el.value!==value)throw new Error('QC fixture slider clipped');
    el.dispatchEvent(new Event('input',{bubbles:true}));
   },v);
   await setRange('qSwitch',0);
   await page.locator('#qTrialsValue').click();
   await page.locator('#qTrialsValue input').fill('3');
   await page.locator('#qTrialsValue input').press('Enter');
   assert.equal(await page.locator('#qTrials').inputValue(),'3');
   assert.equal(await page.evaluate(()=>qc.pellets),3);
   await page.locator('#qTrialsValue').click();
   await page.locator('#qTrialsValue input').fill('1');
   await page.locator('#qTrialsValue input').press('Escape');
   assert.equal(await page.locator('#qTrials').inputValue(),'3');
   await tab(page,'Key');
   await page.locator('#keyDownloadStatus').filter({hasText:'Key modified'}).waitFor();
   assert.equal(await page.locator('#keyTable tbody tr').count(),2);
   const state=()=>page.evaluate(()=>JSON.stringify({current:captureTemporaryProtocolState(),stored:protocolSettings,overrides:[...overrides]}));
   const getCSV=async selector=>{
    const promise=page.waitForEvent('download');await page.locator(selector).click();
    const bytes=await readFile(await (await promise).path());
    return {bytes,rows:await page.evaluate(raw=>Papa.parse(raw,{header:true,skipEmptyLines:true}).data,bytes.toString())};
   };
   const beforeArchive=await state(),archive=await getCSV('#exportKey');
   assert.equal(await state(),beforeArchive);
   assert.deepEqual(archive.rows.map(r=>r.ExclusionNotes),['Too few pellets','','Key','']);
   assert.deepEqual(archive.rows.map(r=>[r.filename,r.Mouse_ID,r.Group,r.DOB,r.Exclude]),[
    ['FED001.csv','001','Control','2024-01-01',''],['FED002.csv','002','HFD','2024-01-02',''],['FED003.csv','','HFD','2024-01-03','1'],['FED004.csv','004','Control','2024-01-04','']
   ]);
   await tab(page,'Quality Control');
   const beforeQC=await state(),qcKey=await getCSV('#exportUpdatedKey');
   assert.equal(await state(),beforeQC);
   assert.deepEqual(qcKey.rows.map(r=>r.Exclude),['Yes','No','Yes','No']);
   assert.deepEqual(qcKey.rows.map(r=>r.ExclusionNotes),archive.rows.map(r=>r.ExclusionNotes));
   await choose('FR1');
   const fromFR1=await getCSV('#exportUpdatedKey');
   assert.deepEqual(fromFR1.rows,qcKey.rows);
   await tab(page,'Key');
   await load('qc-roundtrip.csv',qcKey.bytes);
   assert.deepEqual(await page.evaluate(()=>analyzed().map(f=>f.name)),['FED002.csv']);
   await tab(page,'Key');
   await load('roundtrip.csv',archive.bytes);
   await choose('Bandit');
   await tab(page,'Quality Control');
   await setRange('qTrials',0);
   await tab(page,'Key');
   assert.ok(await page.evaluate(()=>files.every(f=>!Object.hasOwn(f.meta,'ExclusionNotes'))));
   assert.equal(await page.locator('#keyTable th').filter({hasText:'ExclusionNotes'}).count(),1);
   assert.deepEqual(await page.evaluate(()=>files.map(f=>[f.status,f.meta.Mouse_ID,f.meta.Group,f.meta.DOB,excludedFile(f),resolveMouseIdentity(f).provenance])),[
    ['Matched','001','Control','2024-01-01',false,'explicit'],['Matched','002','HFD','2024-01-02',false,'explicit'],['Matched','FED003','HFD','2024-01-03',true,'inferred'],['Matched','004','Control','2024-01-04',false,'explicit']
   ]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('SSPsyGene imports report per-task Key coverage and default to Genotype',()=>checkSSPDriveKey({fresh,tab}));
 await check('Excel Keys ignore hidden and very hidden worksheets in both import paths',()=>checkWorkbookKeyVisibility({fresh,tab}));
 await check('Probable FED restarts split Bandit sequences without inventing reversals',async()=>{
  const {page,context,errors}=await fresh();
  try{await checkBanditRestarts(page);assert.deepEqual(errors,[])}finally{await context.close()}
 });
 await check('Synthetic data uses isolated default filters and QC',async()=>{
  const {page,context,errors}=await fresh();
  try{await checkDemoPreferences(page,tab);assert.deepEqual(errors,[])}finally{await context.close()}
 });
 await check('Bandit demo: visible tabs and learning consistency',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40);
   const duration=await page.evaluate(()=>files.map(f=>profile(f).minutes/60));
   assert.ok(Math.max(...duration)-Math.min(...duration)>=20);
   for(const name of ['Key','Data Selection','Quality Control','Analysis','Circadian','Meal analysis','Learning','Correlational analyses','PCA','Stats','Upload']){
    await tab(page,name);
    assert.deepEqual(errors,[],name);
   }
   // Stats selection is independent of the chart settings and controls test computation.
   await tab(page,'Stats');
   const originalMetrics=await page.evaluate(()=>JSON.stringify(metricPrefs));
   const available=await page.locator('#analysisFilters [data-met]').count();assert.ok(available>1);
   await page.locator('#analysisFilters [data-metric-category="All metrics"]').click();
   assert.equal(await page.evaluate(()=>statRows.length),0);
   const metric=page.locator('#analysisFilters [data-met]').first();await metric.check();
   assert.ok(await page.evaluate(()=>statRows.length>0&&new Set(statRows.map(r=>r.Metric)).size===1));
   assert.equal(await page.evaluate(()=>JSON.stringify(metricPrefs)),originalMetrics);
   await page.locator('#metricDefaults').click();
   assert.ok(await page.evaluate(()=>new Set(statRows.map(r=>r.Metric)).size>1));
   const before=await page.evaluate(()=>analyzed().length);
   await page.locator('#analysisFilters [data-group-visible]').first().uncheck();
   assert.ok(await page.evaluate(n=>analyzed().length>0&&analyzed().length<n,before));
   assert.equal(await page.evaluate(()=>analyzed(true).length),before);
   assert.ok(await page.evaluate(()=>analysisExportManifest().excluded.some(f=>f.reasons.includes('Hidden by group selection'))));
   await tab(page,'Circadian');
   assert.equal(await page.locator('#analysisFilters [data-group-visible]').first().isChecked(),false);
   await page.locator('#groupSelectNone').click();assert.equal(await page.evaluate(()=>analyzed().length),0);
   await page.locator('#groupSelectAll').click();assert.equal(await page.evaluate(()=>analyzed().length),before);
   await tab(page,'Learning');
   const agreement=await page.evaluate(()=>{
    const fs=analyzed(),cohort=taskLearningRecords(fs),other=correlationMetricRows(fs);
    const key='Learning_index_pp_per_100_trials';
    return {n:cohort.included.length,consistent:cohort.included.every(r=>other.find(o=>o.f.name===r.f.name)?.v[key]===r.v[key])};
   });
   assert.ok(agreement.n>0);assert.ok(agreement.consistent);
   const redraws=await page.evaluate(async()=>{const slider=document.createElement('input');slider.type='range';slider.min='0';slider.max='100';slider.value='10';document.body.append(slider);let draws=[];const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));try{bindPlotSliderRedraw(slider,()=>{},()=>draws.push(+slider.value));slider.value='20';slider.dispatchEvent(new Event('input'));await frame();slider.dispatchEvent(new Event('change'));slider.value='30';slider.dispatchEvent(new Event('input'));slider.value='40';slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new Event('change'));await frame();return draws}finally{slider.remove()}});
   assert.deepEqual(redraws,[10,20,40],'slider commit does not redraw the same value twice');
   const download=page.waitForEvent('download');await page.evaluate(()=>saveMetricsExport());
   const file=await download;await file.saveAs('test-results/learning-metrics.csv');
   assert.deepEqual(errors,[]);
  }catch(e){await page.screenshot({path:'test-results/bandit-failure.png',fullPage:true});throw e}
  finally{await context.close()}
 });
 await check('Parsed FR1, PR1, free feeding, BEAM and session round trip',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const outcome=await page.evaluate(()=>{
    const stamp=i=>new Date(Date.UTC(2025,0,1,18)+i*60000).toISOString().slice(0,19);
    const fed=(mode,id)=>{
     const lines=['DateTime,Event,Session_Type,Active_Poke,Prob_left,Prob_right,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Block_Pellet_Count'];
     let l=0,r=0,p=0;
     for(let i=0;i<300;i++){const active=i%100<40+20*Math.floor(i/100);active?l++:r++;lines.push([stamp(i*2),active?'Left':'Right',mode,'Left',100,0,p,l,r,p%10].join(','));if(active){p++;lines.push([stamp(i*2+1),'Pellet',mode,'Left',100,0,p,l,r,p%10].join(','))}}
     const f=parse(id+'.csv',lines.join('\n'));f.meta={...f.meta,Mouse_ID:id,Group:'Control'};return f;
    };
    const beam=(id)=>parse(id+'.csv',['DateTime,Activity_percent,Inactivity_percent,Mouse_ID',...Array.from({length:72},(_,i)=>[stamp(i*30),.2+(i%3)*.1,.8-(i%3)*.1,id].join(','))].join('\n'));
    const fr=[fed('FR1','M1'),fed('FR1','M2')],pr=[fed('PR1','M1_PR'),fed('PR1','M2_PR')],ff=fed('Free Feed','M3'),b=beam('M4');
    learningBinTrials=100;gx='Group';gh='';
    const slopes=[instrumentalLearningRecords(fr,'FR1',100),instrumentalLearningRecords(pr,'PR1',100)].map(c=>c.records.map(r=>Math.round(r.v.Learning_index_pp_per_100_pokes)));
    files=[...fr,...pr,ff,b];selectedProtocol='FR1';demoMode=true;render();
    const snapshot=JSON.parse(JSON.stringify(sessionSnapshot())),restored=decodeVizSession(snapshot);
    const result={types:files.map(recordingProtocol),slopes,beam:b.m.BEAM_activity_mean,roundTrip:restored.length===files.length&&restored.every((f,i)=>f.name===files[i].name&&f.rows.length===files[i].rows.length&&f.meta.Mouse_ID===files[i].meta.Mouse_ID)};
    return result;
   });
   assert.deepEqual(outcome.types,['FR1','FR1','PR1','PR1','FREE_FEED','BEAM']);
   assert.deepEqual(outcome.slopes,[[20,20],[20,20]]);
   assert.ok(Math.abs(outcome.beam-.3)<1e-9);
   assert.ok(outcome.roundTrip);
   for(const mode of ['FR1','PR1','FREE_FEED','BEAM']){
    await page.evaluate(mode=>{selectedProtocol=mode;applyProtocolPreferences();page=1;view=mode==='FREE_FEED'?'Circadian':'Analysis';render()},mode);
    for(const name of ['Data Selection','Quality Control','Analysis','Learning','Circadian','Meal analysis','Correlational analyses','PCA','Stats']){
     if(await page.locator('.top-nav button[data-tab="'+name+'"]').isVisible())await tab(page,name);
     assert.deepEqual(errors,[],mode+' '+name);
    }
   }
  }catch(e){await page.screenshot({path:'test-results/tasks-failure.png',fullPage:true});throw e}
  finally{await context.close()}
 });
 await check('PRExp import, chart, metrics CSV, and legacy session',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const lines=['DateTime,Event,Session_Type,Active_Poke,Block_Pellet_Count,FR'];
   let i=0;
   const add=(e,b,fr)=>lines.push([new Date(Date.UTC(2025,0,1,18)+1000*i++).toISOString().slice(0,19),e,'PRExp','Left',b,fr].join(','));
   add('Startup',0,1);
   for(const n of [2,3,4,5,5,6]){for(let j=0;j<n;j++)add('Pellet',j+1,[1,1,2,2,3,4][j]);add('Status',0,99);}
   await page.locator('#fileInput').setInputFiles({name:'pr-exp-fixture.csv',mimeType:'text/csv',buffer:Buffer.from(lines.join('\n'))});
   await page.waitForFunction(()=>files.length===1&&!importingFED);
   await tab(page,'Analysis');
   const actual=await page.evaluate(()=>{
    const chart=$('prDemand'),f=files[0],snapshot=JSON.parse(JSON.stringify(sessionSnapshot())),restored=decodeVizSession(snapshot)[0];
    snapshot.recordings[0].rows.forEach(r=>delete r.fr);
    const old=decodeVizSession(snapshot)[0];
    const keys=['MaxBreakPoint','MedianBreakPoint','Numberofblocks','Demand_alpha_FR','Demand_beta_FR'];
    const pick=m=>keys.map(k=>m[k]);
    const expected=prMetrics(f.rows);
    const curve=chart.data.find(t=>t.showlegend!==false&&t.mode==='lines');
    return {metrics:pick(f.m),restored:pick(restored.m),old:pick(old.m),expected:pick(expected),legacyDataset:restoredProtocol('PR1'),curveMatches:!!curve&&curve.x.length===120&&curve.x.every((x,i)=>Math.abs(curve.y[i]-100/(1+(x/expected.Demand_alpha_FR)**expected.Demand_beta_FR))<1e-8),oldFitAbsent:restored.m.PRExp_alpha_FR===undefined};
   });
   assert.deepEqual(actual.metrics.slice(0,3),[6,4.5,6]);
   assert.ok(actual.metrics.slice(3).every(Number.isFinite));
   assert.deepEqual(actual.metrics,actual.expected);
   assert.deepEqual(actual.restored,actual.expected);
   assert.deepEqual(actual.old,actual.expected);
   assert.equal(actual.legacyDataset,'PRExp');
   assert.ok(actual.curveMatches&&actual.oldFitAbsent);
   await page.locator('#analysisDownloads > summary').click();
   await page.locator('#metricsCSV').waitFor({state:'visible'});
   const [downloaded]=await Promise.all([page.waitForEvent('download'),page.locator('#metricsCSV').click()]);const download=Promise.resolve(downloaded);
   const file=await download;await file.saveAs('test-results/prexp-metrics.csv');
   const csv=await readFile('test-results/prexp-metrics.csv','utf8');assert.ok(csv.includes('Demand_alpha_FR')||csv.includes('Demand alpha')||csv.includes('Alpha'));
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Mobile session filename remains accessible without page overflow',async()=>{
  const {page,context}=await fresh(360,844);
  try{
   const name='a'.repeat(120)+'.json';
   await page.evaluate(name=>{files=[parse('mobile.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1')];demoMode=false;lastDatasetSessionName=name;updateDatasetButtons()},name);
   const width=await page.evaluate(()=>{const filename=$('activeSessionFilename'),label=$('activeSessionName'),save=$('saveSession').getBoundingClientRect(),auto=$('projectAutosave').getBoundingClientRect();return {visibleFilename:filename.clientWidth,inSessionRow:!!label.closest('.beta-nav-row')&&!label.closest('button'),inViewport:label.getBoundingClientRect().left>=0&&label.getBoundingClientRect().right<=document.documentElement.clientWidth+2,autoBeforeSave:auto.right<=save.left,hasOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2}});
   assert.ok(width.visibleFilename>0&&width.inSessionRow&&width.inViewport&&width.autoBeforeSave&&!width.hasOverflow,JSON.stringify(width));
   assert.equal(await page.locator('#activeSessionFilename').textContent(),name);
   const sessionTitle=await page.locator('#activeSessionName').getAttribute('title');
   advisory('Session tooltip wording',()=>assert.equal(sessionTitle,'Current session: '+name));
   assert.equal(await page.locator('#activeSessionName').getAttribute('tabindex'),'0');
  }finally{await context.close()}
 });
 await check('Recovery saves reuse recordings only for the same persisted dataset',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    const f=parse('recovery.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1');
    files=[f];selectedProtocol='FR1';await rememberDataset();
    const originalId=currentDatasetId,original=IDBObjectStore.prototype.put;let rawWrites=0;
    IDBObjectStore.prototype.put=function(value,key){if(key==='recordings')rawWrites++;return original.call(this,value,key)};
    try{
     const snapshot=sessionSnapshot(),blob=sessionJSONBlob(snapshot),expected=JSON.stringify(snapshot),actual=await blob.text();
     const sameJSON=actual===expected&&blob.size===new Blob([expected]).size;
     const sameSize=recordingJSONSize(snapshot.recordings)===new Blob([JSON.stringify(snapshot.recordings)]).size;
     f.meta.Group='edited';await rememberDataset('test.json',blob.size,null);
     const saved=await readDatasetState(),reused=rawWrites===0&&currentDatasetId!==originalId&&saved.rawRecordingId===originalId&&saved.meta[0].meta.Group==='edited';
     const reusedId=currentDatasetId;
     f.meta.Group='edited again';rememberMetadata();await datasetQueue;
     const updated=await readDatasetState(),pointerKept=updated.rawRecordingId===originalId&&updated.meta[0].meta.Group==='edited again';
     await datasetTransaction('readwrite',store=>{store.put({id:'other-tab',recordings:[]},'recordings');store.put({id:'other-tab'},'state')});
     await rememberDataset('test.json',blob.size,null);
     const restored=await datasetTransaction('readonly',(store,done)=>{const a=store.get('recordings'),b=store.get('state');b.onsuccess=()=>done([a.result,b.result])});
     const recovered=rawWrites===2&&restored[0].id===restored[1].id&&restored[0].recordings[0].name==='recovery.csv';
     f.name='renamed.csv';await rememberDataset('test.json',blob.size,null);
     const changed=rawWrites===3&&currentDatasetId!==reusedId;
     return {sameJSON,sameSize,reused,pointerKept,recovered,changed};
    }finally{IDBObjectStore.prototype.put=original}
   });
   assert.deepEqual(result,{sameJSON:true,sameSize:true,reused:true,pointerKept:true,recovered:true,changed:true});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Local session overwrite requires a known origin',async()=>{
  const {page,context,errors}=await fresh();
  const name='same-name.json',copy='imported-copy.json';
  try{
   await page.getByRole('heading',{name:'Recent sessions',exact:true}).waitFor();
   await page.getByRole('button',{name:'Import session',exact:true}).waitFor();
   const payload=await page.evaluate(async name=>{
    const make=filename=>{const f=parse(filename,'DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1');files=[f];selectedProtocol='FR1';return JSON.stringify(sessionSnapshot())};
    const blob=new Blob([make('original.csv')],{type:'application/json'});
    await datasetTransaction('readwrite',store=>store.put({name,blob,modified:Date.now(),size:blob.size,count:1},sessionPrefix+name));
    await refreshRecentSessions();
    const imported=make('imported.csv');files=[];return imported;
   },name);
   const stored=filename=>page.evaluate(async filename=>{const e=(await sessionCacheEntries()).find(e=>e.name===filename);return e?JSON.parse(await e.blob.text()).recordings[0].name:null},filename);
   await page.locator('#vizInput').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(payload)});
   await page.waitForFunction(name=>lastDatasetSessionName===name&&!datasetBusy,name);
   assert.equal(await page.evaluate(()=>lastDatasetSessionOrigin),null);
   assert.equal(await page.locator('#activeSessionName').getAttribute('title'),'Current session: '+name);
   assert.equal(await page.locator('#activeSessionFilename').textContent(),name);
   const saveLabel=await page.locator('#saveSession').textContent();
   advisory('Save button wording',()=>assert.equal(saveLabel,'Save'));
   assert.equal(await page.locator('#projectAutosave').isChecked(),true);
   await page.locator('#saveSession').click();
   const dialog=page.getByRole('dialog',{name:'Save session'});
   await dialog.getByRole('button',{name:'Rename',exact:true}).waitFor();
   assert.equal(await dialog.getByRole('button',{name:'Overwrite',exact:true}).count(),0);
   await dialog.getByRole('button',{name:'Rename',exact:true}).click();
   await page.locator('dialog.app-dialog input').fill(copy);await page.locator('dialog.app-dialog').getByRole('button',{name:'Save',exact:true}).click();
   await page.waitForFunction(copy=>lastDatasetSessionName===copy&&lastDatasetSessionOrigin?.location==='browser',copy);
   assert.equal(await stored(name),'original.csv');
   assert.equal(await stored(copy),'imported.csv');
   await tab(page,'Upload');
   await page.locator('.session-open-link').filter({hasText:name}).click();
   await page.getByRole('dialog',{name:'Load saved session?'}).getByRole('button',{name:'Load session',exact:true}).click();
   await page.waitForFunction(name=>lastDatasetSessionName===name&&lastDatasetSessionOrigin?.location==='browser'&&!datasetBusy,name);
   await page.evaluate(()=>{files[0].name='edited-original.csv'});
   await page.locator('#saveSession').click();
   const overwrite=dialog.getByRole('button',{name:'Overwrite',exact:true});
   await overwrite.click();await dialog.waitFor({state:'hidden'});
   assert.equal(await stored(name),'edited-original.csv');
   assert.equal(await stored(copy),'imported.csv');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Autosave does not overwrite a newer edit in another tab',async()=>{
  const {page:a,context,errors}=await fresh(),name='autosave-race.json';
  try{
   const b=await context.newPage();await b.goto(base);
   await a.evaluate(async name=>{
    const f=parse('toy.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1');
    f.meta.Group='A';f.meta.Exclude='0';files=[f];selectedProtocol='FR1';view='Meal Initiation';
    const blob=new Blob([JSON.stringify(sessionSnapshot())]);files=[];view='Data Selection';
    await datasetTransaction('readwrite',store=>store.put({name,blob,modified:1,size:blob.size,count:1},sessionPrefix+name));
    await refreshRecentSessions();
   },name);
   await b.evaluate(()=>refreshRecentSessions());
   for(const p of [a,b]){
    assert.equal(await p.locator('#projectAutosave').isChecked(),true);
    await p.locator('#recentSessionList .session-open-link').filter({hasText:name}).click();
    await p.waitForFunction(n=>lastDatasetSessionName===n&&!datasetBusy,name);
    assert.equal(await p.evaluate(()=>projectAutosaveTimer),null);
    await p.evaluate(()=>runProjectAutosave());
   }
   const read=(n=name)=>a.evaluate(async n=>{
    const e=(await sessionCacheEntries()).find(x=>x.name===n),s=JSON.parse(await e.blob.text());
    return [e.modified,s.view,s.state.meta[0].meta.Group,s.state.meta[0].meta.Exclude,e.revision??null];
   },n);
   assert.deepEqual(await read(),[1,'Meal Initiation','A','0',null]);
   await tab(a,'Key');await tab(b,'Key');
   await a.getByRole('checkbox',{name:'Exclude toy.csv',exact:true}).check();
   assert.equal(await a.evaluate(()=>projectAutosaveTimer!=null),true);
   const editGroup=async(p,value)=>{const group=p.getByRole('textbox',{name:'Group toy.csv',exact:true});await group.fill(value);await group.press('Tab')};
   await editGroup(b,'B');
   // Force both queued saves now, against the same initial revision and store.
   await Promise.all([a.evaluate(()=>runProjectAutosave()),b.evaluate(()=>runProjectAutosave())]);
   const who=async p=>(await p.locator('#projectAutosaveStatus').textContent()).includes('Newer save found');
   const loserA=await who(a),loserB=await who(b);
   assert.notEqual(loserA,loserB);
   const first=await read(),winner=loserA?b:a,loser=loserA?a:b;
   assert.deepEqual(first.slice(2,4),loserA?['B','0']:['A','1']);
   assert.ok(first[4]);
   await editGroup(winner,'Winner');await winner.evaluate(()=>runProjectAutosave());
   const second=await read();assert.equal(second[2],'Winner');assert.notEqual(second[4],first[4]);
   await loser.evaluate(()=>runProjectAutosave());assert.deepEqual(await read(),second);
   await loser.locator('#saveSession').click();
   const dialog=loser.getByRole('dialog',{name:'Save session'});
   assert.equal(await dialog.getByRole('button',{name:'Overwrite',exact:true}).count(),0);
   await dialog.getByRole('button',{name:'Rename',exact:true}).click();
   await loser.locator('dialog.app-dialog input').fill('autosave-copy.json');await loser.locator('dialog.app-dialog').getByRole('button',{name:'Save',exact:true}).click();
   await loser.waitForFunction(()=>lastDatasetSessionName==='autosave-copy.json');
   assert.deepEqual((await read('autosave-copy.json')).slice(2,4),loserA?['A','1']:['B','0']);
   assert.deepEqual(await read(),second);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Session listing cache verifies identity, metadata and retries failed reads',async()=>{
  const {page,context}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    let reads=0;const original=folderSessionCount;
    folderSessionCount=async file=>{reads++;return file.count};
    const handle=id=>({id,isSameEntry:async other=>other.id===id});
    const file=(size=80,lastModified=100,count=2)=>({size,lastModified,count});
    try{
     const first=await folderSessionListingEntry(handle(1),file(),null);
     const warm=await folderSessionListingEntry(handle(1),file(),first);
     const warmReads=reads;
     const modified=await folderSessionListingEntry(handle(1),file(80,101,3),warm);
     const resized=await folderSessionListingEntry(handle(1),file(81,101,4),modified);
     const replacement=await folderSessionListingEntry(handle(2),file(81,101,5),resized);
     const failed=await folderSessionListingEntry(handle(2),file(81,102,null),replacement);
     const retry=await folderSessionListingEntry(handle(2),file(81,102,6),failed);
     const folder={},cache=folderSessionListingCache(folder);cache.entries.set('a.json',retry);
     forgetFolderSessionListing(folder,'a.json');
     return {warmReads,counts:[first.count,warm.count,modified.count,resized.count,replacement.count,failed,retry.count],reads,invalidated:!cache.entries.has('a.json')&&cache.revision===1,isolated:folderSessionListingCache({}).entries.size===0};
    }finally{folderSessionCount=original}
   });
   assert.deepEqual(result,{warmReads:1,counts:[2,2,3,4,5,null,6],reads:6,invalidated:true,isolated:true});
  }finally{await context.close()}
 });
 await check('Session folders ignore unrelated JSON and protect files from replacement or stale deletion',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.getByText('No named sessions saved yet.',{exact:true}).waitFor({state:'attached'});
   const supported=await page.evaluate(async()=>{
    if(!navigator.storage?.getDirectory)return false;
    const folder=await navigator.storage.getDirectory();if(!folder.queryPermission)return false;
    sessionFolder=folder;
    const file=parse('folder-test.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1');
    files=[file];selectedProtocol='FR1';
    const valid=JSON.stringify(sessionSnapshot());
    for(const [name,body] of [['valid.json',valid],['legacy.viz',valid],['unrelated.json','{"notes":"keep me"}'],['broken.json','{"incomplete":']]){
     await writeSessionFile(folder,name,new Blob([body]));
    }
    await refreshRecentSessions();updateDatasetButtons();return true;
   });
   if(engine==='chromium')assert.ok(supported);
   if(!supported)return; // Firefox does not expose this folder permission API.
   const list=page.locator('#recentSessionList');
   const open=name=>list.locator('button[title="Open '+name+'"]');
   assert.equal(await open('valid.json').count(),1);
   assert.equal(await open('legacy.viz').count(),1);
   assert.equal(await open('unrelated.json').count(),0);
   assert.equal(await open('broken.json').count(),0);

   // A second directory scan must not parse either unchanged supported file.
   // Invalid/unreadable files are intentionally retried.
   const reads=await page.evaluate(async()=>{
    const original=folderSessionCount,reads=[];
    folderSessionCount=async file=>{reads.push(file.name);return original(file)};
    try{await refreshRecentSessions();return reads.sort()}finally{folderSessionCount=original}
   });
   assert.deepEqual(reads,['broken.json','unrelated.json']);

   const prompt=page.locator('dialog.app-dialog');
   await page.locator('#saveSession').click();
   await prompt.locator('input').fill('unrelated.json');
   await prompt.getByRole('button',{name:'Save',exact:true}).click();
   await page.getByText(/filename belongs to a file that is not a supported FEDViz session/).waitFor();
   await prompt.getByRole('button',{name:'OK',exact:true}).click();
   const read=name=>page.evaluate(async name=>(await (await sessionFolder.getFileHandle(name)).getFile()).text(),name);
   assert.equal(await read('unrelated.json'),'{"notes":"keep me"}');

   await page.locator('#saveSession').click();
   await prompt.locator('input').fill('valid.json');
   await prompt.getByRole('button',{name:'Save',exact:true}).click();
   await page.getByText('Replace existing session valid.json?',{exact:true}).waitFor();
   await prompt.getByRole('button',{name:'OK',exact:true}).click();
   await page.waitForFunction(()=>lastDatasetSessionName==='valid.json');
   assert.equal(JSON.parse(await read('valid.json')).format,'FEDViz-session');

   // External edits while a confirmation is open must not be deleted by a stale row.
   const row=open('valid.json').locator('../..');
   await row.getByRole('button',{name:'Delete',exact:true}).evaluate(el=>el.click());
   await page.getByText('Delete valid.json from the selected folder? Currently loaded data will remain open.').waitFor();
   await page.evaluate(()=>writeSessionFile(sessionFolder,'valid.json',new Blob(['{"external":"keep me"}'])));
   await prompt.getByRole('button',{name:'OK',exact:true}).click();
   await page.getByText(/No file was deleted/).waitFor();
   assert.equal(await read('valid.json'),'{"external":"keep me"}');

   await open('legacy.viz').evaluate(el=>el.click());
   await prompt.getByRole('button',{name:'Load session',exact:true}).click();
   await page.waitForFunction(()=>lastDatasetSessionName==='legacy.viz'&&!datasetBusy);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Folder autosave detects a file changed outside the app',async()=>{
  const {page,context,errors}=await fresh();
  try{
   // The private test origin provides real browser file handles, without a picker or user files.
   const result=await page.evaluate(async()=>{
    if(!navigator.storage?.getDirectory)return null;
    const folder=await navigator.storage.getDirectory(),name='folder-autosave.json';
    const f=parse('folder.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1');
    f.meta.Group='A';files=[f];selectedProtocol='FR1';
    const initial=sessionSnapshot();
    await writeSessionFile(folder,name,new Blob([JSON.stringify(initial)]));
    const handle=await folder.getFileHandle(name),file=await handle.getFile();
    files=[];await loadVizSession(file,null,name,{location:'folder',folder,revision:await folderSessionRevision(file)});
    const permission=typeof folder.queryPermission==='function';
    if(!permission)return null;
    files[0].meta.Group='Local';rememberMetadata();await runProjectAutosave();
    const first=JSON.parse(await (await handle.getFile()).text()).state.meta[0].meta.Group;
    initial.state.meta[0].meta.Group='External';
    await writeSessionFile(folder,name,new Blob([JSON.stringify(initial)]));
    files[0].meta.Group='Stale';rememberMetadata();await runProjectAutosave();
    return [first,JSON.parse(await (await handle.getFile()).text()).state.meta[0].meta.Group,$('projectAutosaveStatus').textContent];
   });
   if(engine==='chromium')assert.ok(result);
   if(result){assert.deepEqual(result.slice(0,2),['Local','External']);assert.match(result[2],/Newer save found/);}
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Mixed Bandit pooling must be confirmed for each loaded session',async()=>{
  const {page,context,errors}=await fresh();
  const saveB='cohort-b.json';
  try{
   const payload=await page.evaluate(async saveB=>{
    function make(id){
     const t=Date.UTC(2025,0,1,18),lines=['DateTime,Event,Session_Type,Prob_left,Prob_right,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count'];
     for(let j=0;j<36;j++){const left=j<18;lines.push([new Date(t+j*60000+1000).toISOString().slice(0,19),left?'Left':'Right','Bandit',left?100:20,left?0:80,Math.min(18,j+1),Math.max(0,j-17),j,j%18].join(','))}
     files=[parse(id+'.csv',lines.join('\n'))];selectedProtocol=recordingProtocol(files[0]);Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});page=0;view='Analysis';return JSON.stringify(sessionSnapshot());
    }
    const A=make('cohort-a'),B=make('cohort-b');files=[];selectedProtocol='';
    const blob=new Blob([B],{type:'application/json'});
    await datasetTransaction('readwrite',store=>store.put({name:saveB,blob,modified:Date.now(),size:blob.size,count:1},sessionPrefix+saveB));
    await refreshRecentSessions();
    return A;
   },saveB);
   const state=p=>p.evaluate(()=>({name:files[0].name,failures:failures(files[0]),analyzed:analyzed().map(f=>f.name)}));
   const openB=async p=>{const replacing=await p.evaluate(()=>!!files.length);await p.locator('#recentSessionList .session-open-link').filter({hasText:saveB}).click();if(replacing)await p.getByRole('dialog',{name:'Load saved session?'}).getByRole('button',{name:'Load session',exact:true}).click();await p.waitForFunction(n=>lastDatasetSessionName===n&&!datasetBusy,saveB);return state(p)};
   await page.locator('#vizInput').setInputFiles({name:'cohort-a.json',mimeType:'application/json',buffer:Buffer.from(payload)});
   await page.waitForFunction(()=>lastDatasetSessionName==='cohort-a.json'&&!datasetBusy);
   await page.getByRole('button',{name:'Allow pooling mixed schedules'}).click();
   await page.locator('dialog.app-dialog').getByRole('button',{name:'OK',exact:true}).click();
   await page.waitForFunction(()=>approvedMixed.has(selectedProtocol));
   assert.deepEqual((await state(page)).analyzed,['cohort-a.csv']);
   await page.locator('#recentSessionList .session-open-link').filter({hasText:saveB}).click();
   await page.getByRole('dialog',{name:'Load saved session?'}).getByRole('button',{name:'Cancel',exact:true}).click();
   await page.getByRole('dialog',{name:'Load saved session?'}).waitFor({state:'hidden'});
   assert.deepEqual((await state(page)).analyzed,['cohort-a.csv'],'Cancel must not clear the current approval');
   const reused=await openB(page),clean=await context.newPage();
   await clean.goto(base);const freshResult=await openB(clean);
   assert.deepEqual(reused,freshResult);
   assert.deepEqual(reused,{name:'cohort-b.csv',failures:['Mixed reward schedule requires confirmation'],analyzed:[]});
   await page.getByRole('button',{name:'Allow pooling mixed schedules'}).waitFor();
   await page.getByRole('button',{name:'Allow pooling mixed schedules'}).click();
   await page.locator('dialog.app-dialog').getByRole('button',{name:'OK',exact:true}).click();
   await page.waitForFunction(()=>approvedMixed.has(selectedProtocol));
   assert.deepEqual((await state(page)).analyzed,['cohort-b.csv']);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Discovery settings survive session and recovery snapshots',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    const expected={task:'FR1',metric:'FR1 · Total_pellets',scope:'within',field:'Sex',adjustField:'Genotype',allowInferred:false};
    restoreDiscoveryPreferences(expected);
    const session=sessionSnapshot(),recovery=metadataSnapshot('test');
    resetCrossTaskDatasetState();restorePreferences(session.preferences);
    const named=discoveryPreferenceSnapshot();
    resetCrossTaskDatasetState();restoreDiscoveryPreferences(recovery.discovery);
    return {expected,named,recovered:discoveryPreferenceSnapshot()};
   });
   assert.deepEqual(result.named,result.expected);assert.deepEqual(result.recovered,result.expected);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Discovery adjusts for Genotype using only labels from contributing tasks',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const snapshot=await page.evaluate(()=>{
    files=Array.from({length:12},(_,i)=>['FR1','Free'].map(protocol=>{
     const genotype=i<6?'WT':'Het',pellets=(i<6?5:65)+[-2,-1,0,0,1,2][i%6],pokes=(i<6?6:66)+[1,-2,1,1,-2,1][i%6];
     const rows=['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count','2025-01-01 18:00:00,Startup,'+protocol+',0,0'];
     const ts=k=>new Date(Date.UTC(2025,0,1,18,0,k)).toISOString().slice(0,19);
     for(let k=1;k<=pokes;k++)rows.push([ts(k),'Left',protocol,k,0].join(','));
     for(let k=1;k<=pellets;k++)rows.push([ts(pokes+k),'Pellet',protocol,pokes,k].join(','));
     rows.push(['2025-01-02 18:00:00','Left',protocol,pokes+1,pellets].join(','));
     const f=parse(protocol+i+'.csv',rows.join('\n'));
     f.meta={...f.meta,Mouse_ID:'mouse'+i,Genotype:protocol==='Free'?'Other':genotype,Group:protocol==='Free'?'Other':'Baseline'};
     return f;
    })).flat();
    selectedProtocol='FR1';Object.assign(qc,qcDefaults,{pellets:0,hours:0,switches:0});
    Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,mode:'All data'});
    const out=JSON.stringify(sessionSnapshot());files=[];return out;
   });
   await page.locator('#vizInput').setInputFiles({name:'discovery-groups.json',mimeType:'application/json',buffer:Buffer.from(snapshot)});
   await page.waitForFunction(()=>lastDatasetSessionName==='discovery-groups.json'&&!datasetBusy);
   if(!await page.evaluate(()=>betaTestingEnabled)){await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}
   await tab(page,'Cross-task');
   await page.locator('#crossAnchorTask').selectOption('FR1');
   await page.locator('#crossAnchorMetric').selectOption('FR1 · Total_pellets');
   await page.locator('#discScope').selectOption('within');
   await page.locator('#discLimit').selectOption('all');
   const card=page.locator('.discovery-card[data-metric="FR1 · Total_pokes"]');
   await card.locator('.discovery-p').filter({hasText:'significant'}).waitFor();
   const before=await card.locator('.discovery-p').textContent();
   await page.locator('#discGroupField').selectOption('Genotype');
   await page.waitForFunction(()=>{const plot=document.querySelector('.discovery-card[data-metric="FR1 · Total_pokes"] .js-plotly-plot');return plot?.data?.filter(x=>x.mode==='markers').map(x=>x.name+':'+x.x.length).sort().join(',')==='Het:6,WT:6'});
   assert.equal(await card.locator('.discovery-p').textContent(),before);
   assert.match(await page.locator('#discGroupLegend').textContent(),/Het.*WT/);
   assert.doesNotMatch(await page.locator('#discGroupLegend').textContent(),/Conflicting/);
   await page.locator('#discScope').selectOption('across');
   await page.waitForFunction(()=>{const plot=document.querySelector('.discovery-card[data-metric="FREE_FEED · Total_pellets"] .js-plotly-plot');return plot?.data?.some(x=>x.name==='Conflicting labels'&&x.x.length===12)});
   await page.locator('#discScope').selectOption('within');
   await page.locator('#discAdjustField').selectOption('Genotype');
   await card.locator('.discovery-p').filter({hasText:'Adjusted p = 1.000'}).waitFor();
   const csv=await page.evaluate(()=>{const old=save;try{let rows;save=(_,r)=>{rows=r};$('discExport').click();return rows.find(r=>r.Metric_X==='FR1 · Total_pokes')}finally{save=old}});
   assert.equal(csv.Adjusted_for,'Genotype');assert.equal(csv.n,12);assert.equal(csv.Permutation_blocks,2);
   assert.equal(csv.Mice_omitted_for_adjustment,0);assert.ok(Math.abs(csv.r)<1e-9);
   await page.locator('#discScope').selectOption('across');
   await page.getByText(/^No relationships can be tested after adjusting for Genotype/).waitFor();
   await page.locator('#discScope').selectOption('within');
   await page.locator('#discAdjustField').selectOption('Group');
   await page.getByText(/^No relationships can be tested after adjusting for Group/).waitFor();
   await page.locator('#discAdjustField').selectOption('');
   await card.locator('.discovery-p').filter({hasText:'significant'}).waitFor();
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Bandit recording counts exclude empty windows but retain recorded zeroes',async()=>{
  for(const variant of ['time','blocks']){
   const {page,context,errors}=await fresh();
   try{
    const buf=await page.evaluate(variant=>{
   const file=(name,hasChoices)=>{
    const head='DateTime,Event,Session_Type,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count,High_Prob_Poke,Prob_Left,Prob_Right';
    const data=[[0,'Startup',0,0,0,0,'Left'],[10,'Status',0,0,0,0,'Left']];
    if(variant==='blocks'){
     data.push([3601,'Left',1,0,0,0,'Left'],[3602,'Pellet',1,0,1,1,'Left']);
     if(hasChoices)data.push([7201,'Right',1,1,1,0,'Right'],[7202,'Pellet',1,1,2,1,'Right']);
    }else{
     const hour=hasChoices?1:5;
     data.push([hour*3600+1,'Left',1,0,0,0,'Left'],[hour*3600+2,'Pellet',1,0,1,1,'Left']);
    }
    data.push([7*3600+(hasChoices?9:13),'Status',1,0,1,1,'Left']);
    const csv=[head,...data.map(([sec,e,l,r,p,b,side])=>[new Date(Date.UTC(2025,0,1,18,0,sec)).toISOString().slice(0,19),e,'Bandit100',l,r,p,b,side,side==='Left'?100:0,side==='Right'?100:0].join(','))].join('\n');
    const f=parse(name,csv);f.meta={...f.meta,Mouse_ID:name,Group:hasChoices?'A':'B'};return f;
   };
   files=[file('a.csv',true),file('b.csv',false)];selectedProtocol=recordingProtocol(files[0]);
   Object.assign(qc,qcDefaults);banditSwitchMin=0;
   Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,requireFull:false,mode:variant==='time'?'Time':'All data',timeEdge:variant==='time'?'First':null,timeN:4,timeMin:0,omitFinalBlock:variant==='blocks'});
   const s=JSON.stringify(sessionSnapshot());files=[];return s;
    },variant);
    await page.locator('#vizInput').setInputFiles({name:variant+'.json',mimeType:'application/json',buffer:Buffer.from(buf)});
    await page.waitForFunction(v=>lastDatasetSessionName===v+'.json'&&!datasetBusy,variant);
    const expected=variant==='blocks'?1:2;
    await tab(page,'Data Selection');
    assert.equal(await page.locator('#sliceCounts').textContent(),expected+' of 2 recordings included');
    assert.match(await page.locator('#shortCount').textContent(),variant==='blocks'?/no usable data after block omission/:/no choices.*Kept for totals/);
    await tab(page,'Analysis');
    assert.match(await page.locator('#cohortStrip').textContent(),new RegExp(expected+' / 2 recordings'));
    if(variant==='time'){
     assert.match(await page.locator('#cohortStrip').textContent(),/1 with no choices/);
     const plotted=await page.evaluate(()=>{
      const find=k=>document.querySelector('#body [data-help-metric="'+k+'"]')?.data?.filter(t=>t.mode==='markers').flatMap(t=>t.y);
      return {pellets:find('Total_pellets'),accuracy:find('Accuracy')};
     });
     assert.ok(plotted.pellets?.includes(0),'Recorded zero is plotted');
     assert.equal(plotted.accuracy?.length,1,'Zero-choice recording cannot contribute accuracy');
    }
    const csv=async id=>{
     const pending=page.waitForEvent('download');await page.locator('#'+id).evaluate(b=>b.click());
     const raw=await readFile(await (await pending).path(),'utf8');
     return page.evaluate(raw=>Papa.parse(raw,{header:true,skipEmptyLines:true}).data.map(r=>[r.filename,r.Total_pellets,r.Accuracy]),raw);
    };
    const fromAnalysis=await csv('metricsCSV');
    assert.equal(fromAnalysis.length,expected);
    if(variant==='time')assert.deepEqual(fromAnalysis.find(r=>r[0]==='b.csv'),['b.csv','0','']);
    await tab(page,'Stats');assert.deepEqual(await csv('statsMetricsOut'),fromAnalysis);
    if(variant==='time')assert.deepEqual(await page.evaluate(()=>{const prev=qc.pellets;qc.pellets=1;const kept=analyzed().map(f=>f.name);qc.pellets=prev;return kept}),['a.csv']);
    await tab(page,'Quality Control');
    await page.locator('#excludePanel label[title="a.csv"] input').check();
    await page.locator('#excludePanel label[title="b.csv"] input').check();
    await tab(page,'Analysis');
    const reasons=await page.locator('#body li').allTextContents();
    assert.ok(reasons.includes(expected+' of 2 — Manually excluded'),JSON.stringify(reasons));
    if(variant==='blocks')assert.ok(reasons.includes('1 of 2 — Data selection: no data remain after incomplete-block trimming'),JSON.stringify(reasons));
    else assert.equal(reasons.length,1,JSON.stringify(reasons));
    await page.getByRole('button',{name:'Review quality control'}).click();
    await page.locator('#excludePanel').waitFor({state:'visible'});
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('Discovery uses task defaults before the task is visited',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const session=await page.evaluate(()=>{
    const t=Date.UTC(2025,0,1,18),hour=3600000;
    files=Array.from({length:8},(_,i)=>['FR1','Free'].map(task=>{
     const events=[[t-hour,'Startup']];
     if(task==='Free')for(let k=0;k<=i;k++)events.push([t-hour+1000*(k+1),'Pellet']);
     for(let k=0;k<(task==='Free'?2:i+3);k++)events.push([t+hour+(k+1)*1000,'Pellet']);
     events.push([t+4*hour+1000,'Left'],[t+29*hour,'Status']);
     const header='DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count';
     const data=[header,...events.map(([stamp,event],i)=>[new Date(stamp).toISOString().slice(0,19),event,task,i,i].join(','))].join('\n');
     const f=parse(task+i+'.csv',data);f.meta={...f.meta,Group:'G',Mouse_ID:'M'+i};return f;
    })).flat();
    selectedProtocol='FR1';Object.assign(qc,qcDefaults);
    Object.assign(slice,sliceDefaults,{syncMode:'ClockTime',syncMinute:1080,syncManual:false,mode:'All data'});
    const out=JSON.stringify(sessionSnapshot());files=[];return out;
   });
   await page.locator('#vizInput').setInputFiles({name:'discovery-defaults.json',mimeType:'application/json',buffer:Buffer.from(session)});
   await page.waitForFunction(()=>lastDatasetSessionName==='discovery-defaults.json'&&!datasetBusy);
   if(!await page.evaluate(()=>betaTestingEnabled)){await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}
   const inspect=()=>page.evaluate(()=>{
    const d=crossTaskCollect(),m='FREE_FEED · Total_pellets';
    return {totals:d.rows.map(r=>r.v[m]),saved:savedProtocolSettings('FREE_FEED')?.slice?.syncMode??null,pair:anchorCorrelations(d,'FR1 · Total_pellets',5,'across').find(p=>p.b===m)?.fit.r2??null};
   });
   const task=async name=>{const n=name;const target=()=>page.locator('#protocolTicks button').filter({hasText:n});if(await target().getAttribute('aria-pressed')!=='true')await target().click();for(const label of await page.locator('#protocolTicks button[aria-pressed="true"]').allTextContents()){if(!label.includes(n))await page.locator('#protocolTicks button').filter({hasText:label}).click();}await page.waitForFunction(name=>selectedProtocol===name,name);};
   await tab(page,'Cross-task');
   assert.deepEqual(await inspect(),{totals:Array(8).fill(2),saved:null,pair:null});
   await tab(page,'Data Selection');await task('FREE_FEED');await task('FR1');
   await tab(page,'Cross-task');assert.deepEqual(await inspect(),{totals:Array(8).fill(2),saved:'ClockTime',pair:null});
   await tab(page,'Data Selection');await task('FREE_FEED');await page.locator('#sliceSync').uncheck();await task('FR1');
   await tab(page,'Cross-task');const manual=await inspect();
   assert.deepEqual(manual.totals,[3,4,5,6,7,8,9,10]);assert.equal(manual.saved,'None');assert.ok(manual.pair>.999);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('ZIP Key matching never substitutes an unrelated explicit path',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const zip=await page.evaluate(async()=>{
    const z=new JSZip();z.file('HFD/M1.csv','DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:00,Startup,FR1,0,0\n2025-01-01 18:00:01,Left,FR1,1,0\n2025-01-01 18:00:02,Pellet,FR1,1,1\n2025-01-01 18:05:00,Status,FR1,1,1');
    return Array.from(await z.generateAsync({type:'uint8array'}));
   });
   await page.locator('#fileInput').setInputFiles({name:'partial-study.zip',mimeType:'application/zip',buffer:Buffer.from(zip)});
   await page.waitForFunction(()=>files.length===1&&!datasetBusy&&!importInProgress());
   const importKey=async(name,body)=>{
    const csv='Filename,Mouse_ID,Group,Exclude\n'+body;
    await page.locator('#keyInput').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(csv)});
    await page.waitForFunction(n=>keyMsg===n,name);
    return page.evaluate(()=>{const f=files[0];return [f.name,f.status,f.meta.Group,f.meta.Mouse_ID,excludedFile(f)]});
   };
   const path='partial-study.zip/HFD/M1.csv';
   const wrong=await importKey('wrong-path.csv','Chow/M1.csv,Chow-99,Chow,1\n');
   assert.deepEqual(wrong.slice(0,3),[path,'Unmatched','']);assert.notEqual(wrong[3],'Chow-99');assert.equal(wrong[4],false);
   assert.deepEqual(await importKey('relative-path.csv','Chow/M1.csv,Chow-99,Chow,1\nHFD/M1.csv,HFD-01,HFD,0\n'),[path,'Matched','HFD','HFD-01',false]);
   assert.deepEqual(await importKey('qualified-path.csv','HFD/M1.csv,HFD-01,HFD,1\npartial-study.zip/HFD/M1.csv,HFD-02,HFD,0\n'),[path,'Matched','HFD','HFD-02',false]);
   assert.deepEqual(await importKey('basename.csv','M1.csv,Generic-01,Control,0\n'),[path,'Matched','Control','Generic-01',false]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Daily Analysis keeps boundary pellets on the same day and suppresses unsupported rates',async()=>{
  for(const extraStatus of [false,true]){
   const {page,context,errors}=await fresh();
   try{
    const csv=await page.evaluate(extraStatus=>{
     const t=Date.UTC(2025,0,1,18),h=3600000,rows=[[t,'Startup'],[t+h,'Pellet'],...Array.from({length:7},(_,i)=>[t+(i+1)*3*h,'Status']),[t+25*h,'Pellet'],...Array.from({length:7},(_,i)=>[t+(i+9)*3*h,'Status']),[t+48*h,'Pellet'],...(extraStatus?[[t+48*h+1000,'Status']]:[])];
     let count=0;
     return ['DateTime,Event,Session_Type,Pellet_Count',...rows.map(([stamp,event])=>[new Date(stamp).toISOString().slice(0,19),event,'Free',count+=+(event==='Pellet')].join(','))].join('\n');
    },extraStatus);
    await page.locator('#fileInput').setInputFiles({name:'daily-boundary.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await page.waitForFunction(()=>files.length===1&&!importInProgress());
    if(!await page.evaluate(()=>betaTestingEnabled)){await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}
    await tab(page,'Daily Analysis');
    await page.getByText(/less than 1 hour of coverage/).waitFor();
    const pending=page.waitForEvent('download');await page.locator('#metricsCSV').evaluate(b=>b.click());
    const raw=await readFile(await (await pending).path(),'utf8');
    const rows=await page.evaluate(csv=>Papa.parse(csv,{header:true,skipEmptyLines:true}).data,raw);
    assert.deepEqual(rows.map(r=>[Number(r.Day),Number(r.Total_pellets)]),[[1,1],[2,1],[3,1]]);
    assert.equal(Number(rows[2].Observed_hours),extraStatus?1/3600:0);
    assert.equal(rows[2].Pellets_per_hour,'');assert.match(rows[2].Rate_status,/less than 1 hour/);
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('FR1 keeps the clock anchor and saved dates restore exact cutoffs',async()=>{
  for(const mode of ['ClockTime','DateTime','DateTimeEnd']){
   const {page,context,errors}=await fresh();
   try{
    const session=await page.evaluate(mode=>{
     const make=(group,hour)=>{
      const data=['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count',`2025-01-01 ${hour}:00:00,Startup,FR1,0,0`,...(group==='Early'?['2025-01-01 19:00:00,Pellet,FR1,1,1']:[]),'2025-01-01 21:00:00,Pellet,FR1,2,2','2025-01-01 21:05:05,Left,FR1,3,2','2025-01-02 21:00:00,Pellet,FR1,4,3','2025-01-02 23:00:00,Left,FR1,5,3'];
      const f=parse(group+'.csv',data.join('\n'));f.meta={...f.meta,Mouse_ID:group,Group:group};return f;
     };
     files=[make('Early',17),make('Late',20)];selectedProtocol='FR1';
     Object.assign(qc,qcDefaults,{pellets:0,hours:0,switches:0});
     Object.assign(slice,sliceDefaults,{syncMode:mode==='ClockTime'?mode:'DateTime',syncMinute:1080,syncDay:mode==='ClockTime'?null:Date.UTC(2025,0,2)/86400000,syncManual:true,requireFull:mode==='DateTimeEnd',mode:mode==='DateTimeEnd'?'Time':'All data',timeEdge:mode==='DateTimeEnd'?'Last':null,timeN:24,timeMin:0});
     const out=JSON.stringify(sessionSnapshot());files=[];return out;
    },mode);
    await page.locator('#vizInput').setInputFiles({name:mode+'.json',mimeType:'application/json',buffer:Buffer.from(session)});
    await page.waitForFunction(mode=>lastDatasetSessionName===mode+'.json'&&!datasetBusy,mode);
    await tab(page,'Analysis');
    const snapshot=()=>page.evaluate(()=>({
     starts:$('fr1Pellets').data.filter(t=>t.showlegend!==false).map(t=>[t.name.split(' ')[0],t.x[t.y.findIndex(v=>v>0)],t.y[0],t.x[0],t.y.at(-1)]),
     totals:analyzed().map(f=>[f.name,...f.rows.filter(r=>r.e==='Pellet').map(r=>new Date(r.t).toISOString().slice(0,16))])
    }));
    const got=await snapshot();
    if(mode==='ClockTime'){
     const by=new Map(got.starts.map(([g,...x])=>[g,x]));
     assert.equal(by.get('Early')[0],1);assert.equal(by.get('Late')[0],3);assert.equal(by.get('Late')[1],0);
     await page.locator('#fr1Common').check();
     await page.waitForFunction(()=>$('fr1Pellets')?.data?.some(t=>t.showlegend!==false&&t.x.at(-1)===5));
     const common=await snapshot();assert.deepEqual(common.starts.map(row=>[row[0],row[1],row[3],row[4]]),[['Early',1,0,2],['Late',3,0,1]]);
     const byCSV=await page.evaluate(()=>{const prior=save;try{let rows;save=(_,r)=>{rows=r};saveMetricsExport();return rows.map(r=>[r.filename,r.FR1_common_duration_hours,r.FR1_common_duration_pellets,r.Total_pellets])}finally{save=prior}});
     assert.deepEqual(byCSV,[['Early.csv',5,2,3],['Late.csv',5,1,1]]);
    }else if(mode==='DateTime'){
     assert.ok(got.starts.every(row=>row[1]===3));
     assert.deepEqual(got.totals,[['Early.csv','2025-01-02T21:00'],['Late.csv','2025-01-02T21:00']]);
    }else{
     assert.deepEqual(got.totals,[['Early.csv','2025-01-01T19:00','2025-01-01T21:00'],['Late.csv','2025-01-01T21:00']]);
     assert.ok(got.starts.every(row=>row[3]<0));
    }
    if(mode!=='ClockTime'){
     await tab(page,'Data Selection');assert.match(await page.locator('#syncMinuteValue').textContent(),/2025-01-02 18:00/);
     if(mode==='DateTimeEnd')assert.equal(await page.evaluate(()=>slice.requireFull),true);
     await tab(page,'Analysis');assert.deepEqual((await snapshot()).totals,got.totals);
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('Relationship discovery remains visible with one task',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   if(!await page.evaluate(()=>betaTestingEnabled)){await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}
   const nav=page.locator('[data-tab="Cross-task"]');
   assert.ok(await nav.isVisible());
   await tab(page,'Cross-task');
   assert.ok(await page.locator('#crossAnchorMetric').isVisible());
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Relationship discovery outcome axes and selections stay with the loaded dataset',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const payload=await page.evaluate(()=>{
    function build(letter,flip){
     files=Array.from({length:12},(_,i)=>['FR1','Free'].map((protocol,j)=>{
      const n=3+(j&&flip?11-i:i),name=letter+'_'+protocol+'_'+i+'.csv';
      const lines=['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count','2025-01-01 18:00:00,Startup,'+protocol+',0,0'];
      for(let k=1;k<=n;k++)lines.push([new Date(Date.UTC(2025,0,1,18,k,5)).toISOString().slice(0,19),'Pellet',protocol,k,k].join(','));
      lines.push('2025-01-02 18:00:00,Right,'+protocol+','+n+','+n);
      const f=parse(name,lines.join('\n'));f.meta={...f.meta,Group:'A',Mouse_ID:letter+i};return f;
     })).flat();
     selectedProtocol='FR1';Object.assign(qc,qcDefaults,{pellets:0,hours:0,switches:0});
     Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,mode:'All data'});return JSON.stringify(sessionSnapshot());
    }
    const out=[build('A',false),build('B',true)];files=[];return out;
   });
   const input=async(p,i)=>p.locator('#vizInput').setInputFiles({name:'discovery-'+i+'.json',mimeType:'application/json',buffer:Buffer.from(payload[i])});
   const open=async(p,i)=>{
    await p.waitForFunction(i=>lastDatasetSessionName==='discovery-'+i+'.json'&&!datasetBusy,i);
    if(!await p.evaluate(()=>betaTestingEnabled)){await p.locator('#appSettings > summary').click();await p.locator('#betaTesting').click();await p.locator('#appSettings > summary').click();}
    await tab(p,'Cross-task');
   };
   const pellets=async p=>{await p.locator('#crossAnchorTask').selectOption('FR1');await p.locator('#crossAnchorMetric').selectOption('FR1 · Total_pellets');await p.locator('#discScope').selectOption('across');await p.locator('#discLimit').selectOption('all');};
   const card=p=>p.locator('.discovery-card[data-metric="FREE_FEED · Total_pellets"]');
   const plotR=async(p,sign)=>{
    await p.waitForFunction(sign=>{const el=document.querySelector('.discovery-card[data-metric="FREE_FEED · Total_pellets"] .js-plotly-plot');const line=el?.data?.find(t=>t.mode==='lines');return el?.layout?.title?.text==='R²=1.000 · n=12'&&el.layout.xaxis.title.text.includes('Total pellets')&&el.layout.yaxis.title.text.includes('Total pellets')&&line&&Math.sign(line.y[1]-line.y[0])===sign},sign);
   };
   await input(page,0);await open(page,0);await pellets(page);await plotR(page,1);
   assert.equal(await card(page).getByRole('button',{name:'Remove',exact:true}).count(),0);
   assert.match(await card(page).locator('.discovery-p').textContent(),/Adjusted p/);
   assert.match(await page.locator('#discWarning').textContent(),/by chance/);
   assert.match(await page.locator('#discTechnical').textContent(),/Group differences/);
   await page.locator('#discGroupField').selectOption('');await plotR(page,1);
   await page.locator('#discGroupField').selectOption('Group');await plotR(page,1);
   assert.equal(await page.locator('#discAdjustment').count(),0);
   await page.locator('#discInferred').uncheck();await plotR(page,1);await page.locator('#discInferred').check();await plotR(page,1);
   assert.ok(await page.locator('.discovery-card .js-plotly-plot').evaluateAll(plots=>plots.every(p=>p.getBoundingClientRect().right<=p.closest('.discovery-card').getBoundingClientRect().right+1)));
   assert.equal(await page.locator('#analysisFilters #crossAnchorMetric').count(),1);
   await page.locator('#discScope').selectOption('within');await page.waitForFunction(()=>!document.querySelector('.discovery-card[data-metric="FREE_FEED · Total_pellets"]')&&!document.getElementById('discExport').disabled);await page.locator('#discScope').selectOption('across');await plotR(page,1);
   await tab(page,'Upload');await input(page,1);
   const replacement=page.getByRole('dialog',{name:'Load saved session?'});
   await replacement.getByRole('button',{name:'Cancel',exact:true}).click();await replacement.waitFor({state:'hidden'});
   await tab(page,'Cross-task');
   await plotR(page,1);
   assert.equal(await page.locator('#crossAnchorMetric').inputValue(),'FR1 · Total_pellets');
   await tab(page,'Upload');await input(page,1);
   await replacement.getByRole('button',{name:'Load session',exact:true}).click();await open(page,1);
   await pellets(page);await plotR(page,-1);
   assert.match(await card(page).locator('.discovery-p').textContent(),/Adjusted p/);
   const clean=await context.newPage();await clean.goto(base);await input(clean,1);await open(clean,1);await pellets(clean);
   await plotR(clean,-1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Partial block help opens on tap and keyboard',async()=>{
  const {page,context,errors}=await fresh(390,844);
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Data Selection');
   await page.waitForFunction(()=>document.getElementById('selectionDurationHistogram')?.data?.length>0);
   assert.ok(!(await page.locator('#blockTrimNote').textContent()).includes('Incomplete blocks are kept'));
   const help=page.locator('.selection-block-options .meal-warning-help');await help.click();
   assert.ok(await page.locator('#inlineHelpDialog').isVisible());assert.match(await page.locator('#inlineHelpBody').textContent(),/Leave both unchecked/);
   await page.keyboard.press('Escape');await help.focus();await help.press('Enter');assert.ok(await page.locator('#inlineHelpDialog').isVisible());
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Filter exclusion popup shows filenames on hover and focus',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Data Selection');
   await page.evaluate(()=>{const f=selectedFiles()[0];Object.assign(slice,{mode:'Time',timeEdge:'First',trialEdge:null,timeN:100000,timeMin:100000,syncMode:'None',requireFull:false});slicer()});
   const trigger=page.locator('#shortCount .filter-exclusion-trigger').filter({hasText:'less usable data'});await trigger.hover();
   const popup=trigger.locator('.filter-exclusion-popup');assert.ok(await popup.isVisible());const filename=await page.evaluate(()=>selectedFiles()[0].name);assert.ok((await popup.textContent()).includes(filename));
   await trigger.focus();assert.ok(await popup.isVisible());assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Hover readout and click-to-open recording inspector',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   await tab(page,'Analysis');
   await page.waitForFunction(()=>document.getElementById('choiceHistory')?.data?.some(t=>t.fill==='tonexty'));
   const ribbons=await page.evaluate(()=>{const data=document.getElementById('choiceHistory').data;return data.filter(t=>t.showlegend===true).every(t=>{const group=data.filter(a=>a.legendgroup===t.legendgroup),lo=group[0],hi=group[1];return group.length===3&&hi.fill==='tonexty'&&!t.error_y&&t.y.every((m,i)=>lo.y[i]===null||lo.y[i]<=m&&m<=hi.y[i])})});
   assert.ok(ribbons,'Rewarded choice plot must display confidence ribbons instead of whiskers');
   await page.waitForFunction(()=>{const p=document.getElementById('preRevAccuracy');return p?._fedQuietHover&&p?._fedInspectHandler&&p.data?.some(t=>t.customdata?.some(v=>v?.fedRecording))});
   const result=await page.evaluate(()=>{
    const p=document.getElementById('preRevAccuracy'),trace=p.data.find(t=>t.customdata?.some(v=>v?.fedRecording)),i=trace.customdata.findIndex(v=>v?.fedRecording),point={data:trace,customdata:trace.customdata[i],y:trace.y[i],x:trace.x[i]},f=files.find(f=>f.name===point.customdata.fedRecording);
    const dialog=document.getElementById('recordingInspector'),id=String(f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop().replace(/\.csv$/i,''));
    p.emit('plotly_hover',{points:[point]});
    const hover=p._fedHoverNote.textContent,closed=!dialog.open,above=p._fedHoverNote.parentElement===p&&p._fedHoverNote.classList.contains('fed-hover-inplot')&&parseFloat(p._fedHoverNote.style.top)<p._fullLayout._size.t;
    p.emit('plotly_unhover',{});const cleared=p._fedHoverNote.textContent==='';
    p.emit('plotly_click',{points:[point]});
    return {hover,expected:id+' · '+Number(point.y.toPrecision(4)).toString(),closed,above,cleared,opened:dialog.open};
   });
   assert.equal(result.hover,result.expected);assert.ok(result.closed&&result.above&&result.cleared&&result.opened);
   await page.waitForSelector('#recordingInspectorPlot .js-plotly-plot');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Touch exploration retains readout without opening inspector',async()=>{
  const {page,context,errors}=await fresh(390,844);
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Analysis');
   await page.waitForFunction(()=>document.getElementById('preRevAccuracy')?.classList.contains('fed-touch-explore'));
   const result=await page.evaluate(()=>{
    const p=document.getElementById('preRevAccuracy'),target=p.querySelector('.draglayer .nsewdrag'),rect=p.getBoundingClientRect(),layout=p._fullLayout,coords=[];
    for(const [i,tr] of p._fullData.entries())for(const c of p.calcdata[i]||[]){const j=c.i??c.index;if(!tr.customdata?.[j]?.fedRecording)continue;const xa=layout.xaxis,ya=layout.yaxis,x=rect.left+xa._offset+xa.c2p(c.x),y=rect.top+ya._offset+ya.c2p(c.y);if(Number.isFinite(x)&&Number.isFinite(y)&&touchObservation(p,x,y,2))coords.push({x,y});}
    const first=coords[0],second=coords.find(c=>Math.hypot(c.x-first.x,c.y-first.y)>12);
    if(!target||!first||!second)throw Error('No separated touch targets');
    const send=(type,c)=>{const e=new Event(type,{bubbles:true,cancelable:true}),touch={identifier:1,clientX:c.x,clientY:c.y};Object.defineProperties(e,{changedTouches:{value:[touch]},touches:{value:type==='touchend'?[]:[touch]}});target.dispatchEvent(e)};
    const dialog=document.getElementById('recordingInspector');
    send('touchstart',first);send('touchmove',second);send('touchend',second);
    const note=p._fedHoverNote.textContent,closed=!dialog.open;p.emit('plotly_unhover',{});const retained=p._fedHoverNote.textContent===note;
    send('touchstart',first);send('touchend',first);
    return {note,closed,retained,opened:dialog.open};
   });
   assert.ok(result.note&&result.closed&&result.retained&&result.opened);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('BEAM dated source files match a single undated key row',async()=>{
  const {page,context}=await fresh();
  try{
   const result=await page.evaluate(()=>{
    const mk=(name)=>({name,sessionType:'BEAM',meta:{Mouse_ID:''}});
    const a=mk('BEAM_data.zip/C131_M1_BEAM001_2026101900.csv'),b=mk('BEAM_data.zip/C131_M1_BEAM001_2026102000.csv'),c=mk('BEAM_data.zip/C138_F2_BEAM001_2026102400.csv');
    const entries=[{filename:'C131_M1_BEAM001.csv',Mouse_ID:'10'},{filename:'C138_F2_BEAM001.csv',Mouse_ID:'4'}],recordings=[a,b,c];
    return {ids:recordings.map(f=>keyMatches(f,entries,recordings)?.map(k=>k.Mouse_ID)),ambiguous:keyMatches(a,[...entries,{...entries[0],Mouse_ID:'99'}],recordings)?.length,fed:keyMatches({...a,sessionType:'Bandit'},entries,recordings)?.length};
   });
   assert.deepEqual(result.ids,[['10'],['10'],['4']]);assert.equal(result.ambiguous,2);assert.equal(result.fed,0);
  }finally{await context.close()}
 });
 await check('BEAM defaults to clock alignment',async()=>{
  const {page,context}=await fresh();
  try{assert.equal(await page.evaluate(()=>defaultSynchronization([{sessionType:'BEAM',rows:[],meta:{}}])),'ClockTime')}finally{await context.close()}
 });
 await check('BEAM sampling gaps are not counted as observed time',async()=>{
  const {page,context}=await fresh();
  try{const c=await page.evaluate(()=>beamCoverage([0,1,2,10,11].map(h=>({t:h*3600000,activity:.2}))));assert.equal(c.elapsed,11);assert.equal(c.observed,4);assert.equal(c.missing,7);assert.equal(c.gaps,1)}finally{await context.close()}
 });
 await check('BEAM weighting and coverage thresholds',async()=>{
  const {page,context}=await fresh();try{
   const x=await page.evaluate(()=>({mean:beamWeightedMean([0,1,2,10,11].map((h,i)=>({t:h*3600000,activity:[0,0,0,1,1][i]})),'activity'),phase8:beamPhaseMean(new Map(Array.from({length:8},(_,i)=>[i,10])),0,12),phase9:beamPhaseMean(new Map(Array.from({length:9},(_,i)=>[i,10])),0,12),short:beamCosFit(Array.from({length:17},(_,i)=>i)),long:!!beamCosFit(Array.from({length:18},(_,i)=>Math.cos(i*Math.PI/12)))}));
   assert.ok(Math.abs(x.mean-.375)<1e-9);assert.equal(x.phase8,NaN);assert.equal(x.phase9,10);assert.equal(x.short,null);assert.equal(x.long,true);
  }finally{await context.close()}
 });
 await check('BEAM display switches split day/night pairs and secondary colors persist independently',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const inputs=Array.from({length:4},(_,i)=>({name:'BEAM'+i+'.csv',mimeType:'text/csv',buffer:Buffer.from(['Datetime,Activity_Percent,Mouse_ID',...Array.from({length:49},(_,h)=>new Date(Date.UTC(2025,0,1,18)+h*3600000).toISOString().slice(0,19)+','+(.1+i*.1)+',M'+i)].join('\n'))}));
   await page.locator('#fileInput').setInputFiles(inputs);
   await page.waitForFunction(()=>files.length===4&&!importInProgress());
   await page.evaluate(()=>{files.forEach((f,i)=>{f.meta.Gene=i<2?'A':'B';f.meta.Genotype=i%2?'Het':'Wt';});gx='Gene';gh='Genotype';autoGroup=autoSex=false;primaryGroupDisplay='Bars';secondaryGroupDisplay='Color';render()});
   await tab(page,'Analysis');
   const barCount=()=>page.evaluate(()=>$('beamActivityPhase').data.filter(t=>t.type==='bar').length);
   assert.equal(await barCount(),4);
   await page.locator('#secondaryGroupDisplay [data-mode="Bars"]').click();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===8);
   await page.locator('#primaryGroupDisplay [data-mode="Color"]').click();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===4);
   await page.locator('#secondaryGroupDisplay [data-mode="Color"]').click();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===2);
   await page.locator('#primaryGroupDisplay [data-mode="Bars"]').click();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===4);
   await page.getByRole('button',{name:'Change secondary color for Wt',exact:true}).click();
   await page.locator('.fed-color-picker [data-swatch="#d87878"]').click();
   await page.waitForFunction(()=>$('beamActivityZT')?.data?.some(t=>t.name?.includes(' | Wt')&&t.line?.color==='#d87878'));
   const state=await page.evaluate(()=>({wt:$('beamActivityZT').data.filter(t=>t.name?.includes(' | Wt')).map(t=>t.line.color),het:$('beamActivityZT').data.filter(t=>t.name?.includes(' | Het')).map(t=>t.line.color),points:$('beamActivityPhase').data.filter(t=>t.type==='scatter'&&t.name.endsWith(' · Wt')).map(t=>t.marker.color),saved:preferenceSnapshot().secondaryGroupColors}));
   assert.deepEqual(state.wt,['#d87878','#d87878']);assert.ok(state.het.every(c=>c!=='#d87878'));assert.deepEqual(state.points,['#d87878','#d87878']);assert.equal(state.saved.length,1);
   await page.getByRole('button',{name:'Change secondary color for Wt',exact:true}).click();
   await page.getByRole('button',{name:'Use primary colors',exact:true}).click();
   assert.equal(await page.evaluate(()=>secondaryGroupColors.size),0);assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Scoped group join pools BEAM observations and prevents crowded phase labels',async()=>{
  const {page,context,errors}=await fresh(1440,1000);
  try{
   const inputs=Array.from({length:8},(_,i)=>({name:'BEAM'+i+'.csv',mimeType:'text/csv',buffer:Buffer.from(['Datetime,Activity_Percent,Mouse_ID',...Array.from({length:49},(_,h)=>new Date(Date.UTC(2025,0,1,18)+h*3600000).toISOString().slice(0,19)+','+(.1+i*.05)+',M'+i)].join('\n'))}));
   await page.locator('#fileInput').setInputFiles(inputs);await page.waitForFunction(()=>files.length===8&&!importInProgress());
   await page.evaluate(()=>{files.forEach((f,i)=>{f.meta.Gene=i<4?'CDKL5':'Other';f.meta.Genotype=['Wt','Het','Hom','Hemi'][i%4]});gx='Gene';gh='Genotype';autoGroup=autoSex=false;primaryGroupDisplay=secondaryGroupDisplay='Bars';render()});
   await tab(page,'Analysis');
   await page.getByRole('checkbox',{name:'Include Other in analyses',exact:true}).uncheck();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===8);
   // Exercise a real narrow chart column without changing the selected cohort.
   await page.evaluate(()=>{$('beamActivityPhase').parentElement.style.width='280px'});
   await page.waitForFunction(()=>{const gd=$('beamActivityPhase');return Math.abs(gd._fullLayout.width-280)<=2&&gd.layout.xaxis.tickangle===-90});
   const labels=await page.evaluate(()=>{const gd=$('beamActivityPhase'),wrap=gd.parentElement;return {names:gd.layout.annotations.map(a=>a.text),angle:gd.layout.xaxis.tickangle,ticks:gd.layout.xaxis.ticktext,width:gd._fullLayout.width,clientWidth:wrap.clientWidth,scrollWidth:wrap.scrollWidth}});
   assert.deepEqual(labels.names,['CDKL5','Wt','Hemi','Het','Hom']);assert.equal(labels.angle,-90);assert.ok(labels.ticks.every(t=>/^(Day|Night) · n=/.test(t)));assert.equal(labels.ticks.length,8);assert.ok(labels.scrollWidth<=labels.clientWidth+1);assert.ok(labels.width<=labels.clientWidth+1);
   await page.evaluate(()=>{$('beamActivityPhase').parentElement.style.width='';});
   await page.locator('#joinGroups').click();assert.equal(await page.locator('#joinScope option:checked').textContent(),'Gene = CDKL5');
   await page.locator('#joinValues label').filter({hasText:'Hemi'}).locator('input').check();await page.locator('#joinValues label').filter({hasText:'Hom'}).locator('input').check();await page.locator('#joinLabel').fill('Hom + Hemi');await page.locator('#applyJoin').click();
   await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===6);
   const joined=await page.evaluate(()=>{const r=selectedAnalysisUnits();const saved=preferenceSnapshot().groupJoins;const gd=$('beamActivityPhase'),annotation=gd.layout.annotations.find(a=>a.text==='Hom + Hemi');if(!annotation)throw Error('Missing joined group annotation');const bars=gd.data.filter(t=>t.type==='bar'&&Math.abs(t.x[0]-annotation.x)===.5);return {raw:r.map(f=>f.meta.Genotype),geneA:r.filter(f=>f.meta.Gene==='CDKL5').map(f=>group(f,'Genotype','metadata')),other:r.filter(f=>f.meta.Gene==='Other').map(f=>group(f,'Genotype','metadata')),means:bars.map(t=>t.y[0]),saved,metadata:metadataSnapshot(null).groupJoins}});
   assert.deepEqual(joined.raw,['Wt','Het','Hom','Hemi','Wt','Het','Hom','Hemi']);assert.deepEqual(joined.geneA,['Wt','Het','Hom + Hemi','Hom + Hemi']);assert.deepEqual(joined.other,['Wt','Het','Hom','Hemi']);assert.equal(joined.means.length,2);assert.ok(joined.means.every(v=>Math.abs(v-22.5)<1e-8));assert.deepEqual(joined.saved,joined.metadata);
   await tab(page,'Stats');assert.ok(await page.evaluate(()=>statsDatasets(analyzed()).some(d=>d.pts.filter(p=>p.f[1]==='Hom + Hemi').length===2)));
   await page.getByRole('button',{name:'Undo join Hom + Hemi',exact:true}).click();
   await tab(page,'Analysis');await page.waitForFunction(()=>$('beamActivityPhase')?.data?.filter(t=>t.type==='bar').length===8);assert.equal(await page.evaluate(()=>groupJoins.length),0);assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('BEAM actigram renders activity cells and aligns coverage with hourly values',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const csv=['Datetime,Activity_Percent,Mouse_ID','2025-01-01 18:00:00,,M1','2025-01-01 19:00:00,.75,M1','2025-01-01 20:00:00,,M1'].join('\n');
   await page.locator('#fileInput').setInputFiles({name:'beam-edge.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   await page.waitForFunction(()=>files.length===1&&!importInProgress());
   await tab(page,'Analysis');
   await page.locator('#beamActigram').waitFor({state:'attached',timeout:5000});
   await page.getByText('Additional analyses',{exact:true}).click();
   await page.locator('#beamActigram .imagelayer image').waitFor({state:'attached'});
   const info=await page.evaluate(async()=>{
    const f=analyzed()[0],gd=$('beamActigram'),source=gd.layout.images[0].source;
    const img=new Image();img.src=source;await img.decode();
    const cv=document.createElement('canvas');cv.width=24;cv.height=1;const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
    return {coverage:[qcHours(f),f.m.BEAM_observed_hours,f.m.BEAM_missing_hours],
     hourly:[...beamHourly(f,'activity',true)],alpha:[...ctx.getImageData(12,0,3,1).data].filter((_,i)=>i%4===3)};
   });
   assert.deepEqual(info,{coverage:[1,1,1],hourly:[[12,75],[13,75]],alpha:[255,255,0]});
   // The plot-code button is pointer-transparent until its plot is hovered.
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#beamActigram .fed-plot-code').evaluate(b=>b.click())]);
   const py=await readFile(await download.path(),'utf8');assert.match(py,/75, 75, None/);assert.match(py,/ax\.imshow\(activity/);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('BEAM filtered gaps use the original sampling cadence in QC, bins and Stats export',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const input=await page.evaluate(()=>{
    const start=Date.UTC(2025,0,1,18),date=m=>new Date(start+m*60000).toISOString().slice(0,19);
    const values=[...Array.from({length:12},(_,i)=>[i*5,.4]),[120,.8],[300,.2]];
    const csv=['Datetime,Activity_Percent,Inactivity_Percent,Mouse_ID',...values.map(([m,a])=>[date(m),a,1-a,'BEAM1'].join(','))].join('\n');
    files=[parse('beam-cadence.csv',csv)];selectedProtocol='BEAM';
    Object.assign(qc,qcDefaults);Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,requireFull:false,mode:'Time',timeEdge:'Last',timeN:4,timeMin:0});
    const out=JSON.stringify(sessionSnapshot());files=[];return out;
   });
   await page.locator('#vizInput').setInputFiles({name:'beam-cadence.json',mimeType:'application/json',buffer:Buffer.from(input)});
   await page.waitForFunction(()=>lastDatasetSessionName==='beam-cadence.json'&&!datasetBusy);
   await tab(page,'Data Selection');
   const preview=await page.evaluate(()=>{
    const [trimmed]=analyzed(),[source]=beamSelectedCohort().recordings;
    return {summary:$('sliceAverage').textContent,sourceStep:beamNominalStep(source),step:beamNominalStep(trimmed),hours:qcHours(source),rows:trimmed.rows.length,bins:[beamHourly(trimmed,'activity',false).size,beamHourly(trimmed,'activity',true).size]};
   });
   assert.match(preview.summary,/0\.1 h estimated observed/);
   assert.equal(preview.sourceStep,300000);assert.equal(preview.step,preview.sourceStep);
   assert.equal(preview.hours,5/60);assert.equal(preview.rows,2);assert.deepEqual(preview.bins,[0,0]);
   await tab(page,'Stats');
   const pending=page.waitForEvent('download');await page.locator('#statsMetricsOut').evaluate(b=>b.click());
   const csv=await readFile(await (await pending).path(),'utf8');
   const metrics=await page.evaluate(csv=>{const [r]=Papa.parse(csv,{header:true,skipEmptyLines:true}).data;return ['BEAM_observed_hours','BEAM_missing_hours','BEAM_coverage_pct'].map(k=>Number(r[k]))},csv);
   [5/60,3-5/60,100*5/180].forEach((v,i)=>assert.ok(Math.abs(v-metrics[i])<1e-5,JSON.stringify(metrics)));
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Circadian gap omissions survive clock filtering, agree with hourly CSV and remain reversible',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const input=await page.evaluate(()=>{
    const csv='DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 17:00:00,Startup,FR1,0,0\n2025-01-02 06:00:00,Status,FR1,0,0\n2025-01-02 06:05:01,Left,FR1,1,0\n2025-01-02 06:05:02,Pellet,FR1,1,1\n2025-01-02 07:00:00,Status,FR1,1,1';
    files=[parse('gap-fixture.csv',csv)];selectedProtocol='FR1';picked=['Total_pellets'];excludeCircadianGaps=true;
    Object.assign(qc,qcDefaults);Object.assign(slice,sliceDefaults,{syncMode:'ClockTime',syncMinute:1080,syncManual:true,requireFull:false,mode:'All data'});
    const out=JSON.stringify(sessionSnapshot());files=[];return out;
   });
   await page.locator('#vizInput').setInputFiles({name:'gap.json',mimeType:'application/json',buffer:Buffer.from(input)});
   await page.waitForFunction(()=>lastDatasetSessionName==='gap.json'&&!datasetBusy);
   await tab(page,'Circadian');
   const read=async()=>{
    const pending=page.waitForEvent('download');await page.locator('#circCSV').evaluate(b=>b.click());
    const raw=await readFile(await (await pending).path(),'utf8');
    return page.evaluate(raw=>{const rows=Papa.parse(raw,{header:true,skipEmptyLines:true}).data,h20=rows.find(o=>+o.Clock_hour===20),h06=rows.find(o=>+o.Clock_hour===6);return [rows.reduce((s,r)=>s+ +r.Observed_hours,0),h20.Observed_hours,h20.Pellets_per_hour,h06.Pellets_per_hour]},raw);
   };
   assert.ok(await page.locator('#excludeCircGaps').isChecked());
   assert.deepEqual(await read(),[1,'0','','1']);
   await page.locator('#excludeCircGaps').uncheck();
   assert.deepEqual(await read(),[13,'1','0','1']);
   await page.locator('#excludeCircGaps').check();
   assert.deepEqual(await read(),[1,'0','','1']);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 for(const [name,test] of [['Circadian idle exposure contributes zero without inventing unknown choices',checkCircadianIdlePokes],['FED Circadian uses pooled recording medians in hourly and phase plots and CSV',checkCircadianMedians],['PR runs crossing a clock hour are counted once at completion',checkCircadianPRRuns]]){
  await check(name,async()=>{
   const {page,context,errors}=await fresh();
   try{await test(page);assert.deepEqual(errors,[])}finally{await context.close()}
  });
 }
 await check('The compact import switch works inside the drop zone on desktop and mobile',async()=>{
  for(const [width,height] of [[360,780],[1440,1000]]){
   const {page,context,errors}=await fresh(width,height);
   try{
    const mode=page.locator('#fedDropZone').getByRole('radiogroup',{name:'Import mode'}),replace=mode.getByRole('radio',{name:'Replace dataset'}),append=mode.getByRole('radio',{name:'Add to dataset'});
    assert.ok(await replace.isChecked());
    const layout=await mode.evaluate(el=>{
     const rect=q=>el.querySelector(q).getBoundingClientRect();
     const a=rect('label[for="replaceFEDData"]'),b=rect('label[for="appendFEDData"]'),t=rect('.fed-import-track'),m=el.getBoundingClientRect();
     return {centered:a.y===b.y&&t.top>=a.top&&t.bottom<=a.bottom&&t.left<a.right&&t.right>b.left,tappable:a.height>=44&&b.height>=44,fits:m.left>=0&&m.right<=document.documentElement.clientWidth};
    });
    assert.deepEqual(layout,{centered:true,tappable:true,fits:true});
    assert.equal((await mode.innerText()).trim().replace(/\s+/g,' '),'Replace dataset Add to dataset');
    await mode.locator('label[for="appendFEDData"]').click();
    assert.ok(await append.isChecked());
    await append.press('ArrowLeft');
    assert.ok(await replace.isChecked());
    await replace.press('ArrowRight');
    assert.ok(await append.isChecked());
    if(width===360){
     const addFile=async(name,count)=>{
      const csv='DateTime,Event,Session_Type,Active_Poke\n2025-01-01 09:00:00,Left,FR1,Left\n2025-01-01 09:00:01,Pellet,FR1,Left';
      await page.locator('#fileInput').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(csv)});
      await page.waitForFunction(([name,count])=>!importInProgress()&&files.length===count&&files.some(f=>f.name===name),[name,count]);
     };
     await addFile('one.csv',1);
     await mode.locator('label[for="appendFEDData"]').evaluate(el=>{
      const dataTransfer=new DataTransfer();
      dataTransfer.items.add(new File(['DateTime,Event,Session_Type,Active_Poke\n2025-01-01 10:01:02,Left,FR1,Left'],'two.csv',{type:'text/csv'}));
      el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
     });
     await page.waitForFunction(()=>!importInProgress()&&files.length===2&&files.some(f=>f.name==='two.csv'));
     await mode.locator('label[for="replaceFEDData"]').click();
     await addFile('replacement.csv',1);
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('Recording import enables Save and appending preserves named autosave and recovery',async()=>{
  const {page,context,errors}=await fresh();
  const name='Append regression.json';
  try{
   const upload=async(p,index)=>{
    const t='2025-01-01 18:0'+index;
    const csv='DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n'+t+':01,Left,FR1,1,0\n'+t+':02,Pellet,FR1,1,1\n';
    await p.locator('#fileInput').setInputFiles({name:'mouse'+index+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await p.waitForFunction(n=>files.length===n&&!importInProgress()&&$('fedUploadStatus').textContent==='Import complete',index);
   };
   const read=p=>p.evaluate(async name=>{
    const entry=(await sessionCacheEntries()).find(e=>e.name===name),recovery=await readDatasetState();
    return {active:lastDatasetSessionName,origin:lastDatasetSessionOrigin?.revision,working:files.map(f=>f.name),namedCount:entry?.count,revision:entry?.revision,recoveryCount:recovery?.count,pending:recovery?.pendingNamedAppend,scheduled:projectAutosaveTimer!=null};
   },name);
   await upload(page,1);
   assert.equal(await page.locator('#saveSession').isEnabled(),true,'Save is available immediately after first import');
   await page.locator('#saveSession').click();
   const dialog=page.getByRole('dialog',{name:'Save session'});
   await dialog.getByRole('textbox').fill(name);
   await dialog.getByRole('button',{name:'Save',exact:true}).click();
   await page.waitForFunction(n=>lastDatasetSessionName===n&&!!lastDatasetSessionOrigin?.revision&&$('recentSessionStatus').textContent.startsWith('Saved '+n),name);
   const before=await read(page);
   await page.locator('#appendFEDData').check();
   await upload(page,2);
   const appended=await read(page);
   assert.equal(appended.active,name);
   assert.equal(appended.origin,before.origin);
   assert.equal(appended.namedCount,1);
   assert.equal(appended.recoveryCount,2);
   assert.ok(appended.pending&&appended.scheduled);
   await page.reload();
   const recover=page.locator('#loadLastDataset');
   await recover.waitFor();
   assert.match(await page.locator('#datasetCacheStatus').textContent(),/not yet saved to the named session/);
   await recover.click();
   await page.waitForFunction(()=>files.length===2&&!datasetBusy);
   assert.ok((await read(page)).scheduled,'Auto resumes pending append after recovery');
   await page.evaluate(()=>runProjectAutosave());
   const saved=await read(page);
   assert.equal(saved.namedCount,2);
   assert.notEqual(saved.revision,before.revision);
   assert.equal(saved.origin,saved.revision);
   assert.equal(saved.pending,false);
   await page.locator('#appendFEDData').check();
   await upload(page,3);
   // Another writer wins before the pending append can autosave.
   await page.evaluate(async name=>{
    const entry=(await sessionCacheEntries()).find(e=>e.name===name);
    await datasetTransaction('readwrite',store=>store.put({...entry,revision:'externally-updated'},sessionPrefix+name));
   },name);
   await page.evaluate(()=>runProjectAutosave());
   const conflict=await read(page);
   assert.deepEqual(conflict.working,['mouse1.csv','mouse2.csv','mouse3.csv']);
   assert.equal(conflict.namedCount,2);
   assert.equal(conflict.revision,'externally-updated');
   assert.equal(conflict.pending,true);
   assert.match(await page.locator('#projectAutosaveStatus').textContent(),/Newer save found/);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });

 await check('First Key import preserves manual QC exclusions unless Exclude is explicit',async()=>{
  for(const dropped of [false,true]){
   const {page,context,errors}=await fresh();
   try{
    const csv=minute=>Buffer.from('DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 08:'+minute+':01,Left,FR1,1,0\n2025-01-01 08:'+minute+':02,Pellet,FR1,1,1\n2025-01-01 22:'+minute+':01,Left,FR1,2,1\n2025-01-01 22:'+minute+':02,Pellet,FR1,2,2\n');
    const recording=(name,m)=>({name,mimeType:'text/csv',buffer:csv(m)});
    await page.locator('#fileInput').setInputFiles([recording('m1.csv','00'),recording('m2.csv','01'),recording('m3.csv','02')]);
    await page.waitForFunction(()=>files.length===3&&!importInProgress());
    await tab(page,'Quality Control');
    for(const f of ['m2.csv','m3.csv'])await page.locator('[data-qc-exclude][aria-label="Exclude '+f+'"]').check();
    const keyCSV='Filename,Group,Exclude\nm1.csv,HFD,\nm2.csv,Chow,\nm3.csv,Chow,0\n';
    const read=()=>page.evaluate(()=>({count:key.length,rows:files.map(f=>({group:f.meta.Group,excluded:excludedFile(f),manual:reasons(f).includes('Manually excluded')}))}));
    assert.deepEqual((await read()).rows.map(f=>f.excluded),[false,true,true]);
    if(dropped){
     await tab(page,'Upload');await page.locator('#appendFEDData').check();
     await page.evaluate(csv=>{
      const dataTransfer=new DataTransfer();dataTransfer.items.add(new File([csv],'first-key.csv',{type:'text/csv'}));
      $('uploadSidebarOptions').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
     },keyCSV);
    }else{
     await tab(page,'Key');
     await page.locator('#keyInput').setInputFiles({name:'first-key.csv',mimeType:'text/csv',buffer:Buffer.from(keyCSV)});
    }
    await page.waitForFunction(()=>keyMsg==='first-key.csv'&&!importInProgress()&&files.every(f=>f.status==='Matched'));
    assert.deepEqual(await read(),{count:3,rows:[{group:'HFD',excluded:false,manual:false},{group:'Chow',excluded:true,manual:true},{group:'Chow',excluded:false,manual:false}]});
    // Replacing a Key also preserves independent QC decisions for blank Exclude cells.
    await tab(page,'Key');
    await page.locator('#keyInput').setInputFiles({name:'replacement-key.csv',mimeType:'text/csv',buffer:Buffer.from(keyCSV)});
    await page.waitForFunction(()=>keyMsg==='replacement-key.csv');
    assert.deepEqual((await read()).rows.map(f=>f.excluded),[false,true,false]);
    assert.deepEqual((await read()).rows.map(f=>f.manual),[false,true,false]);
    // An explicit Include in a subsequent Key clears the manual exclusion.
    const explicitKey=keyCSV.replace('m2.csv,Chow,\n','m2.csv,Chow,0\n');
    await page.locator('#keyInput').setInputFiles({name:'explicit-key.csv',mimeType:'text/csv',buffer:Buffer.from(explicitKey)});
    await page.waitForFunction(()=>keyMsg==='explicit-key.csv');
    assert.deepEqual((await read()).rows.map(f=>f.excluded),[false,false,false]);
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 });
 await check('BEAM Stats CSV preserves the original start for a filtered merged mouse',async()=>{
  const {page,context,errors}=await fresh();
  try{await checkBeamOriginalStart(page);assert.deepEqual(errors,[])}finally{await context.close()}
 });
 await check('SSPsyGene Key aliases stay scoped and supplemental Keys apply without replacing edits',()=>checkScopedAndSupplementalKeys({fresh,tab}));
 await check('Appending recordings and a Key preserves old matches, edits and QC',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const result=await page.evaluate(async()=>{
    const csv='DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 08:00:01,Left,FR1,1,0\n2025-01-01 08:00:02,Pellet,FR1,1,1';
    const makeZip=async name=>{const z=new JSZip();z.file('raw/M1.csv',csv);return new File([await z.generateAsync({type:'uint8array'})],name)};
    const makeKey=(name,group,id)=>new File(['Filename,Group,Mouse_ID\nraw/M1.csv,'+group+','+id+'\n'],name);
    $('appendFEDData').checked=false;
    await load([await makeZip('old.zip'),makeKey('old-key.csv','Chow','OLD')],true);
    const old=files[0];old.meta.Notes='Manual edit';overrides.set(old.name,true);
    $('appendFEDData').checked=true;
    await load([await makeZip('new.zip'),makeKey('new-key.csv','HFD','NEW')],true);
    const idx=buildKeyMatchIndex(key,files);
    return {oldSame:files[0]===old,old:[old.status,old.meta.Group,old.meta.Mouse_ID,old.meta.Notes,overrides.get(old.name)],new:[files[1].status,files[1].meta.Group,files[1].meta.Mouse_ID],matches:files.map(f=>keyMatches(f,key,files,idx)?.map(r=>r.Mouse_ID)),names:keyMsg,done:$('fedUploadStatus').textContent};
   });
   assert.deepEqual(result,{oldSame:true,old:['Matched','Chow','OLD','Manual edit',true],new:['Matched','HFD','NEW'],matches:[['OLD'],['NEW']],names:'old-key.csv + new-key.csv',done:'Import complete'});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Appending an exact Key path clears the displaced ZIP match but preserves manual edits and QC',async()=>{
  const {context,page,errors}=await fresh();
  try{
   const csv=min=>'DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 08:'+min+':01,Left,FR1,1,0\n2025-01-01 08:'+min+':02,Pellet,FR1,1,1\n2025-01-01 22:'+min+':01,Left,FR1,2,1\n2025-01-01 22:'+min+':02,Pellet,FR1,2,2';
   const zipped=await page.evaluate(async csv=>{const z=new JSZip();z.file('Chow/M1.csv',csv);return Array.from(await z.generateAsync({type:'uint8array'}))},csv('00'));
   await page.locator('#fileInput').setInputFiles({name:'archive.zip',mimeType:'application/zip',buffer:Buffer.from(zipped)});
   await page.waitForFunction(()=>files.length===1&&!importInProgress());
   await tab(page,'Key');
   const key='Filename,Group,Mouse_ID,Genotype,Notes\nChow/M1.csv,Chow,CHOW-1,WT,From Key\n';
   await page.locator('#keyInput').setInputFiles({name:'chow-key.csv',mimeType:'text/csv',buffer:Buffer.from(key)});
   await page.waitForFunction(()=>keyMsg==='chow-key.csv'&&files[0].status==='Matched');
   const note=page.getByRole('textbox',{name:'Notes archive.zip/Chow/M1.csv',exact:true});
   await note.fill('Checked raw data');await note.press('Tab');
   await tab(page,'Quality Control');
   await page.locator('[data-qc-exclude][aria-label="Exclude archive.zip/Chow/M1.csv"]').check();
   const read=()=>page.evaluate(()=>files.map(f=>({name:f.name,status:f.status,mouse:f.meta.Mouse_ID,generated:f.generatedMouseID??null,group:f.meta.Group,genotype:f.meta.Genotype??null,notes:f.meta.Notes,excluded:excludedFile(f),reasons:reasons(f)})));
   assert.deepEqual(await read(),[{name:'archive.zip/Chow/M1.csv',status:'Matched',mouse:'CHOW-1',generated:null,group:'Chow',genotype:'WT',notes:'Checked raw data',excluded:true,reasons:['Manually excluded']}]);
   await tab(page,'Upload');
   await page.locator('#appendFEDData').check();
   await page.evaluate(csv=>{
    // Mock directory entries, not properties on File: Firefox clones File
    // objects inserted into a synthetic DataTransfer and discards expandos.
    const f=new File([csv],'M1.csv',{type:'text/csv'});
    const file={name:f.name,isFile:true,file:ok=>ok(f)};
    const directory={name:'Chow',isDirectory:true,createReader:()=>{
     let done=false;
     return {readEntries:ok=>{ok(done?[]:[file]);done=true}};
    }};
    const drop=new Event('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(drop,'dataTransfer',{value:{
     files:[],items:[{kind:'file',getAsFile:()=>null,webkitGetAsEntry:()=>directory}]
    }});
    $('uploadSidebarOptions').dispatchEvent(drop);
   },csv('30'));
   await page.waitForFunction(()=>files.length===2&&!importInProgress());
   assert.deepEqual(await read(),[
    {name:'archive.zip/Chow/M1.csv',status:'Unmatched',mouse:'M1',generated:'M1',group:'',genotype:null,notes:'Checked raw data',excluded:true,reasons:['Manually excluded']},
    {name:'Chow/M1.csv',status:'Matched',mouse:'CHOW-1',generated:null,group:'Chow',genotype:'WT',notes:'From Key',excluded:false,reasons:[]}
   ]);
   await tab(page,'Quality Control');
   await page.locator('#undoQC').click();
   assert.deepEqual((await read()).map(f=>[f.status,f.mouse,f.group,f.excluded]),
    [['Unmatched','M1','',false],['Matched','CHOW-1','Chow',false]]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });

 await check('All metrics checkbox stays in its own row and toggles the metric list',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40&&!datasetBusy);
   await tab(page,'PCA');
   const all=page.getByRole('checkbox',{name:'Select or clear all metrics',exact:true});
   const withinRow=await all.evaluate(input=>{
    const {x,y,width,height}=input.getBoundingClientRect(),row=input.parentElement.getBoundingClientRect();
    return x>=row.left&&x+width<=row.right&&y>=row.top&&y+height<=row.bottom;
   });
   assert.ok(withinRow,'All metrics checkbox is outside the visible row');
   await all.check();
   assert.equal(await page.locator('#analysisFilters [data-met]:not(:checked)').count(),0);
   await all.uncheck();
   assert.equal(await page.locator('#analysisFilters [data-met]:checked').count(),0);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('UMAP help can close by tapping outside or using a Close button',async()=>{
  const {page,context,errors}=await fresh(390,844);
  try{
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40&&!datasetBusy);
   await tab(page,'PCA');
   await page.locator('#multivariateMethod').selectOption('umap');
   const help=page.locator('#clusteringControls .cluster-help').first();
   const dialog=page.locator('#clusteringControls .cluster-help-dialog').first();
   await help.click();
   assert.ok(await dialog.isVisible());
   await page.mouse.click(2,2);
   assert.equal(await dialog.isVisible(),false,'Tapping outside must dismiss help without Escape');
   await help.click();
   const close=dialog.getByRole('button',{name:'Close',exact:true});
   assert.equal(await close.count(),1,'Help needs a visible Close control');
   await close.click();
   assert.equal(await dialog.isVisible(),false);
   await help.click();
   assert.equal(await close.evaluate(el=>document.activeElement===el),true);
   await page.keyboard.press('Enter');
   assert.equal(await dialog.isVisible(),false,'Enter on Close dismisses help');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Multivariate plot downloads are disabled without plots or during UMAP recalculation',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40&&!datasetBusy);
   await tab(page,'PCA');
   const method=page.locator('#multivariateMethod');
   const all=page.getByRole('checkbox',{name:'Select or clear all metrics',exact:true});
   const bothDisabled=()=>page.evaluate(()=>$('pngZip').disabled&&$('pdf').disabled);
   await all.check();
   await all.uncheck();
   assert.equal(await page.locator('#body .js-plotly-plot').count(),0);
   assert.ok(await bothDisabled(),'PCA does not offer a ZIP with no plots');
   for(const name of ['umap','cluster']){
    await method.selectOption(name);
    await page.getByRole('heading',{name:'Not enough eligible data'}).waitFor();
    assert.ok(await bothDisabled(),name+' does not offer a ZIP with no plots');
   }
   await method.selectOption('umap');
   await page.getByRole('button',{name:'Defaults',exact:true}).click();
   await page.waitForFunction(()=>$('umapEmbedding')?.data?.length&&!$('pngZip').disabled&&!$('pdf').disabled);
   const recalculating=await page.locator('#umapRegenerate').evaluate(b=>{
    b.click();
    return $('pngZip').disabled&&$('pdf').disabled&&$('umapCSV').disabled;
   });
   assert.ok(recalculating,'Do not download the old plot during recalculation');
   await page.waitForFunction(()=>$('umapEmbedding')?.data?.length&&!$('pngZip').disabled&&!$('pdf').disabled&&!$('umapCSV').disabled);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Multivariate plot archives export labeled UMAP and clustering plots',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40&&!datasetBusy);
   await tab(page,'PCA');
   const archive=async (method,plot,button,formats)=>{
    await page.locator('#multivariateMethod').selectOption(method);
    await page.waitForFunction(id=>$(id)?.data?.length,plot);
    await page.locator('#analysisDownloads > summary').click();
    const [download]=await Promise.all([
     page.waitForEvent('download',{timeout:15000}).catch(()=>null),page.locator('#'+button).click()
    ]);
    assert.ok(download,await page.locator('#summary').innerText());
    const bytes=await readFile(await download.path());
    const entries=await page.evaluate(async bytes=>Object.keys((await JSZip.loadAsync(Uint8Array.from(bytes))).files),Array.from(bytes));
    assert.equal(entries.length,formats.length+1);
    assert.ok(entries.includes('Analysis_settings.json'));
    for(const pattern of formats)assert.ok(entries.some(name=>pattern.test(name)),JSON.stringify(entries));
   };
   await archive('umap','umapAssociations','pngZip',[/^UMAP Coordinates_1_.*\.png$/,/^UMAP Metric Associations_2_.*\.png$/]);
   await archive('cluster','clusterHeatmap','pdf',[/^Hierarchical Clustering_1_.*\.pdf$/]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Clustering merge-tree CSV identifies each leaf by recording filename',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const fixture=await page.evaluate(()=>{
    const rec=(name,pellets,pokes)=>parse(name,['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count',
     '2025-01-01 09:00:01,Startup,FR1,0,0',
     ...Array.from({length:pokes+pellets},(_,i)=>'2025-01-01 09:01:'+String(i).padStart(2,'0')+','+(i<pokes?'Left':'Pellet')+',FR1,'+Math.min(i+1,pokes)+','+Math.max(0,i+1-pokes)),
     '2025-01-01 10:00:01,Status,FR1,'+pokes+','+pellets].join('\n'));
    files=[rec('low.csv',2,3),rec('high.csv',9,10),rec('near-low.csv',3,4)];
    selectedProtocol='FR1';metricPrefs.FR1=['Total_pellets','Total_pokes'];
    Object.assign(qc,qcDefaults);Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});
    const out=JSON.stringify(sessionSnapshot());files=[];return out;
   });
   await page.locator('#vizInput').setInputFiles({name:'tree-fixture.json',mimeType:'application/json',buffer:Buffer.from(fixture)});
   await page.waitForFunction(()=>lastDatasetSessionName==='tree-fixture.json'&&!datasetBusy);
   await tab(page,'PCA');
   await page.locator('#multivariateMethod').selectOption('cluster');
   await page.locator('#clusterTreeCSV').waitFor({state:'attached'});
   const read=async id=>{
    const pending=page.waitForEvent('download');await page.locator('#'+id).evaluate(b=>b.click());
    const raw=await readFile(await (await pending).path(),'utf8');
    return page.evaluate(raw=>Papa.parse(raw,{header:true,skipEmptyLines:true}).data,raw);
   };
   const rows=await read('clusterCSV'),merges=await read('clusterTreeCSV');
   assert.equal(merges.length,2);
   assert.notDeepEqual(rows.map(r=>r.filename),['low.csv','high.csv','near-low.csv'],'Fixture must use a different display order');
   const children=merges.flatMap(m=>[['Left','Left_recording'],['Right','Right_recording']].map(([id,name])=>[+m[id],m[name]]));
   assert.deepEqual(children.filter(([id])=>id<3).sort(([a],[b])=>a-b),[[0,'low.csv'],[1,'high.csv'],[2,'near-low.csv']]);
   assert.ok(children.filter(([id])=>id>=3).every(([,name])=>name===''),'A merged node is not a recording');
   await page.waitForFunction(()=>$('clusterHeatmap')._fedRasterCell&&$('clusterHeatmap')._fullLayout?.xaxis2);
   await page.locator('#clusterHeatmap').scrollIntoViewIfNeeded();
   const cell=await page.evaluate(()=>{const gd=$('clusterHeatmap'),r=gd.getBoundingClientRect(),xa=gd._fullLayout.xaxis2,ya=gd._fullLayout.yaxis,x=r.left+xa._offset+xa.l2p(0),y=r.top+ya._offset+ya.l2p(0);return {x,y,point:gd._fedRasterCell({clientX:x,clientY:y})}});
   assert.equal(cell.point.fedRecording,rows[0].filename);
   await page.mouse.click(cell.x,cell.y);
   await page.waitForFunction(()=>$('recordingInspector').open&&$('recordingInspectorPlot').querySelector('.js-plotly-plot')?.data?.some(t=>t.name==='Selected recording'));
   const selected=await page.evaluate(()=>{const gd=$('recordingInspectorPlot').querySelector('.js-plotly-plot');return {title:$('recordingInspectorTitle').textContent,value:gd.data.find(t=>t.name==='Selected recording').y[0],bars:gd.data.filter(t=>t.type==='bar').length}});
   assert.ok(selected.title.includes(cell.point.label));assert.equal(selected.value,cell.point.raw);assert.ok(selected.bars>0);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Append explains a skipped same-path recording without replacing the loaded data',async()=>{
  const {page,context,errors}=await fresh();
  try{
   const csv=(name,minute,pellets)=>({name,mimeType:'text/csv',buffer:Buffer.from('DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 09:'+minute+':01,Left,FR1,1,0\n'+Array.from({length:pellets},(_,i)=>'2025-01-01 09:'+minute+':0'+(i+2)+',Pellet,FR1,1,'+(i+1)).join('\n')+'\n2025-01-01 10:00:01,Status,FR1,1,'+pellets)});
   const imported=async list=>{
    await page.locator('#fileInput').setInputFiles(list);
    await page.waitForFunction(()=>!importInProgress()&&$('fedUploadStatus').textContent==='Import complete');
   };
   await imported(csv('same-name.csv','00',1));
   await page.locator('#appendFEDData').check();
   await imported([csv('same-name.csv','20',2),csv('other.csv','30',3)]);
   const warning=page.locator('#uploadWarning');
   assert.match(await warning.textContent(),/same-name\.csv.*already in use.*unique filename or path/i);
   assert.ok(await warning.isVisible());
   const detail=await page.locator('#fedUploadDetail').textContent();
   advisory('Append summary wording',()=>assert.equal(detail,'1 recording added · 1 skipped · 1 warning'));
   const counts=()=>page.evaluate(()=>files.map(f=>[f.name,f.m.Total_pellets]));
   assert.deepEqual(await counts(),[['same-name.csv',1],['other.csv',3]]);
   await imported(csv('renamed.csv','20',2));
   assert.equal(await warning.isVisible(),false);
   assert.deepEqual(await counts(),[['same-name.csv',1],['other.csv',3],['renamed.csv',2]]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Mobile task picker toggles multiple datasets',async()=>{
  const {page,context,errors}=await fresh(390,844);
  try{
   await page.evaluate(()=>{
    const make=(name,type)=>parse(name,'DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:00,Left,'+type+',1,0\n2025-01-01 18:01:00,Pellet,'+type+',1,1');
    files=[make('fr.csv','FR1'),make('free.csv','FREE_FEED')];selectedProtocol='FR1';page=0;render();
   });
   const fr=page.locator('#protocolTicks button').filter({hasText:'FR1'}),free=page.locator('#protocolTicks button').filter({hasText:'FREE_FEED'});
   assert.ok(await page.locator('#protocolSelect').isHidden());
   assert.equal(await fr.getAttribute('aria-pressed'),'true');
   await free.click();
   await page.waitForFunction(()=>selectedTasks().length===2);
   assert.equal(await fr.getAttribute('aria-pressed'),'true');assert.equal(await free.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('[data-tab="Analysis"]').textContent(),'Task comparison');
   await fr.click();await page.waitForFunction(()=>selectedProtocol==='FREE_FEED');
   await free.click();assert.equal(await page.evaluate(()=>selectedTasks().length),1);
   await page.locator('#protocolAll').check();await page.waitForFunction(()=>selectedTasks().length===2);
   await page.locator('#protocolAll').uncheck();await page.waitForFunction(()=>selectedTasks().length===1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Mobile page widths',async()=>{
  for(const width of [360,390,430]){const {page,context}=await fresh(width,844);try{
   const checkWidth=async()=>{const w=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));assert.ok(w.scroll<=w.client+2,JSON.stringify(w))};
   await checkWidth();await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);await tab(page,'Data Selection');await checkWidth();await tab(page,'Analysis');await checkWidth();
  }finally{await context.close()}}
 });
 await check('Meal initiation Beta conditional probability and censoring',async()=>{
  const {page,context}=await fresh();
  try{
   const x=await page.evaluate(()=>mealInitiationHazard([{duration:5,event:true},{duration:7,event:false},{duration:15,event:true},{duration:20,event:false},{duration:25,event:true}],[0,10,20,30],1));
   assert.ok(Math.abs(x[0].probability-20)<1e-9);assert.ok(Math.abs(x[1].probability-100/3)<1e-9);assert.equal(x[2].probability,100);
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   {await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}await tab(page,'Meal Initiation');assert.ok(await page.locator('#initCoverage').isVisible());assert.equal(await page.locator('#initGap').count(),0);
   for(const id of ['initOverall','initRMST'])assert.equal(await page.locator('#body .bandit-overview #'+id).count(),1);
   for(const id of ['initEarly','initMealFree','initSize'])assert.equal(await page.locator('#body .bandit-metrics #'+id).count(),1);
   const agreement=await page.evaluate(()=>{const fs=analyzed(),cohort=mealInitiationCohort(fs),other=correlationMetricRows(fs);return cohort.edges.at(-1)===90&&cohort.records.every(o=>Object.keys(correlationExtraLabels).filter(k=>k.startsWith('Meal_init_')).every(k=>Object.is(o.v[k],other.find(r=>r.f===o.f).v[k])))});assert.ok(agreement);
   const checks=await page.evaluate(()=>{const all=(duration,event)=>Array.from({length:10},()=>({duration,event,size:3}));const a=mealInitiationMetrics(all(130,false)),b=mealInitiationMetrics(all(12,true)),c=mealInitiationMetrics(all(20,false));return [a.Meal_init_early_pct,a.Meal_init_rmst_90_min,a.Meal_init_meal_free_60_pct,b.Meal_init_rmst_90_min,b.Meal_init_meal_free_60_pct,Number.isNaN(c.Meal_init_rmst_90_min),Number.isNaN(mealInitiationSurvival(all(130,false).slice(0,4),90).rmst)]});assert.deepEqual(checks,[0,89,100,11,0,true,true]);
  }finally{await context.close()}
 });
 await check('Metrics CSV exports the same Meal Initiation values used by each tab',async()=>{
  const {page,context,errors}=await fresh();
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   if(!await page.evaluate(()=>betaTestingEnabled)){await page.locator('#appSettings > summary').click();await page.locator('#betaTesting').click();await page.locator('#appSettings > summary').click();}
   const download=async id=>{
    const pending=page.waitForEvent('download');
    await page.locator('#'+id).evaluate(b=>b.click());
    const csv=await readFile(await (await pending).path(),'utf8');
    return page.evaluate(csv=>Papa.parse(csv,{header:true,skipEmptyLines:true}).data,csv);
   };
   const outcomes=await page.evaluate(()=>mealInitiationOutcomeKeys.slice()),all=await page.evaluate(()=>mealInitiationExportKeys.slice());
   await tab(page,'Meal Initiation');
   const dedicated=await download('initMetricsCSV'),reference=new Map(dedicated.map(r=>[r.filename,r]));
   assert.equal(reference.size,40);
   const check=(data,keys)=>{
    assert.equal(data.length,40);
    for(const row of data){
     const expected=reference.get(row.filename);assert.ok(expected,`Missing ${row.filename}`);
     for(const key of keys)assert.equal(row[key],expected[key],`${row.filename} ${key}`);
     assert.equal(row.Meal_init_gap_min,'1');assert.equal(row.Meal_init_minimum_pellets,'2');
    }
   };
   check(await download('metricsCSV'),all);
   await tab(page,'Stats');check(await download('statsMetricsOut'),outcomes);
   const corrKeys=await page.evaluate(()=>Object.keys(correlationExtraLabels).filter(k=>k.startsWith('Meal_init_')));
   for(const name of ['Correlational analyses','PCA']){await tab(page,name);check(await download('metricsCSV'),corrKeys);}
   // Unavailable estimates must stay blank; observed zero must survive serialization.
   const unavailable=await page.evaluate(()=>{
    const prior=save;try{
     let row;save=(_,rows)=>{row=rows[0]};
     view='Stats';const f=analyzed()[0];
     const before=mealInitiationIntervalCache.get(f.rows);
     mealInitiationIntervalCache.set(f.rows,Array.from({length:5},()=>({duration:6,event:true,size:2})));
     try{saveMetricsExport();return [row.Meal_init_early_pct,row.Meal_init_meal_free_60_pct]}finally{
      if(before)mealInitiationIntervalCache.set(f.rows,before);else mealInitiationIntervalCache.delete(f.rows);
     }
    }finally{save=prior}
   });
   assert.ok(Number.isNaN(unavailable[0]));assert.equal(unavailable[1],0);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
 await check('Mobile recording inspector',async()=>{
  const {page,context,errors}=await fresh(390,844);
  try{
   await page.locator('#loadSampleData').click();await page.waitForFunction(()=>files.length===40);
   await page.evaluate(()=>inspectRecordingPoint(files[0].name));
   assert.ok(await page.locator('#recordingInspector').isVisible());
   await page.waitForSelector('#recordingInspectorPlot .js-plotly-plot');
   const bounds=await page.locator('#recordingInspector').boundingBox();assert.ok(bounds.width<=390);
   await page.screenshot({path:'test-results/mobile-inspector.png'});
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 });
}finally{
 await browser.close();
 await writeFile('test-results/browser-summary.json',JSON.stringify(results,null,2));
}
if(failures.length)process.exitCode=1;
