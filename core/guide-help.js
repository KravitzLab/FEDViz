// Context-sensitive documentation links. No experimental data are included in URLs.
(()=>{
 const root='https://github.com/KravitzLab/FEDViz/blob/main/docs/';
 const pages={'Upload':'data-and-key.md','Key':'key.md','Data Selection':'filtering-and-qc.md','Quality Control':'quality-control.md','Analysis':'analyses.md','Circadian':'circadian-beam.md','Meal analysis':'meals.md','Learning':'learning.md','Correlational analyses':'exploration.md','PCA':'clustering.md','Stats':'statistics.md','Cross-task':'discovery.md','Daily Analysis':'daily.md','Meal Initiation':'meal-initiation.md','Reinforcement Learning':'reinforcement-learning.md'};
 const nav=document.querySelector('.top-nav'),links=[...document.querySelectorAll('.page-guide-link')];
 if(!nav||!links.length)return;
 const panel=document.getElementById('guidePanel'),content=document.getElementById('guideContent'),close=document.getElementById('guideClose'),github=document.getElementById('guideGithub');
 if(!panel||!content)return;
 let current='README.md',generation=0;
 const history=[],back=document.getElementById('guideBack'),quickstart=document.getElementById('quickstartGuide');let opener=links[0];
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
     const a=node('button',m[2],parent);a.type='button';a.className='guide-action';a.dataset.guidePage=file;a.addEventListener('click',()=>load(file,href.split('#')[1]));
    }else if(/^https?:\/\//i.test(href)||href.startsWith('../')){
     const a=node('a',m[2],parent);a.href=new URL(href,root).href;a.target='_blank';a.rel='noopener noreferrer';a.className='guide-action';
    }else parent.append(document.createTextNode(m[2]));
   }else node(m[4]?'strong':m[5]?'code':'em',m[4]||m[5]||m[6],parent);
   pos=m.index+m[0].length;
  }
  parent.append(document.createTextNode(value.slice(pos)));
 }
 function tile(parent,file,title,description,icon){
  const b=node('button',undefined,parent);b.type='button';b.className='guide-tile';b.dataset.guidePage=file;
  const heading=node('span',undefined,b);heading.className='guide-tile-title';
  const symbol=node('span',icon,heading);symbol.className='guide-icon';symbol.setAttribute('aria-hidden','true');node('span',title,heading);
  if(description)node('small',description,b);b.addEventListener('click',()=>load(file));return b;
 }
 function grid(parent){const g=node('div',undefined,parent);g.className='guide-grid';return g}
 function renderHome(markdown){
  const lines=markdown.split(/\r?\n/),icons=['↥','▤','≡','✓','▥','◷','◉','↗','∿','⊞','∑'];
  const kicker=node('div','LEARN FEDVIZ',content);kicker.className='guide-kicker';
  node('h1','FEDViz user guide',content);
  const intro=lines.find(l=>l.startsWith('FEDViz is '));if(intro)inline(node('p',undefined,content),intro);
  const start=node('div',undefined,content);start.className='guide-start';const copy=node('div',undefined,start);node('strong','New to FEDViz?',copy);node('p','Try the built-in sample data and make your first plot.',copy);const button=node('button','Quick start →',start);button.type='button';button.addEventListener('click',()=>load('quick-start.md'));
  node('h2','Find your way around',content);const g=grid(content);let i=0;
  for(const line of lines){const m=line.match(/^\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|\s*([^|]+)\|/);if(m&&valid(m[2]))tile(g,m[2],m[1],m[3].trim(),icons[i++]||'•')}
  for(const [section,description] of [['Beta features','Enable these in Settings.'],['More help','']]){
   const at=lines.indexOf('## '+section);if(at<0)continue;node('h2',section,content);if(description)node('p',description,content);const tiles=grid(content);
   const next=lines.slice(at+1).find(l=>l.trim());for(const m of (next||'').matchAll(/\[([^\]]+)\]\(([^)]+)\)/g))if(valid(m[2]))tile(tiles,m[2],m[1],'',section==='Beta features'?'✧':'▤');
  }
  const privacy=lines.find(l=>l.startsWith('Experimental data'));if(privacy)node('p',privacy,content);
  const issue=lines.find(l=>l.includes('Report a bug'));if(issue)inline(node('p',undefined,content),issue.replace(/\[Launch FEDViz\]\([^)]+\)\s*·\s*/, ''));
 }
 function render(markdown){
  content.replaceChildren();if(current==='README.md'){renderHome(markdown);return}let list=null,table=null,code=null;
  const kicker=node('div','FEDVIZ HELP',content);kicker.className='guide-kicker';
  for(const line of markdown.split(/\r?\n/)){
   if(line.startsWith('```')){if(code)code=null;else code=node('code',undefined,node('pre',undefined,content));continue}
   if(code){code.append(document.createTextNode(line+'\n'));continue}
   if(!line.trim()){list=null;table=null;continue}
   if(/^\[Guide home\]\(README\.md\)$/.test(line.trim()))continue;
   const heading=line.match(/^(#{1,6})\s+(.*)/);
   if(heading){list=null;table=null;const e=node('h'+heading[1].length,undefined,content);inline(e,heading[2]);e.id='guide-'+heading[2].toLowerCase().replace(/[^a-z0-9 -]/g,'').replace(/ /g,'-');continue}
   if(line.startsWith('|')){list=null;if(/^\|[\s:|-]+$/.test(line))continue;const first=!table;if(first)table=node('table',undefined,content);const row=node('tr',undefined,table);for(const cell of line.slice(1,-1).split(/(?<!\\)\|/))inline(node(first?'th':'td',undefined,row),cell.trim().replace(/\\\|/g,'|'));continue}
   table=null;const item=line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.*)/);
   if(item){const tag=item[1]?'ul':'ol';if(!list||list.tagName.toLowerCase()!==tag){list=node(tag,undefined,content);if(tag==='ol')list.className='guide-steps';else if(/^\*\*/.test(item[3]))list.className='guide-control-list';}inline(node('li',undefined,list),item[3]);continue}
   list=null;if(/^Next:\s*/i.test(line)){const footer=node('div',undefined,content);footer.className='guide-next';node('strong','Next',footer);for(const m of line.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)){if(valid(m[2])){const b=node('button',m[1],footer);b.type='button';b.className='guide-action';b.dataset.guidePage=m[2];b.addEventListener('click',()=>load(m[2]))}}continue;}const imageLine=/^!\[[^\]]+\]\([^)]+\)$/.test(line.trim());const p=node(imageLine?'figure':'p',undefined,content);if(imageLine)p.className='guide-figure';inline(p,line);if(!imageLine&&p.querySelector('a')&&p.textContent.trim().split(/\s+/).length<14){for(const a of p.querySelectorAll('a'))a.classList.add('guide-link-chip')}
  }
  // Group each article section visually without changing the Markdown source.
  let section=null;for(const child of [...content.children]){if(child.tagName==='H2'){section=node('section',undefined,content);section.className='guide-section';content.insertBefore(section,child);section.append(child)}else if(child.classList.contains('guide-next')){section=null}else if(section)section.append(child)}
 }
 async function load(file,anchor,remember=true){
  if(!valid(file))return;
  if(remember&&panel.open&&current!==file)history.push(current);current=file;back.disabled=!history.length;const seq=++generation;github.href=root+file;if(!panel.open)panel.showModal();content.textContent='Loading guide…';content.scrollTop=0;
  try{
   let text=cache.get(file);
   if(text===undefined){const response=await fetch('docs/'+file);if(!response.ok)throw Error('Guide unavailable');text=await response.text();cache.set(file,text)}
   if(seq!==generation||!panel.open)return;
   render(text);if(anchor)document.getElementById('guide-'+anchor)?.scrollIntoView();
  }catch{if(seq===generation)content.textContent='Unable to load this guide. Use the GitHub button to read it there.'}
 }
 function activePage(){return pages[nav.querySelector('button[aria-current="page"]')?.dataset.tab]||'README.md'}
 function update(){const file=activePage();for(const link of links){link.href=root+file;link.title='Help with '+(nav.querySelector('button[aria-current="page"]')?.textContent.trim()||'FEDViz');link.setAttribute('aria-expanded',String(panel.open))}}
 function hide(){if(panel.open)panel.close()}
 panel.addEventListener('close',()=>{generation++;history.length=0;back.disabled=true;update();if(opener&&!opener.hidden)opener.focus({preventScroll:true});else links[0].focus({preventScroll:true})});
 panel.addEventListener('cancel',event=>{event.preventDefault();hide()});
 const outside=event=>{const r=panel.getBoundingClientRect();return event.target===panel&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)};
 let backdropDown=false;
 panel.addEventListener('pointerdown',event=>{backdropDown=outside(event)});
 panel.addEventListener('click',event=>{if(backdropDown&&outside(event))hide();backdropDown=false});
 for(const link of links){link.setAttribute('aria-controls','guidePanel');link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();opener=link;load(activePage());update();close.focus({preventScroll:true})})}
 quickstart?.addEventListener('click',()=>{opener=quickstart;load('README.md');update();close.focus({preventScroll:true})});
 close.addEventListener('click',hide);
 back.addEventListener('click',()=>{if(history.length)load(history.pop(),undefined,false)});
 document.getElementById('guideHome').addEventListener('click',()=>load('README.md'));
 new MutationObserver(()=>{update();if(panel.open&&activePage()!==current)load(activePage())}).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});
 update();
})();
