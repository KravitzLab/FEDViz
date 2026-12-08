import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const engine=process.env.FEDVIZ_TEST_BROWSER||'chromium',browser=await ({chromium,firefox})[engine].launch({headless:true});
const url='http://127.0.0.1:8000/',results=[],conditions=[{name:'every-file',interval:0},{name:'200ms',interval:200},{name:'500ms',interval:500},{name:'completion-only',interval:null}];
await mkdir('performance-results',{recursive:true});
async function bench(n,c){
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 try{
  await context.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>typeof load==='function'&&typeof render==='function');
  const result=await page.evaluate(async({n,c})=>{
   const csv=[],t=Date.UTC(2025,0,1,18);
   for(let i=0;i<n;i++){const lines=['DateTime,Event,Session_Type,Active_Poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count'];for(let j=0;j<600;j++)lines.push([new Date(t+i*1000+j*60000).toISOString().slice(0,19),j%3?'Left':'Pellet','FR1','Left',Math.floor(j/3)+1,j-Math.floor(j/3),0].join(','));csv.push(new File([lines.join('\n')],'mouse-'+i+'.csv',{type:'text/csv'}))}
   $('projectAutosave').checked=false;Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});
   const started=performance.now(),gaps=[];let last=started,raf;
   const frame=now=>{gaps.push(now-last);last=now;raf=requestAnimationFrame(frame)};raf=requestAnimationFrame(frame);
   const experiment={interval:c.interval??Infinity,started,renders:0,renderMs:0,frames:[]};window.importCadenceExperiment=experiment;
   try{await load(csv);for(let i=0;i<3;i++){await new Promise(requestAnimationFrame);await Promise.all([...document.querySelectorAll('.js-plotly-plot')].flatMap(p=>p._promises||[]))}}finally{cancelAnimationFrame(raf);delete window.importCadenceExperiment}
   const totalMs=performance.now()-started,sorted=gaps.slice().sort((a,b)=>a-b);
   const timestamps=[0,...experiment.frames.map(f=>f.at),totalMs],visualGaps=timestamps.slice(1).map((t,i)=>t-timestamps[i]);
   return {totalMs,intermediateRenders:experiment.renders,renderMs:experiment.renderMs,firstIntermediateMs:experiment.frames[0]?.at??null,maxVisualGapMs:Math.max(...visualGaps),maxFrameGapMs:Math.max(...gaps),p95FrameGapMs:sorted[Math.floor(.95*(sorted.length-1))],count:files.length,valid:files.every(f=>f.m.Total_pellets===f.rows.length/3),status:$('fedUploadStatus').textContent};
  },{n,c});
  assert.equal(result.count,n);assert.equal(result.valid,true);assert.equal(result.status,'Import complete');assert.deepEqual(errors,[]);
  return {n,condition:c.name,...result};
 }finally{await context.close()}
}
try{
 for(const c of conditions)await bench(10,c);
 for(const n of [50,250,1000])for(let repeat=0;repeat<3;repeat++){const ordered=[...conditions.slice(repeat),...conditions.slice(0,repeat)];for(const c of ordered){const r={repeat:repeat+1,...await bench(n,c)};results.push(r);console.log(JSON.stringify(r));await writeFile('performance-results/import-cadence-'+engine+'.json',JSON.stringify(results,null,2))}}
}finally{await browser.close()}
