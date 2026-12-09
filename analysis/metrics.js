// FEDViz — analysis/metrics.js
// Timing outliers are omitted from timing metrics only; event rows remain intact.
// Ordinary pokes on either port; never bridge acquisition breaks.
function medianInterPokeInterval(rows){
 let previous=null,last=NaN;const intervals=[];
 for(const r of rows){
  if(!finite(r.t)||recordingSequenceBoundary(previous,r)||(previous&&finite(previous.t)&&r.t-previous.t>8*3600000))last=NaN;
  if(finite(r.t)&&(choice(r)||r.e==='Poke')){
   if(finite(last)&&r.t>=last)intervals.push((r.t-last)/1000);
   last=r.t;
  }
  previous=r;
 }
 return median(intervals);
}
function timingMetrics(rows){
 return {RetrievalTime:median(rows.map(r=>r.rt).filter(x=>finite(x)&&x>=0&&x<10)),PokeTime:median(rows.map(r=>r.pt).filter(x=>finite(x)&&x>0&&x<1))};
}
function counterRewardAudit(rows){
 let hi=0,lo=0,hr=0,lr=0,prev=null;
 for(const r of rows){
  const same=prev&&r.concat===prev.concat&&r.e!=='Startup'&&(!finite(r.t)||!finite(prev.t)||r.t>=prev.t);
  if(same&&probabilityChoiceEligible(r)&&!prev.probConflict&&r.rich===prev.rich&&finite(r.bpc)&&finite(prev.bpc)){
   const d=r.bpc-prev.bpc;
   if(d===0||d===1){if(r.e===r.rich){hi++;hr+=d}else{lo++;lr+=d}}
  }
  prev=r;
 }
 return {Counter_high_reward_probability:hi?hr/hi:NaN,Counter_low_reward_probability:lo?lr/lo:NaN,Counter_reward_eligible_trials:hi+lo};
}
function additionalMetrics(f,pellets,pokes,observedDays){
 const rows=f.rows,minutes=observedDays*1440,all=rows.filter(r=>/left|right/i.test(r.e)||r.e==='Poke').length,eligible=rows.filter(r=>probabilityChoiceEligible(r)&&finite(r.bpc)&&r.bpc>0);
 const choices=trials(rows),high=choices.filter(r=>!r.rewardUnknown&&probabilityChoiceEligible(r)&&r.e===r.rich),low=choices.filter(r=>!r.rewardUnknown&&probabilityChoiceEligible(r)&&r.e!==r.rich);
 return {...(isBandit(f)?counterRewardAudit(rows):{}),All_pokes:all,Pokes_per_minute:minutes>0?pokes/minutes:NaN,All_pokes_per_minute:minutes>0?all/minutes:NaN,Pellets_per_minute:minutes>0?pellets/minutes:NaN,Accuracy_excluding_BPC0:eligible.length?eligible.filter(r=>r.e===r.rich).length/eligible.length:NaN,Empirical_high_reward_probability:high.length?high.filter(r=>r.reward).length/high.length:NaN,Empirical_low_reward_probability:low.length?low.filter(r=>r.reward).length/low.length:NaN};
}
// Gather independent event counts, eligible choices and timestamp bounds in one pass.
function recordingMetricInputs(rows){
 let pellets=0,pokes=0,left=0,right=0,leftTimeout=0,leftWithPellet=0,conflicts=0,target=0,active=0,timed=0,lo=Infinity,hi=-Infinity;
 for(const r of rows){
  switch(r.e){
   case 'Pellet':pellets++;break;
   case 'Poke':pokes++;break;
   case 'Left':left++;break;
   case 'Right':right++;break;
   case 'LeftinTimeOut':leftTimeout++;break;
   case 'LeftWithPellet':leftWithPellet++;break;
  }
  if(choice(r)){pokes++;if(r.probConflict)conflicts++;if(probabilityChoiceEligible(r)){target++;if(r.e===r.rich)active++;}}
  if(finite(r.t)){timed++;lo=Math.min(lo,r.t);hi=Math.max(hi,r.t);}
 }
 return {pellets,pokes,left,right,leftTimeout,leftWithPellet,conflicts,target,active,timed,span:timed?(hi-lo)/86400000:0};
}
function calc(f){if(isBeam(f)){beamCalc(f);return}const a=f.rows,{pellets,pokes,left,right,leftTimeout,leftWithPellet,conflicts,target,active,timed,span}=recordingMetricInputs(a);let observedDays=finite(f.observedDurationHours)?f.observedDurationHours/24:finite(f.observedStart)&&finite(f.alignedEnd)?(f.alignedEnd-f.observedStart)/86400000:span;let daily=observedDays>0?pellets/observedDays:NaN;f.m={...behavior(a),...additionalMetrics(f,pellets,pokes,observedDays),Total_pellets:pellets,Total_pokes:pokes,PokesPerPellet:pellets?pokes/pellets:NaN,...timingMetrics(a),Median_inter_poke_interval_s:f.secondsOK===true?medianInterPokeInterval(a):NaN,Daily_Pellets:daily,Recording_hours:timed?observedDays*24:NaN,Event_span_hours:timed?span*24:NaN,Probability_conflict_trials:conflicts,Active_Pokes:target?active:NaN,Inactive_Pokes:target?target-active:NaN,Accuracy:active/target,LeftinTimeOut:leftTimeout,'Left Poke with Pellet':leftWithPellet,Left_Poke:left,Right_Poke:right};const phases=phaseBehavior(a);for(const [side,values] of Object.entries(phases))for(const [k,v] of Object.entries(values))f.m[k+'_'+side]=v;if(isBandit(f))Object.assign(f.m,reversalMetrics(a));if(isPRExp(f)){f.prExp=prExpSummary(a);Object.assign(f.m,f.prExp.metrics)}else{delete f.prExp;if(isPR1(f))Object.assign(f.m,prMetrics(a))}if(isFR1(f)||isPR1(f)){for(const k of Object.keys(f.m))if(k.startsWith('PeakAccuracy'))delete f.m[k];f.windows=[]}else f.windows=rev(a,11)}
