// FEDViz — analysis/pr1.js
// Notebook PR1: completed BPC resets, counts at each BPC price, bounded least squares.
function prFit(P,Q,fixed){
 if(P.length<3)return null;
 const logP=P.map(Math.log),amin=Math.log(1e-6),amax=Math.log(Math.max(...P)*1e6),bmin=Math.log(.001),bmax=Math.log(50);
 function evaluate(a,b){
  a=Math.max(amin,Math.min(amax,a));b=Math.max(bmin,Math.min(bmax,b));
  const beta=Math.exp(b),v=logP.map(p=>1/(1+Math.exp(Math.max(-700,Math.min(700,beta*(p-a))))));
  const den=v.reduce((s,x)=>s+x*x,0),q0=fixed?100:Math.max(1e-6,v.reduce((s,x,i)=>s+x*Q[i],0)/den);
  return {a,b,q0,loss:v.reduce((s,x,i)=>s+(q0*x-Q[i])**2,0)};
 }
 let best=null;
 for(const a0 of [P[0],median(P),P[P.length-1]])for(const b0 of [.5,2,8]){
  let p=evaluate(Math.log(a0),Math.log(b0)),step=1;
  for(let i=0;i<180&&step>1e-7;i++){
   let next=p;
   for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
    const q=evaluate(p.a+da*step,p.b+db*step);if(q.loss<next.loss)next=q;
   }
   if(next===p)step*=.5;else p=next;
  }
  if(!best||p.loss<best.loss)best=p;
 }
 if(!best||!finite(best.loss))return null;const ss=Q.reduce((sum,q)=>sum+(q-mean(Q))**2,0);return {q0:best.q0,alpha:Math.exp(best.a),beta:Math.exp(best.b),r2:ss>0?1-best.loss/ss:NaN,boundary:[Math.abs(best.a-amin),Math.abs(best.a-amax),Math.abs(best.b-bmin),Math.abs(best.b-bmax)].some(d=>d<.01)};
}
function completedPRRuns(rows){
 const runs=[];let pending=[],started=false,prev=null,lastBpc=null;
 for(const r of rows){
  if(!prev||r.concat!==prev.concat||r.e==='Startup'||(finite(r.t)&&finite(prev.t)&&r.t<prev.t)){pending=[];started=false;prev=null;lastBpc=null}
  if(finite(r.bpc)&&r.bpc===0){
   if(started&&lastBpc>0){runs.push({rows:[...pending,r],breakpoint:lastBpc});pending=[r]}else if(started)pending.push(r);else pending=[r];started=true;
  }else if(started)pending.push(r);
  if(finite(r.bpc))lastBpc=r.bpc;prev=r;
 }
 return runs;
}
function prMetrics(rows){
 const completed=completedPRRuns(rows),ends=completed.map(o=>o.breakpoint),counts=new Map();rows=completed.flatMap(o=>o.rows.slice(0,-1));let max=NaN,runs=completed.length;
 for(let i=0;i<rows.length;i++){
  const r=rows[i],b=r.bpc;if(!finite(b))continue;
  max=finite(max)?Math.max(max,b):b;
  if(r.e==='Pellet'&&b>0)counts.set(b,(counts.get(b)||0)+1);
 }
 const P=[...counts.keys()].sort((a,b)=>a-b),Q=P.map(p=>counts.get(p)),raw=runs>=5?prFit(P,Q,false):null,norm=runs>=5&&Q[0]>0?prFit(P,Q.map(q=>100*q/Q[0]),true):null;
 return {MedianBreakPoint:ends.length?median(ends):NaN,MaxBreakPoint:max,Numberofblocks:runs,Demand_Q0_raw:raw?.q0??NaN,Demand_alpha_raw:raw?.alpha??NaN,Demand_beta_raw:raw?.beta??NaN,Demand_alpha_FR:norm?.alpha??NaN,Demand_beta_FR:norm?.beta??NaN,Demand_R2_raw:raw?.r2??NaN,Demand_R2_FR:norm?.r2??NaN,Demand_bound_raw:raw?Number(raw.boundary):NaN,Demand_bound_FR:norm?Number(norm.boundary):NaN,PR_completed_left_pokes:rows.filter(r=>r.e==='Left').length};
}

// A repeated price is one threshold, not another successful run. Use the
// highest *completed* logged price, never the next offered price or BPC.
function prExpRunObservations(completed){
 const observations=[];let left=0;
 for(const {rows,breakpoint} of completed){
  let n=0,lastFR=0,valid=true;
  const runPrices=new Set();
  for(let i=0;i<rows.length-1;i++){
   const r=rows[i];if(r.e==='Left')left++;
   if(r.e!=='Pellet')continue;
   if(r.bpc!==++n||!Number.isSafeInteger(r.fr)||r.fr<1||r.fr<lastFR)valid=false;
   lastFR=r.fr;runPrices.add(r.fr);
  }
  if(!valid||n!==breakpoint)continue;
  observations.push({breakpoint:lastFR,prices:[...runPrices]});
 }
 return {observations,left};
}
function prExpSummary(rows){
 const completed=completedPRRuns(rows),ends=completed.map(run=>run.breakpoint),{observations,left}=prExpRunObservations(completed);
 const endsFR=observations.map(o=>o.breakpoint).sort((a,b)=>a-b),prices=new Set(observations.flatMap(o=>o.prices));
 const P=[...prices].sort((a,b)=>a-b);let i=0;
 const Q=P.map(p=>{while(i<endsFR.length&&endsFR[i]<p)i++;return 100*(endsFR.length-i)/endsFR.length});
 // With no observed fall to 50%, the half-reach price would be extrapolated.
 const fit=endsFR.length>=5&&Q.at(-1)<=50?prFit(P,Q,true):null;
 return {prices:P,endsFR,metrics:{
  Numberofblocks:completed.length,PR_completed_left_pokes:left,PRExp_priced_runs:endsFR.length,
  PRExp_median_run_pellets:ends.length?median(ends):NaN,PRExp_max_run_pellets:ends.length?ends.reduce((a,b)=>Math.max(a,b)):NaN,
  PRExp_median_breakpoint_FR:endsFR.length?median(endsFR):NaN,PRExp_max_breakpoint_FR:endsFR.at(-1)??NaN,
  PRExp_alpha_FR:fit?.alpha??NaN,PRExp_beta_FR:fit?.beta??NaN,PRExp_fit_R2:fit?.r2??NaN
 }};
}
