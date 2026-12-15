// FEDViz — core/quality-control.js
const qcDefaults=Object.freeze({pellets:0,switches:0,hours:0,excludeRTC:false});
const qc={...qcDefaults};
const sliceDefaults=Object.freeze({mode:'All data',requireFull:true,trialEdge:null,trialN:300,trialMin:null,timeEdge:null,timeN:36,timeMin:null,timeStart:0,syncMode:'ClockTime',syncMinute:1080,syncDay:null,syncManual:false,omitInitialBlock:false,omitFinalBlock:false});
const slice={...sliceDefaults};
const overrides=new Map(),duplicateReviewExclusions=new Set();
function subject(f){return resolveMouseIdentity(f,{allowInferred:true}).id||f.name.split(/[\\/]/).pop()}
function profile(f){
 if(f.profile)return f.profile;
 let first=NaN,last=NaN,pellets=0,trials=0,stamped=0,switches=0,previous='',unknown=0,previousRow=null;
 for(const r of f.rows){
   if(finite(r.t)){first=finite(first)?Math.min(first,r.t):r.t;last=finite(last)?Math.max(last,r.t):r.t}
   if(recordingSequenceBoundary(previousRow,r))previous='';previousRow=r;
   if(r.e==='Pellet')pellets++;
   if(!choice(r))continue;
   trials++;if(finite(r.t))stamped++;
   const side=r.rich;
   if(r.probConflict){unknown++;previous='';continue}if(side!=='Left'&&side!=='Right'){unknown++;continue}
   if(previous&&side!==previous)switches++;
   previous=side;
 }
 return f.profile={first,last,pellets,trials,switches,coverage:trials?100*stamped/trials:0,minutes:(last-first)/60000,unknown};
}
function effectiveSession(f){return [f.meta?.Session_type,f.sessionType].map(v=>String(v||'').trim()).find(v=>v&&!/^(unknown|na|n\/a)$/i.test(v))||''}
function isBandit(f){return /bandit/i.test(effectiveSession(f))}
// Legacy session label 20 supports reversal QC without renaming its analysis protocol.
function supportsSwitchMinimum(f){return isBandit(f)||effectiveSession(f)==='20'}
function minimumSwitches(f){return supportsSwitchMinimum(f)?banditSwitchMin:0}
function selectedSwitchMinimum(){return pr1Only()?prRunMin:selectedFiles().some(supportsSwitchMinimum)?banditSwitchMin:0}
let prRunMin=0;
const prRunCountCache=new WeakMap();
function qcRunCount(f){const rows=qcSlice(f).rows;if(!prRunCountCache.has(rows))prRunCountCache.set(rows,completedPRRuns(rows).length);return prRunCountCache.get(rows)}
function beamOnly(fs=selectedFiles()){return fs.length>0&&fs.every(isBeam)}
function isFreeFeed(f){return /free/i.test(effectiveSession(f))}
function freeFeedOnly(fs=selectedFiles()){return fs.length>0&&fs.every(isFreeFeed)}
function isFR1(f){return /^FR1$/i.test(effectiveSession(f))}
function isPRExp(f){return /^prexp$/i.test(effectiveSession(f))}
function isPR1(f){return isPRSession(effectiveSession(f))}
function pr1Only(fs=selectedFiles()){return fs.length>0&&fs.every(isPR1)}
function nonSwitchingOnly(fs=selectedFiles()){return fs.length>0&&fs.every(f=>isFR1(f)||isPR1(f))}
function fr1Only(fs=selectedFiles()){return fs.length>0&&fs.every(isFR1)}
function qcHours(f){if(isBeam(f))return beamRecordingCoverage(f,f.beamSources?sliceRows(f):f.rows).observed;const w=preBlockWindow(f);return finite(w.minutes)?Math.max(0,w.minutes/60):0}
function failures(f){const p=profile(qcSlice(f)),r=[];if(recordingProtocol(f).startsWith('Bandit mixed')&&!approvedMixed.has(recordingProtocol(f)))r.push('Mixed reward schedule requires confirmation');if(qc.excludeRTC&&rtcIssues(f).length)r.push('Possible RTC issue');if(key.length&&f.status==='Ambiguous')r.push('Ambiguous key match');if(qc.hours>0&&(!isBeam(f)||f.beamSources)&&qcHours(f)<qc.hours-1e-9)r.push('Too little time');if(!isBeam(f)&&qc.pellets>0&&p.pellets<qc.pellets)r.push('Too few pellets');if(isPR1(f)){if(prRunMin>0&&qcRunCount(f)<prRunMin)r.push('Too few runs')}else if(p.switches<minimumSwitches(f))r.push('Too few switches');return r}
function keyExcludes(f){return /^(1(?:\.0+)?|true|yes|y|x|exclude[d]?)$/i.test(String(f.meta.Exclude??'').trim())}
function reconcileQCOverridesAfterKeyImport(firstKey){
 // Any Key may describe groups only. Keep independent QC decisions
 // unless the incoming row explicitly includes or excludes that recording.
 for(const f of files)if(f.status==='Matched'&&/^(?:[01](?:\.0+)?|true|false|yes|no|y|n|x|exclude[d]?|include[d]?)$/i.test(String(f.meta.Exclude??'').trim()))overrides.delete(f.name);
 for(const name of duplicateReviewExclusions)overrides.set(name,true);
}
// Keep the public predicates unary: array callbacks also pass an index.
function excludedFile(f){return excludedWithIssues(f,failures(f))}
function excludedWithIssues(f,issues){return issues.length>0||(overrides.get(f.name)??keyExcludes(f))}
function reasons(f){return reasonsWithIssues(f,failures(f))}
function reasonsWithIssues(f,issues){let r=[...issues];if(keyExcludes(f)&&overrides.get(f.name)!==false)r.unshift('Key');if(overrides.get(f.name)===true)r.push('Manually excluded');return r}
function setExclude(f,value,fromDuplicateReview=false){if(!fromDuplicateReview&&failures(f).length)return;pushMetadataUndo([f]);duplicateReviewExclusions.delete(f.name);const auto=keyExcludes(f);if(value===auto)overrides.delete(f.name);else overrides.set(f.name,value);rememberMetadata()}
function exclusionPanel(){
 if(beamOnly())return '<details open id="excludePanel"><summary id="excludeLink"></summary><div class="compact-excludes">'+beamSourceGroups().map(g=>'<details><summary>'+esc(g.label||g.sources[0].name)+' · '+g.sources.length+' files</summary>'+g.sources.map(f=>'<label title="'+esc(f.name)+'"><input type="checkbox" data-review="'+files.indexOf(f)+'"> '+esc(f.name.split(/[\\\\/]/).pop())+'</label>').join('')+'</details>').join('')+'</div></details>';
 return '<details open id="excludePanel"><summary id="excludeLink"></summary><div class="compact-excludes">'+selectedFiles().map(f=>{const i=files.indexOf(f);return '<label title="'+esc(f.name)+'"><input type="checkbox" data-review="'+i+'"> '+esc(subject(f))+'</label>'}).join('')+'</div></details>';
}
function bindExclusions(){
 updateExcludeLink();
 document.querySelectorAll('[data-review]').forEach(el=>el.onchange=()=>{setExclude(files[el.dataset.review],el.checked);updateExcludeLink();dashboard()});

}
function rangeControl(id,label,min,max,value,step=1){
 return '<label class="range-control" for="'+id+'"><span>'+esc(label)+' <output id="'+id+'Value">'+value+'</output></span><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'" step="'+step+'"></label>';
}
// Use the range input as the single source of truth, including its existing QC handler.
function bindExactQCValue(id,label){
 const slider=$(id),output=$(id+'Value');
 output.tabIndex=0;output.setAttribute('role','button');output.setAttribute('aria-label','Edit '+label);output.title='Click to enter an exact value';output.classList.add('qc-editable-value');
 function edit(e){
  e?.preventDefault();e?.stopPropagation();
  if(slider.disabled||output.querySelector('input'))return;
  const before=slider.value,field=document.createElement('input');
  field.type='number';field.min=slider.min;field.max=slider.max;field.step=slider.step;field.value=before;field.className='exact-qc-input';field.setAttribute('aria-label','Enter '+label);
  output.replaceChildren(field);
  let finished=false;
  function finish(commit,focus=false){
   if(finished)return;finished=true;
   const value=field.valueAsNumber,valid=field.value!==''&&Number.isFinite(value)&&field.validity.valid&&!slider.disabled;
   output.textContent=before;
   if(commit&&valid){slider.value=String(value);slider.dispatchEvent(new Event('input',{bubbles:true}));slider.dispatchEvent(new Event('change',{bubbles:true}));}
   if(focus&&output.isConnected)output.focus({preventScroll:true});
  }
  field.addEventListener('click',e=>e.stopPropagation());
  field.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter',true)}});
  field.addEventListener('blur',()=>finish(true));field.focus();field.select();
 }
 output.onclick=e=>{if(e.target===output)edit(e)};
 output.onkeydown=e=>{if(e.target===output&&(e.key==='Enter'||e.key===' '))edit(e)};
}
function maximum(values,min){return values.reduce((a,b)=>finite(b)?Math.max(a,b):a,min)}
const qcColors={'Ambiguous key match':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Possible RTC issue':['var(--qc-red-border,#efb5b5)','var(--qc-red-bg,#fff0f0)','var(--qc-red-ink,#a12f2f)'],'Too little time':['var(--qc-teal-border,#afd7cb)','var(--qc-teal-bg,#eefaf6)','var(--qc-teal-ink,#397864)'],'Key':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Too few runs':['var(--qc-amber-border,#e8cd9d)','var(--qc-amber-bg,#fff8eb)','var(--qc-amber-ink,#8a642c)'],'Too few switches':['var(--qc-amber-border,#e8cd9d)','var(--qc-amber-bg,#fff8eb)','var(--qc-amber-ink,#8a642c)'],'Too few pellets':['var(--qc-blue-border,#b4d9e9)','var(--qc-blue-bg,#eff8fc)','var(--qc-blue-ink,#356780)'],'Manually excluded':['var(--qc-pink-border,#e7b9c5)','var(--qc-pink-bg,#fdf1f4)','var(--qc-pink-ink,#91536a)']};
function qcStyle(reason){const [border,bg,ink]=qcColors[reason]||({'Recording gaps':['var(--qc-amber-border,#e8cd9d)','var(--qc-amber-bg,#fff8eb)','var(--qc-amber-ink,#8a642c)'],'Invalid timestamps':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Counter resets':['var(--qc-blue-border,#b4d9e9)','var(--qc-blue-bg,#eff8fc)','var(--qc-blue-ink,#356780)'],'Potential pellet jam':['var(--qc-red-border,#efb5b5)','var(--qc-red-bg,#fff0f0)','var(--qc-red-ink,#a12f2f)']})[reason.split(' · ')[0]]||['var(--qc-neutral-border,#cbd5e1)','var(--qc-neutral-bg,#f8fafc)','var(--qc-neutral-ink,#64748b)'];return '--qc-border:'+border+';--qc-bg:'+bg+';--qc-ink:'+ink}
function qcChip(reason,n){return '<span class="qc-chip" style="'+qcStyle(reason)+'">'+esc(reason)+(n===undefined?'':' ('+n+')')+'</span>'}
function qcReport(){
 const scoped=selectedFiles();
 if(beamOnly()){const units=beamUnitStatus(),counts=new Map();for(const u of units.filter(u=>u.excluded))for(const reason of new Set(u.reasons))counts.set(reason,(counts.get(reason)||0)+1);return [...counts].map(([reason,n])=>qcChip(reason,n)).join(' ')}
 const excluded=scoped.map(f=>({f,issues:failures(f)})).filter(({f,issues})=>excludedWithIssues(f,issues));
 const heading=$('keyExclusionCount');if(heading)heading.textContent=excluded.length+' of '+scoped.length+' recordings excluded';
 const counts=new Map();
 for(const {f,issues} of excluded){
   for(const reason of new Set(reasonsWithIssues(f,issues)))counts.set(reason,(counts.get(reason)||0)+1);
 }
 return Object.keys(qcColors).filter(reason=>counts.has(reason)).map(reason=>qcChip(reason,counts.get(reason))).join(' ');
}
function qcWarnings(f){const warnings=[],seen=new Set(),a=qcSlice(f).rows;let duplicates=0,backward=0,invalid=0,resets=0,gaps=0,unknown=0,conflicts=0;for(let i=0;i<a.length;i++){const r=a[i],p=a[i-1],k=JSON.stringify(r);if(seen.has(k))duplicates++;seen.add(k);if(!finite(r.t))invalid++;if(p&&finite(r.t)&&finite(p.t)){if(r.t<p.t)backward++;if(r.t-p.t>3600000)gaps++;}if(p&&['pc','lc','rc'].some(k=>finite(r[k])&&finite(p[k])&&r[k]<p[k]))resets++;if(choice(r)){if(!['Left','Right'].includes(r.rich))unknown++;if(finite(r.pr)&&r.pr!==50&&r.rich&&r.rich!==(r.pr>50?'Right':'Left'))conflicts++;}}for(const [n,label] of [[duplicates,'duplicate parsed rows'],[backward,'backward timestamps'],[invalid,'invalid timestamps'],[resets,'counter resets'],[gaps,'gaps >1 hour'],[unknown,'choices with unknown rich side'],[conflicts,'rich-side conflicts']])if(n)warnings.push(n+' '+label);if(!secondsOK(qcSlice(f)))warnings.push('Seconds resolution unavailable or invalid timestamps');if(f.status==='Ambiguous'||f.status==='Unmatched')warnings.push('Metadata '+f.status.toLowerCase());const id=f.meta.Mouse_ID||f.meta.id;if(id&&files.some(g=>g!==f&&(g.meta.Mouse_ID||g.meta.id)===id))warnings.push('Repeated mouse ID: recordings may not be independent');return warnings}
const investigationCache=new WeakMap();
function investigationWarnings(f){
 const selected=qcSlice(f),session=effectiveSession(f),old=investigationCache.get(f);
 if(old&&old.rows===selected.rows&&old.session===session)return old.warnings;
 const warnings=computeInvestigationWarnings(f);investigationCache.set(f,{rows:selected.rows,session,warnings});return warnings;
}
function computeInvestigationWarnings(f){
 const rtc=rtcIssues(f),original=f.rows;f=qcSlice(f);
 const rowNumbers=new Map(original.map((r,i)=>[r,i+2]));const locations={invalid:[],backward:[],gap:[],reset:[],restart:[],jam:[],prob:[]};let previousRow;
 const out=[],last={},counts={lc:0,rc:0,pc:0};
 let prev=NaN,gaps=0,maxGap=0,jams=0,maxMotor=0,valid=0,subminute=0,backward=0;
 for(const r of f.rows){
  if(finite(r.t)){valid++;if(r.t%60000!==0)subminute++;if(finite(prev)&&r.t<prev){backward++;locations.backward.push(rowNumbers.get(previousRow),rowNumbers.get(r))}if(finite(prev)&&r.t-prev>28800000){gaps++;maxGap=Math.max(maxGap,r.t-prev);locations.gap.push(rowNumbers.get(previousRow),rowNumbers.get(r))}prev=r.t;previousRow=r}else locations.invalid.push(rowNumbers.get(r));
  if(choice(r)&&r.probConflict)locations.prob.push(rowNumbers.get(r));
  if(inferredCounterRestarts.has(r))locations.restart.push(rowNumbers.get(r));
  for(const k of ['lc','rc','pc'])if(finite(r[k])){if(finite(last[k])&&r[k]<last[k]){counts[k]++;locations.reset.push(rowNumbers.get(r))}last[k]=r[k]}
  if(finite(r.mt)&&r.mt>50){jams++;maxMotor=Math.max(maxMotor,r.mt);locations.jam.push(rowNumbers.get(r))}
 }
 if(isBeam(f)){const coverage=beamRecordingCoverage(f);if(coverage.gaps)out.push(['Missing BEAM samples',coverage.gaps+' sampling gaps; estimated '+coverage.observed.toFixed(1)+' of '+coverage.elapsed.toFixed(1)+' h observed']);const intervals=f.rows.slice(1).map((r,i)=>r.t-f.rows[i].t).filter(x=>finite(x)&&x>0),typical=median(intervals);const irregular=intervals.filter(x=>Math.abs(x-typical)>.25*typical).length;if(intervals.length>=4&&irregular>0)out.push(['Irregular BEAM sampling',irregular+' of '+intervals.length+' intervals differ by >25% from median; time-weighted means use capped sample support']);}if(rtc.length)out.push(['Possible RTC issue',rtc.join('; ')]);
 const inconsistent=f.rows.filter(r=>choice(r)&&r.probConflict).length;if(inconsistent)out.push(['Probability disagreement',inconsistent+' choice events disagree with recorded high-probability side',locations.prob]);
 if(gaps)out.push(['Recording gaps',gaps+' >8 h; longest '+(maxGap/3600000).toFixed(1)+' h',locations.gap]);
 
 if(valid<f.rows.length)out.push(['Invalid timestamps',(f.rows.length-valid)+' unreadable timestamps',locations.invalid]);if(backward)out.push(['Invalid timestamps',backward+' backward timestamps',locations.backward]);
 const resets=[['lc','Left'],['rc','Right'],['pc','Pellet']].filter(([k])=>counts[k]).map(([k,label])=>counts[k]+' '+label);
 if(resets.length||locations.restart.length){
  const restartNote=locations.restart.length?locations.restart.length+' probable restart'+(locations.restart.length===1?'':'s')+'; switch and choice history split here':'';
  out.push(['Counter resets',[resets.join(', '),restartNote].filter(Boolean).join(' · '),[...new Set([...locations.reset,...locations.restart])]]);
 }
 if(jams)out.push(['Potential pellet jam',jams+' events >50; max '+maxMotor,locations.jam]);
 if(isBandit(f)){const m=reversalMetrics(f.rows),b=behavior(f.rows);if(m.Bandit_reversals>0&&m.Bandit_reversals_eligible/m.Bandit_reversals<.5)out.push(['Limited reversal coverage',m.Bandit_reversals_eligible+' of '+m.Bandit_reversals+' switches have matched pre/post windows']);if(!finite(b['Win-stay'])||!finite(b['Lose-shift']))out.push(['Limited strategy data','Win-stay or lose-shift undefined']);}
 return out;
}

function investigationHover(rows){const n=[...new Set((rows||[]).filter(Number.isFinite))].sort((a,b)=>a-b);return n.length?'Inspect spreadsheet rows (header = row 1; blank rows may shift numbering): '+n.slice(0,30).join(', ')+(n.length>30?' … (+'+(n.length-30)+' more)':'')+' — Click to inspect recording':'Click to inspect recording'}
function investigationPlot(f,reason,el){
 if(isBeam(f)){
  const node=document.createElement('div'),note=document.createElement('div');note.className='trace-note';
  const merged=beamSelectedCohort().recordings.find(m=>m.beamSources.includes(f.name));
  const recording=merged||f;
  note.textContent=merged?'Mouse '+subject(merged)+' · '+merged.beamSources.length+' files · red shading marks the warning region': 'Full mouse concatenation unavailable (excluded source, missing ID or merge conflict); showing source file only.';
  el.replaceChildren(note,node);beamQCFullPlot(recording,node,true,{source:f,reason});return
 }
 f=qcSlice(f);
 const rows=f.rows, valid=rows.filter(r=>finite(r.t)), byRow=!valid.length;
 const a=byRow?rows:valid, start=byRow?0:valid.reduce((m,r)=>Math.min(m,r.t),Infinity);
 const span=byRow?0:valid.reduce((m,r)=>Math.max(m,r.t),start)-start, useDays=span>48*3600000, unit=useDays?86400000:3600000;
 const x=a.map((r,i)=>byRow?i+1:(r.t-start)/unit);
 const traces=[],shapes=[], ink='#c43b3b';
 const add=(key,name,color,axis='y',mode='lines')=>{if(a.some(r=>finite(r[key])))traces.push({x,y:a.map(r=>finite(r[key])?r[key]:null),name,mode,yaxis:axis,line:{color,width:1.5,shape:'hv'},marker:{color,size:5},connectgaps:false})};
 add('pc','Pellet counter','#253b52');
 if(!traces.length){let n=0;traces.push({x,y:a.map(r=>n+=r.e==='Pellet'?1:0),name:'Recorded Pellet events (cumulative)',mode:'lines',line:{color:'#253b52',shape:'hv'}})}
 const mark=(v)=>shapes.push({type:'line',xref:'x',yref:'paper',x0:v,x1:v,y0:0,y1:1,line:{color:ink,width:1,dash:'dash'}});
 if(reason==='Potential pellet jam'){
  add('mt','Motor turns','#d27b36','y2','markers');
  const hits=a.map((r,i)=>({r,i})).filter(({r})=>finite(r.mt)&&r.mt>50);
  traces.push({x:hits.map(({i})=>x[i]),y:hits.map(({r})=>r.mt),name:'Motor turns >50',mode:'markers',yaxis:'y2',marker:{color:ink,size:9,symbol:'diamond'}});
  hits.forEach(({i})=>mark(x[i]));
 }else if(reason==='Counter resets'){
  add('lc','Left pokes','#388b83','y2');add('rc','Right pokes','#8b68ad','y2');
  const last={};let prev;
  rows.forEach(r=>{let reset=false;for(const k of ['pc','lc','rc'])if(finite(r[k])){if(finite(last[k])&&r[k]<last[k])reset=true;last[k]=r[k]}if(reset){if(byRow)mark(rows.indexOf(r)+1);else if(finite(r.t))mark((r.t-start)/unit)}});
 }else if(reason==='Recording gaps'){
  for(let i=1;i<a.length;i++)if(a[i].t-a[i-1].t>28800000)shapes.push({type:'rect',xref:'x',yref:'paper',x0:x[i-1],x1:x[i],y0:0,y1:1,fillcolor:'rgba(220,150,55,.22)',line:{width:0},layer:'below'});
 }
 if(!byRow&&reason==='Recording gaps'){const pellet=traces[0],bridge=qcGapBridge(x,pellet.y,unit);if(bridge.x.length)traces.push({type:'scatter',mode:'lines',name:'Unobserved gap',x:bridge.x,y:bridge.y,line:{color:'#e05252',width:1.6,dash:'dash',shape:'linear'},opacity:.95,hoverinfo:'skip',connectgaps:false,showlegend:false})}
 if(!byRow&&reason!=='Missing seconds'){
  for(const tr of traces.filter(t=>t.mode==='lines'&&t.x===x)){const xx=[],yy=[];for(let i=0;i<x.length;i++){if(i&&(x[i]-x[i-1])*unit>4*3600000){xx.push((x[i]+x[i-1])/2);yy.push(null)}xx.push(x[i]);yy.push(tr.y[i])}tr.x=xx;tr.y=yy}
 }
 const plot=document.createElement('div');el.appendChild(plot);
 Plotly.newPlot(plot,traces,{height:180,margin:{t:18,l:44,r:155,b:36},hovermode:'closest',showlegend:true,legend:{orientation:'v',x:1.25,xanchor:'left',y:1,yanchor:'top',font:{size:9}},xaxis:{title:byRow?'Recording row':useDays?'Days':'Elapsed hours',showgrid:false},yaxis:{title:'Pellets',showgrid:false,rangemode:'tozero'},yaxis2:{title:reason==='Potential pellet jam'?'Motor turns':'Poke counters',overlaying:'y',side:'right',showgrid:false,rangemode:'tozero',visible:traces.some(t=>t.yaxis==='y2')},shapes,font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
}
function bindInvestigationPlots(){
 document.querySelectorAll('.qc-investigation-row').forEach(row=>{row.onclick=e=>{if(e.target.closest('button,input,details,a,label')||window.getSelection()?.toString())return;const button=row.querySelector('[data-investigation][aria-expanded="true"]')||row.querySelector('[data-investigation]');if(button){button.click();button.focus({preventScroll:true})}}});
 document.querySelectorAll('[data-investigation]').forEach(button=>{button.onclick=()=>{
  const panel=button.closest('tr').nextElementSibling.querySelector('.investigation-plot');
  const active=button.dataset.investigation+':'+button.dataset.reason;
  const same=panel.dataset.active===active&&!panel.hidden;
  panel.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));
  panel.replaceChildren();panel.hidden=same;panel.closest('tr').hidden=same;panel.dataset.active=active;
  button.closest('td').querySelectorAll('[data-investigation]').forEach(b=>b.setAttribute('aria-expanded',String(b===button&&!same)));
  if(!same)investigationPlot(files[Number(button.dataset.investigation)],button.dataset.reason,panel);
 };button.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;const row=button.closest('tr'),table=row.closest('tbody');const rows=[...table.rows].filter(r=>r.querySelector('[data-investigation]')),next=rows[rows.indexOf(row)+(e.key==='ArrowDown'?1:-1)];e.preventDefault();if(!next)return;const chips=[...next.querySelectorAll('[data-investigation]')],target=chips.find(b=>b.dataset.reason===button.dataset.reason)||chips[0];if(!target)return;for(const open of table.querySelectorAll('[data-investigation][aria-expanded="true"]'))if(open!==target)open.click();if(target.getAttribute('aria-expanded')!=='true')target.click();target.focus({preventScroll:true});const scroll=next.closest('.scroll');const reveal=()=>{if(!next.isConnected||target.getAttribute('aria-expanded')!=='true')return;if(!scroll){target.scrollIntoView({block:'nearest',inline:'nearest'});return}const bounds=scroll.getBoundingClientRect(),top=bounds.top+scroll.clientTop,bottom=top+scroll.clientHeight,header=next.getBoundingClientRect(),detail=next.nextElementSibling.getBoundingClientRect();const end=Math.min(detail.bottom,header.top+scroll.clientHeight-12);if(header.top<top+8)scroll.scrollTop+=header.top-top-8;else if(end>bottom-8)scroll.scrollTop+=Math.min(end-bottom+8,header.top-top-8);};reveal();requestAnimationFrame(()=>{reveal();requestAnimationFrame(reveal)});};
 });
}
function investigationList(retained){
 const included=beamOnly()?selectedFiles():selectedFiles().filter(f=>!excludedFile(f)||overrides.get(f.name)===true||retained.has(f)||failures(f).includes('Possible RTC issue'));
 const beam=beamOnly(),merge=beam?beamSelectedCohort():null;
 const mergedGaps=(merge?.recordings||[]).map(f=>({f,c:beamRecordingCoverage(f)})).filter(o=>o.c.gaps&&o.c.missing>0);
 const groups=(beam?beamSourceGroups(included):groupRecordingSources(included,()=>'',f=>files.indexOf(f))).map(g=>({...g,warnings:[]}));
 for(const g of groups)for(const f of g.sources){
  for(const w of investigationWarnings(f))g.warnings.push({f,w});
  for(const o of (merge?.issues||[]).filter(o=>o.sources.includes(f.name)))if(!g.warnings.some(v=>v.issue===o))g.warnings.push({f,w:[o.reason,o.detail],issue:o});
  for(const o of mergedGaps.filter(o=>o.f.beamSources.includes(f.name)))if(!g.warnings.some(v=>v.coverage===o))g.warnings.push({f,w:['Mouse-level BEAM coverage',o.f.meta.Mouse_ID+': '+o.c.observed.toFixed(1)+' of '+o.c.elapsed.toFixed(1)+' h estimated observed; '+o.c.gaps+' sampling gaps'],coverage:o});
 }
 if(beam){for(const g of groups){const excluded=g.sources.filter(f=>excludedFile(f));for(const f of excluded)for(const reason of reasons(f))if(!g.warnings.some(v=>v.f===f&&v.w[0]===reason))g.warnings.push({f,w:[reason,'Source file excluded']});}}
 const flagged=groups.filter(g=>g.warnings.length);if(!flagged.length)return '';
 const box=f=>'<input style="width:12px;height:12px;min-height:0;padding:0;margin:0;vertical-align:middle" type="checkbox" data-qc-exclude="'+files.indexOf(f)+'" aria-label="Exclude '+esc(f.name)+'" '+(excludedFile(f)?'checked ':'')+(failures(f).length?'disabled ':'')+'>';
 const chip=({f,w:[reason,detail,rows],coverage,issue})=>'<button type="button" class="qc-chip" style="'+qcStyle(reason)+';cursor:pointer" data-investigation="'+files.indexOf(f)+'" data-reason="'+esc(reason)+'" aria-expanded="false" title="'+esc((beam&&!coverage&&!issue?f.name+' — ':'')+investigationHover(rows))+'">'+esc(reason+' · '+detail)+'</button>';
 const row=g=>{
  const grouped=beam&&g.id;
  const controls=grouped?'<details><summary>'+g.sources.length+' source file'+(g.sources.length===1?'':'s')+'</summary>'+g.sources.map(f=>'<div style="display:flex;align-items:center;gap:6px;margin:5px 0">'+box(f)+'<span style="overflow-wrap:anywhere">'+esc(f.name.split(/[\\\\/]/).pop())+'</span></div>').join('')+'</details>':box(g.sources[0]);
  return '<tr class="qc-investigation-row"><td style="vertical-align:middle;padding:4px 6px">'+controls+'</td><td>'+ (grouped?esc(g.label):compactRecordingPath(g.sources[0].name))+'</td><td>'+g.warnings.map(chip).join(' ')+'</td></tr><tr hidden><td colspan="3"><div class="investigation-plot" hidden style="width:min(660px,100%);margin:0 0 20px"></div></td></tr>';
 };
 return '<section style="margin:8px 0 42px"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px"><h3 style="margin:0">'+(beam?'Mice / recordings to investigate':'Files to investigate')+' ('+flagged.length+' of '+groups.length+')'+(flagged.length?'':'. <span class="qc-no-warnings">No warnings detected.</span>')+'</h3>'+(flagged.length&&!beam?'<div style="display:flex;gap:6px"><button type="button" id="investigationSelectAll" title="Exclude all selectable flagged recordings">Exclude all flagged</button><button type="button" id="investigationSelectNone" title="Clear manual exclusions for selectable flagged recordings">Clear manual exclusions</button></div>':'')+'</div>'+(flagged.length?'<div class="scroll"><table><thead><tr><th style="width:44px;text-align:center;padding:4px 6px">'+(beam?'Source files / exclude':'Exclude')+'</th><th>'+(beam?'Mouse ID / filename':'Filename')+'</th><th>Warnings (click to inspect graph)</th></tr></thead><tbody>'+flagged.map(row).join('')+'</tbody></table></div>':'')+'</section>';
}
// Both Key downloads include every loaded recording. Keep the live QC settings
// for the visible selection and use each other task's own settings and window.
function keyExportRows(recordings,makeRow){
 const currentTasks=new Set(selectedTasks()),others=new Map(),rows=new Map();
 for(const f of recordings){
  const task=recordingProtocol(f);
  if(currentTasks.has(task)){rows.set(f,makeRow(f));continue}
  if(!others.has(task))others.set(task,[]);
  others.get(task).push(f);
 }
 if(others.size){
  const current=captureTemporaryProtocolState();
  try{for(const [task,taskFiles] of others){
   selectedProtocol=task;
   applyProtocolSettings(savedProtocolSettings(task),true);
   applyDefaultSynchronization(taskFiles);
   for(const f of taskFiles)rows.set(f,makeRow(f));
  }}finally{restoreTemporaryProtocolState(current)}
 }
 return recordings.map(f=>rows.get(f));
}
function exportKeyRow(f){
 const rs=failures(f),excluded=excludedWithIssues(f,rs),notesKey=Object.keys(f.meta).find(k=>k.trim().toLowerCase()==='notes')||'Notes';
 const notes=String(f.meta[notesKey]??'').split(';').map(x=>x.trim()).filter(Boolean);
 const add=x=>{if(!notes.some(n=>n.toLowerCase()===x.toLowerCase()))notes.push(x)};
 if(excluded){
  if(overrides.get(f.name)===true)add('Manual exclusion');
  if(rs.includes('Too few switches'))add('Insufficient switches');
  if(rs.includes('Too few runs'))add('Insufficient runs');
  if(rs.includes('Too few pellets'))add('Insufficient pellets');if(rs.includes('Too little time'))add('Insufficient duration');if(rs.includes('Possible RTC issue'))add('Possible RTC issue');if(rs.includes('Ambiguous key match'))add('Ambiguous key match');
  if(investigationWarnings(f).some(([reason])=>reason==='Recording gaps'))add('Recording gap >8 h');
 }else if(overrides.get(f.name)===false){
  for(let i=notes.length-1;i>=0;i--)if(['manual exclusion','insufficient switches','insufficient trials','insufficient duration','possible rtc issue','recording gap >8 h'].includes(notes[i].toLowerCase()))notes.splice(i,1);
 }
 const row={filename:f.name,Session_type:f.meta.Session_type??'',Group:f.meta.Group??'',Exclude:excluded?'Yes':'No',...f.meta};row.filename=f.name;row.Exclude=excluded?'Yes':'No';
 if(notesKey!=='Notes')delete row[notesKey];
 row.Notes=notes.join('; ');
 for(const k of Object.keys(row))if(norm(k)==='exclusionnotes')delete row[k];
 row.ExclusionNotes=excluded?reasonsWithIssues(f,rs).join('; '):'';
 return row;
}
function banditQCPlot(f,id,large=false,rows=qcSlice(f).rows){
 const a=rows.filter(choice),x=a.map((_,k)=>k+1),y=[];let left=0;
 a.forEach((r,k)=>{left+=r.e==='Left';if(k>=10)left-=a[k-10].e==='Left';y.push(k>=9?left/10:null)});
 const traces=[{x,y:a.map(r=>finite(r.pl)?r.pl/100:null),mode:'lines',name:'Programmed P(left reward)',line:{color:'#8795a4',width:1.2}},{x,y,mode:'lines',name:'P(left choice), 10 trials',line:{color:color(group(f,gx)),width:1.6}}];
 return Plotly.newPlot(id,traces,{height:large?245:110,margin:large?{t:34,l:54,r:12,b:42}:{t:3,l:39,r:5,b:23},showlegend:large,legend:{orientation:'h',x:0,y:1.04,yanchor:'bottom',font:{size:11}},xaxis:{title:{text:'Trial',font:{size:large?11:9}},showgrid:false},yaxis:{range:[-.05,1.05],tickmode:'array',tickvals:[0,1],ticktext:['Right','Left'],showgrid:false},font:{size:large?11:9}},{responsive:true,displayModeBar:large,displaylogo:false});
}
function prQCPlot(f,id,sharedHours,large=false,rows=qcSlice(f).rows){
 const first=large?rows.reduce((v,r)=>finite(r.t)?Math.min(v,r.t):v,Infinity):profile(qcSlice(f)).first,H=3600000;
 const pellets=rows.filter(r=>r.e==='Pellet'&&finite(r.t)&&finite(r.bpc)&&r.bpc>=0);
 const x=pellets.map(r=>(r.t-first)/H),y=pellets.map(r=>r.bpc),shapes=[],long=sharedHours>96||pellets.length>1200;
 if(finite(first)){
  const startDay=Math.floor(first/86400000)*86400000,off=typeof circLightsOff==='number'?circLightsOff:18;
  for(let t=startDay+(off-24)*H;t<first+sharedHours*H;t+=24*H){
   const lo=Math.max(0,(t-first)/H),hi=Math.min(sharedHours,(t+12*H-first)/H);
   if(hi>lo)shapes.push({type:'rect',xref:'x',yref:'paper',x0:lo,x1:hi,y0:0,y1:1,fillcolor:'#999999',opacity:long?.055:.14,line:{width:0},layer:'below'});
  }
 }
 if(!pellets.length){(typeof id==='string'?$(id):id).innerHTML='<p class="empty-state">No pellet events with block counters.</p>';return}
 const peaks=long?completedPRRuns(rows).map(run=>({y:run.breakpoint,t:run.rows.slice(0,-1).findLast(r=>r.e==='Pellet'&&finite(r.t))?.t})).filter(r=>finite(r.t)&&finite(r.y)):[];
 const traces=[{x,y,mode:'markers',marker:{size:long?2.2:4.5,color:y,colorscale:[[0,'#e64bcb'],[.5,'#ffa6a0'],[1,'#f5db45']],showscale:false,opacity:.8,cmin:0,cmax:y.reduce((m,v)=>Math.max(m,v),1)},customdata:pellets.map(r=>new Date(r.t).toISOString().slice(0,16).replace('T',' ')),hovertemplate:'%{customdata}<br>Pellets in block: %{y}<extra></extra>'}];if(long&&peaks.length)traces.push({x:peaks.map(r=>(r.t-first)/H),y:peaks.map(r=>r.y),mode:'markers',marker:{size:4,color:'#f5db45',opacity:.95},hovertemplate:'Elapsed hours: %{x:.1f}<br>Completed run breakpoint: %{y}<extra></extra>'});
 Plotly.newPlot(id,traces,{height:large?270:long?225:175,margin:large?{t:12,l:58,r:14,b:44}:{t:4,l:44,r:12,b:35},showlegend:false,xaxis:{title:{text:'Elapsed hours',font:{size:large?12:9}},range:[0,sharedHours],showgrid:false},yaxis:{title:{text:'Pellets / block',font:{size:large?12:9}},rangemode:'tozero',showgrid:false},shapes,font:{size:large?11:9}},{responsive:true,displayModeBar:large,displaylogo:false});
}
function inspect(){
 bind('exportUpdatedKey',()=>save('FEDViz_key',keyExportRows(files,exportKeyRow)));
 const retained=new Set();
 const sourceFiles=selectedFiles(),beam=beamOnly(sourceFiles),scoped=beam?beamSelectedCohort().recordings:sourceFiles,cardIndex=f=>scoped.indexOf(f),ps=scoped.map(f=>profile(qcSlice(f)));const sharedHours=Math.max(1,maximum(ps.map(p=>p.minutes/60),0));qc.switches=selectedSwitchMinimum();
 $('qcSidebarControls').innerHTML='<div class="qc-grid">'+rangeControl('qTrials','Minimum pellets',0,maximum(ps.map(p=>p.pellets),qc.pellets||1),qc.pellets)+rangeControl('qSwitch',pr1Only()?'Minimum runs':'Minimum switches',0,maximum(pr1Only()?scoped.map(qcRunCount):ps.map(p=>p.switches),Math.max(3,qc.switches)),qc.switches)+rangeControl('qHours','Minimum recording duration (h)',0,Math.max(1,qc.hours,Math.ceil(maximum(scoped.map(qcHours),0))),qc.hours,1)+'</div>';
 $('body').innerHTML='<div id="qcStates" class="qc-state-strip" aria-live="polite"></div><div id="investigationList"></div><div class="qc-group-legend" aria-label="Group colors">'+uniqueGroups(scoped,gx).map(g=>'<span><i style="background:'+esc(color(g))+'"></i>'+esc(g)+'</span>').join('')+'</div><div class="inspect-grid'+(scoped.some(isPR1)?' pr-qc-grid':'')+'">'+scoped.map(f=>{const i=cardIndex(f);return '<article class="trace-card" id="card'+i+'"><div class="trace-header"><h3>'+esc(isPR1(f)&&/[\\/]/.test(subject(f))?subject(f).split(/[\\/]/).pop():subject(f))+' · '+esc(group(f,gx))+'</h3><div class="trace-note">'+(isPR1(f)?qcRunCount(f)+' completed runs · '+qcSlice(f).rows.filter(r=>r.e==='Pellet').length+' pellets':isBeam(f)?(()=>{const c=beamRecordingCoverage(f);return c.elapsed.toFixed(1)+' h elapsed · '+c.observed.toFixed(1)+' h estimated observed'+(f.beamSources?.length?' · '+f.beamSources.length+' files':'')})():isFreeFeed(f)?qcSlice(f).rows.filter(r=>r.e==='Pellet').length+' pellets':profile(qcSlice(f)).trials+' trials · '+profile(qcSlice(f)).switches+' switches')+'</div></div><div id="trace'+i+'"></div><div class="trace-status"></div></article>'}) .join('')+ '</div>';
 function update(refreshList=true){scoped.forEach(f=>{const i=cardIndex(f);let c=$('card'+i);const excluded=excludedFile(f),rs=excluded?reasons(f):[];c.classList.toggle('excluded-card',excluded);c.style.removeProperty('--qc-border');c.style.removeProperty('--qc-bg');c.style.removeProperty('border-image');if(rs.length){const palettes=rs.map(r=>qcColors[r]||['#cbd5e1','#f8fafc','#64748b']);c.style.setProperty('--qc-border',palettes[0][0]);c.style.setProperty('--qc-bg',rs.length===1?palettes[0][1]:'var(--qc-mixed-bg,#faf9fc)');if(rs.length>1){const stops=palettes.flatMap((p,j)=>[p[0]+' '+100*j/palettes.length+'%',p[0]+' '+100*(j+1)/palettes.length+'%']).join(',');c.style.setProperty('--qc-border','transparent');c.style.background='linear-gradient(var(--qc-mixed-bg,#faf9fc),var(--qc-mixed-bg,#faf9fc)) padding-box,linear-gradient(90deg,'+stops+') border-box'}else c.style.removeProperty('background')}else c.style.removeProperty('background');c.querySelector('.trace-status').innerHTML=excluded?'Excluded · '+rs.map(r=>qcChip(r)).join(' '):''});const detail=qcReport();const state=$('qcStates');if(state){const units=beamOnly()?beamUnitStatus().map(u=>({excluded:u.excluded,warning:u.sources?.some(f=>investigationWarnings(f).length)||false})):selectedFiles().map(f=>({excluded:excludedFile(f),warning:investigationWarnings(f).length>0}));state.innerHTML=[['No warnings',units.filter(u=>!u.excluded&&!u.warning).length],['Needs review',units.filter(u=>!u.excluded&&u.warning).length],['Excluded',units.filter(u=>u.excluded).length]].map(([label,n],i)=>'<div class="qc-state qc-state-'+i+'"><strong>'+n+'</strong><span>'+(label==='Needs review'&&n!==1?'Need review':label)+'</span>'+(i===2&&detail?'<div class="qc-reasons qc-state-reasons">'+detail+'</div>':'')+'</div>').join('')}updateSummary();updateExcludeLink();const list=$('investigationList');if(!refreshList)return;list.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));list.innerHTML=investigationList(retained);const actions=$('qcBulkActions');actions.replaceChildren();for(const id of ['investigationSelectAll','investigationSelectNone']){const button=list.querySelector('#'+id);if(button)actions.append(button)}bindInvestigationPlots();document.querySelectorAll('[data-qc-exclude]').forEach(el=>el.onchange=()=>{const f=files[el.dataset.qcExclude];retained.add(f);setExclude(f,el.checked);beam?inspect():update(false)});for(const [id,value] of [['investigationSelectAll',true],['investigationSelectNone',false]])if($(id))$(id).onclick=()=>{const boxes=[...list.querySelectorAll('[data-qc-exclude]:not(:disabled)')].filter(el=>el.checked!==value),targets=boxes.map(el=>files[el.dataset.qcExclude]);if(!targets.length)return;pushMetadataUndo(targets);for(const f of targets){retained.add(f);duplicateReviewExclusions.delete(f.name);if(value===keyExcludes(f))overrides.delete(f.name);else overrides.set(f.name,value)}for(const el of boxes)el.checked=value;rememberMetadata();beam?inspect():update(false)}}
 if(beamOnly()){for(const id of ['qTrials','qSwitch']){$(id).disabled=true;$(id).closest('label').hidden=true}}
 if(freeFeedOnly()){$('qSwitch').disabled=true;$('qSwitch').closest('label').hidden=true}
 for(const [id,k] of [['qTrials','pellets'],['qSwitch','switches'],['qHours','hours']])$(id).oninput=e=>{qc[k]=+e.target.value;if(k==='switches'){if(pr1Only())prRunMin=qc.switches;else if(scoped.some(supportsSwitchMinimum))banditSwitchMin=qc.switches;else{qc.switches=0;e.target.value=0}}savePreferences();$(id+'Value').textContent=qc[k];update()};

 if(!pr1Only()&&nonSwitchingOnly())$('qSwitch').disabled=true;
 for(const [id,label] of [['qTrials','minimum pellets'],['qSwitch',pr1Only()?'minimum runs':'minimum switches'],['qHours','minimum recording duration (hours)']])if(!$(id).disabled)bindExactQCValue(id,label);
 const drawQC=f=>{const i=cardIndex(f);perfCounts.qcPlots++;
 if(isPR1(f)){prQCPlot(f,'trace'+i,sharedHours);return}
 if(isBeam(f)){beamQCFullPlot(f,'trace'+i);return}
 if(isFreeFeed(f)){
  const rows=qcSlice(f).rows.filter(r=>finite(r.t)),start=profile(qcSlice(f)).first;
  let count=0;const x=[],y=[];
  for(const r of rows){if(r.e==='Pellet')count++;if(!x.length||r.e==='Pellet'||r===rows.at(-1)){x.push((r.t-start)/3600000);y.push(count)}}
  const end=rows.reduce((m,r)=>Math.max(m,r.t),start),span=(end-start)/3600000;const refs=span>0?[previewMeanTrace(span,count,'Mean pellet rate')]:[];
  Plotly.newPlot('trace'+i,[...refs,{x,y,mode:'lines',line:{color:color(group(f,gx)),width:1.6,shape:'hv'}}],{shapes:previewNightShapes(start,end),height:98,margin:{t:3,l:36,r:5,b:23},showlegend:false,xaxis:{title:{text:'Hours',font:{size:9}},range:[0,sharedHours],showgrid:false},yaxis:{title:{text:'Pellets',font:{size:9}},rangemode:'tozero',showgrid:false},font:{size:9}},{responsive:true,displayModeBar:false});return;
 }
 banditQCPlot(f,'trace'+i);
 };scheduleQCPlots(scoped,drawQC,sharedHours,cardIndex);update();
}

let qcObserver=null;
function stopQCPlots(){if(qcObserver){qcObserver.disconnect();qcObserver=null}}
function scheduleQCPlots(scoped,draw,hours,cardIndex=f=>files.indexOf(f)){stopQCPlots();const tasks=new Map();for(const f of scoped){const el=$('trace'+cardIndex(f));if(!el)continue;el.style.minHeight=(isPR1(f)?(hours>96||qcSlice(f).rows.filter(r=>r.e==='Pellet').length>1200?225:175):98)+'px';tasks.set(el,f)}if(typeof IntersectionObserver==='undefined'){for(const f of tasks.values())draw(f);return}qcObserver=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;const f=tasks.get(e.target);if(!f)continue;qcObserver?.unobserve(e.target);tasks.delete(e.target);if(e.target.isConnected&&view==='Quality Control'&&page===1)draw(f)}},{rootMargin:'350px 0px'});for(const el of tasks.keys())qcObserver.observe(el)}

function beamQCFullPlot(f,id,large=false,warning=null){
 const H=3600000,p=profile(f),start=p.first,end=p.last,span=(end-start)/H,x=[],y=[],shapes=[];
 let previous=NaN;
 for(const r of f.rows){if(!finite(r.t))continue;if(finite(previous)&&(r.t<previous||r.t-previous>H)){x.push(null);y.push(null)}x.push((r.t-start)/H);y.push(finite(r.activity)?r.activity:null);previous=r.t}
 if(finite(span)&&span>=0){const firstDay=Math.floor(start/(24*H))*24*H;for(let t=firstDay+(circLightsOff-24)*H;t<end&&shapes.length<3660;t+=24*H){const lo=Math.max(0,(t-start)/H),hi=Math.min(span,(t+12*H-start)/H);if(hi>lo)shapes.push({type:'rect',xref:'x',yref:'paper',x0:lo,x1:hi,y0:0,y1:1,fillcolor:'#888888',opacity:.20,line:{width:0},layer:'below'})}}
 if(warning){
  const times=beamSamplingTimes(f.rows,r=>finite(r.activity)),step=beamNominalStep(f);
  const highlight=(a,b)=>{if(finite(a)&&finite(b)&&b>=a)shapes.push({type:'rect',xref:'x',yref:'paper',x0:(a-start)/H,x1:(b-start)/H,y0:0,y1:1,fillcolor:'rgba(220,65,65,.22)',line:{color:'#e05252',width:1},layer:'below'})};
  if(['Mouse-level BEAM coverage','Missing BEAM samples'].includes(warning.reason)&&finite(step)&&step>0){for(let i=1;i<times.length;i++)if(times[i]-times[i-1]>1.5*step)highlight(times[i-1]+step/2,times[i]-step/2)}
  else{const source=warning.source.rows.filter(r=>finite(r.t));if(source.length){const bounds=profile(warning.source);highlight(bounds.first,bounds.last)}}
 }
 const avg=mean(y.filter(finite)),refs=finite(avg)&&span>0?[previewMeanTrace(span,avg,'Mean activity')]:[];
 Plotly.newPlot(id,[{x,y,mode:'lines',connectgaps:false,fill:'tozeroy',line:{color:color(group(f,gx)),width:large?1.5:1}},...refs],{height:large?200:125,margin:{t:5,l:large?55:40,r:8,b:30},showlegend:false,xaxis:{title:'Hours',range:[0,finite(span)&&span>0?Math.ceil(span/24)*24:1],tick0:0,dtick:24,showgrid:false,tickfont:{color:'#8993a1'},titlefont:{color:'#8993a1'}},yaxis:{title:'Activity (fraction)',rangemode:'tozero',autorange:true,showgrid:false,tickfont:{color:'#8993a1'},titlefont:{color:'#8993a1'}},shapes,font:{size:large?11:9,color:'#8993a1'}},{responsive:true,displayModeBar:false});
}

// Visual connector only: never estimate or insert pellet events in a gap.
function qcGapBridge(x,y,unit){const xx=[],yy=[];for(let i=1;i<x.length;i++){if((x[i]-x[i-1])*unit<=28800000||!finite(y[i-1])||!finite(y[i]))continue;xx.push(x[i-1],x[i],null);yy.push(y[i-1],y[i],null)}return {x:xx,y:yy}}
