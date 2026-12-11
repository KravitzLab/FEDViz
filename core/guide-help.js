// Context-sensitive documentation links. No experimental data are included in URLs.
(()=>{
 const root='https://github.com/KravitzLab/FEDViz/blob/main/docs/';
 const pages={'Upload':'data-and-key.md','Key':'key.md','Data Selection':'filtering-and-qc.md','Quality Control':'quality-control.md','Analysis':'analyses.md','Circadian':'circadian-beam.md','Meal analysis':'meals.md','Learning':'learning.md','Correlational analyses':'exploration.md','PCA':'clustering.md','Stats':'statistics.md','Cross-task':'discovery.md','Daily Analysis':'daily.md','Meal Initiation':'meal-initiation.md','Reinforcement Learning':'reinforcement-learning.md'};
 const nav=document.querySelector('.top-nav'),links=[...document.querySelectorAll('.page-guide-link')];
 if(!nav||!links.length)return;
 const panel=document.getElementById('guidePanel'),content=document.getElementById('guideContent'),close=document.getElementById('guideClose'),github=document.getElementById('guideGithub');
 if(!panel||!content)return;
 let current='README.md',generation=0;
 const cache=new Map();
 const valid=file=>/^[a-zA-Z0-9-]+\.md$/.test(file);
 function node(tag,value,parent){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;parent.append(e);return e}
 function inline(parent,value){
  const pattern=/(!?\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*)/g;
  let pos=0;
  for(const m of value.matchAll(pattern)){
   parent.append(document.createTextNode(value.slice(pos,m.index)));
   if(m[2]!==undefined){
    const href=m[3],file=href.split('#')[0];
    if(m[0].startsWith('!')&&/^figures\/[a-z0-9-]+\.svg$/i.test(href)){
     const img=node('img',undefined,parent);img.src='docs/'+href;img.alt=m[2];
    }else if(valid(file)){
     const a=node('a',m[2],parent);a.href=root+file;a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();load(file,href.split('#')[1])});
    }else if(/^https?:\/\//i.test(href)||href.startsWith('../')){
     const a=node('a',m[2],parent);a.href=new URL(href,root).href;a.target='_blank';a.rel='noopener noreferrer';
    }else parent.append(document.createTextNode(m[2]));
   }else node(m[4]?'strong':m[5]?'code':'em',m[4]||m[5]||m[6],parent);
   pos=m.index+m[0].length;
  }
  parent.append(document.createTextNode(value.slice(pos)));
 }
 function render(markdown){
  content.replaceChildren();let list=null,table=null,code=null;
  for(const line of markdown.split(/\r?\n/)){
   if(line.startsWith('```')){if(code)code=null;else code=node('code',undefined,node('pre',undefined,content));continue}
   if(code){code.append(document.createTextNode(line+'\n'));continue}
   if(!line.trim()){list=null;table=null;continue}
   const heading=line.match(/^(#{1,6})\s+(.*)/);
   if(heading){list=null;table=null;const e=node('h'+heading[1].length,undefined,content);inline(e,heading[2]);e.id='guide-'+heading[2].toLowerCase().replace(/[^a-z0-9 -]/g,'').replace(/ /g,'-');continue}
   if(line.startsWith('|')){list=null;if(/^\|[\s:|-]+$/.test(line))continue;const first=!table;if(first)table=node('table',undefined,content);const row=node('tr',undefined,table);for(const cell of line.slice(1,-1).split(/(?<!\\)\|/))inline(node(first?'th':'td',undefined,row),cell.trim().replace(/\\\|/g,'|'));continue}
   table=null;const item=line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.*)/);
   if(item){const tag=item[1]?'ul':'ol';if(!list||list.tagName.toLowerCase()!==tag)list=node(tag,undefined,content);inline(node('li',undefined,list),item[3]);continue}
   list=null;inline(node('p',undefined,content),line);
  }
 }
 async function load(file,anchor){
  if(!valid(file))return;
  current=file;const seq=++generation;github.href=root+file;if(!panel.open)panel.showModal();content.textContent='Loading guide…';content.scrollTop=0;
  try{
   let text=cache.get(file);
   if(text===undefined){const response=await fetch('docs/'+file);if(!response.ok)throw Error('Guide unavailable');text=await response.text();cache.set(file,text)}
   if(seq!==generation||!panel.open)return;
   render(text);if(anchor)document.getElementById('guide-'+anchor)?.scrollIntoView();
  }catch{if(seq===generation)content.textContent='Unable to load this guide. Use Open full guide to read it on GitHub.'}
 }
 function activePage(){return pages[nav.querySelector('button[aria-current="page"]')?.dataset.tab]||'README.md'}
 function update(){const file=activePage();for(const link of links){link.href=root+file;link.title='Help with '+(nav.querySelector('button[aria-current="page"]')?.textContent.trim()||'FEDViz');link.setAttribute('aria-expanded',String(panel.open))}}
 function hide(){if(panel.open)panel.close()}
 panel.addEventListener('close',()=>{generation++;update();links[0].focus({preventScroll:true})});
 panel.addEventListener('cancel',event=>{event.preventDefault();hide()});
 const outside=event=>{const r=panel.getBoundingClientRect();return event.target===panel&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)};
 let backdropDown=false;
 panel.addEventListener('pointerdown',event=>{backdropDown=outside(event)});
 panel.addEventListener('click',event=>{if(backdropDown&&outside(event))hide();backdropDown=false});
 for(const link of links){link.setAttribute('aria-controls','guidePanel');link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();load(activePage());update();close.focus({preventScroll:true})})}
 close.addEventListener('click',hide);
 document.getElementById('guideHome').addEventListener('click',()=>load('README.md'));
 new MutationObserver(()=>{update();if(panel.open&&activePage()!==current)load(activePage())}).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});
 update();
})();
