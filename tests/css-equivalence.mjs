import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';

const baseline=process.env.FEDVIZ_CSS_BASELINE;
assert.ok(baseline,'Set FEDVIZ_CSS_BASELINE to the revision before the CSS refactor');
const base=process.env.FEDVIZ_TEST_URL||'http://127.0.0.1:8000/';
const engine=process.env.FEDVIZ_TEST_BROWSER||'chromium';
const browser=await ({chromium,firefox})[engine].launch({headless:true});
const names=['styles.css','dark.css','layout.css'];
const original=Object.fromEntries(names.map(name=>[name,execFileSync('git',['show',baseline+':'+name],{encoding:'utf8'})]));
const reports=[];
await mkdir('test-results/css-equivalence',{recursive:true});

async function snapshot(page,old){
 return page.evaluate(({old,original,names})=>{
  const links=names.map(n=>[...document.querySelectorAll('link[rel="stylesheet"]')].find(l=>l.getAttribute('href')?.split('?')[0]===n));
  const disabled=links.map(l=>l.disabled),inserted=[];
  const controls=[...document.querySelectorAll('.metric-bulk-action')],styles=controls.map(el=>el.getAttribute('style'));
  try{
   if(old){
    links.forEach((link,i)=>{const s=document.createElement('style');s.textContent=original[names[i]];link.after(s);s.sheet.disabled=disabled[i];link.disabled=true;inserted.push(s)});
    // v1.49.42 stored the bulk-control appearance inline, before the CSS extraction.
    for(const el of controls)el.setAttribute('style','font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585');
   }
   const nodes=[...document.querySelectorAll('body,body *')].filter(el=>el instanceof HTMLElement&&!['SCRIPT','STYLE','LINK','TEMPLATE'].includes(el.tagName)&&(!el.closest('.js-plotly-plot')||el.classList.contains('js-plotly-plot')));
   const round=n=>Math.round(n*100)/100;
   return nodes.map((el,i)=>{
    const c=getComputedStyle(el),r=el.getBoundingClientRect(),props={};
    for(const k of c)if(!k.startsWith('--'))props[k]=c.getPropertyValue(k);
    for(const pseudo of ['::before','::after']){const p=getComputedStyle(el,pseudo);if(p.content!=='none'&&p.content!=='normal'){for(const k of p)if(!k.startsWith('--'))props[pseudo+' '+k]=p.getPropertyValue(k)}}
    return {id:i+' '+el.tagName+'#'+el.id+'.'+String(el.className).slice(0,120),rect:[r.x,r.y,r.width,r.height].map(round),props};
   });
  }finally{
   if(old){inserted.forEach(s=>s.remove());links.forEach((l,i)=>l.disabled=disabled[i]);controls.forEach((el,i)=>styles[i]===null?el.removeAttribute('style'):el.setAttribute('style',styles[i]))}
  }
 },{old,original,names});
}

async function compare(page,tag){
 const after=await snapshot(page,false),before=await snapshot(page,true),diffs=[];
 assert.equal(before.length,after.length,tag+' element count');
 for(let i=0;i<after.length;i++){
  const a=after[i],b=before[i];if(a.id!==b.id)diffs.push({id:a.id,property:'node',before:b.id,after:a.id});
  for(const k of new Set([...Object.keys(a.props),...Object.keys(b.props)]))if(a.props[k]!==b.props[k])diffs.push({id:a.id,property:k,before:b.props[k],after:a.props[k]});
  if(a.rect.some((v,j)=>Math.abs(v-b.rect[j])>.1))diffs.push({id:a.id,property:'bounding box',before:b.rect,after:a.rect});
 }
 reports.push({tag,elements:after.length,differences:diffs.length,examples:diffs.slice(0,100)});
 console.log(tag,after.length+' elements, '+diffs.length+' differences');
 // Save representative before/after images; computed-style comparison above is the gate.
 if(/upload|analysis/i.test(tag)){
  await page.screenshot({path:'test-results/css-equivalence/'+tag+'-after.png',animations:'disabled'});
  await page.evaluate(({original,names})=>{
   const links=names.map(n=>[...document.querySelectorAll('link[rel="stylesheet"]')].find(l=>l.getAttribute('href')?.split('?')[0]===n));
   for(const [i,l] of links.entries()){const s=document.createElement('style');s.dataset.cssBaseline='1';s.textContent=original[names[i]];l.after(s);s.sheet.disabled=l.disabled;l.dataset.cssBaselineDisabled=String(l.disabled);l.disabled=true}
   for(const el of document.querySelectorAll('.metric-bulk-action')){el.dataset.cssBaselineStyle=el.getAttribute('style')??'__none__';el.setAttribute('style','font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585')}
  },{original,names});
  try{await page.screenshot({path:'test-results/css-equivalence/'+tag+'-before.png',animations:'disabled'})}
  finally{await page.evaluate(()=>{document.querySelectorAll('style[data-css-baseline]').forEach(s=>s.remove());document.querySelectorAll('link[data-css-baseline-disabled]').forEach(l=>{l.disabled=l.dataset.cssBaselineDisabled==='true';delete l.dataset.cssBaselineDisabled});document.querySelectorAll('[data-css-baseline-style]').forEach(el=>{const s=el.dataset.cssBaselineStyle;s==='__none__'?el.removeAttribute('style'):el.setAttribute('style',s);delete el.dataset.cssBaselineStyle})})}
 }
}
try{
 for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
  const page=await context.newPage();
  try{
   await page.goto(base,{waitUntil:'load'});
   await page.waitForFunction(()=>typeof render==='function');
   await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
   for(const theme of ['dark','light']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#themeToggle').click();
    await compare(page,width+'-'+theme+'-upload');
   }
   await page.locator('#loadSampleData').click();
   await page.waitForFunction(()=>files.length===40);
   for(const name of ['Key','Data Selection','Quality Control','Analysis','Meal analysis','Correlational analyses','PCA','Stats']){
    await page.evaluate(name=>{const b=[...document.querySelectorAll('.top-nav button')].find(x=>x.dataset.tab===name);if(!b)throw Error('Missing tab '+name);b.click()},name);
    await page.waitForFunction(name=>document.querySelector('.top-nav button[data-tab="'+name+'"]')?.getAttribute('aria-current')==='page'&&!document.querySelector('.top-nav').hasAttribute('aria-busy'),name);
    await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('#body .js-plotly-plot')].map(p=>p._promises?Promise.all(p._promises):Promise.resolve()))});
    for(const theme of ['dark','light']){
     if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#themeToggle').click();
     await compare(page,width+'-'+theme+'-'+name.toLowerCase().replace(/[^a-z]+/g,'-'));
    }
   }
  }finally{await context.close()}
 }
}finally{
 await writeFile('test-results/css-equivalence/report.json',JSON.stringify({baseline,engine,reports},null,2));
 await browser.close();
}
assert.equal(reports.reduce((n,r)=>n+r.differences,0),0,'CSS computed-style or geometry differences detected; inspect report.json');
