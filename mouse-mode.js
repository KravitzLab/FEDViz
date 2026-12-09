// Optional decorative header mice. No data or analysis dependencies.
(()=>{
 const button=document.getElementById('mouseModeToggle'),template=document.getElementById('mousePatrol'),header=template.parentElement,logo=header.querySelector('.fedviz-logo');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=false,raf=0,last=0,mice=[],encounters=[],groundCrown=null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const limits=()=>({max:Math.max(0,header.clientWidth-66),y:Math.max(0,header.clientHeight-38)});
 const fedLogo=()=>logo.alt==='FEDViz';
 function feedingSpot(m){
  const rect=logo.getBoundingClientRect(),base=header.getBoundingClientRect(),center=rect.left-base.left+rect.width/2;
  const dir=m.x+33<center?1:-1;
  return {dir,x:clamp(center-(dir===1?56:10),0,limits().max),y:Math.max(0,rect.top-base.top+rect.height*.69-24)};
 }
 function stopFeeding(m){
  m.pellet?.remove();m.pellet=null;m.foodStage=null;m.foodTarget=false;m.foodY=null;
  m.el.classList.remove('sniffing');
 }
 function feed(m,dt){
  if(!fedLogo()){stopFeeding(m);next(m);return}
  m.foodTime-=dt;
  if(m.foodStage==='sniff'&&m.foodTime<=0){
   const p=document.createElementNS('http://www.w3.org/2000/svg','ellipse');
   p.setAttribute('cx','65');p.setAttribute('cy','30');p.setAttribute('rx','3.7');p.setAttribute('ry','2.7');p.setAttribute('fill','#c69a58');p.setAttribute('stroke','#8b6234');p.setAttribute('stroke-width','.6');p.setAttribute('pointer-events','none');
   m.svg.querySelector('.mouse-body').append(p);m.pellet=p;m.foodStage='eat';m.foodTime=1.8;
  }else if(m.foodStage==='eat'){
   const size=Math.max(.05,m.foodTime/1.8);
   m.pellet.setAttribute('rx',String(3.7*size));m.pellet.setAttribute('ry',String(2.7*size));
   if(m.foodTime<=0){stopFeeding(m);m.wait=.3;next(m)}
  }
 }
 function next(m){
  const {max}=limits(),rect=logo.getBoundingClientRect(),base=header.getBoundingClientRect();
  m.foodTarget=false;
  if(fedLogo()&&!m.flee&&!m.foodStage&&Math.random()<.22&&!mice.some(other=>other!==m&&(other.foodTarget||other.foodStage))){
   const spot=feedingSpot(m);m.target=spot.x;m.foodTarget=true;m.foodDir=spot.dir;return;
  }
  if(Math.random()<.4){const center=rect.left-base.left+rect.width/2;m.target=clamp(center+(m.x<center?-60:8),0,max)}
  else m.target=Math.random()*max;
 }
 function draw(m){const {max,y}=limits();m.x=clamp(m.x,0,max);m.el.style.transform='translate('+m.x.toFixed(1)+'px,'+((m.foodY??Math.max(0,y-m.lane))-14*Math.sin(Math.PI*clamp((m.jump||0)/.32,0,1)))+'px)';m.svg.style.transform='scaleX('+m.dir+')'}
 // Brief nose-to-nose greetings, then either follow or head off separately.
 function social(dt){
  const {max}=limits();
  for(const m of mice)m.cooldown=Math.max(0,m.cooldown-dt);
  for(const e of encounters){
   e.time-=dt;
   if(e.time<=0){
    const {a,b}=e;
    for(const m of [a,b]){m.social=false;m.cooldown=5+Math.random()*4;m.wait=0;m.el.classList.remove('sniffing');next(m)}
    if(Math.random()<.35){const dest=Math.random()*max;a.target=dest;b.target=clamp(dest+(a.x<b.x?48:-48),0,max)}
    else {a.target=clamp(a.x-90-Math.random()*160,0,max);b.target=clamp(b.x+90+Math.random()*160,0,max)}
   }
  }
  encounters=encounters.filter(e=>e.time>0);
  for(let i=0;i<mice.length;i++)for(let j=i+1;j<mice.length;j++){
   let a=mice[i],b=mice[j];if(a.x>b.x)[a,b]=[b,a];
   if(a.foodStage||b.foodStage||a.foodTarget||b.foodTarget||a.flee||b.flee||a.royalStage||b.royalStage||a.social||b.social||a.cooldown||b.cooldown||b.x-a.x>51)continue;
   const center=clamp((a.x+b.x)/2,22,Math.max(22,max-22));
   a.x=clamp(center-22,0,max);b.x=clamp(center+22,0,max);a.dir=1;b.dir=-1;
   for(const m of [a,b]){m.social=true;m.el.classList.remove('walking');m.el.classList.add('sniffing')}
   encounters.push({a,b,time:1.1+Math.random()*1.6});
  }
 }
 function clearRoyal(m){
  for(const el of m.sparkles||[])el.remove();m.sparkles=[];m.royalStage=null;m.el.classList.remove('royal-vanish','royal-appear');
 }
 // Only the original purple royal can teleport; the crown is transferable.
 function styleTrueRoyal(m){
     m.trueRoyal=true;
     const coat=['#c4afe8','#9980c4','#dfd0f5'];
     const body=m.svg.querySelector('.mouse-body');
     for(const node of body.querySelectorAll('[fill="#8d98a4"],[fill="#929da8"]'))node.setAttribute('fill',coat[0]);
     for(const node of body.querySelectorAll('[fill="#aab4be"]'))node.setAttribute('fill',coat[2]);
     for(const node of body.querySelectorAll('[stroke="#667482"]'))node.setAttribute('stroke',coat[1]);
     const necklace=document.createElementNS('http://www.w3.org/2000/svg','g');
     necklace.setAttribute('class','mouse-necklace');
     necklace.innerHTML='<path d="M39 17 Q35 24 40 30 Q42 32 45 31" fill="none" stroke="#a77820" stroke-width="2" stroke-linecap="round"/><path d="M39 17 Q35 24 40 30 Q42 32 45 31" fill="none" stroke="#f6cc58" stroke-width="1.2" stroke-linecap="round"/><circle cx="42" cy="31" r="2.1" fill="#f6cc58" stroke="#a77820" stroke-width=".6"/><circle cx="42" cy="31" r="1.1" fill="#b64d72"/>';
     const frontFoot=body.querySelector('.mouse-foot-b');
     body.insertBefore(necklace,frontFoot);
     m.svg.style.filter='none';
 }
 function grantRoyal(m){
     const body=m.svg.querySelector('.mouse-body');
     const crown=document.createElementNS('http://www.w3.org/2000/svg','g');
     crown.setAttribute('class','mouse-crown');
     crown.innerHTML='<path d="M46 5 L50 8 L54 2 L58 8 L62 5 L60 15 L48 15 Z" fill="#f6cc58" stroke="#a77820" stroke-width="1" stroke-linejoin="round"/><path d="M48 12 H60 V15 H48 Z" fill="#e6a937"/><circle cx="54" cy="10" r="1.5" fill="#b64d72"/>';
     // Draw the ear over the lower edge of the crown, keeping the points visible.
     crown.setAttribute('transform','translate(46 15.5) rotate(5) scale(1.05) translate(-54 -15)');
     const ear=body.querySelector('circle[cx="45"][cy="14"][r="7"]');
     body.insertBefore(crown,ear);m.crown=crown;
     // Keep the ear in front, but reveal more of the royal crown.
     ear.setAttribute('r','5.5');
     const innerEar=body.querySelector('circle[cx="45"][cy="14"][r="4.2"]');
     if(innerEar)innerEar.setAttribute('r','3.3');
 }
 function revokeRoyal(m){
  if(!m.crown)return;
  const body=m.svg.querySelector('.mouse-body');
  m.crown.remove();m.crown=null;
  const ear=body.querySelector('circle[cx="45"][cy="14"][r="5.5"]');
  const innerEar=body.querySelector('circle[cx="45"][cy="14"][r="3.3"]');
  if(ear)ear.setAttribute('r','7');if(innerEar)innerEar.setAttribute('r','4.2');
 }
 function positionCrown(){
  if(!groundCrown)return;
  const {max,y}=limits(),g=groundCrown;g.x=clamp(g.x,0,max);
  g.el.style.left=(g.x+33)+'px';g.el.style.top=(Math.max(0,y-g.lane)+24)+'px';
 }
 function dropCrown(m){
  if(groundCrown||!m.crown)return;
  const el=document.createElementNS('http://www.w3.org/2000/svg','svg');el.setAttribute('viewBox','44 0 20 17');el.setAttribute('class','mouse-dropped-crown');el.setAttribute('aria-hidden','true');
  const c=m.crown.cloneNode(true);c.removeAttribute('transform');c.removeAttribute('class');el.append(c);header.append(el);
  groundCrown={el,x:m.x,lane:m.lane,former:m,cooldown:1.5};positionCrown();revokeRoyal(m);
 }
 function pickupCrown(m,before){
  const g=groundCrown;
  if(!g||m.crown||m.royalStage||m.jump>0||(g.former===m&&g.cooldown>0)||m.x===before)return;
  if(g.x<Math.min(before,m.x)-12||g.x>Math.max(before,m.x)+12)return;
  g.el.remove();groundCrown=null;grantRoyal(m);m.teleportCooldown=0;
 }
 function sparkle(m){
  const {y}=limits(),burst=document.createElement('span');burst.className='mouse-teleport-burst';burst.setAttribute('aria-hidden','true');burst.style.left=(m.x+33)+'px';burst.style.top=(Math.max(0,y-m.lane)+19)+'px';
  for(let i=0;i<24;i++){const p=document.createElement('i'),a=i*2*Math.PI/24,d=22+Math.random()*35;p.style.setProperty('--dx',Math.round(Math.cos(a)*d)+'px');p.style.setProperty('--dy',Math.round(Math.sin(a)*d*.8)+'px');p.style.setProperty('--size',(5+Math.random()*8).toFixed(1)+'px');p.style.setProperty('--delay',(Math.random()*.12).toFixed(2)+'s');burst.append(p)}
  header.append(burst);(m.sparkles||=[]).push(burst);
 }
 function teleport(m,hit){
  if(!m.trueRoyal||!m.crown||m.teleportCooldown>0)return;
  const {max}=limits(),dir=hit<m.x+33?1:-1,dist=100+Math.random()*80;
  m.target=clamp(m.x+dir*dist,0,max);if(Math.abs(m.target-m.x)<Math.min(75,max/2))m.target=clamp(m.x-dir*dist,0,max);
  m.royalStage='vanish';m.royalPause=.35;m.wait=0;m.flee=0;m.cooldown=5;m.teleportCooldown=2;
  m.el.classList.remove('walking','sniffing','fleeing');m.el.classList.add('royal-vanish');dropCrown(m);sparkle(m);
 }
 function flee(m,e,hover=false){
  if(!enabled||reduced.matches||m.royalStage)return;
  stopFeeding(m);
  const {max}=limits(),base=header.getBoundingClientRect(),hit=e.clientX-base.left;
  for(const encounter of encounters.filter(o=>o.a===m||o.b===m)){
   for(const other of [encounter.a,encounter.b]){other.social=false;other.wait=0;other.cooldown=5;other.el.classList.remove('sniffing');next(other)}
  }
  encounters=encounters.filter(o=>o.a!==m&&o.b!==m);
  if(m.crown&&!hover){
   // Only the purple royal teleports; other crown holders drop it and jump.
   if(m.trueRoyal){m.teleportCooldown=0;teleport(m,hit);return}
   dropCrown(m);
  }
  if(!hover)m.jump=.32;
  m.wait=0;m.cooldown=5;m.flee=1.2;
  const dir=hit<m.x+33?1:-1,dist=110+Math.random()*100;
  m.target=clamp(m.x+dir*dist,0,max);
  if(Math.abs(m.target-m.x)<45)m.target=clamp(m.x-dir*dist,0,max);
  m.el.classList.remove('sniffing');m.el.classList.add('walking');if(m.flee>0)m.el.classList.add('fleeing');
 }
 function tick(now){
  if(!enabled||document.hidden||reduced.matches)return;
  const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
  if(groundCrown)groundCrown.cooldown=Math.max(0,groundCrown.cooldown-dt);
  social(dt);
  for(const m of mice){
   m.jump=Math.max(0,(m.jump||0)-dt);
   m.flee=Math.max(0,(m.flee||0)-dt);m.el.classList.toggle('fleeing',m.flee>0);
   m.teleportCooldown=Math.max(0,(m.teleportCooldown||0)-dt);
   if(m.royalStage){
    m.royalPause-=dt;
    if(m.royalPause<=0){
     if(m.royalStage==='vanish'){m.x=m.target;draw(m);sparkle(m);m.royalStage='appear';m.royalPause=.95;m.el.classList.remove('royal-vanish');m.el.classList.add('royal-appear')}
     else{clearRoyal(m);m.wait=.3;next(m)}
    }
    draw(m);continue;
   }
   if(!fedLogo()&&(m.foodStage||m.foodTarget)){stopFeeding(m);next(m)}
   if(m.foodStage){feed(m,dt);draw(m);continue}
   const before=m.x;
   if(m.social){draw(m);continue}
   if(m.wait>0){m.wait-=dt;m.el.classList.remove('walking');m.el.classList.add('sniffing');if(m.wait<=0){m.el.classList.remove('sniffing');next(m)}}
   else{const distance=m.target-m.x;if(Math.abs(distance)<2){
    if(m.foodTarget&&fedLogo()&&!m.flee){
     m.foodTarget=false;m.foodStage='sniff';m.foodTime=.8;m.dir=m.foodDir;m.foodY=feedingSpot(m).y;
     m.el.classList.remove('walking');m.el.classList.add('sniffing');draw(m);continue;
    }
    m.wait=.8+Math.random()*2;m.el.classList.remove('walking');m.el.classList.add('sniffing')}
    else{m.dir=distance>0?1:-1;m.x+=m.dir*Math.min(Math.abs(distance),m.speed*(m.flee>0?5:1)*dt);m.el.classList.add('walking')}}
   pickupCrown(m,before);
   draw(m);
  }
  raf=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(raf);raf=0;last=0;for(const m of mice)m.el.classList.remove('walking','sniffing')}
 function resume(){stop();for(const m of mice)if(m.social)m.el.classList.add('sniffing');if(enabled&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(tick)}
 function set(on){
  stop();if(groundCrown){groundCrown.el.remove();groundCrown=null}for(const m of mice){clearRoyal(m);m.el.remove()}mice=[];encounters=[];enabled=on;
  button.setAttribute('aria-pressed',String(on));button.title=on?'Turn off mouse mode':'Turn on mouse mode';button.setAttribute('aria-label',button.title);
  if(on){
   const count=1+Math.floor(Math.random()*4),{max}=limits();
   const royalIndex=Math.random()<.50?Math.floor(Math.random()*count):-1;
   for(let i=0;i<count;i++){
    const el=template.cloneNode(true);el.removeAttribute('id');el.hidden=false;header.append(el);
    const m={el,svg:el.querySelector('svg'),x:max*(i+.5)/count,target:0,wait:Math.random()*1.5,dir:1,speed:28+Math.random()*24,lane:i%2*9,social:false,cooldown:0};
    m.svg.style.filter=['none','brightness(1.18)','brightness(.83)','sepia(.18)'][i];
    // At most one royal mouse per activation, with a light purple coat.
    if(i===royalIndex){styleTrueRoyal(m);grantRoyal(m)}
    el.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();try{el.setPointerCapture(e.pointerId)}catch{}flee(m,e)});
    el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
    mice.push(m);next(m);draw(m);
   }
   resume();
  }
 }
 // React only to moving mouse pointers; touch keeps its original behavior.
 document.addEventListener('pointermove',e=>{
  if(!enabled||reduced.matches||document.hidden||e.pointerType!=='mouse'||(!e.movementX&&!e.movementY))return;
  for(const m of mice){
   if(m.royalStage)continue;
   const r=m.el.getBoundingClientRect();
   const gap=Math.hypot(Math.max(0,r.left-e.clientX,e.clientX-r.right),Math.max(0,r.top-e.clientY,e.clientY-r.bottom));
   if(gap>50)continue;
   const now=performance.now();
   if(now-(m.lastHover??-Infinity)<180)continue;
   m.lastHover=now;flee(m,e,true);
  }
 },{passive:true});
 button.addEventListener('click',()=>set(!enabled));
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener('change',()=>{if(reduced.matches)for(const m of mice){clearRoyal(m);stopFeeding(m)}resume()});
 window.addEventListener('resize',()=>{if(enabled)for(const m of mice){m.target=clamp(m.target,0,limits().max);draw(m);positionCrown()}});
})();
