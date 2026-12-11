// Context-sensitive documentation links. No experimental data are included in URLs.
(()=>{
 const root='https://github.com/KravitzLab/FEDViz/blob/main/docs/';
 const pages={'Upload':'quick-start.md','Key':'data-and-key.md','Data Selection':'filtering-and-qc.md','Quality Control':'filtering-and-qc.md','Analysis':'analyses.md','Circadian':'circadian-beam.md','Meal analysis':'meals.md','Learning':'learning.md','Correlational analyses':'exploration.md','PCA':'exploration.md','Stats':'statistics.md','Cross-task':'exploration.md','Daily Analysis':'exploration.md','Meal Initiation':'meals.md','Reinforcement Learning':'exploration.md'};
 const nav=document.querySelector('.top-nav'),links=[...document.querySelectorAll('.page-guide-link')];
 if(!nav||!links.length)return;
 let guideTab=null;
 for(const link of links)link.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  // Keep a reference to a dedicated help tab, without granting it access to FEDViz.
  try{
   if(!guideTab||guideTab.closed){
    guideTab=window.open('about:blank','_blank');
    if(!guideTab)return; // Fall back to the safe ordinary link if opening was blocked.
    guideTab.opener=null;
   }
   guideTab.location.href=link.href;
   event.preventDefault();
   try{guideTab.focus()}catch{}
  }catch{guideTab=null;} // Browser isolation can sever the reference; use the ordinary link.
 });
 function update(){
  const active=nav.querySelector('button[aria-current="page"]');
  const title=active?.textContent.trim();
  for(const link of links){
   link.href=root+(pages[active?.dataset.tab]||'README.md');
   link.title=title?'Help with '+title:'Open the FEDViz user guide';
  }
 }
 new MutationObserver(update).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});
 update();
})();
