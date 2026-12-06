// Preliminary browser regression. Run in DevTools in a fresh FEDViz profile.
(async()=>{
 const assert=(v,m)=>{if(!v)throw Error(m);console.log('PASS: '+m)};
 const input=document.createElement('input');input.type='file';input.multiple=true;input.webkitdirectory=true;
 const picked=await new Promise(resolve=>{input.onchange=()=>resolve([...input.files]);input.click()});
 const paths=['Chow/M1.csv','Chow/day2/M2.csv','HFD/M1.csv','HFD/day2/M2.csv','Key.csv'];
 const wrap=p=>{const f=picked.find(f=>f.webkitRelativePath.split('/').slice(1).join('/')===p);if(!f)throw Error('Missing fixture: '+p);return {name:f.name,webkitRelativePath:p,text:()=>f.text(),arrayBuffer:()=>f.arrayBuffer(),originalFile:f}};
 assert(!files.length,'fresh application');
 $('appendFEDData').checked=false;
 await load(paths.map(wrap),true);
 assert(files.length===4,'four imported recordings');
 for(const [i,p] of paths.slice(0,4).entries()){
 const f=files.find(f=>f.name===p);assert(f&&f.status==='Matched'&&f.meta.Group===(i<2?'Chow':'HFD')&&f.meta.Mouse_ID===['C1','C2','H1','H2'][i],'metadata '+p);
 assert(f.rows.filter(r=>r.e==='Pellet').length===[12,16,4,8][i],'parsed pellet events '+p);
 }
 assert(new Set(files.map(f=>f.contentFingerprint)).size===4,'distinct fingerprints');
 assert(await recordingFingerprint(await wrap('duplicate-control/copy.csv').text())===files.find(f=>f.name===paths[0]).contentFingerprint,'duplicate fingerprint');
 $('appendFEDData').checked=true;await load([wrap('duplicate-control/copy.csv')],true);
 assert(files.length===5,'duplicate content retained for review');
 assert(files.filter(f=>f.contentFingerprint===files.find(f=>f.name===paths[0]).contentFingerprint).length===2,'exactly one duplicate pair');
 console.log('Inspect duplicate warning, exclude copy, verify raw total pellet means 14 and 6 with all-data filters, then save/reload. This script does not assert rendered plots or exercise native directory drag.');
})().catch(console.error);
