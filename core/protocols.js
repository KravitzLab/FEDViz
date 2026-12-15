let betaTestingEnabled=false;
try{betaTestingEnabled=localStorage.getItem('fedviz-beta-features')==='true'}catch(e){}
// FEDViz — core/protocols.js
const PREF_KEY='fedviz-settings-v1';
const banditScheduleCache=new WeakMap();
function banditSchedule(f){
 const label=effectiveSession(f),cached=banditScheduleCache.get(f);if(cached?.label===label&&cached.rows===f.rows)return cached.value;
 const pairs=new Set();for(const r of f.rows){if(!choice(r)||!finite(r.pl)||!finite(r.pr))continue;let a=r.pl,b=r.pr;if(Math.abs(a+b-1)<1e-6){a*=100;b*=100}if(a<0||b<0||Math.abs(a+b-100)>1e-6)continue;pairs.add([Math.max(a,b),Math.min(a,b)].map(x=>+x.toFixed(4)).join('/'))}
 const value=pairs.size===1?'Bandit '+[...pairs][0]:pairs.size>1?'Bandit mixed ('+[...pairs].sort().join(', ')+')':/^(bandit)[ _-]*\d+/i.test(label)?'Bandit '+label.replace(/^bandit[ _-]*/i,''):'Bandit (schedule unknown)';
 banditScheduleCache.set(f,{label,rows:f.rows,value});return value;
}
function recordingProtocol(f){
 if(isBeam(f))return 'BEAM';if(isFreeFeed(f))return 'FREE_FEED';if(isBandit(f))return banditSchedule(f);if(isFR1(f))return 'FR1';if(isPRExp(f))return 'PRExp';if(isPR1(f))return 'PR1';
 const raw=String(f.sessionType||'').trim(),meta=String(f.meta.Session_type||'').trim(),label=[raw,meta].find(v=>v&&!/^(unknown|na|n\/a)$/i.test(v));
 if(label)return label.toUpperCase();
 const sides=new Set(f.rows.filter(choice).map(r=>r.rich).filter(v=>v==='Left'||v==='Right'));
 return 'Unknown';
}
function protocolCounts(){const counts=new Map();for(const f of files){const p=recordingProtocol(f);counts.set(p,(counts.get(p)||0)+1)}return counts}
function selectedTasks(value=selectedProtocol){if(!value)return [];if(value.startsWith('Tasks:')){try{return JSON.parse(value.slice(6))}catch{return []}}return [value]}
function multiTask(){return selectedTasks().length>1}
function selectedFiles(){const tasks=new Set(selectedTasks());return files.filter(f=>tasks.has(recordingProtocol(f)))}
function exclusiveTask(p){return p==='BEAM'||p==='Unknown'||p.startsWith('Bandit mixed')}
function taskSelectionValue(tasks){return tasks.length>1?'Tasks:'+JSON.stringify(tasks):tasks[0]||''}
function toggleDataset(options,current,p){const old=selectedTasks(current);if(!options.includes(p))return current;if(old.includes(p)){const next=old.filter(x=>x!==p);return next.length?taskSelectionValue(next):current}if(exclusiveTask(p)||old.some(exclusiveTask))return p;return taskSelectionValue(options.filter(x=>old.includes(x)||x===p))}
function taskSelection(options,current,index,shift,toggle){const p=options[index];if(!p)return current;const old=selectedTasks(current);let next=shift?options.slice(Math.min(index,Math.max(0,options.indexOf(old[0]))),Math.max(index,Math.max(0,options.indexOf(old[0])))+1):toggle?(old.includes(p)?old.filter(x=>x!==p):[...old,p]):[p];if(!next.length)next=[p];next=options.filter(x=>next.includes(x));if(next.length>1&&next.some(x=>x==='BEAM'||x==='Unknown'||x.startsWith('Bandit mixed')))return current;return next.length>1?'Tasks:'+JSON.stringify(next):next[0]||''}
function protocolMode(){if(multiTask())return 'Multi-task';return /^Bandit/i.test(selectedProtocol)?'Bandit':selectedProtocol==='PRExp'?'PR1':selectedProtocol||'Bandit'}
function analysisProtocolLabel(mode,recordings){
 if(mode!=='PR1')return mode;
 const labels=[...new Set(recordings.map(f=>String(effectiveSession(f)||'').trim().toLowerCase()).filter(isPRSession))];
 if(labels.length!==1)return labels.length>1?'PR':mode;
 return ({prexp:'PRExp',pr1:'PR1',pr:'PR',progrev:'ProgRev'})[labels[0]]||mode;
}
// Keep the common behavioral assays in experimental order; retain natural sorting for other protocols.
function compareProtocolOrder(a,b){
 const order=['Bandit 100/0','Bandit 80/20','FR1','PR1','BEAM'];
 const rank=p=>{const i=order.indexOf(p);return i<0?order.length:i};
 return rank(a)-rank(b)||a.localeCompare(b,undefined,{numeric:true});
}
function reconcileProtocols(){
 const counts=protocolCounts(),signature=[...counts.keys()].sort().join('|'),previous=selectedProtocol;
 if(!selectedTasks().length||selectedTasks().some(p=>!counts.has(p))){const next=[...counts.keys()].sort(compareProtocolOrder)[0]||'';transitionProtocol(next)}
 protocolSignature=signature;
 const logo=document.querySelector('.fedviz-logo');if(logo){const beam=selectedProtocol==='BEAM';logo.alt=beam?'BEAMViz':'FEDViz';if(beam){beamTransparentLogo().then(src=>{if(selectedProtocol==='BEAM')logo.src=src}).catch(console.error)}else logo.src='icons/fedviz-logo.png';}
 applyDefaultSynchronization();
 const panel=$('protocolPicker'),select=$('protocolSelect');
 panel.hidden=counts.size<2&&!selectedProtocol.startsWith('Bandit mixed')&&selectedProtocol!=='Unknown';
 const options=[...counts.keys()].sort(compareProtocolOrder);
 select.min=0;select.max=Math.max(0,options.length-1);select.step=1;select.value=Math.max(0,options.indexOf(selectedTasks()[0]));
 select.dataset.protocols=JSON.stringify(options);
 select.setAttribute('aria-valuetext',selectedProtocol||'Choose session type');
 $('protocolSlider').hidden=counts.size<2;
 $('protocolSlider').style.width='100%';
 $('protocolSlider').style.setProperty('--protocol-count',Math.max(2,options.length));
 $('protocolTicks').style.gridTemplateColumns='repeat('+Math.max(2,options.length)+',minmax(0,1fr))';
 $('protocolTicks').innerHTML=options.map((p,i)=>'<button type="button" class="protocol-tick'+(selectedTasks().includes(p)?' selected':'')+'" data-protocol-index="'+i+'" aria-pressed="'+selectedTasks().includes(p)+'">'+(esc(p)+' <small>('+(p==='BEAM'?beamSourceGroups(files.filter(isBeam)).length:counts.get(p))+ (p==='BEAM'?' mice':'') +')</small>')+'</button>').join('');
 const applySelection=next=>{if(transitionProtocol(next)){render();savePreferences();rememberMetadata()}};
 $('protocolTicks').querySelectorAll('button').forEach(b=>b.onclick=()=>applySelection(toggleDataset(options,selectedProtocol,options[Number(b.dataset.protocolIndex)])));
 const compatible=options.filter(p=>!exclusiveTask(p)),all=$('protocolAll'),chosen=selectedTasks();
 all.disabled=compatible.length<2;all.checked=compatible.length>0&&compatible.every(p=>chosen.includes(p));all.indeterminate=!all.checked&&compatible.some(p=>chosen.includes(p));
 $('protocolAllLabel').hidden=compatible.length<2;
 $('protocolAllLabel').title=compatible.length===options.length?'Select all datasets; uncheck to return to one dataset':'Select all comparable FED datasets. BEAM, unknown and mixed-schedule datasets must be selected separately.';
 all.onchange=()=>applySelection(taskSelectionValue(all.checked?compatible:[chosen.find(p=>compatible.includes(p))||compatible[0]]));
 const message=$('protocolMessage');message.classList.toggle('protocol-warning',selectedProtocol.startsWith('Bandit mixed')||selectedProtocol==='Unknown');
 const mixedNotice=counts.size>1?'Select dataset ':'';
 message.textContent=(selectedProtocol==='Unknown'?'Warning: session type is unknown. Assign Session_type in the metadata key before interpreting behavioral results. ':'')+mixedNotice.trimEnd();
 if(selectedProtocol.startsWith('Bandit mixed')){const message=$('protocolMessage');message.textContent=mixedNotice+'This recording type contains multiple reward schedules. '+(approvedMixed.has(selectedProtocol)?'Pooling explicitly approved.':'Pooling is disabled until confirmed.');const button=document.createElement('button');button.type='button';button.textContent=approvedMixed.has(selectedProtocol)?'Revoke pooling approval':'Allow pooling mixed schedules';button.onclick=async()=>{if(approvedMixed.has(selectedProtocol))approvedMixed.delete(selectedProtocol);else if(await appConfirm('Analyze recordings containing multiple reward schedules together?'))approvedMixed.add(selectedProtocol);render();rememberMetadata()};message.append(' ',button)}
 if(page===1&&view==='Cross-task'){panel.hidden=true}else{select.hidden=true;select.style.display='none'}
 const analysisTab=document.querySelector('[data-tab="Analysis"]'),mode=protocolMode(),label=analysisProtocolLabel(mode,selectedFiles());analysisTab.textContent=selectedProtocol?(label+' Analysis'):'Analysis';analysisTab.title=selectedProtocol?(mode==='PR1'?label:selectedProtocol)+' Analysis':'Analysis';analysisTab.setAttribute('aria-label',analysisTab.title);
 const free=freeFeedOnly();for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]')){tab.disabled=counts.size>1&&!selectedProtocol;if(tab.dataset.tab==='Analysis')tab.hidden=free;if(tab.dataset.tab==='Meal analysis')tab.hidden=beamOnly();if(tab.dataset.tab==='Circadian')tab.hidden=beamOnly();if(tab.dataset.tab==='Daily Analysis'&&beamOnly())tab.hidden=true;if(tab.dataset.tab==='Learning')tab.hidden=!['Bandit','FR1','PR1'].includes(protocolMode());if(tab.dataset.tab==='Daily Analysis')tab.hidden=beamOnly()||!betaTestingEnabled;if(tab.dataset.tab==='Cross-task')tab.hidden=!betaTestingEnabled;if(tab.dataset.tab==='Meal Initiation')tab.hidden=!betaTestingEnabled||beamOnly();if(tab.dataset.tab==='Reinforcement Learning')tab.hidden=!betaTestingEnabled||protocolMode()!=='Bandit'}if(view==='Meal Initiation'&&(!betaTestingEnabled||beamOnly()))view=beamOnly()?'Analysis':'Meal analysis';if(view==='Cross-task'&&!betaTestingEnabled)view='Stats';if(view==='Reinforcement Learning'&&(!betaTestingEnabled||protocolMode()!=='Bandit'))view='Circadian';if(view==='Behavioral Variability')view='Circadian';if(!betaTestingEnabled&&['Daily Analysis'].includes(view))view='Circadian';if(beamOnly()&&['Meal analysis','Circadian','Daily Analysis'].includes(view))view='Analysis';if(free&&view==='Analysis')view='Circadian';if(view==='Learning'&&!['Bandit','FR1','PR1'].includes(protocolMode()))view='Circadian';
 if(multiTask()){message.textContent='Select dataset';analysisTab.textContent='Task comparison';analysisTab.hidden=false;const supported=['Analysis','Correlational analyses','PCA','Data Selection','Quality Control'];for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]')){tab.disabled=!supported.includes(tab.dataset.tab);if(tab.disabled)tab.title='Unavailable for multi-task comparison';else if(tab.dataset.tab!=='Analysis')tab.removeAttribute('title')}if(!supported.includes(view))view='Analysis'}else for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]'))if(tab.title==='Unavailable for multi-task comparison')tab.removeAttribute('title');
 if(counts.size>1&&!selectedProtocol)page=0;
}

function protocolDefaults(mode){return defaultMetricNamesForProtocol(mode)}
function applyProtocolPreferences(){const mode=metricPreferenceKey();picked=Array.isArray(metricPrefs[mode])?[...metricPrefs[mode]]:protocolDefaults(mode);qc.switches=selectedSwitchMinimum()}

// Remove the light exterior background while retaining the yellow indicator.
let beamTransparentLogoPromise;
function beamTransparentLogo(){
 if(!beamTransparentLogoPromise)beamTransparentLogoPromise=new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const w=canvas.width,h=canvas.height,pixels=ctx.getImageData(0,0,w,h),d=pixels.data,seen=new Uint8Array(w*h),queue=[];
  const visit=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return;const i=y*w+x,j=4*i;if(seen[i])return;seen[i]=1;const lo=Math.min(d[j],d[j+1],d[j+2]),hi=Math.max(d[j],d[j+1],d[j+2]);if(lo>=155&&hi-lo<=45){queue.push(i);d[j+3]=0}};
  for(let x=0;x<w;x++){visit(x,0);visit(x,h-1)}for(let y=0;y<h;y++){visit(0,y);visit(w-1,y)}for(let q=0;q<queue.length;q++){const i=queue[q],x=i%w,y=Math.floor(i/w);visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1)}ctx.putImageData(pixels,0,0);resolve(canvas.toDataURL('image/png'))}catch(e){reject(e)}};image.onerror=reject;image.src='icons/beamviz-logo.webp';
 });return beamTransparentLogoPromise;
}
