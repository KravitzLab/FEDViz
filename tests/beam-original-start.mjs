import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function checkBeamOriginalStart(page) {
 const payload=await page.evaluate(()=>{
  const date=h=>new Date(Date.UTC(2025,0,1,12)+h*3600000).toISOString().slice(0,19);
  const csv=(lo,hi)=>['Datetime,Activity_Percent,Inactivity_Percent,Mouse_ID',
   ...Array.from({length:hi-lo+1},(_,i)=>[date(lo+i),.4,.6,'B1'].join(','))].join('\n');
  files=[parse('day-1.csv',csv(0,11)),parse('day-2.csv',csv(12,30))];
  selectedProtocol='BEAM';
  Object.assign(qc,qcDefaults);
  Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true,requireFull:false,mode:'Time',timeEdge:'Last',timeN:4,timeMin:0});
  const out=JSON.stringify(sessionSnapshot());files=[];return out;
 });
 await page.locator('#vizInput').setInputFiles({name:'beam-time.json',mimeType:'application/json',buffer:Buffer.from(payload)});
 await page.waitForFunction(()=>lastDatasetSessionName==='beam-time.json'&&!datasetBusy);
 await page.locator('button[data-tab="Stats"]').click();
 await page.waitForFunction(()=>document.querySelector('button[data-tab="Stats"]').getAttribute('aria-current')==='page'&&!document.querySelector('.top-nav').hasAttribute('aria-busy'));
 const pending=page.waitForEvent('download');
 await page.locator('#statsMetricsOut').evaluate(b=>b.click());
 const raw=await readFile(await (await pending).path(),'utf8');
 const state=await page.evaluate(raw=>{
  const [r]=Papa.parse(raw,{header:true,skipEmptyLines:true}).data;
  const [src]=beamSelectedCohort().recordings,[retained]=analyzed();
  return {recordingCount:Number(r.Recording_count),metadataDates:document.querySelector('.stats-metadata tbody tr').textContent,
   source:new Date(profile(src).first).toISOString(),retained:new Date(profile(retained).first).toISOString(),
   original:r.Original_recording_start,aligned:r.Aligned_start,duration:Number(r.Retained_duration_hours)};
 },raw);
 assert.equal(state.recordingCount,2);
 assert.match(state.metadataDates,/2025-01-01/);
 assert.equal(state.source,'2025-01-01T12:00:00.000Z');
 assert.equal(state.retained,'2025-01-02T14:00:00.000Z');
 assert.equal(state.original,state.source);
 assert.equal(state.aligned,'2025-01-02T14:00:00');
 assert.equal(state.duration,4);
}
