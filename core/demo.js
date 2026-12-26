// FEDViz — core/demo.js
function demo(){
 if(files.length)return;beginDemoPreferences();demoMode=true;
 const start=Date.UTC(2025,0,1,18);
 // Balanced, reproducible duration variation across both experimental groups.
 const demoHours=[24,27,30,32,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,48];
 for(let s=0;s<40;s++){
  const duration=demoHours[((s%20)*7+Math.floor(s/20)*3)%20]*3600000;
  let rows=['DateTime,Event,Prob_left,Prob_right,High_prob_poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Poke_Time,Retrieval_Time'],l=0,r=0,p=0,seed=135+s,qL=.5,qR=.5,alpha=s<20?.30+.075*s/19:.12+.045*(s-20)/19,beta=5.5,lapse=.05;
  let rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  rand();const n=380+Math.floor(rand()*41),times=[];
  // Roughly half of trials occur in rapid bouts; remaining trials are dispersed.
  // Both types of activity preferentially occur during the dark phase.
  const burstTrials=Math.round(n/2);
  function boutStart(length){
   const dark=rand()<.75,windows=[];
   for(let offset=dark?0:43200000;offset<duration;offset+=86400000){const end=Math.min(offset+43200000,duration);if(end-offset>length+2000)windows.push([offset,end]);}
   const [lo,hi]=windows.length?windows[Math.floor(rand()*windows.length)]:[0,duration];
   return lo+1000+Math.floor(rand()*(hi-lo-length-2000)/1000)*1000;
  }
  for(let i=0;i<burstTrials;){
   const count=Math.min(burstTrials-i,5+Math.floor(rand()*8)),offsets=[0];
   for(let j=1;j<count;j++)offsets.push(offsets[j-1]+(5+Math.floor(rand()*16))*1000);
   const t=boutStart(offsets[offsets.length-1]);
   offsets.forEach(dt=>times.push(t+dt));i+=count;
  }
  for(let i=burstTrials;i<n;i++)times.push(boutStart(0));
  times.sort((a,b)=>a-b);
  // Keep events ordered and reserve room for final reward/status.
  for(let i=0;i<times.length;i++)times[i]=Math.min(times[i],duration-2000-(times.length-1-i)*5000);
  for(let i=1;i<times.length;i++)times[i]=Math.max(times[i],times[i-1]+5000);
  const stamp=t=>new Date(start+t).toISOString().slice(0,19);
  const row=(t,ev,rich,pt='',rt='')=>rows.push([stamp(t),ev,rich==='Left'?80:20,rich==='Left'?20:80,rich,p,l,r,'Bandit80',pt,rt].join(','));
  row(0,'Startup','Left');
  for(const t of times){
   const rich=Math.floor(p/20)%2?'Right':'Left',probL=lapse/2+(1-lapse)/(1+Math.exp(-beta*(qL-qR))),e=rand()<probL?'Left':'Right';
   if(e==='Left')l++;else r++;
   row(t,e,rich,(.02+rand()*.55).toFixed(2));
   const reward=+(rand()<(e===rich?.8:.2));
   if(e==='Left')qL+=alpha*(reward-qL);else qR+=alpha*(reward-qR);
   if(reward){p++;row(t+1000,'Pellet',rich,'',(.1+rand()*3).toFixed(2))}
  }
  row(duration,'Status',Math.floor(p/20)%2?'Right':'Left');
  let f=parse('Synthetic'+String(s+1).padStart(2,'0')+'_'+(s%2?'m':'f')+'_Synthetic_'+(s<20?'Control':'Drug')+'_session.csv',rows.join('\n'));
  f.meta={Session_type:'Bandit',Group:s<20?'Control':'Drug',Exclude:''};f.baseMeta={...f.meta};files.push(f);
 }
 applyProtocolPreferences();render();
}
