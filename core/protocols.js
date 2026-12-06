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
function selectedFiles(){return selectedProtocol?files.filter(f=>recordingProtocol(f)===selectedProtocol):[]}
function protocolMode(){return /^Bandit/i.test(selectedProtocol)?'Bandit':selectedProtocol==='PRExp'?'PR1':selectedProtocol||'Bandit'}
function analysisProtocolLabel(mode,recordings){
 if(mode!=='PR1')return mode;
 const labels=[...new Set(recordings.map(f=>String(effectiveSession(f)||'').trim().toLowerCase()).filter(isPRSession))];
 if(labels.length!==1)return labels.length>1?'PR':mode;
 return ({prexp:'PRExp',pr1:'PR1',pr:'PR',progrev:'ProgRev'})[labels[0]]||mode;
}
function reconcileProtocols(){
 const counts=protocolCounts(),signature=[...counts.keys()].sort().join('|'),previous=selectedProtocol;
 if(!counts.has(selectedProtocol))selectedProtocol=[...counts.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))[0]||'';
 protocolSignature=signature;
 const logo=document.querySelector('.fedviz-logo');if(logo){const beam=selectedProtocol==='BEAM';logo.alt=beam?'BEAMViz':'FEDViz';if(beam){beamTransparentLogo().then(src=>{if(selectedProtocol==='BEAM')logo.src=src}).catch(console.error)}else logo.src='fedviz-logo.svg';}
 if(previous!==selectedProtocol)applyProtocolPreferences();applyDefaultSynchronization();
 const panel=$('protocolPicker'),select=$('protocolSelect');
 panel.hidden=counts.size<2&&!selectedProtocol.startsWith('Bandit mixed')&&selectedProtocol!=='Unknown';
 const options=[...counts.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 select.min=0;select.max=Math.max(0,options.length-1);select.step=1;select.value=Math.max(0,options.indexOf(selectedProtocol));
 select.dataset.protocols=JSON.stringify(options);
 select.setAttribute('aria-valuetext',selectedProtocol||'Choose session type');
 $('protocolSlider').hidden=counts.size<2;
 $('protocolSlider').style.width='100%';
 $('protocolSlider').style.setProperty('--protocol-count',Math.max(2,options.length));
 $('protocolTicks').style.gridTemplateColumns='repeat('+Math.max(2,options.length)+',minmax(0,1fr))';
 $('protocolTicks').innerHTML=options.map((p,i)=>'<button type="button" class="protocol-tick'+(p===selectedProtocol?' selected':'')+'" data-protocol-index="'+i+'" aria-pressed="'+(p===selectedProtocol)+'">'+(esc(p)+' <small>('+(p==='BEAM'?beamSourceGroups(files.filter(isBeam)).length:counts.get(p))+ (p==='BEAM'?' mice':'') +')</small>')+'</button>').join('');
 $('protocolTicks').querySelectorAll('button').forEach(b=>b.onclick=()=>{select.value=b.dataset.protocolIndex;select.dispatchEvent(new Event('change'))});
 const message=$('protocolMessage');message.classList.toggle('protocol-warning',selectedProtocol.startsWith('Bandit mixed')||selectedProtocol==='Unknown');
 const mixedNotice=counts.size>1?'Select dataset. ':'';
 message.textContent=(selectedProtocol==='Unknown'?'Warning: session type is unknown. Assign Session_type in the metadata key before interpreting behavioral results. ':'')+mixedNotice;
 if(selectedProtocol.startsWith('Bandit mixed')){const message=$('protocolMessage');message.textContent=mixedNotice+'This recording type contains multiple reward schedules. '+(approvedMixed.has(selectedProtocol)?'Pooling explicitly approved.':'Pooling is disabled until confirmed.');const button=document.createElement('button');button.type='button';button.textContent=approvedMixed.has(selectedProtocol)?'Revoke pooling approval':'Allow pooling mixed schedules';button.onclick=async()=>{if(approvedMixed.has(selectedProtocol))approvedMixed.delete(selectedProtocol);else if(await appConfirm('Analyze recordings containing multiple reward schedules together?'))approvedMixed.add(selectedProtocol);render()};message.append(' ',button)}
 if(page===1&&view==='Cross-task'&&betaTestingEnabled&&crossTaskProtocols().length>=2){
  const chosen=new Set(crossSelectedTasks()),eligible=new Set(crossTaskProtocols());panel.hidden=false;message.classList.remove('protocol-warning');message.textContent='Select tasks ('+chosen.size+' of '+eligible.size+'). Click to toggle.';
  select.hidden=true;select.style.display='none';
  $('protocolTicks').querySelectorAll('button').forEach(b=>{const p=options[+b.dataset.protocolIndex];b.disabled=!eligible.has(p);b.classList.toggle('selected',chosen.has(p));b.setAttribute('aria-pressed',String(chosen.has(p)));b.onclick=e=>{e.preventDefault();toggleCrossTask(p)}});
 }else{select.hidden=false;select.style.display=''}
 const analysisTab=document.querySelector('[data-tab="Analysis"]'),mode=protocolMode(),label=analysisProtocolLabel(mode,selectedFiles());analysisTab.textContent=selectedProtocol?(label+' Analysis'):'Analysis';analysisTab.title=selectedProtocol?(mode==='PR1'?label:selectedProtocol)+' Analysis':'Analysis';analysisTab.setAttribute('aria-label',analysisTab.title);
 const free=freeFeedOnly();for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]')){tab.disabled=counts.size>1&&!selectedProtocol;if(tab.dataset.tab==='Analysis')tab.hidden=free;if(tab.dataset.tab==='Meal analysis')tab.hidden=beamOnly();if(tab.dataset.tab==='Circadian')tab.hidden=beamOnly();if(tab.dataset.tab==='Daily Analysis'&&beamOnly())tab.hidden=true;if(tab.dataset.tab==='Learning')tab.hidden=!['Bandit','FR1','PR1'].includes(protocolMode());if(tab.dataset.tab==='Daily Analysis')tab.hidden=beamOnly()||!betaTestingEnabled;if(tab.dataset.tab==='Cross-task')tab.hidden=!betaTestingEnabled||crossTaskProtocols().length<2;if(tab.dataset.tab==='Meal Initiation')tab.hidden=!betaTestingEnabled||beamOnly();if(tab.dataset.tab==='Reinforcement Learning')tab.hidden=!betaTestingEnabled||protocolMode()!=='Bandit'}if(view==='Meal Initiation'&&(!betaTestingEnabled||beamOnly()))view=beamOnly()?'Analysis':'Meal analysis';if(view==='Cross-task'&&(!betaTestingEnabled||crossTaskProtocols().length<2))view='Stats';if(view==='Reinforcement Learning'&&(!betaTestingEnabled||protocolMode()!=='Bandit'))view='Circadian';if(view==='Behavioral Variability')view='Circadian';if(!betaTestingEnabled&&['Daily Analysis'].includes(view))view='Circadian';if(beamOnly()&&['Meal analysis','Circadian','Daily Analysis'].includes(view))view='Analysis';if(free&&view==='Analysis')view='Circadian';if(view==='Learning'&&!['Bandit','FR1','PR1'].includes(protocolMode()))view='Circadian';
 if(counts.size>1&&!selectedProtocol)page=0;
}

function protocolDefaults(mode){return mode==='BEAM'?['BEAM_activity_mean','BEAM_inactivity_mean','BEAM_temperature_C','BEAM_humidity_pct','BEAM_lux','BEAM_battery_V']:mode==='FREE_FEED'?['Total_pellets','Meal_count','Meal_mean_size','Meal_pct_outside']:mode==='PRExp'?['Total_pokes','Total_pellets','PRExp_alpha_FR','PRExp_median_breakpoint_FR','PRExp_median_run_pellets','Accuracy','RetrievalTime','Meal_pct_outside']:mode==='PR1'?['Total_pokes','Total_pellets','Demand_alpha_FR','MedianBreakPoint','Accuracy','RetrievalTime','Meal_pct_outside']:(mode==='FR1'?['Left_Poke','Right_Poke','Accuracy','Total_pellets','RetrievalTime','Meal_pct_outside']:uniq([...defaultMetrics,'RetrievalTime','Meal_pct_outside']))}
function applyProtocolPreferences(){const mode=metricPreferenceKey();picked=Array.isArray(metricPrefs[mode])?[...metricPrefs[mode]]:protocolDefaults(mode);qc.switches=selectedSwitchMinimum()}

// Remove the light exterior background while retaining the yellow indicator.
let beamTransparentLogoPromise;
function beamTransparentLogo(){
 if(!beamTransparentLogoPromise)beamTransparentLogoPromise=new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const w=canvas.width,h=canvas.height,pixels=ctx.getImageData(0,0,w,h),d=pixels.data,seen=new Uint8Array(w*h),queue=[];
  const visit=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return;const i=y*w+x,j=4*i;if(seen[i])return;seen[i]=1;const lo=Math.min(d[j],d[j+1],d[j+2]),hi=Math.max(d[j],d[j+1],d[j+2]);if(lo>=155&&hi-lo<=45){queue.push(i);d[j+3]=0}};
  for(let x=0;x<w;x++){visit(x,0);visit(x,h-1)}for(let y=0;y<h;y++){visit(0,y);visit(w-1,y)}for(let q=0;q<queue.length;q++){const i=queue[q],x=i%w,y=Math.floor(i/w);visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1)}ctx.putImageData(pixels,0,0);resolve(canvas.toDataURL('image/png'))}catch(e){reject(e)}};image.onerror=reject;image.src='data:image/webp;base64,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';
 });return beamTransparentLogoPromise;
}
