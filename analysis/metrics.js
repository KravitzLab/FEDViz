// FEDViz — analysis/metrics.js
// Timing outliers are omitted from timing metrics only; event rows remain intact.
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
 const choices=trials(rows),high=choices.filter(r=>probabilityChoiceEligible(r)&&r.e===r.rich),low=choices.filter(r=>probabilityChoiceEligible(r)&&r.e!==r.rich);
 return {...(isBandit(f)?counterRewardAudit(rows):{}),All_pokes:all,Pokes_per_minute:minutes>0?pokes/minutes:NaN,All_pokes_per_minute:minutes>0?all/minutes:NaN,Pellets_per_minute:minutes>0?pellets/minutes:NaN,Accuracy_excluding_BPC0:eligible.length?eligible.filter(r=>r.e===r.rich).length/eligible.length:NaN,Empirical_high_reward_probability:high.length?high.filter(r=>r.reward).length/high.length:NaN,Empirical_low_reward_probability:low.length?low.filter(r=>r.reward).length/low.length:NaN};
}
function calc(f){if(isBeam(f)){beamCalc(f);return}let a=f.rows,p=a.filter(choice),count=e=>a.reduce((n,r)=>n+(r.e===e),0);let pellets=count('Pellet'),pokes=p.length+count('Poke'),times=a.map(r=>r.t).filter(finite),span=times.length?(times.reduce((x,y)=>Math.max(x,y))-times.reduce((x,y)=>Math.min(x,y)))/86400000:0;let observedDays=finite(f.observedStart)&&finite(f.alignedEnd)?(f.alignedEnd-f.observedStart)/86400000:span;let daily=observedDays>0?pellets/observedDays:NaN;let target=p.filter(probabilityChoiceEligible);let active=target.filter(r=>r.e===r.rich).length;f.m={...behavior(a),...additionalMetrics(f,pellets,pokes,observedDays),Total_pellets:pellets,Total_pokes:pokes,PokesPerPellet:pellets?pokes/pellets:NaN,...timingMetrics(a),Daily_Pellets:daily,Recording_hours:times.length?observedDays*24:NaN,Event_span_hours:times.length?span*24:NaN,Probability_conflict_trials:p.filter(r=>r.probConflict).length,Active_Pokes:target.length?active:NaN,Inactive_Pokes:target.length?target.length-active:NaN,Accuracy:active/target.length,LeftinTimeOut:count('LeftinTimeOut'),'Left Poke with Pellet':count('LeftWithPellet'),Left_Poke:count('Left'),Right_Poke:count('Right')};for(let side of ['Day','Night']){let subset=a.filter(r=>{let h=new Date(r.t).getUTCHours(),light=day<night?h>=day&&h<night:h>=day||h<night;return finite(h)&&light===(side==='Day')});for(let [k,v] of Object.entries(behavior(subset)))f.m[k+'_'+side]=v}if(isBandit(f))Object.assign(f.m,reversalMetrics(a));if(isPRExp(f)){f.prExp=prExpSummary(a);Object.assign(f.m,f.prExp.metrics)}else{delete f.prExp;if(isPR1(f))Object.assign(f.m,prMetrics(a))}if(isFR1(f)||isPR1(f)){for(const k of Object.keys(f.m))if(k.startsWith('PeakAccuracy'))delete f.m[k];f.windows=[]}else f.windows=rev(a,11)}
