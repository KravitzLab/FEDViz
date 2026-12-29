function emptyAnalysisReasons(fs){
 const counts=new Map(),add=k=>counts.set(k,(counts.get(k)||0)+1);
 for(const f of fs){
  const p=profile(f);
  if(!hasRetainedRecording(f,p)){add('No usable events or timestamps in the original recording');continue}
  if(syncActive()){
   const {start,end}=alignedBounds(f);
   if(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end||
      (slice.requireFull&&(p.first>start||p.last<end))||!alignedRows(f).length){
    add('Circadian synchronization: no recording data at the selected alignment time');continue;
   }
  }
  // A valid timed window can have zero choices and still contribute totals.
  const kept=hasRetainedRecording(sliceFile(f,false));
  if(!kept&&blockTrimEnabled(f)&&rawSliceRows(f).length){add('Data selection: no data remain after incomplete-block trimming');continue}
  if(!meetsWindow(f)||!kept){add('Data selection: requested hours/trials window is too short or not covered');continue}
  const rs=failures(f);
  if(rs.length){for(const reason of rs)add('Quality Control: '+reason);continue}
  if(overrides.get(f.name)??keyExcludes(f)){add(overrides.get(f.name)===true?'Manually excluded':'Excluded in metadata key');continue}
  if(hiddenByGroup(f)){add('Hidden by group selection');continue}
  add('No eligible data after filtering');
 }
 return [...counts];
}
function showEmptyAnalysis(){
 const beam=beamOnly(),fs=selectedAnalysisUnits(),reasons=emptyAnalysisReasons(fs);
 if(beam&&!fs.length)reasons.push(['No mergeable eligible mice; review source exclusions and Mouse_ID assignments',beamSourceGroups().length]);
 $('summary').textContent='0 of '+(beam?beamSourceGroups().length:fs.length)+(beam?' mouse units retained':' recordings retained');
 const alignment= reasons.some(([reason])=>reason.startsWith('Circadian synchronization'));
 const selection=alignment||reasons.some(([reason])=>reason.startsWith('Data selection'));
 const qcIssue=reasons.some(([reason])=>reason.startsWith('Quality Control')||reason.includes('excluded')||reason.includes('Excluded'));
 $('body').innerHTML='<h2>No eligible recordings</h2>'+((fs.length||beam)?'<p>Here is why recordings are not available in the current analysis:</p><ul>'+reasons.map(([reason,n])=>'<li><strong>'+n+' of '+(beam?beamSourceGroups().length:fs.length)+'</strong> — '+esc(reason)+'</li>').join('')+'</ul><p>A recording can have more than one quality control issue. FEDViz checks your time alignment and filters before applying quality control exclusions.</p>':'<p>Select a task on the Load data tab.</p>')+(alignment?'<p>For short behavioral sessions, try turning off clock alignment so trials are kept at their original recording times.</p>':'')+'<div class="actions">'+(alignment?btn('Turn off clock alignment','emptyDisableSync'):'')+(selection?btn('Review filters','emptySelection'):'')+(qcIssue?btn('Review quality control','emptyQC'):'')+(hiddenGroupFilters.size?btn('Select all groups','emptyGroupFilters'):'')+(!fs.length?btn('Go to Load data','emptyUpload'):'')+'</div>';
 if($('emptyDisableSync'))bind('emptyDisableSync',()=>{slice.syncManual=true;slice.syncMode='None';savePreferences();render()});
 if($('emptySelection'))bind('emptySelection',()=>{view='Data Selection';render()});
 if($('emptyGroupFilters'))bind('emptyGroupFilters',()=>{hiddenGroupFilters.clear();groupFiltersChanged()});
 if($('emptyQC'))bind('emptyQC',()=>{view='Quality Control';render()});
 if($('emptyUpload'))bind('emptyUpload',()=>switchTab(0));
}
// Visualize exact retained rows; gray traces retain the original recorded values.
function computeSelectionPreviewData(f,beam,anchor,keptRows){
  const retained=new Set(keptRows||[]),valid=f.rows.filter(r=>finite(r.t)),hasCounter=valid.some(r=>finite(r.pc)),x=[],y=[],rx=[],ry=[];
  const hour=3600000;let xmin=Infinity,xmax=-Infinity;
  let count=0,prev=null,prevValue=NaN,prevKept=false;
  if(beam){
   // Centered three-hour smoothing of hourly means, separately for retained and discarded segments.
   let bucket=null,segment=[];const flush=()=>{if(bucket){segment.push({t:bucket.t/bucket.n,v:bucket.sum/bucket.n,kept:bucket.kept,k:bucket.k});bucket=null}};
   const finish=()=>{flush();for(let i=0;i<segment.length;i++){const q=segment[i],neighbors=segment.slice(Math.max(0,i-1),i+2).filter(z=>Math.abs(z.k-q.k)<=1);const v=mean(neighbors.map(z=>z.v));x.push(q.t);y.push(q.kept?null:v);rx.push(q.t);ry.push(q.kept?v:null)}segment=[];x.push(null);y.push(null);rx.push(null);ry.push(null)};
   for(const r of valid){if(!finite(r.activity)||r.activity<0||r.activity>1)continue;const t=(r.t-anchor)/hour,k=Math.floor(t),kept=retained.has(r),split=prev&&(r.t<prev.t||r.t-prev.t>hour||kept!==prevKept);xmin=Math.min(xmin,t);xmax=Math.max(xmax,t);if(split)finish();else if(bucket&&bucket.k!==k)flush();if(!bucket)bucket={k,kept,t:0,sum:0,n:0};bucket.t+=t;bucket.sum+=100*r.activity;bucket.n++;prev=r;prevKept=kept}finish();
  }
  else 
  for(const r of valid){
   if(!hasCounter&&r.e==='Pellet')count++;
   const value=beam?(finite(r.activity)&&r.activity>=0&&r.activity<=1?100*r.activity:NaN):(hasCounter?r.pc:count);
   if(!finite(value))continue;
   const t=(r.t-anchor)/hour,kept=retained.has(r),split=prev&&(r.concat!==prev.concat||r.t<prev.t||(beam&&r.t-prev.t>hour));
   xmin=Math.min(xmin,t);xmax=Math.max(xmax,t);
   if(split){x.push(null);y.push(null);rx.push(null);ry.push(null)}
   // Keep transition boundaries even when a pellet counter is unchanged.
   if(beam||!prev||split||value!==prevValue||kept!==prevKept||r===valid.at(-1)){
    x.push(t);y.push(value);
    rx.push(t);ry.push(kept?value:null);
   }
   prev=r;prevValue=value;prevKept=kept;
  }
 return {x,y,rx,ry,xmin,xmax};
}
// The selected row array is stable for an unchanged selection signature.
 // A null retained array denotes an ineligible recording, not a full selection.
const selectionPreviewDataCache=new WeakMap();
function cachedSelectionPreviewData(f,beam,anchor,keptRows){
 const old=selectionPreviewDataCache.get(f.rows);
 if(old&&old.length===f.rows.length&&old.beam===beam&&old.anchor===anchor&&old.keptRows===keptRows)return old.data;
 const data=computeSelectionPreviewData(f,beam,anchor,keptRows);
 selectionPreviewDataCache.set(f.rows,{length:f.rows.length,beam,anchor,keptRows,data});return data;
}
function selectionRawPreview(fs,eligible){
 const el=$('selectionRawPlot');if(!el)return;
 const beam=beamOnly(fs),endAligned=fs.length&&fs.every(legacyDateEnd)||!syncActive()&&((modeTime()&&slice.timeEdge==='Last')||(!modeTime()&&modeTrials()&&slice.trialEdge==='Last'));
 const traces=[],allowed=new Set(eligible);
 let xmin=Infinity,xmax=-Infinity;
 for(const [fileIndex,f] of fs.entries()){
  const p=profile(f),bounds=alignedBounds(f),anchor=syncActive()?(endAligned?bounds.end:bounds.start):(endAligned?p.last:p.first);
  if(!finite(anchor))continue;
  const {x,y,rx,ry,xmin:lo,xmax:hi}=cachedSelectionPreviewData(f,beam,anchor,allowed.has(f)?sliceRows(f):null);
  xmin=Math.min(xmin,lo);xmax=Math.max(xmax,hi);
  const line={width:1.2,...(beam?{}:{shape:'hv'})},name=esc(f.name);
  if(!beam||y.some(v=>v!=null))traces.push({type:'scatter',mode:'lines',name,x:x.slice(),y:y.slice(),line:{...line,color:'#9ca3af'},opacity:.32,hoverinfo:'skip',connectgaps:false});
  if(!beam||ry.some(v=>v!=null))traces.push({type:'scatter',mode:'lines',name,x:rx.slice(),y:ry.slice(),line:{...line,color:palette[fileIndex%palette.length]},opacity:.85,connectgaps:false,hovertemplate:'%{fullData.name}<br>Hours: %{x:.2f}<br>'+ (beam?'Smoothed activity: %{y:.2f}%':'Pellets: %{y}')+'<extra></extra>'});
 }
 if(!traces.length){if(el._fullLayout)Plotly.purge(el);el.textContent='No readable recording timestamps.';return}
 // Shade only common time-window exclusions; trial and block cutoffs vary by recording.
 const lo=Math.min(0,xmin)-.2,hi=Math.max(0,xmax)+.2,shapes=[];
 const shade=(a,b)=>{a=Math.max(lo,a);b=Math.min(hi,b);if(b>a)shapes.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,fillcolor:'rgba(156,163,175,0.19)',line:{width:0},layer:'below'})};
 const alignmentTrims=syncActive();
 if(endAligned){if(modeTime())shade(xmin,-slice.timeN)}else{if(alignmentTrims)shade(xmin,0);if(modeTime()&&slice.timeEdge==='Window'){shade(xmin,slice.timeStart??0);shade(slice.timeN,xmax)}else if(modeTime()&&slice.timeEdge==='First')shade(slice.timeN,xmax)}
 const clockAxis=syncActive(),clockTicks=[],clockText=[];
 if(clockAxis){
  const span=hi-lo,step=span<=168?24:24*Math.ceil(span/144);
  for(let v=Math.ceil(lo/step)*step;v<=hi;v+=step){const day=Math.floor(v/24)+1;clockTicks.push(v);clockText.push(endAligned?(v===0?'End':v<0?Math.abs(v/24)+' d before end':'After end'):(day>=1?'Day '+day:'Before start'))}
 }
 const layout={shapes,height:320,margin:{l:64,r:18,t:14,b:48},showlegend:false,hovermode:'closest',xaxis:{title:clockAxis?'Recording day (aligned)':endAligned?'Hours relative to recording end':'Hours relative to recording start',...(clockAxis?{tickmode:'array',tickvals:clockTicks,ticktext:clockText}:{}),range:[Math.min(0,xmin)-.2,Math.max(0,xmax)+.2],showgrid:false,zeroline:true},yaxis:{title:beam?'Activity (%) · 3 h smoothed':'Cumulative pellet count',rangemode:'tozero',showgrid:false},font:{size:11}};
 const config={responsive:true,displayModeBar:true,displaylogo:false,modeBarButtonsToRemove:['toImage','select2d','lasso2d','autoScale2d']};layout.dragmode='zoom';
 // A shared night overlay is meaningful only on a common clock axis.
 const nightShapes=phase=>{const out=[],offset=((phase-slice.syncMinute/60)%24+24)%24;for(let t=offset+24*Math.floor((lo-offset-12)/24);t<hi;t+=24){const a=Math.max(lo,t),b=Math.min(hi,t+12);if(b>a)out.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,name:'fedviz-filter-night',fillcolor:document.documentElement.dataset.theme==='dark'?'rgba(5,15,48,0.48)':'rgba(5,15,48,0.10)',line:{width:0},layer:'below'})}return out};
 const nightLabel=$('selectionNightLabel');
 if(nightLabel){nightLabel.hidden=!clockAxis;nightLabel.style.display=clockAxis?'block':'none';nightLabel.textContent='Night: '+clockLabel(circLightsOff*60)+'–'+clockLabel(((circLightsOff+12)%24)*60)+' · Shift-drag night bands to adjust'}
 if(clockAxis)layout.shapes=[...nightShapes(circLightsOff),...shapes];
 el.onpointerdown=null;
 if(clockAxis)el.onpointerdown=e=>{
  if(e.button!==0||!el._fullLayout||['zoom','pan'].includes(el._fullLayout.dragmode)&&!e.shiftKey)return;
  const xa=el._fullLayout.xaxis,ya=el._fullLayout.yaxis,rect=el.getBoundingClientRect(),px=e.clientX-rect.left-xa._offset,py=e.clientY-rect.top-ya._offset;
  if(px<0||px>xa._length||py<0||py>ya._length)return;
  const x=xa.p2d(px),phase=((x+slice.syncMinute/60-circLightsOff)%24+24)%24;
  if(phase>=12)return;
  e.preventDefault();e.stopPropagation();el.setPointerCapture(e.pointerId);
  const initial=circLightsOff,startX=e.clientX,scale=(xa.range[1]-xa.range[0])/xa._length;
  let last=initial;
  const move=ev=>{if(ev.pointerId!==e.pointerId)return;last=((Math.round(initial+(ev.clientX-startX)*scale)%24)+24)%24;if(last===circLightsOff)return;circLightsOff=last;Plotly.relayout(el,{shapes:[...nightShapes(last),...shapes]});if(nightLabel)nightLabel.textContent='Night: '+clockLabel(last*60)+'–'+clockLabel(((last+12)%24)*60)+' · Shift-drag night bands to adjust'};
  const finish=ev=>{if(ev.pointerId!==e.pointerId)return;el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',finish);el.removeEventListener('pointercancel',finish);if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);savePreferences()};
  el.addEventListener('pointermove',move);el.addEventListener('pointerup',finish);el.addEventListener('pointercancel',finish);
 };
 // Replace the preview directly; interpolating null-separated traces can create misleading lines.
 Plotly.react(el,traces,layout,config);
}

// Choose readable ticks without widening the histogram's existing padded range.
function durationHistogramTicks(lo,hi,preferred){
 const span=hi-lo;if(!finite(span)||span<=0)return [lo,hi];
 let step=preferred;
 const count=()=>Math.floor(hi/step+1e-9)-Math.ceil(lo/step-1e-9)+1;
 if(count()<2){const target=span/3,power=10**Math.floor(Math.log10(target));step=[1,2,2.5,5,10].map(x=>x*power).filter(x=>x<=target).at(-1)||power;}
 const ticks=[];for(let i=Math.ceil(lo/step-1e-9);i<=Math.floor(hi/step+1e-9)&&ticks.length<100;i++)ticks.push(+((i*step).toPrecision(12)));
 return ticks.length>=2?ticks:[lo,hi];
}
function slicer(){
 const beam=beamOnly(),candidates=beam?beamSelectedCohort().recordings:selectedFiles().filter(f=>!qc.excludeRTC||!rtcIssues(f).length),fs=beam?candidates:candidates.filter(f=>!(overrides.get(f.name)??keyExcludes(f))),all=candidates.map(profile);
 const nt=maximum(all.map(p=>p.trials),1),hours=maximum(all.map(p=>p.minutes/60),0.01);
 const trialMax=Math.max(300,10*Math.ceil((slice.trialN??300)/10),10*Math.ceil(nt/10)),hourMax=Math.max(36,4*Math.ceil((slice.timeN??36)/4),4*Math.ceil(hours/4));
 if(modeTime()&&!finite(slice.timeMin))slice.timeMin=slice.requireFull?slice.timeN:0;
 if(modeTrials()&&!finite(slice.trialMin))slice.trialMin=slice.requireFull?slice.trialN:0;
 if(slice.syncMode!=='DateTime'&&(modeTime()||modeTrials()))slice.requireFull=false;
 const firsts=all.map(p=>p.first).filter(finite),shortAlignment=shortAlignmentSummary(beam?candidates:selectedFiles());
 const alignmentWarning=shortAlignment.short+' of '+shortAlignment.total+' recordings are shorter than 24 h. '+(slice.syncMode==='DateTime'?'The saved date and time limit which data are included.':'Data before the first occurrence of the selected time after recording start will be removed.');
 const hoursOnly=freeFeedOnly()||beamOnly();
 let windowUnit=hoursOnly?'time':slice.trialEdge&&!slice.timeEdge?'trial':'time';
 let windowEdge=slice[windowUnit+'Edge']||slice.timeEdge||slice.trialEdge||'';
 // Legacy combined filters remain intact until the user explicitly selects a single window.
 const options=[['First','From Start'],['Last','From End'],['Window','Between'],['','All Data']].map(([value,label])=>`<label><input type="radio" name="windowEdge" value="${value}" ${windowEdge===value?'checked':''}> ${label}</label>`).join('');
 $('summary').textContent='';
 $('body').innerHTML=`
  <div class="selection-layout selection-flow selection-modern">

<div class="selection-filter-main">
<div class="selection-retained-overview"><div class="selection-preview selection-result selection-main-summary" role="status"><div><div class="selection-summary-heading"><strong id="sliceCounts"></strong><button type="button" id="selectionReset">Reset all filters</button></div><span id="sliceAverage"></span></div><progress id="sliceRetention" max="1" value="0" aria-label="Fraction of recordings retained"></progress></div><div class="selection-duration-preview"><div id="selectionDurationHistogram" title="Analyzed recording windows after filtering and block omission"></div></div></div>

   <section class="selection-card selection-raw-preview"><div class="selection-plot-legend"><strong>Recording preview</strong><span><i style="background:#9ca3af"></i>Removed data</span></div><div id="selectionRawPlot"></div><small id="selectionRawRetention"></small><small id="selectionNightLabel" hidden style="margin-top:5px"></small></section>
   </div>
  </div>`;
 $('selectionSidebar').innerHTML=`   <aside class="selection-filter-sidebar selection-modern">

   <fieldset class="selection-card">
    
    <div class="alignment-row">
     <div class="clock-option-heading"><label class="selection-option"><input type="checkbox" id="sliceSync"> <span id="clockOptionLabel">Start analysis at this time:</span></label><span class="meal-warning-help" role="button" aria-haspopup="dialog" tabindex="0" title="Analysis starts at the first occurrence of the selected time at or after the recording begins. For example, if you select 18:00 (6 pm) and a recording starts at 16:00 (4 pm), the first 2 hours are excluded. If it starts at 20:00 (8 pm), the first 22 hours are excluded, until 18:00 the next day. Recordings ending before this time are excluded. Uncheck to analyze from each recording’s own start." aria-label="Analysis starts at the first occurrence of the selected time at or after the recording begins. For example, if you select 18:00 (6 pm) and a recording starts at 16:00 (4 pm), the first 2 hours are excluded. If it starts at 20:00 (8 pm), the first 22 hours are excluded, until 18:00 the next day. Recordings ending before this time are excluded. Uncheck to analyze from each recording’s own start.">?</span></div>
     <div class="selection-clock" id="selectionClock">
      <label class="clock-alignment-label" for="syncMinute"><output id="syncMinuteValue"></output></label>
      <div id="syncSliders">
       <div class="range-control"><input type="range" id="syncMinute" min="0" max="1380" step="60" value="${slice.syncMinute}"></div>
       <div class="sync-clock-ticks" aria-hidden="true">${[0,6,12,18,23].map(h=>`<span style="left:${100*h/23}%">${clockLabel(h*60)}</span>`).join('')}</div>
      </div>
     </div>
    </div>
    ${shortAlignment.many?`<p class="circadian-duration-warning" role="status" style="margin:8px 0 0">${esc(alignmentWarning)}</p>`:''}
   </fieldset>
<fieldset class="selection-card selection-limit-stage">
    <legend>Filter data</legend>
    <div class="selection-window-grid"><div class="selection-window-controls"><div class="selection-window"><div class="edge-options" style="max-width:360px">${options}</div>
     <div id="windowUnits" class="edge-options" style="max-width:240px" ${hoursOnly?'hidden':''}><label><input type="radio" name="windowUnit" value="time" ${windowUnit==='time'?'checked':''}> Hours</label><label><input type="radio" name="windowUnit" value="trial" ${windowUnit==='trial'?'checked':''}> Trials</label></div>

     <p id="legacyWindowNote" class="selection-notes" hidden>Saved combined hours and trials filter is active. Select a window or unit to replace it with a single limit.</p>
    </div>
    </div><div class="selection-cutoff-sliders"><div id="hoursRange" class="hours-range"><div class="hours-range-label"><span><span id="timeMinLabel">Required hours</span> <output id="timeMinValue"></output></span><span><span id="timeNLabel">Analyzed hours</span> <output id="timeNValue"></output></span></div><div class="hours-range-track"><div class="hours-range-fill"></div><input type="range" id="timeMin" min="0" max="${hourMax}" step="4" value="${slice.timeMin??0}" aria-label="Minimum hours"><input type="range" id="timeN" min="0" max="${hourMax}" step="4" value="${slice.timeN??36}" aria-label="Maximum hours"></div></div><div id="trialsRange" class="hours-range"><div class="hours-range-label"><span>Required trials <output id="trialMinValue"></output></span><span>Analyzed trials <output id="trialNValue"></output></span></div><div class="hours-range-track"><div class="hours-range-fill"></div><input type="range" id="trialMin" min="0" max="${trialMax}" step="10" value="${slice.trialMin??0}" aria-label="Minimum trials"><input type="range" id="trialN" min="0" max="${trialMax}" step="10" value="${slice.trialN??300}" aria-label="Maximum trials"></div></div></div><p id="middleWindowNote" class="selection-notes" hidden></p><p id="shortCount" class="selection-notes" role="status"></p></div>
   </fieldset>
   ${selectedFiles().some(f=>isBandit(f)||isPR1(f))?`<fieldset class="selection-card selection-block-options"><legend>Incomplete blocks (advanced) <span class="meal-warning-help" role="button" aria-haspopup="dialog" style="font-size:11px;cursor:help;color:var(--mute)" tabindex="0" title="Bandit: a complete block starts at a reward-side switch (or a known block start) and ends at the next block boundary. PR1: a complete run starts at zero and ends at a counter reset. These options omit partial blocks or runs only for analysis, after recording eligibility is checked. Recordings with no usable data remaining cannot be analyzed. Leave both unchecked to retain incomplete blocks." aria-label="Bandit: a complete block starts at a reward-side switch (or a known block start) and ends at the next block boundary. PR1: a complete run starts at zero and ends at a counter reset. These options omit partial blocks or runs only for analysis, after recording eligibility is checked. Leave both unchecked to retain incomplete blocks.">?</span></legend><details class="block-advanced" ${slice.omitInitialBlock||slice.omitFinalBlock?'open':''}><summary>Block trimming options</summary><div class="selection-block-checks"><label class="selection-option"><input type="checkbox" id="omitInitialBlock" ${slice.omitInitialBlock?'checked':''}> Omit incomplete block at start</label><label class="selection-option"><input type="checkbox" id="omitFinalBlock" ${slice.omitFinalBlock?'checked':''}> Omit incomplete block at end</label></div><p class="selection-notes" id="blockTrimNote"></p></details></fieldset>`:''}
</aside>`;
 function refresh(){
  const aligned=syncActive();
  $('selectionClock').classList.toggle('clock-disabled',!aligned||!firsts.length);
  $('sliceSync').checked=aligned;
  $('syncMinute').disabled=!aligned||!firsts.length;
  $('syncMinuteValue').textContent=(slice.syncMode==='DateTime'?dateLabel(slice.syncDay)+' ':'')+clockLabel(slice.syncMinute);$('clockOptionLabel').textContent=fs.length&&fs.every(legacyDateEnd)?'End analysis at this time:':'Start analysis at this time:';
  $('trialsRange').hidden=!modeTrials();$('trialMin').disabled=$('trialN').disabled=!modeTrials();
  $('windowUnits').hidden=hoursOnly||!windowEdge||windowEdge==='Window';
  const middle=windowEdge==='Window';$('timeMinLabel').textContent=middle?'Start hour':'Required hours';$('timeNLabel').textContent=middle?'End hour':'Analyzed hours';$('timeMin').setAttribute('aria-label',middle?'Start hour':'Minimum hours');$('timeN').setAttribute('aria-label',middle?'End hour':'Maximum hours');$('timeMinValue').setAttribute('aria-label',middle?'Edit start hour':'Edit required hours');$('timeNValue').setAttribute('aria-label',middle?'Edit end hour':'Edit analyzed hours');$('middleWindowNote').hidden=!middle;$('middleWindowNote').textContent=middle?'Keep '+Number((slice.timeN-(slice.timeStart??0)).toFixed(4))+' h '+(aligned?'after clock alignment':'relative to recording start')+'; full window required.':'';
  $('legacyWindowNote').hidden=slice.mode!=='Both';
  document.querySelectorAll('[name=windowEdge]').forEach(el=>el.checked=el.value===windowEdge);
  document.querySelectorAll('[name=windowUnit]').forEach(el=>el.checked=el.value===windowUnit);
  $('hoursRange').hidden=!modeTime();$('timeMin').disabled=$('timeN').disabled=!modeTime();
  if(modeTrials()&&slice.trialN===null)slice.trialN=trialMax;if(modeTime()&&slice.timeN===null)slice.timeN=hourMax;
  updateLimitRange('time','hoursRange');updateLimitRange('trial','trialsRange');
  const windowEligible=fs.filter(f=>meetsWindow(f)),eligible=windowEligible.filter(f=>!excludedFile(f));
  const candidatesAfterQC=eligible.map(f=>{
   const selected=sliceFile(f,false),p=profile(selected);
   const minutes=finite(selected.observedStart)&&finite(selected.alignedEnd)?(selected.alignedEnd-selected.observedStart)/60000:p.minutes;
   return {f,...p,minutes,hasData:hasRetainedRecording(selected,p)};
  });
  const retained=candidatesAfterQC.filter(p=>p.hasData);
  const empty=candidatesAfterQC.filter(p=>!p.hasData);
  const emptyAfterTrim=empty.filter(p=>rawSliceRows(p.f).length>0&&blockTrimEnabled(p.f));
  const emptyWindow=empty.filter(p=>!emptyAfterTrim.includes(p));
  const noChoices=retained.filter(p=>banditWithoutChoices(p.f,p)).length;
  $('sliceCounts').textContent=retained.length+' of '+fs.length+(beam?' mice included':' recordings included');$('sliceRetention').value=fs.length?retained.length/fs.length:0;
  const durations=retained.map(p=>p.minutes).filter(finite);
  const averageMinutes=mean(durations);
  const duration=finite(averageMinutes)?(averageMinutes<60?averageMinutes.toFixed(1)+' min':(averageMinutes/60).toFixed(1)+' h'):'';
  $('sliceAverage').textContent=retained.length
   ? (beam?'Average per mouse: ':'Average per recording: ')+((freeFeedOnly()||beamOnly())?duration:Math.round(mean(retained.map(p=>p.trials)))+' trials'+(duration?' · '+duration:''))
   : '';
  if($('blockTrimNote')){const eligibleBlocks=fs.filter(f=>isBandit(f)||isPR1(f)),changed=eligibleBlocks.filter(f=>sliceRows(f).length<rawSliceRows(f).length).length,missing=eligibleBlocks.filter(f=>!f.rows.some(r=>finite(r.bpc))).length;$('blockTrimNote').textContent=(!slice.omitInitialBlock&&!slice.omitFinalBlock?'':changed+' recordings trimmed after hours/trials eligibility was checked.')+(missing?' '+missing+' recordings lack block counters and are left unchanged.':'')+(eligibleBlocks.some(isPR1)?' PR1 demand fits require completed runs.':'')}
  if(beam&&retained.length){const coverage=retained.map(o=>beamRecordingCoverage(o.f,sliceRows(o.f)));$('sliceAverage').textContent+=' · '+mean(coverage.map(c=>c.observed)).toFixed(1)+' h estimated observed';}
  const notes=[],trimNote=emptyAfterTrim.length+' '+(emptyAfterTrim.length===1?'recording excluded':'recordings excluded')+': no usable data after block omission',emptyNote=emptyWindow.length+' '+(emptyWindow.length===1?'recording excluded':'recordings excluded')+': no usable data in the selected window';
  if(emptyAfterTrim.length)notes.push(trimNote);
  if(emptyWindow.length)notes.push(emptyNote);
  if(noChoices)notes.push(noChoices+' '+(noChoices===1?'recording has':'recordings have')+' no choices in this window. Kept for totals, not choice accuracy.');
  const qcExcluded=windowEligible.length-eligible.length;if(qcExcluded)notes.push(qcExcluded+' '+(qcExcluded===1?'recording excluded':'recordings excluded')+' by Quality Control');if(!beam&&qc.excludeRTC&&candidates.length<selectedFiles().length)notes.push((selectedFiles().length-candidates.length)+' files excluded for possible RTC issues');const limits=[...(modeTime()?[slice.timeEdge==='Window'?'hours '+(slice.timeStart??0)+'–'+slice.timeN:(slice.timeMin??0)+'–'+slice.timeN+' hours']:[]),...(modeTrials()?[(slice.trialMin??0)+'–'+slice.trialN+' trials']:[])];
  let shortCount=0,noStart=0,otherWindow=0;
  const excludedNames={short:[],alignment:[],window:[]};
  for(const f of fs){
   const p=profile(f),{start,end}=alignedBounds(f),anchor=legacyDateEnd(f)?end:start;
   // Check the actual alignment point independently of window length and block trimming.
   if(aligned&&(!finite(anchor)||!finite(p.first)||!finite(p.last)||(legacyDateEnd(f)?anchor<p.first:anchor>p.last))){noStart++;excludedNames.alignment.push(f.name);continue}
   if(meetsWindow(f,true))continue;
   if(limits.length){shortCount++;excludedNames.short.push(f.name)}
   else{otherWindow++;excludedNames.window.push(f.name)}
  }
  if(shortCount)notes.push(shortCount+' '+(shortCount===1?'recording has':'recordings have')+' less usable data than requested ('+limits.join(', ')+')');
  if(noStart)notes.push(noStart+' '+(noStart===1?'recording does':'recordings do')+' not span the selected alignment time');
  if(otherWindow)notes.push(otherWindow+' '+(otherWindow===1?'recording does':'recordings do')+' not meet the full-window requirements');
  if(aligned){const lost=fs.map(f=>{const p=profile(f),b=alignedBounds(f);return Math.max(0,((b.start-p.first)+(p.last-b.end))/3600000)}).filter(finite);if(lost.some(v=>v>=1))notes.push('Clock alignment removes '+mean(lost).toFixed(1)+' h per recording on average (before other filters).');}
  if(beam){const cohort=beamSelectedCohort();const low=retained.filter(o=>{const c=beamRecordingCoverage(o.f,sliceRows(o.f));return c.elapsed>0&&c.observed/c.elapsed<.75}).length;if(low)notes.push(low+' included mice have less than 75% estimated sampling coverage.');if(cohort.issues.length)notes.push(cohort.issues.length+' BEAM merge issue(s) — review Quality Control or Load Key.');}
  const noteEl=$('shortCount');noteEl.replaceChildren();
  const nameLists=new Map([[trimNote,emptyAfterTrim.map(p=>p.f.name)],[emptyNote,emptyWindow.map(p=>p.f.name)]]);
  if(shortCount)nameLists.set(notes.find(n=>n.includes('less usable data than requested')),excludedNames.short);
  if(noStart)nameLists.set(notes.find(n=>n.includes('not span the selected alignment time')),excludedNames.alignment);
  if(otherWindow)nameLists.set(notes.find(n=>n.includes('not meet the full-window requirements')),excludedNames.window);
  if(qcExcluded)nameLists.set(notes.find(n=>n.includes('by Quality Control')),windowEligible.filter(f=>!eligible.includes(f)).map(f=>f.name));
  if(!beam&&qc.excludeRTC&&candidates.length<selectedFiles().length)nameLists.set(notes.find(n=>n.includes('excluded for possible RTC issues')),selectedFiles().filter(f=>!candidates.includes(f)).map(f=>f.name));
  notes.forEach((note,i)=>{if(i)noteEl.append(document.createTextNode(' · '));const span=document.createElement('span');span.textContent=note;const names=nameLists.get(note);if(names?.length){span.className='filter-exclusion-trigger';span.tabIndex=0;span.setAttribute('aria-label',note+': '+names.join(', '));const popup=document.createElement('span');popup.className='filter-exclusion-popup';popup.setAttribute('role','tooltip');const heading=document.createElement('strong');heading.textContent='Excluded recordings';popup.append(heading);for(const filename of names){const line=document.createElement('span');line.textContent=filename;popup.append(line)}span.append(popup);span.addEventListener('click',()=>{span.focus();span.classList.toggle('show-exclusions')});span.addEventListener('blur',()=>span.classList.remove('show-exclusions'));span.addEventListener('keydown',e=>{if(e.key==='Escape'){span.classList.remove('show-exclusions');span.blur()}});}noteEl.append(span)});
  selectionRawPreview(fs,retained.map(p=>p.f));
  const hist=$('selectionDurationHistogram'),showTrials=!hoursOnly&&(windowUnit==='trial'),lengths=retained.map(p=>showTrials?p.trials:p.minutes/60).filter(v=>finite(v)&&v>=0);
  if(lengths.length){
   const min=Math.min(...lengths),max=Math.max(...lengths),half=showTrials?5:.5,lo=Math.max(0,Math.min(min,(min+max)/2-half)),hi=Math.max(max,lo+2*half),nBins=10,w=(hi-lo)/nBins,counts=Array(nBins).fill(0),centers=counts.map((_,i)=>lo+(i+.5)*w);
   for(const val of lengths)counts[Math.max(0,Math.min(nBins-1,Math.floor((val-lo)/w)))]++;
   const pad=Math.max((max-min)*.12,showTrials?1:.15),axisLo=Math.max(0,lo-pad),axisHi=hi+pad;
   Plotly.react(hist,[{type:'bar',x:centers,y:counts,width:w*.9,marker:{color:'#7796bb'},customdata:centers.map((_,i)=>[lo+i*w,lo+(i+1)*w]),hovertemplate:'%{customdata[0]:.2f}–%{customdata[1]:.2f} '+(showTrials?'trials':'h')+' · %{y} recordings<extra></extra>'}],{height:190,margin:{l:42,r:12,t:8,b:42},showlegend:false,xaxis:{title:showTrials?'Selected trials':'Analysis duration',type:'linear',range:[axisLo,axisHi],showgrid:false,...(showTrials?{tickformat:'d'}:{})},yaxis:{title:beam?'Mice':'Recordings',rangemode:'tozero',tickformat:'d',nticks:4,showgrid:false},shapes:[],font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
  }else{if(hist._fullLayout)Plotly.purge(hist);hist.textContent='No retained recordings.';}

  const totalMinutes=fs.reduce((s,f)=>s+(finite(profile(f).minutes)?profile(f).minutes:0),0),keptMinutes=durations.reduce((s,v)=>s+Math.max(0,v),0),totalTrials=fs.reduce((s,f)=>s+profile(f).trials,0),keptTrials=retained.reduce((s,p)=>s+p.trials,0);
  $('selectionRawRetention').textContent=(totalMinutes>0?Math.min(100,100*keptMinutes/totalMinutes).toFixed(1)+'% of recording time retained':'')+(totalTrials>0?' · '+(100*keptTrials/totalTrials).toFixed(1)+'% of trials retained':'');
 }
 $('selectionReset').onclick=()=>{Object.assign(slice,sliceDefaults,{syncManual:true,syncMode:'None',syncMinute:1080,syncDay:null,mode:'All data',trialEdge:null,timeEdge:null,omitInitialBlock:false,omitFinalBlock:false,requireFull:false});savePreferences();slicer()};

 function applyWindow(){if(windowEdge==='Window'){windowUnit='time';slice.timeStart=Math.min(slice.timeStart??0,Math.max(0,(slice.timeN??36)-.01));}slice.timeEdge=windowEdge&&windowUnit==='time'?windowEdge:null;slice.trialEdge=windowEdge&&windowUnit==='trial'?windowEdge:null;slice.mode=!windowEdge?'All data':windowUnit==='time'?'Time':'Trials';if(windowUnit==='time'&&slice.timeN==null)slice.timeN=36;if(modeTime()){if(!finite(slice.timeMin))slice.timeMin=0;if(!modeTrials())slice.requireFull=false;}if(windowUnit==='trial'&&slice.trialN==null)slice.trialN=300;if(modeTrials()&&!finite(slice.trialMin))slice.trialMin=0;slice.requireFull=false;savePreferences();refresh()}
 document.querySelectorAll('[name=windowEdge]').forEach(el=>el.onchange=()=>{windowEdge=el.value;applyWindow()});
 document.querySelectorAll('[name=windowUnit]').forEach(el=>el.onchange=()=>{windowUnit=el.value;applyWindow()});
 $('sliceSync').onchange=e=>{if(e.target.checked&&shortAlignment.many&&!(beam&&slice.mode==='All data')&&!confirm(shortAlignment.short+' of '+shortAlignment.total+' recordings are shorter than 24 h. Data before the first occurrence of the selected time after recording start will be removed.\n\nAlign anyway?')){e.target.checked=false;return}slice.syncManual=true;slice.syncMode=e.target.checked?'ClockTime':'None';if(syncActive()&&slice.trialEdge&&slice.timeEdge)slice.trialEdge=slice.timeEdge==='Window'?null:slice.timeEdge;savePreferences();refresh()};
 $('syncMinute').oninput=e=>{slice.syncManual=true;slice.syncMinute=+e.target.value;$('syncMinuteValue').textContent=clockLabel(slice.syncMinute)};
 $('syncMinute').onchange=refresh;
 for(const k of ['omitInitialBlock','omitFinalBlock'])if($(k))$(k).onchange=()=>{slice[k]=$(k).checked;savePreferences();refresh()};
 function middleHours(unit){return unit==='time'&&slice.timeEdge==='Window'}
 function lowerKey(unit){return middleHours(unit)?'timeStart':unit+'Min'}
 function rangeStep(unit){return middleHours(unit)?1:unit==='time'?4:10}
 function updateLimitRange(unit,root){
  const minId=unit+'Min',maxId=unit+'N',hi=Math.max(unit==='time'?0.01:1,slice[maxId]??(unit==='time'?36:300)),lo=Math.max(0,Math.min(slice[lowerKey(unit)]??0,hi)),max=Number($(maxId).max);
  if(unit==='time'){for(const [id,v] of [[minId,lo],[maxId,hi]])$(id).step=v%rangeStep(unit)===0?String(rangeStep(unit)):'any'}
  $(minId).value=lo;$(maxId).value=hi;$(minId+'Value').textContent=lo;$(maxId+'Value').textContent=hi;
  $(root).style.setProperty('--hours-lo',100*lo/max+'%');$(root).style.setProperty('--hours-hi',100*hi/max+'%');
  $(minId).style.zIndex=lo===hi&&hi===max?'3':'2';$(maxId).style.zIndex=lo===hi&&hi===max?'2':'3';
 }
 let previewTimer;
 const schedulePreview=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(()=>{if($('sliceCounts')&&view==='Data Selection'&&page===1)refresh()},180)};
 for(const [unit,root] of [['time','hoursRange'],['trial','trialsRange']]){
  const minId=unit+'Min',maxId=unit+'N',fallback=unit==='time'?36:300;
  for(const id of [minId,maxId]){
   $(id).oninput=e=>{const step=rangeStep(unit),value=Math.round(+e.target.value/step)*step,loKey=lowerKey(unit),gap=middleHours(unit)?.01:0;if(id===minId)slice[loKey]=Math.max(0,Math.min(value,(slice[maxId]??fallback)-gap));else slice[maxId]=Math.max(middleHours(unit)?.01:step,value,(slice[loKey]??0)+gap);updateLimitRange(unit,root);schedulePreview()};
   $(id).onchange=()=>{clearTimeout(previewTimer);savePreferences();refresh()};
  }
  if(unit==='time')for(const id of [minId,maxId]){
   const output=$(id+'Value');output.tabIndex=0;output.setAttribute('role','button');output.setAttribute('aria-label',id===minId?'Edit required hours':'Edit analyzed hours');output.title='Double-click or press Enter to enter exact hours';
   const edit=()=>{if(output.querySelector('input'))return;const loKey=lowerKey(unit),gap=middleHours(unit)?.01:0,before=slice[id===minId?loKey:id]??(id===minId?0:fallback),field=document.createElement('input');field.type='number';field.step='any';field.min=id===minId?'0':String(Math.max(.01,(slice[loKey]??0)+gap));field.max=String(id===minId?(slice[maxId]??fallback)-gap:+$(maxId).max);field.value=String(before);field.setAttribute('aria-label',output.getAttribute('aria-label'));field.className='exact-hours-input';output.replaceChildren(field);let finished=false;const finish=commit=>{if(finished)return;finished=true;const n=field.valueAsNumber;if(commit&&Number.isFinite(n)&&n>=+field.min&&n<=+field.max){slice[id===minId?loKey:id]=id===minId?n:Math.max(n,(slice[loKey]??0)+gap);clearTimeout(previewTimer);savePreferences()}updateLimitRange(unit,root);refresh();};field.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter')}});field.addEventListener('blur',()=>finish(true));field.focus();field.select()};
   output.ondblclick=edit;output.onkeydown=e=>{if(e.target===output&&(e.key==='Enter'||e.key===' ')){e.preventDefault();edit()}};
  }
  $(root).querySelector('.hours-range-track').addEventListener('pointerdown',e=>{
   if(e.target.matches('input'))return;
   const r=e.currentTarget.getBoundingClientRect(),max=+$(maxId).max,value=Math.max(0,Math.min(max,Math.round((e.clientX-r.left-8)/Math.max(1,r.width-16)*max/rangeStep(unit))*rangeStep(unit)));
   const id=Math.abs(value-(slice[lowerKey(unit)]??0))<Math.abs(value-(slice[maxId]??fallback))?minId:maxId;const el=$(id);el.focus();el.value=value;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
  });
 }

 refresh();
}
function updateSummary(){const el=$('summary');if(view==='Quality Control'){el.replaceChildren();return}if(beamOnly()){const units=beamUnitStatus(),n=units.filter(u=>u.excluded).length;el.textContent=units.length-n+' of '+units.length+' mouse units included';return}el.textContent=active().length+' of '+selectedFiles().length+' recordings included'}
function updateExcludeLink(){
 if(!$('excludeLink'))return;
 $('excludeLink').textContent=beamOnly()?'Excluded mouse units ('+beamUnitStatus().filter(u=>u.excluded).length+')':'Excluded ('+selectedFiles().filter(excludedFile).length+')';
 document.querySelectorAll('[data-review]').forEach(el=>{const f=files[el.dataset.review],failed=failures(f);el.checked=excludedFile(f);el.disabled=failed.length>0;el.parentElement.title=failed.length?f.name+' · '+failed.join(', '):f.name});
}
