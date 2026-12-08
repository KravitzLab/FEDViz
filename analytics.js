// Optional, aggregate-only usage reporting. No scientific data leaves the browser.
const fedAnalytics=(()=>{
 const endpoint='https://analytics.lex-kravitz.workers.dev/';
 const choiceKey='fedviz-analytics-choice-v1',visitorKey='fedviz-analytics-visitor-v1';
 let visitor=null,session=null,visited=false,generation=0;
 const seen={import:new Set(),analysis:new Set()};
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const write=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{return false}};
 const remove=k=>{try{localStorage.removeItem(k)}catch{}};
 const privacySignal=()=>navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';
 const enabled=()=>{try{return !privacySignal()&&localStorage.getItem(choiceKey)!=='no'&&location.origin==='https://kravitzlab.github.io'}catch{return false}};
 function ids(){
  if(!visitor){visitor=read(visitorKey);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(visitor||'')){visitor=crypto.randomUUID();write(visitorKey,visitor)}}
  if(!session)session=crypto.randomUUID();
 }
 function send(event,recordings=0,recording_hours=0,session_type=null){
  if(!enabled())return;
  try{
   ids();const version=document.querySelector('.app-version').textContent.match(/\d+\.\d+\.\d+/)?.[0];if(!version)return;
   const payload={app:'FEDViz',version,event,event_id:crypto.randomUUID(),visitor_id:visitor,session_id:session,recordings,recording_hours,session_type};
   const epoch=generation;
   setTimeout(()=>{if(epoch!==generation||!enabled())return;try{fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(()=>{})}catch{}},0);
  }catch{}
 }
 function visit(){if(!enabled()||visited)return;visited=true;send('visit')}
 function task(f){return isBeam(f)?'BEAM':isBandit(f)?'Bandit':isPR1(f)?'PR':isFR1(f)?'FR1':isFreeFeed(f)?'Free Feed':'Other'}
 function record(event,fs){
  if(!enabled()||demoMode||!seen[event]||!fs.length)return;
  try{
   visit();const counts=new Map();
   for(const f of fs){
    // Fingerprints and filenames remain local and never enter the payload.
    const id=f.contentFingerprint||f.name;
    if(!id||seen[event].has(id))continue;
    seen[event].add(id);
    const type=task(f),p=profile(f),hours=Number.isFinite(f.observedStart)&&Number.isFinite(f.alignedEnd)?Math.max(0,(f.alignedEnd-f.observedStart)/3600000):Math.max(0,Number.isFinite(p.minutes)?p.minutes/60:0);
    const c=counts.get(type)||{n:0,h:0};c.n++;c.h+=hours;counts.set(type,c);
   }
   for(const [type,c] of counts)send(event,c.n,Math.round(c.h*100)/100,type);
  }catch{}
 }
 function refresh(){
  const cb=document.getElementById('fedAnalyticsConsent'),status=document.getElementById('fedAnalyticsStatus');
  cb.checked=enabled();document.getElementById('fedAnalyticsToggleLabel').textContent=cb.checked?'On':'Off';cb.disabled=privacySignal()||location.origin!=='https://kravitzlab.github.io';
  document.getElementById('fedVisitors').title=cb.checked?'Usage tracking is on by default; click to opt out.':'Usage tracking is off; click for privacy settings.';
  for(const id of ['fedAnalyticsReportingControl','fedAnalyticsDisclosure','fedAnalyticsPrivacyDisclosure','fedAnalyticsDashboardLink']){const el=document.getElementById(id);if(el)el.hidden=privacySignal()}
  status.hidden=!cb.disabled;
  status.textContent=privacySignal()?'Usage tracking is disabled by your browser’s privacy settings. If you wish to enable reporting, turn off Do Not Track or Global Privacy Control in your browser’s privacy settings (or privacy extension), then reload FEDViz.':location.origin!=='https://kravitzlab.github.io'?'Reporting is disabled outside the hosted site.':enabled()?'Anonymous usage reporting is enabled.':'Anonymous usage reporting is off.';
 }
 function init(){
  const button=document.getElementById('fedVisitors'),dialog=document.getElementById('fedVisitorsDialog'),cb=document.getElementById('fedAnalyticsConsent');
  button.onclick=()=>{refresh();dialog.showModal()};
  // Require explicit OK activation; do not dismiss on Escape or backdrop.
  dialog.setAttribute('closedby','none');
  dialog.addEventListener('cancel',event=>event.preventDefault());
  cb.onchange=()=>{
   if(cb.checked&&!privacySignal()){write(choiceKey,'yes');visit()}
   else{write(choiceKey,'no');remove(visitorKey);generation++;visitor=session=null;visited=false;seen.import.clear();seen.analysis.clear()}
   refresh();
  };
  if(privacySignal())remove(visitorKey);
  refresh();visit();
 }
 return {init,record};
})();
fedAnalytics.init();
