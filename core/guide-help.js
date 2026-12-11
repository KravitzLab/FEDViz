// Context-sensitive documentation links. No experimental data are included in URLs.
(()=>{
 const root='https://github.com/KravitzLab/FEDViz/blob/main/docs/';
 const pages={'Upload':'quick-start.md','Key':'data-and-key.md','Data Selection':'filtering-and-qc.md','Quality Control':'filtering-and-qc.md','Analysis':'analyses.md','Circadian':'circadian-beam.md','Meal analysis':'meals.md','Learning':'learning.md','Correlational analyses':'exploration.md','PCA':'exploration.md','Stats':'statistics.md','Cross-task':'exploration.md','Daily Analysis':'exploration.md','Meal Initiation':'meals.md','Reinforcement Learning':'exploration.md'};
 const nav=document.querySelector('.top-nav'),link=document.getElementById('contextGuide');
 if(!nav||!link)return;
 function update(){
  const active=nav.querySelector('button[aria-current="page"]');
  const title=active?.textContent.trim();
  link.href=root+(pages[active?.dataset.tab]||'README.md');
  link.title=title?'Help with '+title:'Open the FEDViz user guide';
  link.setAttribute('aria-label',link.title+' (opens in a new tab)');
 }
 new MutationObserver(update).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});
 update();
})();
