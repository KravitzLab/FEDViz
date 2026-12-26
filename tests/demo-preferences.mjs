import assert from 'node:assert/strict';

// The demo must open with its own selection/QC defaults, not a previous
// Bandit experiment's window or thresholds, and must not save over them.
export async function checkDemoPreferences(page,tab){
 const original=await page.evaluate(()=>{
  Object.assign(slice,sliceDefaults,{syncMinute:960,syncManual:true,mode:'Time',timeEdge:'First',timeMin:36,timeN:36,requireFull:false});
  Object.assign(qc,{pellets:300,hours:36,excludeRTC:true});banditSwitchMin=10;
  circLightsOff=16;protocolSettings['Bandit 80/20']=captureProtocolSettings();
  protocolSettings.FR1={...captureProtocolSettings(),hours:72};
  savePreferences();return localStorage.getItem(PREF_KEY);
 });
 const defaults=async()=>{
  await page.locator('#loadSampleData').click();
  await page.waitForFunction(()=>files.length===40);
  await tab(page,'Data Selection');
  const state=await page.evaluate(()=>({
   count:$('sliceCounts').textContent,retention:$('selectionRawRetention').textContent,
   sync:slice.syncMinute,mode:slice.mode,qc:[qc.pellets,qc.hours,banditSwitchMin,qc.excludeRTC],
   night:circLightsOff,persisted:localStorage.getItem(PREF_KEY)
  }));
  assert.equal(state.count,'40 of 40 recordings included');
  assert.equal(state.retention,'100.0% of recording time retained · 100.0% of trials retained');
  assert.deepEqual([state.sync,state.mode,state.qc,state.night],[1080,'All data',[0,0,1,false],18]);
  assert.equal(state.persisted,original);
 };
 const clear=async()=>{
  await tab(page,'Upload');
  await page.locator('#clearBtn').click();
  await page.locator('dialog.app-dialog').getByRole('button',{name:'OK',exact:true}).click();
  await page.waitForFunction(()=>files.length===0&&!demoMode);
 };
 const restored=async()=>{
  const state=await page.evaluate(()=>({
   sync:slice.syncMinute,minimum:slice.timeMin,qc:[qc.pellets,qc.hours,banditSwitchMin,qc.excludeRTC],
   night:circLightsOff,registry:protocolSettings,persisted:localStorage.getItem(PREF_KEY)
  }));
  assert.deepEqual([state.sync,state.minimum,state.qc,state.night],[960,36,[300,36,10,true],16]);
  assert.deepEqual(state.registry,JSON.parse(original).protocolSettings);
  assert.equal(state.persisted,original);
 };
 await defaults();
 // Exercise actual filter and QC handlers, including preference saves.
 await page.locator('#syncMinute').evaluate(el=>{el.value='960';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
 await tab(page,'Quality Control');
 await page.locator('#qHours').evaluate(el=>{el.value='20';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const demo=await page.evaluate(()=>({prefs:sessionSnapshot().preferences,persisted:localStorage.getItem(PREF_KEY)}));
 assert.equal(demo.prefs.slice.syncMinute,960);
 assert.equal(demo.prefs.hours,20);
 assert.equal(demo.prefs.protocolSettings['Bandit 80/20'].hours,20);
 assert.ok(!Object.hasOwn(demo.prefs.protocolSettings,'FR1'));
 assert.equal(demo.persisted,original);
 // Reset settings while sampling must also leave the real preference key intact.
 const reset=page.evaluate(()=>resetPreferences());
 await page.locator('dialog.app-dialog').getByRole('button',{name:'OK',exact:true}).click();
 await reset;
 assert.equal(await page.evaluate(()=>localStorage.getItem(PREF_KEY)),original);
 await clear();await restored();

 // Reloading while the demo is open must not save sample preferences on pagehide.
 await defaults();
 await page.reload({waitUntil:'load'});
 await page.waitForFunction(()=>files.length===0&&!demoMode);
 await restored();

 // Directly replacing the demo with an experimental recording restores the
 // actual protocol-specific filters, not the sample's altered state.
 await defaults();
 await tab(page,'Upload');
 await page.locator('#fileInput').setInputFiles({name:'real-bandit.csv',mimeType:'text/csv',buffer:Buffer.from(
  'DateTime,Event,Session_Type,Prob_left,Prob_right,High_prob_poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count\n'+
  '2025-01-01 18:00:00,Left,Bandit80,80,20,Left,0,1,0\n'+
  '2025-01-01 18:00:01,Pellet,Bandit80,80,20,Left,1,1,0\n'+
  '2025-01-04 18:00:00,Right,Bandit80,80,20,Left,1,1,1'
 )});
 await page.waitForFunction(()=>files.length===1&&!demoMode&&!importInProgress());
 assert.equal(await page.evaluate(()=>selectedProtocol),'Bandit 80/20');
 await restored();
}
