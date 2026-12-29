// FEDViz — analysis/bandit.js
const banditTrialCache=new WeakMap(),trialSourceRows=new WeakMap(),trialByChoiceRow=new WeakMap();
// Resolve selected choices against their original acquisition sequence; keep event totals window-local.
function registerTrialSource(rows,source){if(rows!==source)trialSourceRows.set(rows,trialSourceRows.get(source)||source)}
// A boundary can censor a choice only when its reward window is incomplete.
function censorIncompleteRewardWindow(current,lastObserved){if(current&&!current.reward&&(!finite(current.t)||!finite(lastObserved?.t)||lastObserved.t-current.t<120000))current.rewardUnknown=true}
function trials(rows){const cached=banditTrialCache.get(rows);if(cached)return cached;const out=[],choiceRows=[];let current=null,previous=null,segment=0;for(const r of rows){
 if(recordingSequenceBoundary(previous,r)){censorIncompleteRewardWindow(current,previous);current=null;segment++}
 if(r.e==='Poke'){censorIncompleteRewardWindow(current,r);current=null;segment++;}
 else if(choice(r)){current={...r,concat:segment,reward:false};out.push(current);choiceRows.push(r)}
 else if(current&&r.e==='Pellet'&&finite(r.t)&&finite(current.t)&&r.t>=current.t&&r.t-current.t<=120000)current.reward=true;
 previous=r;
 }
 // A terminal choice without a complete observed reward window is censored.
 censorIncompleteRewardWindow(current,previous);
 const source=trialSourceRows.get(rows);
 if(source){trials(source);const byRow=trialByChoiceRow.get(source);for(let i=0;i<out.length;i++){const original=byRow.get(choiceRows[i]);if(original){out[i].reward=original.reward;out[i].rewardUnknown=!!original.rewardUnknown;out[i].concat=original.concat}else if(!out[i].reward)out[i].rewardUnknown=true}}
 trialByChoiceRow.set(rows,new WeakMap(choiceRows.map((r,i)=>[r,out[i]])));banditTrialCache.set(rows,out);return out}
function rev(rows,w){const a=trials(rows),out=[];for(let j=w;j<=a.length-w;j++){if(!probabilityChoiceEligible(a[j])||!probabilityChoiceEligible(a[j-1])||a[j].rich===a[j-1].rich)continue;const v=a.slice(j-w,j+w);if(v.every((r,i)=>probabilityChoiceEligible(r)&&r.concat===a[j].concat&&r.rich===(i<w?a[j-1].rich:a[j].rich)))out.push(v.map(r=>+(r.e===r.rich)))}return out}
// Require an observed switch and eleven preceding choices in the same segment.
function preReversalObservations(rows){
 const a=trials(rows),out=[];
 for(let j=11;j<a.length;j++){
  const next=a[j],prev=a[j-1];
  if(!probabilityChoiceEligible(next)||!probabilityChoiceEligible(prev)||next.rich===prev.rich)continue;
  const before=a.slice(j-11,j);
  if(before.every(r=>probabilityChoiceEligible(r)&&r.concat===next.concat&&r.rich===prev.rich))out.push({t:next.t,value:mean(before.slice(0,10).map(r=>+(r.e===r.rich)))});
 }
 return out;
}
const WIN_STAY_MAX_MS=600000,LOSE_SHIFT_MAX_MS=120000;
function eligibleChoicePair(x,y){const dt=y.t-x.t;return !x.rewardUnknown&&x.concat===y.concat&&dt>=0&&dt<=(x.reward?WIN_STAY_MAX_MS:LOSE_SHIFT_MAX_MS)}
function behavior(rows){let wins=0,stays=0,loss=0,shifts=0;const a=trials(rows);for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(!eligibleChoicePair(x,y))continue;if(x.reward){wins++;stays+=x.e===y.e}else{loss++;shifts+=x.e!==y.e}}return {'Win-stay':wins?stays/wins:NaN,'Lose-shift':loss?shifts/loss:NaN,PeakAccuracy:mean(preReversalObservations(rows).map(o=>o.value))}}

function eligibleReversalCore(a,j){
 const before=a[j-1],after=a[j];
 return j>=11&&j+11<=a.length&&probabilityChoiceEligible(before)&&probabilityChoiceEligible(after)&&before.rich!==after.rich&&a.slice(j-11,j+11).every((r,i)=>probabilityChoiceEligible(r)&&r.concat===after.concat&&r.rich===(i<11?before.rich:after.rich));
}
function reversalRecoverySlope(sum,n){
 // OLS with intercept, x=0..5, mean(x)=2.5, sum squared deviations=17.5.
 return n?sum.reduce((total,v,i)=>total+(i-2.5)*v,0)/(17.5*n):NaN;
}
function reversalMetrics(rows){
 const a=trials(rows),post=[],cost=[],perseveration=[],criterion=[],pre=[],total={n:0},eligible={n:0},recovery=new Float64Array(6);let recoveryN=0;
 for(let j=1;j<a.length;j++){
  const l=a[j-1],r=a[j];if(l.concat!==r.concat||!probabilityChoiceEligible(l)||!probabilityChoiceEligible(r)||l.rich===r.rich)continue;total.n++;
  if(eligibleReversalCore(a,j)){recoveryN++;for(let k=0;k<6;k++)recovery[k]+=+(a[j+k].e===r.rich)}
  const before=[],after=[];for(let k=j-2;k>=0&&before.length<10;k--){if(!probabilityChoiceEligible(a[k])||a[k].concat!==r.concat||a[k].rich!==l.rich)break;before.push(+(a[k].e===l.rich))}
  for(let k=j;k<a.length;k++){if(!probabilityChoiceEligible(a[k])||a[k].concat!==r.concat||a[k].rich!==r.rich)break;after.push(+(a[k].e===r.rich))}
  if(after.length>=5)post.push(mean(after.slice(0,5)));
  if(before.length===10&&after.length>=10){eligible.n++;pre.push(mean(before));cost.push(mean(before)-mean(after.slice(0,10)))}
  const firstCorrect=after.indexOf(1);if(firstCorrect>=0)perseveration.push(firstCorrect);
  for(let k=4;k<after.length;k++)if(after.slice(k-4,k+1).reduce((s,v)=>s+v,0)>=4){criterion.push(k+1);break}
 }
 return {Reversal_recovery_slope:reversalRecoverySlope(recovery,recoveryN),Reversal_recovery_n:recoveryN,Bandit_reversals:total.n,Bandit_reversals_eligible:eligible.n,PostReversalAccuracy5:mean(post),Reversal_cost:mean(cost),Perseveration_choices:mean(perseveration),Perseveration_observed:perseveration.length,Trials_to_criterion:mean(criterion),Criterion_reversals:criterion.length,Reversal_criterion_attainment_pct:total.n?100*criterion.length/total.n:NaN,Reversal_new_side_attainment_pct:total.n?100*perseveration.length/total.n:NaN,PostReversal_n:post.length};
}

 // Five-lag signed rewarded/unrewarded choice model. Ridge penalty prevents separation.
 const historyCache=new WeakMap(),historyEligibilityCache=new WeakMap(),HISTORY_LAGS=5,HISTORY_RIDGE=1;
 function historyDesign(rows){
  const a=trials(rows),out=[];
  for(let i=HISTORY_LAGS;i<a.length;i++){const x=[1,...Array(2*HISTORY_LAGS).fill(0)];let ok=true;
   for(let k=1;k<=HISTORY_LAGS;k++){const p=a[i-k],q=a[i-k+1],dt=q.t-p.t;if(p.rewardUnknown||p.concat!==q.concat||!finite(dt)||dt<0||dt>600000||!['Left','Right'].includes(p.e)){ok=false;break}x[1+(p.reward?0:HISTORY_LAGS)+k-1]=p.e==='Right'?1:-1}
   if(ok&&['Left','Right'].includes(a[i].e))out.push({x,y:+(a[i].e==='Right'),index:i});
  }return out;
 }
 function historySigmoid(z){return 1/(1+Math.exp(-Math.max(-35,Math.min(35,z))))}
 function historyDot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0)}
 function historySolve(a,b){const n=b.length,m=a.map((r,i)=>[...r,b[i]]);for(let j=0;j<n;j++){let k=j;for(let i=j+1;i<n;i++)if(Math.abs(m[i][j])>Math.abs(m[k][j]))k=i;[m[j],m[k]]=[m[k],m[j]];const d=m[j][j];if(Math.abs(d)<1e-12)return null;for(let h=j;h<=n;h++)m[j][h]/=d;for(let i=0;i<n;i++){if(i===j)continue;const v=m[i][j];for(let h=j;h<=n;h++)m[i][h]-=v*m[j][h]}}return m.map(r=>r[n])}
 function historyFit(data){
  const d=1+2*HISTORY_LAGS,b=Array(d).fill(0),patterns=new Map();
  for(const r of data){const key=r.x.join(','),v=patterns.get(key)||{x:r.x,n:0,y:0};v.n++;v.y+=r.y;patterns.set(key,v)}
  const loss=b=>{let s=0;for(const r of patterns.values()){const z=historyDot(r.x,b);s+=r.n*(Math.max(0,z)+Math.log1p(Math.exp(-Math.abs(z))))-r.y*z}return s+HISTORY_RIDGE*b.slice(1).reduce((s,v)=>s+v*v/2,0)};
  for(let it=0;it<40;it++){const g=Array(d).fill(0),h=Array.from({length:d},()=>Array(d).fill(0));for(const r of patterns.values()){const p=historySigmoid(historyDot(r.x,b)),w=r.n*p*(1-p);for(let j=0;j<d;j++){g[j]+=r.x[j]*(r.y-r.n*p);for(let k=0;k<d;k++)h[j][k]+=w*r.x[j]*r.x[k]}}for(let j=1;j<d;j++){g[j]-=HISTORY_RIDGE*b[j];h[j][j]+=HISTORY_RIDGE}h[0][0]+=1e-8;const step=historySolve(h,g);if(!step||!step.every(finite))return null;if(Math.max(...step.map(Math.abs))<1e-7)return b;let scale=1,old=loss(b),next;while(scale>=1/1024){next=b.map((v,j)=>v+scale*step[j]);if(loss(next)<=old+1e-9)break;scale/=2}if(scale<1/1024)return null;for(let j=0;j<d;j++)b[j]=next[j]}return null;
 }
 function historyAUC(y,s){const a=y.map((v,i)=>({y:v,s:s[i]})).sort((a,b)=>a.s-b.s),pos=y.reduce((a,b)=>a+b,0),neg=y.length-pos;if(!pos||!neg)return NaN;let rank=0;for(let i=0;i<a.length;){let j=i+1;while(j<a.length&&a[j].s===a[i].s)j++;for(let k=i;k<j;k++)if(a[k].y)rank+=(i+j+1)/2;i=j}return (rank-pos*(pos+1)/2)/(pos*neg)}
 function choiceHistory(rows){
  if(historyCache.has(rows))return historyCache.get(rows);
  const data=historyDesign(rows),cut=Math.floor(data.length*.7),train=data.slice(0,cut),test=data.slice(cut).filter(r=>r.index>=(data[cut-1]?.index??0)+HISTORY_LAGS+1),both=a=>a.filter(r=>r.y).length>=5&&a.filter(r=>!r.y).length>=5;
  const tooShort=train.length<70||test.length<30;
  historyEligibilityCache.set(rows,tooShort?'short':!both(train)||!both(test)?'choice balance':'fit');
  let result=null;if(!tooShort&&both(train)&&both(test)){const b=historyFit(train);if(b){const auc=historyAUC(test.map(r=>r.y),test.map(r=>historyDot(r.x,b)));if(finite(auc))result={b,auc,train:train.length,test:test.length}}}
  historyCache.set(rows,result);return result;
 }
 function choiceHistoryPlots(fs){
  const fits=fs.map(f=>({f,m:choiceHistory(f.rows)})).filter(o=>o.m),x=[-1,-2,-3,-4,-5],traces=[];
  for(const {g,h,name,a:v} of dynamicsGroups(fits)){
   const legendKey=JSON.stringify([g,h]),dash=['solid','dash','dot','dashdot'][gh?uniqueGroups(fs,gh,'secondary').indexOf(h)%4:0];
   const samples=x.map((_,i)=>v.map(o=>o.m.b[1+i]).filter(Number.isFinite)),y=samples.map(a=>a.length?mean(a):null);
   const ci=samples.map((a,i)=>a.length>1?jStat.studentt.inv(.975,a.length-1)*Math.sqrt(a.reduce((sum,q)=>sum+(q-y[i])**2,0)/(a.length-1)/a.length):null);
   const c=seriesGroupColor(g,h),rgb=c.match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,0.18)';
   for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:y.map((m,i)=>ci[i]===null?null:m+sign*ci[i]),line:{width:0},showlegend:false,hoverinfo:'skip',connectgaps:false,legendgroup:legendKey,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})});
   traces.push({type:'scatter',x,y,mode:'lines+markers',name:name+' (n='+v.length+')',legendgroup:legendKey,showlegend:true,line:{color:c,width:2.5,dash},marker:{size:6},connectgaps:false});
  }
  $('choiceHistory').dataset.helpMetric='ChoiceHistory_coefficient';
  plot('choiceHistory',traces,'Previous choice (lag)','Rewarded choice coefficient',{height:370,margin:{l:65,r:15,t:65,b:55},legend:{orientation:'h',x:.5,xanchor:'center',y:1.05,yanchor:'bottom',groupclick:'togglegroup'},xaxis:{title:'Previous choice (lag)',tickvals:x,range:[-5.3,-.7],showgrid:false},yaxis:{title:'Rewarded choice coefficient',zeroline:true,showgrid:false}});
  plotMetric('choiceHistoryAUC','ChoiceHistory_AUC',fs,{height:370,yaxis:{title:'Choice prediction AUC',range:[0,1],showgrid:false},shapes:[chanceLine]});
  $('historyCoverage').textContent=fits.length+' of '+fs.length+' recordings eligible';
  const omitted=fs.length-fits.length,short=fs.filter(f=>historyEligibilityCache.get(f.rows)==='short').length,other=omitted-short;
  const minGroup=Math.min(...dynamicsGroups(fs.map(f=>({f}))).map(o=>o.a.filter(({f})=>fits.some(r=>r.f===f)).length));
  const warning=$('historyWarning'),notes=[];
  if(omitted)notes.push(omitted+' of '+fs.length+' recordings excluded from logistic regression analysis.');
  if(short)notes.push(short+' had too few eligible trials (minimum 70 training, 30 test after buffer).');
  if(other)notes.push(other+' had insufficient choice balance or fitting failure.');
  if(omitted||minGroup<10)notes.push('Small samples and exclusions may bias comparisons.');
  warning.textContent=notes.join(' ');warning.hidden=!notes.length;
  bind('historyCSV',()=>save('FEDViz_choice_history',fs.map(f=>{const m=choiceHistory(f.rows);return {filename:f.name,...f.meta,ChoiceHistory_AUC:m?.auc??NaN,Training_trials:m?.train??0,Test_trials:m?.test??0,Intercept:m?.b[0]??NaN,...Object.fromEntries(x.flatMap((_,i)=>[['Rewarded_lag_'+(i+1),m?.b[i+1]??NaN],['Unrewarded_lag_'+(i+1),m?.b[i+1+HISTORY_LAGS]??NaN]]))}})));
 }

// Attribute behavioral observations to the phase of the next choice or reversal, without deleting intervening events.
function phaseBehavior(rows){const a=trials(rows),bins={Day:{wins:0,stays:0,loss:0,shifts:0,peak:[]},Night:{wins:0,stays:0,loss:0,shifts:0,peak:[]}};const phase=t=>{if(!finite(t))return null;const h=new Date(t).getUTCHours();return bins[(day<night?h>=day&&h<night:h>=day||h<night)?'Day':'Night']};for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],b=phase(y.t);if(!b||!eligibleChoicePair(x,y))continue;if(x.reward){b.wins++;b.stays+=x.e===y.e}else{b.loss++;b.shifts+=x.e!==y.e}}for(const o of preReversalObservations(rows)){const p=phase(o.t);if(p)p.peak.push(o.value)}return Object.fromEntries(Object.entries(bins).map(([k,b])=>[k,{'Win-stay':b.wins?b.stays/b.wins:NaN,'Lose-shift':b.loss?b.shifts/b.loss:NaN,PeakAccuracy:mean(b.peak)}]))}
