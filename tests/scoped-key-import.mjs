import assert from 'node:assert/strict';

export async function checkScopedAndSupplementalKeys({fresh,tab}){
 const {page:p,context,errors}=await fresh();
 try {
 await p.addInitScript(()=>{
   const dir=(name,entries)=>({name,kind:'directory',async *entries(){yield* Object.entries(entries)},async getDirectoryHandle(n){if(!entries[n])throw Error('missing '+n);return entries[n]}});
   const file=(name,getFile)=>({name,kind:'file',getFile});
   window.csvFor=m=>['DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count','2025-01-01 08:'+m+':01,Left,FR1,1,0','2025-01-01 08:'+m+':03,Pellet,FR1,1,1','2025-01-01 22:'+m+':01,Left,FR1,2,1','2025-01-01 22:'+m+':03,Pellet,FR1,2,2'].join('\n');
   window.showDirectoryPicker=async()=>{
    function line(n,stem,records,keyRows){
     const zipname=stem+'-fr1.zip';
     return dir(n,{'2_FR1':dir('2_FR1',{L1:dir('L1',{[zipname]:file(zipname,async()=>{const z=new JSZip();for(const [id,m] of records)z.file('raw/'+stem+'-'+id+'.csv',csvFor(m));return new File([await z.generateAsync({type:'uint8array'})],zipname)})})}),
     [stem+' Key.xlsx']:file(stem+' Key.xlsx',async()=>{const w=XLSX.utils.book_new();XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet([['Mouse_ID','Genotype','Group'],...keyRows]),'Key');return new File([XLSX.write(w,{type:'array',bookType:'xlsx'})],stem+' Key.xlsx')})});
    }
    return dir('Behavior',{'001_A':line('001_A','A',[['M1','00'],['M3','03']],[['M1','Het','A only']]),'002_B':line('002_B','B',[['M1','01'],['M2','02']],[['M2','WT','B only']])});
   };
 });
 await p.reload();
 await p.locator('#appSettings summary').click();
 await p.locator('#sspDriveToggle').click();
 await p.locator('#appSettings summary').click();
 await p.locator('#sspDriveFolder').click();
 const ready=async(n)=>p.waitForFunction(n=>files.length===n&&!importInProgress()&&$('fedUploadStatus').textContent==='Import complete',n);
 const read=()=>p.evaluate(()=>({
  records:files.map(f=>[f.name,f.status,f.meta.Mouse_ID??null,f.meta.Genotype??null]),
  coverage:$('loadedKeyCoverageSummary').textContent,
  keyMsg,key:key.map(k=>[k.filename??null,k.Mouse_ID??null,k.Genotype??null])
 }));
 await p.locator('#sspDriveGene').click();
 await p.locator('[data-gene="001_A"]').click();
 await p.locator('#sspDriveDone').click();
 await p.waitForFunction(()=>$('sspDriveImport').title.includes('1 L1 ZIP archives'));
 await p.locator('#sspDriveImport').click();await ready(2);
 const first=await read();
 assert.deepEqual(first.records.map(r=>r.slice(1,4)),[['Matched','M1','Het'],['Unmatched','A-M3',null]]);
 await p.locator('#appendFEDData').check();
 await p.locator('#sspDriveGene').click();
 await p.locator('[data-gene="001_A"]').click();
 await p.locator('[data-gene="002_B"]').click();
 await p.locator('#sspDriveDone').click();
 await p.waitForFunction(()=>$('sspDriveImport').title.includes('1 L1 ZIP archives'));
 await p.locator('#sspDriveImport').click();await ready(4);
 const second=await read();
 assert.deepEqual(second.records.slice(2).map(r=>r.slice(1,4)),[['Unmatched','B-M1',null],['Matched','M2','WT']]);
 assert.equal(second.coverage,'Key: 2/4 matched · 0 ambiguous · 2 unmatched');
 assert.ok(!second.key.some(([f,id,g])=>f?.includes('002_B')&&id==='M1'&&g==='Het'));
 await tab(p,'Key');
 await p.getByRole('textbox',{name:'Group '+first.records[1][0],exact:true}).fill('Manual group');
 await p.getByRole('textbox',{name:'Group '+first.records[1][0],exact:true}).press('Tab');
 await tab(p,'Quality Control');
 await p.locator('[data-qc-exclude][aria-label="Exclude '+first.records[1][0]+'"]').check();
 await tab(p,'Upload');
 const lateKey='Filename,Mouse_ID,Genotype,Group,Exclude\n'+first.records[1][0]+',M3,WT,From Key,0\n';
 await p.evaluate(csv=>{const dataTransfer=new DataTransfer();dataTransfer.items.add(new File([csv],'late-key.csv',{type:'text/csv'}));$('uploadSidebarOptions').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));},lateKey);
 await p.waitForFunction(()=>keyMsg.endsWith('late-key.csv')&&!importInProgress());
 const late=await read();
 assert.deepEqual(late.records[1].slice(1,4),['Matched','M3','WT']);
 assert.equal(late.coverage,'Key: 3/4 matched · 0 ambiguous · 1 unmatched');
 const reopened=await p.evaluate(()=>({
  group:files[1].meta.Group,override:overrides.get(files[1].name),
  saved:decodeVizSession(JSON.parse(JSON.stringify(sessionSnapshot()))).map(f=>[f.status,f.meta.Genotype??null,f.meta.Group])
 }));
 assert.deepEqual(reopened,{group:'Manual group',override:true,saved:[['Matched','Het','A only'],['Matched','WT','Manual group'],['Unmatched',null,''],['Matched','WT','B only']]});
 const snapshot=await p.evaluate(()=>JSON.stringify(sessionSnapshot()));
 await p.locator('#vizInput').setInputFiles({name:'scoped-key-roundtrip.json',mimeType:'application/json',buffer:Buffer.from(snapshot)});
 await p.getByRole('button',{name:'Load session',exact:true}).click();
 await p.waitForFunction(()=>lastDatasetSessionName==='scoped-key-roundtrip.json'&&!datasetBusy);
 assert.deepEqual((await read()).records.map(r=>r.slice(1,4)),late.records.map(r=>r.slice(1,4)));
 await p.locator('#appendFEDData').check();
 // A later recording of A/M1 can reuse its own line's Key without a new workbook.
 await p.evaluate(async()=>{
  const zip=new JSZip();zip.file('raw/A-M1-new.csv',csvFor('04'));
  const name='another.zip',f=new File([await zip.generateAsync({type:'uint8array'})],name);
  await load([{name,webkitRelativePath:'Behavior/001_A/2_FR1/L1/'+name,originalFile:f}],true,'Genotype');
 });
 await ready(5);
 assert.deepEqual((await read()).records[4].slice(1,4),['Matched','M1','Het']);
 // A single drag selects both gene lines for a single replace import. Both Keys
 // must be applied independently even though the lines share Mouse_ID M1.
 await p.locator('label[for="replaceFEDData"]').click();
 assert.ok(await p.locator('#replaceFEDData').isChecked());
 await p.locator('#sspDriveGene').click();
 await p.locator('#sspDriveSelectAll').click();
 assert.equal(await p.locator('#sspDriveGeneList [aria-checked="true"]').count(),2);
 await p.waitForFunction(()=>$('sspDriveImport').title.includes('2 L1 ZIP archives')&&!$('sspDriveImport').disabled);
 await p.locator('#sspDriveDeselectAll').click();
 assert.equal(await p.locator('#sspDriveGeneList [aria-checked="true"]').count(),0);
 await p.waitForFunction(()=>$('sspDriveImport').disabled);
 assert.equal(await p.locator('#sspDriveEstimate').textContent(),'');
 const a=await p.locator('[data-gene="001_A"]').boundingBox(),b=await p.locator('[data-gene="002_B"]').boundingBox();
 await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
 await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:5});await p.mouse.up();
 assert.equal(await p.locator('#sspDriveGeneList [aria-checked="true"]').count(),2);
 await p.locator('#sspDriveDone').click();
 await p.waitForFunction(()=>$('sspDriveImport').title.includes('2 L1 ZIP archives')&&!$('sspDriveImport').disabled);
 assert.match(await p.locator('#sspDriveEstimate').textContent(),/~20s–2m/);
 await p.locator('#sspDriveImport').click();await ready(4);
 const batch=await read();
 assert.deepEqual(batch.records.map(r=>r.slice(1,4)),[['Matched','M1','Het'],['Unmatched','A-M3',null],['Unmatched','B-M1',null],['Matched','M2','WT']]);
 assert.equal(batch.coverage,'Key: 2/4 matched · 0 ambiguous · 2 unmatched');
 assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
