// FEDViz — core/parser.js
function time(s){if(!s)return NaN;let m=String(s).trim().match(/^(\d{1,4})[/:.-](\d{1,2})[/:.-](\d{1,4})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(AM|PM)?$/i);if(!m)return NaN;let [y,mo,d]=m[1].length===4?[+m[1],+m[2],+m[3]]:[+m[3],+m[1],+m[2]];if(y<100)y+=2000;let h=+m[4];if(m[8]){if(h<1||h>12)return NaN;h=h%12+(m[8].toUpperCase()==='PM'?12:0);}const t=Date.UTC(y,mo-1,d,h,+m[5],+m[6]||0,Number(('0.'+(m[7]||'0')))*1000),check=new Date(t);return check.getUTCFullYear()===y&&check.getUTCMonth()===mo-1&&check.getUTCDate()===d&&check.getUTCHours()===h&&+m[5]<60&&(+m[6]||0)<60? t:NaN}
const norm=s=>s.replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[^a-z0-9]/g,''),stem=s=>s.split(/[\\/]/).pop().replace(/\.csv$/i,'').toLowerCase(),choice=r=>r.e==='Left'||r.e==='Right',skip=new Set(['Pellet','LeftinTimeOut','RightinTimeout','LeftDuringDispense','RightDuringDispense','LeftWithPellet','RightWithPellet','LeftShort','RightShort']);
function normalizeProbabilities(pl,pr){
 if(finite(pl)&&finite(pr)&&pl>=0&&pr>=0&&Math.abs(pl+pr-1)<1e-6){pl*=100;pr*=100}
 if(finite(pl)&&finite(pr)&&pl>=0&&pr>=0&&Math.abs(pl+pr-100)<1e-6){pl=+pl.toFixed(8);pr=+pr.toFixed(8)}
 return [pl,pr];
}
function probabilitySide(pl,pr){
 if(finite(pl)&&finite(pr)&&pl!==pr&&pl>=0&&pr>=0&&Math.abs(pl+pr-100)<1e-6)return pl>pr?'Left':'Right';
 if(finite(pr)&&!finite(pl)&&pr>=0&&pr<=100&&pr!==50)return pr>50?'Right':'Left';
 if(finite(pl)&&!finite(pr)&&pl>=0&&pl<=100&&pl!==50)return pl>50?'Left':'Right';return '';
}
function isPRSession(label){return /^(PRexp|PR1|PR|ProgRev)$/i.test(String(label??'').trim())}
// Attribute choices and rewards only within an observed device run.
function explicitRecordingBoundary(previous,row){
 return !!previous&&(row.concat!==previous.concat||row.e==='Startup'||(finite(row.t)&&finite(previous.t)&&row.t<previous.t));
}
const inferredCounterRestarts=new WeakSet();
function recordingSequenceBoundary(previous,row){
 return !!previous&&(explicitRecordingBoundary(previous,row)||inferredCounterRestarts.has(row));
}
// Mark source rows once, before any filter can remove their neighbors. A
// probable restart needs low values on all three cumulative counters, at
// least two substantial decreases, and a nearby row confirming low counts
// resume. Pauses, normal block-counter resets and isolated bad rows do not
// qualify. This is derived again when older saved sessions are restored.
const cumulativeFEDCounters=['lc','rc','pc'];
function markCounterRestarts(rows){
 for(let i=1;i<rows.length-1;i++){
  const previous=rows[i-1],row=rows[i];
  if(previous.e==='Startup'||!finite(previous.t)||!finite(row.t)||row.lc<0||row.lc>2||row.rc<0||row.rc>2||row.pc<0||row.pc>2||explicitRecordingBoundary(previous,row))continue;
  let drops=0,comparable=true;
  for(const k of cumulativeFEDCounters){
   const before=previous[k],after=row[k];
   if(!Number.isInteger(before)||!Number.isInteger(after)||before<after){comparable=false;break}
   if(before-after>=8)drops++;
  }
  if(!comparable||drops<2)continue;
  for(let j=i+1;j<=Math.min(i+4,rows.length-1);j++){
   const follow=rows[j];
   if(!finite(follow.t)||explicitRecordingBoundary(rows[j-1],follow))break;
   if(!cumulativeFEDCounters.every(k=>Number.isInteger(follow[k])&&follow[k]>=row[k]&&follow[k]<=row[k]+3))break;
   if(cumulativeFEDCounters.some(k=>follow[k]>row[k])){inferredCounterRestarts.add(row);break}
  }
 }
}

// Generic Poke events in processed PR recordings retain side in binary columns or counters.
function resolvePokeSide(row,raw,previous){
 if(row.e!=='Poke')return row.e;
 const l=num(raw.binaryleftpokes),r=num(raw.binaryrightpokes);
 if(l===1&&r===0)return 'Left';if(l===0&&r===1)return 'Right';
 if(previous&&row.concat===previous.concat&&previous.e!=='Startup'&&(!finite(row.t)||!finite(previous.t)||row.t>=previous.t)){
  const dl=row.lc-previous.lc,dr=row.rc-previous.rc;
  if(dl===1&&dr===0)return 'Left';if(dl===0&&dr===1)return 'Right';
 }
 return 'Poke';
}
function parse(name,raw){
 const p=Papa.parse(raw.trim(),{header:true,skipEmptyLines:'greedy',transformHeader:norm}),headers=p.meta.fields;
 if(headers?.includes('activitypercent')&&(headers.includes('datetime')||headers.includes('timestamp')))return beamParse(name,p);
 if(!headers?.includes('event')||!p.data.length)throw Error('Not a FED recording: missing Event column or data');
 const hasTime=headers.some(h=>['mmddyyyyhhmmss','datetime','timestamp','date'].includes(h)),hasFed=headers.some(h=>['pelletcount','leftpokecount','rightpokecount','leftcount','rightcount','blockpelletcount','highprobpoke','activepoke','probright','probleft','motorturns','retrievaltime','sessiontype','devicenumber'].includes(h));
 if(!hasTime||!hasFed)throw Error('Not a FED recording: expected timestamp and FED-specific columns');
 if(p.errors.some(e=>e.code!=='UndetectableDelimiter'))throw Error(p.errors[0].message);
 const legacyProbabilityColumns=!headers.includes('probright')&&headers.includes('devicenumber')&&p.data.some(r=>finite(num(r.sessiontype)));
 if(legacyProbabilityColumns){for(let r of p.data){r.probright=r.devicenumber;r.probleft=r.sessiontype}}
 const units=recordingProbabilityUnits(p.data);
 if(units==='ambiguous')logs.push(name+' · ambiguous single-column probability units; numeric side inference omitted when ambiguous');
 const sessionMissing=/^(?:unknown|na|n\/a)?$/i;
 const rowSession=d=>{
  const s=String(d.sessiontype??'').trim();
  if(!sessionMissing.test(s)&&(!legacyProbabilityColumns||!finite(num(s))))return s;
  const alias=String(d.session??'').trim();
  return sessionMissing.test(alias)?'':alias;
 };
 // Prefer explicit session metadata. Legacy unlabeled PR recordings may
 // use a standalone PR/PR1/PRExp (or ProgRev) token in the basename.
 let explicit='';
 for(const row of p.data){explicit=rowSession(row);if(explicit)break}
 const marker=stem(name).match(/(?:^|[^a-z0-9])(prexp|pr1?|progrev)(?=$|[^a-z0-9])/i)?.[1];
 const inferredPR=!explicit&&marker?(marker==='prexp'?'PRExp':'PR1'):'';
 // Without a filename hint retain numeric legacy labels used by older recordings.
 const legacySession=legacyProbabilityColumns&&!explicit&&!inferredPR?p.data.find(d=>finite(num(d.sessiontype)))?.sessiontype:'';
 const session=explicit||inferredPR||String(legacySession??'').trim();
 const rows=p.data.map(d=>{
  const type=rowSession(d)||inferredPR;
  let pr=num(d.probright),pl=num(d.probleft),rich=(d.highprobpoke||((/^FR1$/i.test(type)||isPRSession(type))?d.activepoke:'')||'').trim();
  [pl,pr]=normalizeRecordingProbabilities(pl,pr,units);
  const inferred=probabilitySide(pl,pr),probConflict=['Right','Left'].includes(rich)&&inferred&&rich!==inferred;
  return {probConflict:!!probConflict,concat:d.concat??d.concatnumber??null,e:d.event.trim(),t:time(d.mmddyyyyhhmmss||d.datetime||d.timestamp||d.date),pr,pl,rich:['Left','Right'].includes(rich)?rich:inferred,lc:num(d.leftpokecount??d.leftcount),rc:num(d.rightpokecount??d.rightcount),pc:num(d.pelletcount),bpc:num(d.blockpelletcount),fr:num(d.fr),rt:num(d.retrievaltime),pt:num(d.poketime),mt:num(d.motorturns)};
 });
 for(let i=0;i<rows.length;i++)rows[i].e=resolvePokeSide(rows[i],p.data[i],rows[i-1]);
 markCounterRestarts(rows);
 const unresolved=rows.filter(r=>r.e==='Poke').length;
 if(unresolved)logs.push(name+' · '+unresolved+' poke events have unknown side; included in total pokes only');
 if(!/free/i.test(session)&&!rows.some(choice))logs.push(name+' · no Left or Right choices');
 const meta={Session_type:session||'Unknown',Group:'',Exclude:''};
 const f={name,rows,sessionType:session,secondsOK:rows.some(r=>finite(r.t)&&r.t%60000!==0)&&!rows.some(r=>!finite(r.t)),meta,baseMeta:{...meta},status:'No key'};
 if(!rows.some(r=>finite(r.t)))logs.push(name+' · no readable timestamps');
 if(!headers.includes('probright')&&rows.some(r=>r.rich))logs.push(name+' · reversals inferred from High_prob_poke');
 if(!rows.filter(choice).every(r=>finite(r.pc)&&finite(r.lc)&&finite(r.rc)))logs.push(name+' · missing counters; totals use event counts');
 calc(f);return f;
}

// BEAM observations are not FED events. Preserve original numeric units.
function isBeam(f){return f.sessionType==='BEAM'}
function beamFraction(v){const x=num(v);return finite(x)&&x>=0&&x<=1?x:NaN}
function beamParse(name,p){
 if(p.errors.some(e=>e.code!=='UndetectableDelimiter'))throw Error(p.errors[0].message);
 const rows=p.data.map(d=>({e:'BEAM',t:time(d.datetime||d.timestamp),concat:null,activity:beamFraction(d.activitypercent),inactivity:beamFraction(d.inactivitypercent),battery:num(d.batteryvoltage),temperature:num(d.temperaturec),humidity:num(d.humiditypercent),pressure:num(d.pressurehpa),lux:num(d.lux),reboot:num(d.reboot)}));
 const invalid=p.data.filter(d=>[d.activitypercent,d.inactivitypercent].some(v=>finite(num(v))&&(num(v)<0||num(v)>1))).length;if(invalid)logs.push(name+' · '+invalid+' BEAM rows contain out-of-range activity/inactivity values (expected 0–1); invalid values omitted');
 if(!rows.some(r=>finite(r.t)&&finite(r.activity)))throw Error('BEAM recording lacks valid activity timestamps');
 const ids=uniq(p.data.map(d=>String(d.mouseid||'').trim()).filter(Boolean));if(ids.length>1)throw Error('Multiple mouse IDs in one BEAM recording');
 const meta={Session_type:'BEAM',Group:'',Exclude:'',Mouse_ID:ids[0]||'',Device_ID:String(p.data[0]?.deviceid||'')};
 const f={name,rows,sessionType:'BEAM',secondsOK:false,meta,baseMeta:{...meta},status:'No key'};calc(f);return f;
}
function beamCalc(f){
 const a=f.rows.filter(r=>finite(r.t)),step=beamNominalStep(f),avg=k=>beamWeightedMean(a,k,step),p=profile(f),coverage=beamCoverage(a,step);
 f.m={Recording_hours:p.minutes/60,BEAM_observed_hours:coverage.observed,BEAM_missing_hours:coverage.missing,BEAM_coverage_pct:coverage.elapsed>0?100*coverage.observed/coverage.elapsed:NaN,BEAM_activity_mean:avg('activity'),BEAM_inactivity_mean:avg('inactivity'),BEAM_temperature_C:avg('temperature'),BEAM_humidity_pct:avg('humidity'),BEAM_pressure_hPa:avg('pressure'),BEAM_lux:avg('lux'),BEAM_battery_V:avg('battery')};f.windows=[];
}

function beamSamplingTimes(rows,valid=r=>true){
 return [...new Set(rows.filter(r=>finite(r.t)&&valid(r)).map(r=>r.t))].sort((a,b)=>a-b);
}
function beamStep(rows){
 const times=beamSamplingTimes(rows);return median(times.slice(1).map((v,i)=>v-times[i]));
}
const beamStepCache=new WeakMap();
function beamNominalStep(f){
 // Estimate from the source recording, not the few samples left by a filter.
 const rows=sliceSourceRows.get(f)??f.rows;
 if(!beamStepCache.has(rows))beamStepCache.set(rows,beamStep(rows));
 return beamStepCache.get(rows);
}
function beamRecordingCoverage(f,rows=f.rows){return beamCoverage(rows,beamNominalStep(f))}

// Use the same activity support as the hourly analysis. Timestamped blank
// samples bound the recording but contribute no valid activity duration.
function beamCoverage(rows,step=beamStep(rows)){
 const times=beamSamplingTimes(rows),elapsed=times.length>1?(times.at(-1)-times[0])/3600000:0;
 if(!finite(step)||step<=0)return {elapsed,observed:0,missing:elapsed,gaps:0,step:NaN};
 const valid=r=>finite(r.activity)&&r.activity>=0&&r.activity<=1;
 const supported=beamSampleSupport(rows,step);
 const observed=supported.reduce((sum,{r,lo,hi})=>sum+(valid(r)?hi-lo:0),0)/3600000;
 let gaps=0,previous;
 for(const {r} of supported)if(valid(r)){if(finite(previous)&&r.t-previous>1.5*step)gaps++;previous=r.t}
 return {elapsed,observed,missing:Math.max(0,elapsed-observed),gaps,step};
}

// Centered sample support, capped at half the nominal sampling interval on each side.
// No extrapolation outside the recorded span; missing values contribute no support.
function beamSampleSupport(rows,step=beamStep(rows)){
 const sorted=rows.filter(r=>finite(r.t)).slice().sort((a,b)=>a.t-b.t);
 const unique=sorted.filter((r,i)=>!i||r.t!==sorted[i-1].t);
 if(!finite(step)||step<=0)return [];
 return unique.map((r,i)=>({r,lo:i?Math.max(r.t-step/2,(unique[i-1].t+r.t)/2):r.t,hi:i<unique.length-1?Math.min(r.t+step/2,(unique[i+1].t+r.t)/2):r.t}));
}
function beamWeightedMean(rows,key,step){
 let sum=0,weight=0;for(const {r,lo,hi} of beamSampleSupport(rows,step)){if(finite(r[key])&&hi>lo){sum+=r[key]*(hi-lo);weight+=hi-lo}}
 return weight?sum/weight:mean(rows.map(r=>r[key]).filter(finite));
}

// Keep raw events for counts, but omit ambiguous active/high-probability labels from accuracy and reversal metrics.
function probabilityChoiceEligible(r){return !!r&&choice(r)&&!r.probConflict&&['Left','Right'].includes(r.rich)}

// Paired probabilities establish units; otherwise values >1 establish percentages. A fractional-looking lone value without corroboration is ambiguous.
function recordingProbabilityUnits(data){let fraction=false,percent=false,single=false;for(const d of data){const l=num(d.probleft),r=num(d.probright);if(finite(l)&&finite(r)){if(l>=0&&r>=0&&Math.abs(l+r-1)<1e-6)fraction=true;if(l>=0&&r>=0&&Math.abs(l+r-100)<1e-6)percent=true}else if(finite(l)||finite(r)){single=true;const v=finite(l)?l:r;if(v>1&&v<=100)percent=true}}return fraction&&percent?'mixed':fraction?'fraction':percent?'percent':single?'ambiguous':'none'}
function normalizeRecordingProbabilities(l,r,units){if(finite(l)&&finite(r))return normalizeProbabilities(l,r);const v=finite(l)?l:r;if(!finite(v))return [l,r];if(units==='fraction'&&v>=0&&v<=1)return [finite(l)?100*l:NaN,finite(r)?100*r:NaN];if(units==='percent'||v===0||v>1)return [l,r];return [NaN,NaN]}
