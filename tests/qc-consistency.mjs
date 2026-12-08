import assert from 'node:assert/strict';

const csvFile=(name,text)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
function fed(date){
 return [
  'DateTime,Event,Session_Type,Active_Poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count',
  date+'T18:00:01,Left,FR1,Left,0,1,0',
  date+'T18:00:02,Pellet,FR1,Left,1,1,0',
  date+'T18:30:01,Status,FR1,Left,1,1,0'
 ].join('\n');
}
function beam(id){
 return ['Datetime,Activity_Percent,Inactivity_Percent,Mouse_ID',
  ...Array.from({length:6},(_,i)=>'2025-01-01T'+(18+i)+':00:00,0.4,0.6,'+id)].join('\n');
}
async function upload(page,filesToLoad){
 await page.locator('#fileInput').setInputFiles(filesToLoad);
 await page.waitForFunction(n=>!importingFED&&!datasetBusy&&files.length===n,filesToLoad.length);
}
const count=(page,index)=>page.locator('#qcStates .qc-state-'+index+' strong').textContent();

export async function checkBeamExcludedSourceQC(page,tab){
 await upload(page,[csvFile('beam1.csv',beam('B1')),csvFile('beam2.csv',beam('B2'))]);
 await tab(page,'Quality Control');
 assert.equal(await count(page,0),'2');
 await tab(page,'Key');
 await page.locator('#keyTable input[data-field="Exclude"]').first().check();
 await tab(page,'Quality Control');
 assert.equal(await count(page,2),'1');
 assert.match(await page.locator('#qcStates .qc-reasons').textContent(),/Key \(1\)/);
 assert.equal(await page.locator('#body .trace-card').count(),1);
 assert.match(await page.locator('#body .trace-card h3').textContent(),/B2/);
 assert.equal(await page.evaluate(()=>analyzed().length),1);
 await tab(page,'Key');
 await page.locator('#keyTable input[data-field="Exclude"]').first().uncheck();
 await tab(page,'Quality Control');
 assert.equal(await count(page,2),'0');
 assert.equal(await page.locator('#body .trace-card').count(),2);
}

export async function checkQCExclusionSummary(page,tab){
 await upload(page,[csvFile('FR1-1.csv',fed('2025-01-01')),csvFile('FR1-2.csv',fed('2025-01-02'))]);
 await tab(page,'Key');
 await page.locator('#keyInput').setInputFiles(csvFile('first-key.csv','Filename,Group\nFR1-1.csv,Control\nFR1-2.csv,Control\n'));
 await page.waitForFunction(()=>keyMsg==='first-key.csv');
 await tab(page,'Quality Control');
 await page.evaluate(()=>setExclude(files[0],true));
 await tab(page,'Key');
 assert.equal(await page.locator('#keyTable input[data-field="Exclude"]').first().isChecked(),true);
 await page.locator('#keyInput').setInputFiles(csvFile('replacement-key.csv','Filename,Group\nFR1-1.csv,Treatment\nFR1-2.csv,Control\n'));
 await page.waitForFunction(()=>keyMsg==='replacement-key.csv');
 assert.equal(await page.locator('#keyTable input[data-field="Exclude"]').first().isChecked(),true);
 const exported=await page.evaluate(()=>Papa.unparse(files.map(archivalKeyRow)));
 assert.equal(await page.evaluate(csv=>Papa.parse(csv,{header:true}).data[0].Exclude,exported),'Yes');
 await page.locator('#keyInput').setInputFiles(csvFile('exported-key.csv',exported));
 await page.waitForFunction(()=>keyMsg==='exported-key.csv');
 assert.equal(await page.locator('#keyTable input[data-field="Exclude"]').first().isChecked(),true);
 await page.locator('#keyTable input[data-field="Exclude"]').first().uncheck();
 await tab(page,'Quality Control');
 const hours=page.locator('#qHours');
 await hours.focus();
 await hours.press('End');
 assert.equal(await count(page,2),'2');
 assert.match(await page.locator('#qcStates .qc-reasons').textContent(),/Too little time \(2\)/);
 assert.equal(await page.evaluate(()=>analyzed().length),0);
 await tab(page,'Key');
 assert.equal(await page.locator('#keyExclusionCount').textContent(),'2 of 2 recordings excluded');
 assert.equal(await page.locator('#keyTable input[data-field="Exclude"]:disabled:checked').count(),2);
 assert.match(await page.locator('#keyQCReport').textContent(),/Too little time \(2\)/);
 await tab(page,'Quality Control');
 await page.locator('#qHours').focus();
 await page.locator('#qHours').press('Home');
 assert.equal(await count(page,2),'0');
 assert.equal(await page.evaluate(()=>analyzed().length),2);
}

export async function checkQCWarningSessionChange(page,tab){
 await upload(page,[csvFile('a.csv',fed('2025-01-01'))]);
 // All-data/no-alignment intentionally reuses the exact same raw row array across task changes.
 await page.evaluate(()=>Object.assign(slice,sliceDefaults,{mode:'All data',syncMode:'None',syncManual:true}));
 await tab(page,'Quality Control');
 assert.equal(await count(page,0),'1');
 await page.evaluate(()=>{window.qcFixtureRows=files[0].rows;});
 await tab(page,'Key');
 const apply=async type=>{
  await page.locator('#keyInput').setInputFiles(csvFile('synthetic-key.csv','Filename,Mouse_ID,Group,Session_type\na.csv,M1,Control,'+type+'\n'));
  await page.waitForFunction(expected=>effectiveSession(files[0])===expected,type);
  assert.equal(await page.evaluate(()=>files[0].rows===window.qcFixtureRows),true);
 };
 await apply('Bandit100');
 await tab(page,'Quality Control');
 await page.locator('#qSwitch').focus();
 await page.locator('#qSwitch').press('Home');
 assert.equal(await count(page,1),'1');
 assert.match(await page.locator('#investigationList').textContent(),/Limited strategy data/);
 await tab(page,'Key');
 await apply('FR1');
 await tab(page,'Quality Control');
 assert.equal(await count(page,0),'1');
 assert.doesNotMatch(await page.locator('#investigationList').textContent(),/Limited strategy data/);
}
