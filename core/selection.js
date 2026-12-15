// FEDViz — core/selection.js
const modeTrials=f=>!(f?(isFreeFeed(f)||isBeam(f)):(freeFeedOnly()||beamOnly()))&&['Trials','Both'].includes(slice.mode),modeTime=()=>['Time','Both'].includes(slice.mode);
// Use the first occurrence of the selected clock time at or after recording start.
const SYNC_DAY=86400000,SYNC_MIN=60000;
function shortAlignmentSummary(fs){
 const durations=fs.map(f=>profile(f).minutes).filter(v=>finite(v)&&v>=0);
 const short=durations.filter(v=>v<24*60).length;
 return {short,total:durations.length,many:short>0&&short/durations.length>=0.25};
}
function defaultSynchronization(fs){
 if(fs.length&&beamOnly(fs))return 'ClockTime';
 const {short}=shortAlignmentSummary(fs);
 return short?'None':'ClockTime';
}
let alignmentDatasetRows=null,alignmentDatasetProtocol='';
function resetAlignmentForNewDataset(fs){
 const rows=fs.map(f=>f.rows);
 const changed=!alignmentDatasetRows||alignmentDatasetProtocol!==selectedProtocol||rows.length!==alignmentDatasetRows.length||rows.some((r,i)=>r!==alignmentDatasetRows[i]);
 if(changed){alignmentDatasetRows=rows;alignmentDatasetProtocol=selectedProtocol;if(!slice.syncManual&&shortAlignmentSummary(fs).many){slice.syncMode='None';slice.syncDay=null}}
}
function applyDefaultSynchronization(fs=selectedFiles(),beamRecordings=null){
 if(beamOnly(fs))fs=beamRecordings??beamMouseCohort(fs.filter(beamSourceEligible)).recordings;
 resetAlignmentForNewDataset(fs);
 if(!slice.syncManual&&fs.length){slice.syncMode=defaultSynchronization(fs);slice.syncDay=null;}
}
function syncActive(){return slice.syncMode!=='None'}
function clockLabel(minute){return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')}
function dateLabel(day){return finite(day)?new Date(day*SYNC_DAY).toISOString().slice(0,10):'No timestamp data'}
// Clock alignment advances to the next day when the chosen time precedes recording start. Legacy fixed-date
// sessions retain their exact cutoff and the historical start/end direction.
function legacyDateEnd(f){return slice.syncMode==='DateTime'&&((modeTime()&&slice.timeEdge==='Last')||(modeTrials(f)&&slice.trialEdge==='Last'))}
function alignedBounds(f){
 const p=profile(f);let start=p.first,end=p.last;
 if(!syncActive())return {start,end};
 if(!finite(start)||!finite(end))return {start:NaN,end:NaN};
 let cutoff=(slice.syncMode==='DateTime'?(finite(slice.syncDay)?slice.syncDay:NaN):Math.floor(start/SYNC_DAY))*SYNC_DAY+slice.syncMinute*SYNC_MIN;
 if(slice.syncMode==='ClockTime'&&cutoff<start)cutoff+=SYNC_DAY;
 if(legacyDateEnd(f))return {start,end:cutoff};
 return {start:cutoff,end};
}
function alignedStart(f){return alignedBounds(f).start}
function alignedRows(f){
 if(!syncActive())return f.rows;
 const {start,end}=alignedBounds(f);return f.rows.filter(r=>finite(r.t)&&r.t>=start&&r.t<=end);
}
// Find block boundaries in the original recording before applying a time or trial cut.
function recordingBlocks(rows,pr){
 const blocks=[];let start=0,initial=false,prev=null,counter=null,rich='',pendingReset=false;
 const finish=(end,complete,marker=-1)=>{if(end>=start)blocks.push({start,end,initial,complete,marker})};
 for(let i=0;i<rows.length;i++){
  const r=rows[i],b=r.bpc,side=['Left','Right'].includes(r.rich)?r.rich:'';
  const restart=recordingSequenceBoundary(prev,r);
  if(!prev||restart){if(prev)finish(i-1,false);start=i;initial=finite(b)&&b===0;counter=null;rich='';pendingReset=false}
  const reset=!restart&&counter!==null&&finite(b)&&b===0&&counter>0;
  const reversal=!pr&&!restart&&rich&&side&&side!==rich;
  const delayedReversal=reversal&&pendingReset;
  if(reset||reversal&&!delayedReversal){
   const reward=!pr&&r.e==='Pellet',cut=reward?i+1:i;
   finish(cut-1,true,i);
   start=cut;initial=true;counter=null;pendingReset=!pr&&reset&&!reversal;
  }
  if(delayedReversal)pendingReset=false;
  if(finite(b)){if(i===start&&b===0)initial=true;counter=b;if(b>0&&!reset)pendingReset=false}
  if(side)rich=side;prev=r;
 }
 if(rows.length)finish(rows.length-1,false);
 return blocks;
}
const recordingBlockCache=new WeakMap();
function blockIndex(f){
 const pr=isPR1(f),cached=recordingBlockCache.get(f.rows);
 if(cached&&cached.pr===pr)return cached;
 const value={pr,hasCounter:f.rows.some(r=>finite(r.bpc)),indices:new Map(f.rows.map((r,i)=>[r,i])),blocks:recordingBlocks(f.rows,pr)};
 recordingBlockCache.set(f.rows,value);return value;
}
function blockTrimEnabled(f){return (isBandit(f)||isPR1(f))&&(slice.omitInitialBlock||slice.omitFinalBlock)}
function trimIncompleteBlocks(f,rows,omitInitial=slice.omitInitialBlock,omitFinal=slice.omitFinalBlock){
 if(!rows.length||(!omitInitial&&!omitFinal)||(!isBandit(f)&&!isPR1(f)))return rows;
 const {hasCounter,indices,blocks:all}=blockIndex(f);
 if(!hasCounter)return rows;
 const first=indices.get(rows[0]),last=indices.get(rows.at(-1));
 const blocks=all.filter(b=>b.end>=first&&b.start<=last);
 if(!blocks.length)return rows;
 let lo=first,hi=last;
 if(omitInitial){const b=blocks.find(b=>b.initial&&b.start>=first);if(!b)return [];lo=b.start}
 if(omitFinal){const b=blocks.slice().reverse().find(b=>b.complete&&b.end<=last&&b.marker<=last);if(!b)return [];hi=isPR1(f)?b.marker:b.end}
 return lo<=hi?rows.filter(r=>{const i=indices.get(r);return i>=lo&&i<=hi}):[];
}
// One window definition for row selection, eligibility and exposure.
// Trial windows retain complete choice-led intervals: first N includes the
// initial observation period; last N starts at the first selected choice.
// Row order distinguishes events sharing the timestamp of an excluded choice.
function computeRawSliceWindow(f){
 const p=profile(f),{start,end}=alignedBounds(f),rows=alignedRows(f);
 let first=Math.max(p.first,start),last=Math.min(p.last,end);
 if(slice.mode==='All data'&&!syncActive())return {rows,first,last};
 let from=0,to=rows.length;
 if(modeTrials(f)){
  const ix=[];rows.forEach((r,i)=>{if(choice(r))ix.push(i)});
  const n=Math.max(0,Math.floor(slice.trialN??ix.length));
  if(n<ix.length){
   if(slice.trialEdge==='First'){to=ix[n];last=Math.min(last,rows[to].t)}
   else{from=n?ix[ix.length-n]:rows.length;first=n?Math.max(first,rows[from].t):last}
  }
 }
 if(modeTime()){
  const span=(slice.timeN??Infinity)*3600000;
  if(slice.timeEdge==='Window'){first=Math.max(first,start+(slice.timeStart??0)*3600000);last=Math.min(last,start+span)}
  else if(slice.timeEdge==='First')last=Math.min(last,start+span);
  else first=Math.max(first,end-span);
 }
 const selected=[],keepUntimed=!modeTime()&&!syncActive();
 for(let i=from;i<to;i++){const r=rows[i];if(finite(r.t)?r.t>=first&&r.t<=last:keepUntimed)selected.push(r);}
 return {rows:selected,first,last};
}
function computeRawSliceRows(f){return computeRawSliceWindow(f).rows}
const selectionCache=new WeakMap(),sliceSourceRows=new WeakMap();
const perfCounts={selectionHits:0,selectionMisses:0,metricHits:0,metricMisses:0,metricMs:0,qcPlots:0,reversalHits:0,reversalMisses:0};
function selectionSignature(f){return JSON.stringify([slice.mode,slice.trialN,slice.trialEdge,slice.timeN,slice.timeEdge,slice.timeStart,slice.syncMode,slice.syncMinute,slice.syncDay,slice.omitInitialBlock,slice.omitFinalBlock,effectiveSession(f)])}
function selectionEntry(f){const key=selectionSignature(f),old=selectionCache.get(f);if(old&&old.key===key&&old.source===f.rows){perfCounts.selectionHits++;return old}perfCounts.selectionMisses++;const window=computeRawSliceWindow(f),raw=window.rows,rows=trimIncompleteBlocks(f,raw),entry={key,source:f.rows,raw,rows,window};registerTrialSource(raw,f.rows);registerTrialSource(rows,f.rows);selectionCache.set(f,entry);return entry}
function rawSliceRows(f){return selectionEntry(f).raw}
function sliceRows(f){return selectionEntry(f).rows}
const qcSliceCache=new WeakMap();
function qcSlice(f){
 if(slice.mode==='All data'&&!syncActive())return f;
 const key=JSON.stringify([slice.mode,slice.trialN,slice.trialEdge,slice.timeN,slice.timeEdge,slice.timeStart,slice.syncMode,slice.syncMinute,slice.syncDay,slice.omitInitialBlock,slice.omitFinalBlock,effectiveSession(f)]);
 const cached=qcSliceCache.get(f);if(cached&&cached.key===key&&cached.source===f.rows)return cached.value;
 const rows=rawSliceRows(f),value={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 qcSliceCache.set(f,{key,source:f.rows,value});return value;
}
function sliceFile(f,calculate=true){
 const rows=sliceRows(f),{start,end}=alignedBounds(f);
 if(slice.mode==='All data'&&!syncActive()&&!blockTrimEnabled(f))return f;
 const entry=selectionEntry(f);let out=entry.preview;if(!out){out={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 let {first,last}=entry.window;
 if(blockTrimEnabled(f)){const raw=rawSliceRows(f);if(rows[0]!==raw[0])first=rows[0]?.t??NaN;if(rows.at(-1)!==raw.at(-1))last=rows.at(-1)?.t??NaN;}
 out.alignedStart=first;out.observedStart=first;out.alignedEnd=last;
 out.clockAnchor=syncActive()?(legacyDateEnd(f)?end:start):null;
 sliceSourceRows.set(out,f.rows);entry.preview=out;}out.meta=f.meta;out.status=f.status;out.name=f.name;out.generatedMouseID=f.generatedMouseID; if(calculate){if(entry.metrics){perfCounts.metricHits++;out.m=entry.metrics.m;out.windows=entry.metrics.windows;out.prExp=entry.metrics.prExp}else{const t=performance.now();calc(out);perfCounts.metricMs+=performance.now()-t;perfCounts.metricMisses++;entry.metrics={m:out.m,windows:out.windows,prExp:out.prExp}}}return out;
}
// Eligibility uses the selected time/trial window before incomplete-block trimming.
// Metric exposure and retained rows still reflect the actual trimmed analysis.
function preBlockWindow(f){
 const entry=selectionEntry(f);
 if(entry.rawTrials===undefined){let n=0;for(const r of entry.raw)if(choice(r))n++;entry.rawTrials=n;}
 return {minutes:(entry.window.last-entry.window.first)/60000,trials:entry.rawTrials};
}
function meetsWindow(f,checkLength=false){
 const p=profile(f),{start,end}=alignedBounds(f);
 if(syncActive()&&(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end))return false;
 if(!modeTime()&&!modeTrials(f))return !(slice.requireFull&&syncActive()&&(p.first>start||p.last<end));
 if(slice.requireFull&&syncActive()&&(p.first>start||p.last<end))return false;
 const w=preBlockWindow(f),strict=slice.requireFull||checkLength;
 const minHours=slice.timeEdge==='Window'?slice.timeN-(slice.timeStart??0):finite(slice.timeMin)?slice.timeMin:(strict?slice.timeN:0),minTrials=finite(slice.trialMin)?slice.trialMin:(strict?slice.trialN:0);
 if(modeTime()&&slice.timeEdge==='Window'&&!(minHours>0))return false;
 if(modeTime()&&minHours>0&&(!finite(w.minutes)||w.minutes+1e-8<60*minHours))return false;
 if(modeTrials(f)&&minTrials>0&&w.trials<minTrials)return false;
 return true;
}

