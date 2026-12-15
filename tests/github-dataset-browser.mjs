import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Exercise the real FEDViz uploader with the repository's existing synthetic
// FR1 fixtures. The mock intercepts only public GitHub GET requests.
export async function checkGitHubDataset({fresh}){
 const {page:p,context,errors}=await fresh();
 try{
  const folder='examples/multiple-folders',sha='a'.repeat(40),otherSha='b'.repeat(40),root='c'.repeat(40),examples='d'.repeat(40),leaf='e'.repeat(40);
  const original=['Chow/M1.csv','Chow/day2/M2.csv','HFD/M1.csv','HFD/day2/M2.csv'];
  const filenames=[...original,'Key.csv','ambiguous-key.csv','duplicate-control/copy.csv'];
  const raw=new Map(await Promise.all(filenames.map(async name=>[name,await readFile(new URL('../'+folder+'/'+name,import.meta.url),'utf8')])));
  raw.set('Second Key.csv',raw.get('Key.csv').replaceAll(',HFD',',Alternative'));
  const combined='DateTime,Event,Pellet_Count,Filename,Mouse_ID\n2026-01-01 18:00:01,Pellet,1,mouseA.csv,A\n2026-01-01 18:00:02,Pellet,1,mouseB.csv,B\n';
  raw.set('combined.csv',combined);
  const combinedZip=await p.evaluate(async csv=>{const z=new JSZip();z.file('combined.csv',csv);return Array.from(await z.generateAsync({type:'uint8array'}))},combined);
  raw.set('combined.zip',Buffer.from(combinedZip));
  const entries=[...raw].map(([path,body])=>({path,type:'blob',mode:'100644',size:Buffer.byteLength(body),sha:createHash('sha1').update(body).digest('hex')}));
  const dir=(path,sha)=>({path,sha,type:'tree',mode:'040000'});
  let failRaw=false;
  const requests=[];
  const cors={'access-control-allow-origin':'*','access-control-expose-headers':'x-ratelimit-remaining,x-ratelimit-reset'};
  const send=(route,body,status=200)=>route.fulfill({status,headers:cors,contentType:Buffer.isBuffer(body)?'application/zip':typeof body==='string'?'text/plain':'application/json',body:Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body)});
  await p.route('https://api.github.com/**',async route=>{
   const url=new URL(route.request().url()),parts=url.pathname.split('/').map(decodeURIComponent),other=parts[2]==='Other',sample=parts[3]==='Barrett2024';requests.push(url.href);
   assert.equal(route.request().method(),'GET');assert.ok(!route.request().headers().authorization);
   if(parts.length===4)return send(route,{default_branch:'main',private:false,full_name:other?'Other/Data':sample?'KravitzLab/Barrett2024':'KravitzLab/FEDViz'});
   if(parts[4]==='commits')return parts[5]==='main'?send(route,{sha:other?otherSha:sha,commit:{tree:{sha:root}}}):send(route,{},404);
   if(parts[4]==='git'&&parts[5]==='trees'){
    const id=parts[6];if(sample){if(id===root)return send(route,{truncated:false,tree:[dir('Data',examples)]});if(id===examples)return send(route,{truncated:false,tree:[dir('Fig4',leaf)]});if(id===leaf)return send(route,{truncated:false,tree:[dir('CurratedData_Renamed','f'.repeat(40))]});if(id==='f'.repeat(40))return send(route,{truncated:false,tree:entries})}if(id===root&&!url.search)return send(route,{truncated:false,tree:[dir('examples',examples)]});
    if(id===examples)return send(route,{truncated:false,tree:[dir('multiple-folders',leaf)]});
    if(id===leaf)return send(route,{truncated:false,tree:other?entries.filter(e=>e.path===original[0]):entries});
    if(id===root&&url.search)return send(route,{truncated:false,tree:entries.map(e=>({...e,path:folder+'/'+e.path}))});
   }
   return send(route,{},404);
  });
  await p.route('https://raw.githubusercontent.com/**',async route=>{
   const url=new URL(route.request().url()),parts=url.pathname.slice(1).split('/').map(decodeURIComponent);requests.push(url.href);
   assert.equal(route.request().method(),'GET');assert.ok(!route.request().headers().authorization);
   assert.equal(parts[2],parts[0]==='Other'?otherSha:sha);
   const path=parts.slice(5).join('/');if(failRaw&&path===original[2])return send(route,'not found',404);
   return raw.has(path)?send(route,raw.get(path)):send(route,'not found',404);
  });
  // Settings are opt-in, persistent on this browser, and resettable.
  const toggle=p.locator('#githubDatasetToggle'),panel=p.locator('#githubDatasetConnector');
  const settings=p.locator('#appSettings summary');
  assert.equal(await panel.isVisible(),false);
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.equal(requests.length,0);
  await settings.click();await toggle.click();await settings.click();
  assert.equal(await panel.isVisible(),true);assert.equal(await toggle.getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#githubDatasetURL').inputValue(),'https://github.com/KravitzLab/Barrett2024/tree/main/Data/Fig4/CurratedData_Renamed');
  assert.equal(await p.evaluate(()=>localStorage.getItem('fedviz-github-dataset-enabled')),'1');
  await p.reload();await p.waitForFunction(()=>typeof initGitHubDataset==='function');
  assert.equal(await panel.isVisible(),true);assert.equal(await p.locator('#githubDatasetURL').inputValue(),'https://github.com/KravitzLab/Barrett2024/tree/main/Data/Fig4/CurratedData_Renamed');
  await p.waitForFunction(()=>!importInProgress()&&!$('githubDatasetImport').disabled);
  await p.evaluate(()=>document.dispatchEvent(new Event('fedviz:restore-default-settings')));
  assert.equal(await panel.isVisible(),false);assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>localStorage.getItem('fedviz-github-dataset-enabled')),'0');
  await settings.click();await toggle.click();await settings.click();
  assert.equal(await p.locator('#githubDatasetScan').count(),0);
  assert.equal(await panel.evaluate(el=>el.tagName),'DIV');
  assert.equal(await p.locator('#githubDatasetImport').textContent(),'Import from GitHub');
  await p.waitForFunction(()=>!importInProgress()&&$('fedUploadStatus').textContent==='GitHub scan complete'&&!$('githubDatasetImport').disabled);
  assert.ok(requests.some(url=>url.includes('/repos/KravitzLab/Barrett2024')));assert.match(await p.locator('#githubDatasetURL').getAttribute('title'),/Barrett et al\. \(2025\), Current Biology/);assert.ok(requests.every(url=>!url.includes('raw.githubusercontent.com')));
  const scan=async url=>{
   const input=p.locator('#githubDatasetURL');await input.fill(url);await input.dispatchEvent('input');
   await p.waitForFunction(()=>!importInProgress()&&$('fedUploadStatus').textContent==='GitHub scan complete'&&!$('githubDatasetImport').disabled);
   assert.equal(await p.locator('#githubDatasetURL').evaluate(el=>getComputedStyle(el).gridColumn),'1 / -1');
   const levels=await p.locator('#githubDatasetGrouping option').allTextContents();assert.ok(levels.some(label=>label.startsWith('Group by: Level 1')));assert.ok(levels.every(label=>label.startsWith('Group by: ')));assert.equal(await p.locator('#githubDatasetStatus').isHidden(),true);
   await p.locator('#githubDatasetGrouping').selectOption('none');
  };
  const choose=async names=>p.locator('#githubDatasetFiles input[data-index]').evaluateAll((inputs,names)=>{
   for(const input of inputs){const path=input.parentElement.title;input.checked=names.some(n=>path==='examples/multiple-folders/'+n);input.dispatchEvent(new Event('change',{bubbles:true}))}
  },names);
  const importSelected=async(n,status='Import complete')=>{
   await p.locator('#githubDatasetImport').click();
   await p.waitForFunction(({n,status})=>files.length===n&&!importInProgress()&&$('fedUploadStatus').textContent===status,{n,status});
  };
  const state=()=>p.evaluate(()=>({
   records:files.map(f=>({name:f.name,status:f.status,group:f.meta.Group??'',id:f.meta.Mouse_ID??'',pellets:f.rows.filter(r=>r.e==='Pellet').length,fp:f.contentFingerprint})),
   warnings:[...uploadWarnings],sources:[...loadedSources],keyRows:key.map(k=>({...k})),keyMsg,
  }));
  const url='https://github.com/KravitzLab/FEDViz/tree/main/'+folder;
  const prefix='github.com/KravitzLab/FEDViz/'+sha+'/'+folder+'/';
  await scan(url);await choose([...original,'Key.csv']);await importSelected(4);
  const first=await state();
  for(const [i,name] of original.entries()){
   const record=first.records.find(f=>f.name===prefix+name);
   assert.ok(record,'missing '+name);assert.equal(record.status,'Matched');assert.equal(record.group,i<2?'Chow':'HFD');assert.equal(record.id,['C1','C2','H1','H2'][i]);assert.equal(record.pellets,[12,16,4,8][i]);assert.ok(record.fp);
  }
  assert.equal(new Set(first.records.map(r=>r.fp)).size,4);
  assert.ok(first.sources.every(s=>s.startsWith(prefix)));
  const snapshot=await p.evaluate(()=>JSON.parse(JSON.stringify(sessionSnapshot())));
  assert.ok(snapshot.state.key.every(k=>k._fedvizGitHubKeyScope==='github.com/kravitzlab/fedviz/'+sha));
  assert.deepEqual(await p.evaluate(s=>decodeVizSession(s).map(f=>[f.name,f.contentFingerprint,f.meta.Group]),snapshot),first.records.map(f=>[f.name,f.fp,f.group]));
  await p.locator('label[for="appendFEDData"]').click();assert.ok(await p.locator('#appendFEDData').isChecked());await choose(['duplicate-control/copy.csv']);await importSelected(5);
  const dup=await state();assert.equal(dup.records.filter(r=>r.fp===first.records.find(f=>f.name===prefix+original[0]).fp).length,2);
  // Same relative filename in another repository must not inherit this Key.
  await scan('https://github.com/Other/Data/tree/main/'+folder);await choose([original[0]]);await importSelected(6);
  const other=await state();assert.deepEqual(other.records.slice(0,4),first.records);
  assert.equal(other.records.at(-1).status,'Unmatched');assert.equal(other.records.at(-1).group,'');
  // A failed raw download in replace mode must not clear the old dataset.
  await p.locator('label[for="replaceFEDData"]').click();assert.ok(await p.locator('#replaceFEDData').isChecked());await scan(url);await choose([...original,'Key.csv']);failRaw=true;await importSelected(6,'GitHub download failed');
  assert.deepEqual((await state()).records,other.records);failRaw=false;
  // Two individually matching Keys must not be selected automatically.
  await choose([...original,'Key.csv','Second Key.csv']);await importSelected(4);
  const multiple=await state();assert.match(multiple.warnings.join('\n'),/Multiple matching metadata keys/);assert.ok(multiple.records.every(f=>f.status!=='Matched'));
  // The existing negative-control basename is ambiguous in the selected folder.
  await choose([...original,'ambiguous-key.csv']);await importSelected(4);
  const ambiguous=await state();assert.match(ambiguous.warnings.join('\n'),/did not uniquely match/);assert.ok(ambiguous.records.every(f=>f.group!=='Wrong'&&f.id!=='WRONG'));
  // A repository root URL produces the same pinned path and same Key matches.
  await scan('https://github.com/KravitzLab/FEDViz');await choose([...original,'Key.csv']);await importSelected(4);
  assert.deepEqual((await state()).records,first.records);
  await scan(url);await p.locator('#githubDatasetGrouping').selectOption('1');await choose([...original,'combined.csv','combined.zip']);assert.match(await p.locator('#githubDatasetGroupingPreview').textContent(),/Chow \(2\).*HFD \(2\)/);await importSelected(4);
  const grouped=await state();assert.deepEqual(grouped.records.map(f=>f.group).sort(),['Chow','Chow','HFD','HFD']);assert.ok(grouped.keyRows.every(k=>k.Folder&&k.Source));assert.equal(grouped.warnings.filter(w=>w.includes('combined dataset')).length,2);assert.ok(grouped.records.every(f=>!f.name.includes('combined')));
  assert.ok(requests.some(url=>url.includes('/git/trees/')));assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
