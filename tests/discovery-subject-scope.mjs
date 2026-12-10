import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function checkDiscoverySubjectScope({fresh,tab}){
 const {page:p,context,errors}=await fresh();
 try{
  const zip=async sets=>Buffer.from(await p.evaluate(async specs=>{
   const archive=new JSZip();
   for(const [line,assay,task] of specs)for(let i=1;i<=5;i++){
    const csv=['DateTime,Session_Type,Event,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count,Prob_Left,Prob_Right'];
    const n=task==='FR1'?i*2:i*4;
    for(let j=1;j<=n;j++){
     const prefix='2025-01-01 '+(j<=n/2?'08':'10')+':'+String(j).padStart(2,'0')+':';
     csv.push(prefix+'01,'+task+',Left,'+j+',0,'+(j-1)+','+(j-1)+',100,0',prefix+'03,'+task+',Pellet,'+j+',0,'+j+','+j+',100,0');
    }
    archive.file('Behavior/'+line+'/'+assay+'/L1/M'+i+'.csv',csv.join('\n'));
   }
   return Array.from(await archive.generateAsync({type:'uint8array'}));
  },sets));
  const a=['001_A','2_FR1','FR1'], b=['002_B','1_Bandit100_0','Bandit100'], paired=['001_A','1_Bandit100_0','Bandit100'];
  async function load(sets,n,name,append=false){
   await tab(p,'Upload');
   if(append)await p.locator('#appendFEDData').check();
   await p.locator('#fileInput').setInputFiles({name,mimeType:'application/zip',buffer:await zip(sets)});
   await p.waitForFunction(n=>files.length===n&&!importInProgress(),n);
   await tab(p,'Key');
   const key=await p.evaluate(()=>['Filename,Mouse_ID,Group',...files.map(f=>[f.name,f.name.match(/M\d+(?=\.csv$)/)[0],'Control'].join(','))].join('\n'));
   const keyName=name+'.csv';
   await p.locator('#keyInput').setInputFiles({name:keyName,mimeType:'text/csv',buffer:Buffer.from(key)});
   await p.waitForFunction(n=>keyMsg===n&&files.every(f=>f.status==='Matched'),keyName);
  }
  const anchor='FR1 · Total_pellets', target='Bandit 100/0 · Total_pellets';
  async function calculate(){
   await tab(p,'Quality Control');
   await p.locator('#protocolTicks button').filter({hasText:'Bandit'}).click();
   await p.locator('#qSwitch').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
   await tab(p,'Cross-task');
   await p.locator('#crossAnchorTask').selectOption('FR1');
   await p.locator('#crossAnchorMetric').selectOption(anchor);
   await p.locator('#discScope').selectOption('across');
   return p.evaluate(()=>{
    const result=crossTaskCollect();
    return {size:result.rows.length,paired:result.rows.filter(row=>row.tasks.size===2).map(row=>Object.values(row.sources)),coverage:result.coverage};
   });
  }
  await load([a,b],10,'separate-cohorts.zip');
  if(!await p.evaluate(()=>betaTestingEnabled)){
   await p.locator('#appSettings > summary').click();await p.locator('#betaTesting').click();await p.locator('#appSettings > summary').click();
  }
  const separate=await calculate();
  assert.equal(separate.size,10);
  assert.deepEqual(separate.paired,[]);
  assert.deepEqual(separate.coverage.map(c=>c['Unique mice']),[5,5]);
  await p.waitForFunction(()=>$('discStatus').textContent.includes('No eligible relationships'));
  assert.ok(await p.locator('#discExport').isDisabled());

  await load([paired],15,'same-line-addition.zip',true);
  const real=await calculate();
  assert.equal(real.size,10);
  assert.equal(real.paired.length,5);
  assert.ok(real.paired.every(paths=>paths.every(path=>path.includes('/001_A/'))));
  assert.deepEqual(real.coverage.map(c=>c['Unique mice']),[10,5]);
  await p.waitForFunction(m=>document.querySelector('.discovery-card[data-metric="'+m+'"] .js-plotly-plot')?.layout?.title?.text==='R²=1.000 · n=5',target);
  await p.locator('#analysisDownloads > summary').click();
  const download=p.waitForEvent('download');await p.locator('#discExport').click();
  const raw=await readFile(await(await download).path(),'utf8');
  const row=await p.evaluate(([raw,m])=>Papa.parse(raw,{header:true,skipEmptyLines:true}).data.find(r=>r.Metric_X===m),[raw,target]);
  assert.equal(row.n,'5');assert.equal(row.r,'1');
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}
