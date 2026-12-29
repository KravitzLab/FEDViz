import assert from 'node:assert/strict';

async function mockSSPFolder(p,scenario){
 await p.addInitScript(scenario=>{
  let videoReads=0;const archiveReads=[];
  const dir=(name,entries)=>({name,kind:'directory',async *entries(){yield* Object.entries(entries)},async getDirectoryHandle(name){if(!entries[name])throw Error('missing');return entries[name]}});
  const file=(name,getFile)=>({name,kind:'file',getFile});
  const tasks=['Bandit100_0','FR1','BEAM','Bandit80_20','PR'];
  const sessions=['Bandit100','FR1','BEAM','Bandit80','PR1'];
  const paths=['raw/bandit100.csv','raw/shared.csv','raw/beam.csv','raw/shared.csv','raw/pr.csv'];
  const filePath=(i)=>'Behavior/001_FIXTURE/'+(i+1)+'_'+tasks[i]+'/L1/'+tasks[i]+'.zip/'+paths[i];
  window.__videoReads=()=>videoReads;window.__archiveReads=()=>archiveReads;
  window.showDirectoryPicker=async()=>{
    const folders={};
    tasks.forEach((task,i)=>{
     const name=task+'.zip';
     const fh=file(name,async()=>{
      archiveReads.push(task);
      const csv=i===2?
       'DateTime,Mouse_ID,Activity_Percent,Inactivity_Percent\n2025-01-01 18:00:00,Mouse3,0.40,0.60\n2025-01-01 19:00:00,Mouse3,0.20,0.80':
       ['DateTime,Session_Type,Event,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count,Prob_Left,Prob_Right',
        '2025-01-01 18:00:00,'+sessions[i]+',Left,1,0,0,0,'+(i===3?'80,20':'100,0'),
        '2025-01-01 18:02:00,'+sessions[i]+',Pellet,1,0,1,1,'+(i===3?'80,20':'100,0'),
        '2025-01-01 19:02:00,'+sessions[i]+',Right,1,1,1,1,'+(i===3?'20,80':'0,100'),
        '2025-01-01 20:02:00,'+sessions[i]+',Pellet,1,1,2,2,'+(i===3?'20,80':'0,100')].join('\n');
      const zip=new JSZip();zip.file(paths[i],csv);return new File([await zip.generateAsync({type:'uint8array'})],name);
     });
     folders[(i+1)+'_'+task]=dir((i+1)+'_'+task,{L1:dir('L1',{[name]:fh,'large.mp4':file('large.mp4',()=>{videoReads++;throw Error('unexpected video read')})})});
    });
    if(scenario!=='missing')folders['Fixture Key.xlsx']=file('Fixture Key.xlsx',async()=>{
     const ws=XLSX.utils.aoa_to_sheet([['Filename','Mouse_ID','Genotype','Group'],
      ...(scenario==='full'?tasks.map((task,i)=>[filePath(i),'Mouse'+(i+1),i%2?'Het':'WT',i%2?'Other':'Control']):
       [['raw/bandit100.csv','Mouse1','WT','Control'],['shared.csv','Undetermined','Het','Other'],['elsewhere/beam.csv','Mouse3','WT','Control'],['elsewhere/pr.csv','Mouse5','WT','Control']])]);
     const w=XLSX.utils.book_new();XLSX.utils.book_append_sheet(w,ws,'Key');
     return new File([XLSX.write(w,{type:'array',bookType:'xlsx'})],'Fixture Key.xlsx');
    });
    return dir('Behavior',{'001_FIXTURE':dir('001_FIXTURE',folders),'other.mp4':file('other.mp4',()=>{videoReads++;throw Error('unexpected video read')})});
  };
 },scenario);
}

export async function checkSSPDriveKey({fresh,tab}){
 for(const scenario of ['partial','full','missing']){
  const {page:p,context,errors}=await fresh();
  try{
   await mockSSPFolder(p,scenario);
   await p.reload();
   assert.ok(await p.locator('#loadedKeyCoverage').isHidden());
   await p.locator('#appSettings summary').click();
   await p.locator('#sspDriveToggle').click();
   await p.locator('#appSettings summary').click();
   const wrong=await p.evaluate(()=>{window.__validSSPPicker=window.showDirectoryPicker;window.showDirectoryPicker=async()=>({name:'Wrong folder',kind:'directory',async *entries(){throw Error('Wrong folder must not be scanned')}});return true});
   await p.locator('#sspDriveFolder').click();
   await p.waitForFunction(()=>$('sspDriveStatus').textContent==='Error: Choose a folder named "Behavior"');
   assert.equal(await p.locator('#sspDriveQuick').getAttribute('data-connected'),'false');
   await p.evaluate(()=>{window.showDirectoryPicker=window.__validSSPPicker});
   await p.locator('#sspDriveFolder').click();
   await p.waitForFunction(()=>document.getElementById('sspDriveImport').title.includes('5 L1 ZIP archives'));
   assert.ok(await p.locator('#sspDriveFolder').isHidden());
   assert.match(await p.locator('#sspDriveGene').textContent(),/FIXTURE/);
   assert.match(await p.locator('#sspDriveEstimate').textContent(),/~.*–/);
   await p.evaluate(()=>{window.showDirectoryPicker=async()=>{throw new DOMException('Cancelled','AbortError')}});
   await p.locator('#sspDriveGene').click();
   await p.locator('#sspDriveChangeFolder').click();
   assert.match(await p.locator('#sspDriveGene').textContent(),/FIXTURE/);
   assert.ok(await p.locator('#sspDriveImport').isEnabled());
   await p.evaluate(()=>{window.showDirectoryPicker=window.__validSSPPicker});
   await p.locator('#sspDriveGene').click();
   await p.locator('#sspDriveChangeFolder').click();
   await p.waitForFunction(()=>$('sspDriveGene').textContent.includes('FIXTURE')&&!$('sspDriveImport').disabled);
   const alignment=await p.evaluate(()=>{const gene=$('sspDriveGene'),status=$('sspDriveStatus'),before=gene.getBoundingClientRect();const text=status.textContent;status.textContent='Finding five tasks and Excel Key…';const after=gene.getBoundingClientRect();status.textContent=text;return Math.abs(before.top-after.top)<1});assert.equal(alignment,true);
   if(scenario==='full'){
    // Filtering must prevent unrequested ZIPs from being read, while keeping the Key.
    await p.locator('#sspDriveTasks').click();
    await p.locator('[data-task-only="BEAM"]').click();
    await p.waitForFunction(()=>$('sspDriveImport').title.includes('1 L1 ZIP archives')&&!$('sspDriveImport').disabled);
    assert.match(await p.locator('#sspDriveTasks').textContent(),/BEAM/);
    assert.match(await p.locator('#sspDriveEstimate').textContent(),/~3s–5s/);
    await p.locator('#sspDriveImport').click();
    await p.waitForFunction(()=>files.length===1&&!importInProgress()&&$('fedUploadStatus').textContent==='Import complete');
    assert.deepEqual(await p.evaluate(()=>({tasks:files.map(recordingProtocol),status:files[0].status,reads:window.__archiveReads()})),{tasks:['BEAM'],status:'Matched',reads:['BEAM']});
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('fedviz-ssp-drive-preferences-v1')).timings.BEAM?.length===1);
    await p.locator('#sspDriveTasks').click();
    await p.locator('[data-task="FR1"]').click();
    await p.waitForFunction(()=>$('sspDriveImport').title.includes('2 L1 ZIP archives')&&!$('sspDriveImport').disabled);
    assert.match(await p.locator('#sspDriveTasks').textContent(),/2 tasks/);
    await p.locator('#sspDriveNoTasks').click();
    assert.ok(await p.locator('#sspDriveImport').isDisabled());
    assert.equal(await p.locator('#sspDriveEstimate').textContent(),'');
    await p.locator('#sspDriveAllTasks').click();
    await p.locator('#sspDriveTaskDone').click();
    await p.waitForFunction(()=>$('sspDriveImport').title.includes('5 L1 ZIP archives')&&!$('sspDriveImport').disabled);
    assert.match(await p.locator('#sspDriveTasks').textContent(),/All tasks/);
   }
   // A new connector import must not inherit manual grouping from a prior dataset.
   await p.evaluate(()=>{for(const task of ['Bandit 100/0','Bandit 80/20','FR1','PR1','BEAM'])protocolSettings[task]={...captureProtocolSettings(),gx:'Group',autoGroup:false};gx='Group';autoGroup=false});
   await p.locator('#sspDriveImport').click();
   await p.waitForFunction(()=>files.length===5&&!importInProgress()&&$('fedUploadStatus').textContent==='Import complete');
   const read=()=>p.evaluate(()=>({detail:$('fedUploadDetail').textContent,gx,selectedProtocol,records:files.map(f=>[recordingProtocol(f),f.status,f.meta.Genotype||null]),videoReads:window.__videoReads()}));
   const output=await read(),taskGrouping=[[output.selectedProtocol,output.gx]],isFull=scenario==='full';
   const selectTask=async(task)=>{
    const target=p.locator('#protocolTicks button').filter({hasText:task});if(await target.getAttribute('aria-pressed')!=='true')await target.click();
    for(const label of await p.locator('#protocolTicks button[aria-pressed="true"]').allTextContents()){if(!label.includes(task))await p.locator('#protocolTicks button').filter({hasText:label}).click();}
    await p.waitForFunction(task=>selectedProtocol===task,task);
   };
   for(const [task] of output.records.filter(r=>r[0]!==output.selectedProtocol)){
    await selectTask(task);
    const state=await read();taskGrouping.push([state.selectedProtocol,state.gx]);
   }
   assert.equal(output.videoReads,0);
   assert.deepEqual(taskGrouping.map(([task,value])=>[task,value]),taskGrouping.map(([task])=>[task,'Genotype']));
   if(scenario==='missing'){
    assert.match(output.detail,/No Key matched/);
    assert.ok(await p.locator('#loadedKeyCoverage').isHidden());
   }else{
    const counts=isFull?'5/5 matched · 0 ambiguous · 0 unmatched':'1/5 matched · 2 ambiguous · 2 unmatched';
    assert.equal(output.detail,'Key: '+counts);
    assert.equal(await p.locator('#loadedKeyCoverageSummary').innerText(),'Key: '+counts);
    await p.locator('#loadedKeyCoverageSummary').click();
    const lines=await p.locator('#loadedKeyCoverageTasks li').allTextContents();
    assert.deepEqual(lines,output.records.map(([task,status,genotype])=>
     task+': '+(status==='Matched'?'1/1 matched · 0 ambiguous · 0 unmatched':status==='Ambiguous'?'0/1 matched · 1 ambiguous · 0 unmatched':'0/1 matched · 0 ambiguous · 1 unmatched')+' · Genotype '+(genotype?1:0)+'/1'
    ));
   }
   if(isFull){
    const restored=await p.evaluate(()=>{
     const saved=JSON.parse(JSON.stringify(sessionSnapshot()));
     return decodeVizSession(saved).map(f=>[f.preferGenotypeGrouping===true,defaultGroup([f])]);
    });
    assert.deepEqual(restored,Array.from({length:5},()=>[true,'Genotype']));
    await tab(p,'Stats');
    await p.locator('#plotQuickGroup').selectOption('Group');
    const current=(await read()).selectedProtocol,other=taskGrouping.find(([task])=>task!==current)[0];
    await selectTask(other);assert.equal((await read()).gx,'Genotype');
    await selectTask(current);assert.equal((await read()).gx,'Group');
   }
   if(isFull){
    await p.evaluate(async()=>{const original=appConfirm;try{appConfirm=async()=>true;await resetPreferences()}finally{appConfirm=original}});
    assert.equal(await p.locator('#sspDriveToggle').getAttribute('aria-pressed'),'false');
    assert.ok(await p.locator('#sspDriveQuick').isHidden());
    assert.equal(await p.locator('#sspDriveQuick').getAttribute('data-connected'),'false');
    assert.equal(await p.evaluate(()=>localStorage.getItem('fedviz-ssp-drive-enabled')),'0');
    assert.equal(await p.evaluate(()=>localStorage.getItem('fedviz-ssp-drive-preferences-v1')),null);
    assert.equal(await p.evaluate(()=>files.length),5);
    await p.reload();assert.equal(await p.locator('#sspDriveToggle').getAttribute('aria-pressed'),'false');
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
}
