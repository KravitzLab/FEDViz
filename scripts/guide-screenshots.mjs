import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.FEDVIZ_TEST_URL||'http://127.0.0.1:8000/';
const dir='test-results/guide-screenshots';
await mkdir(dir,{recursive:true});
const browser=await ({chromium,firefox})[process.env.FEDVIZ_GUIDE_BROWSER||'chromium'].launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,timezoneId:'UTC'});
 await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>typeof render==='function'&&typeof demo==='function');
 const version=await page.locator('.app-version').textContent();
 let guidePosition;
 async function tab(name,help){
  await page.locator('.top-nav button[data-tab="'+name+'"]').click();
  await page.waitForFunction(name=>document.querySelector('.top-nav button[data-tab="'+name+'"]')?.getAttribute('aria-current')==='page'&&!document.querySelector('.top-nav').hasAttribute('aria-busy'),name);
  await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.js-plotly-plot')].map(p=>Promise.all(p._promises||[])));await document.fonts.ready;});
  const guide=page.getByRole('link',{name:'Help me understand this page',exact:true});
  assert.equal(await guide.count(),1);
  assert.ok(await guide.isVisible());
  assert.ok((await guide.getAttribute('href')).endsWith('/'+help));
  assert.equal(await guide.locator('xpath=ancestor::div[contains(@class,"session-save-toolbar")]').count(),1);
  const box=await guide.boundingBox();assert.ok(box);
  if(guidePosition){assert.ok(Math.abs(box.x-guidePosition.x)<=1,'Help button moved horizontally');assert.ok(Math.abs(box.y-guidePosition.y)<=1,'Help button moved vertically');}else guidePosition=box;
 }
 async function shot(name){await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});}
 await tab('Upload','data-and-key.md');await shot('01-load-data');
 const helpLink=page.locator('#contextGuide'),panel=page.locator('#guidePanel'),quickstart=page.locator('#quickstartGuide');
 await quickstart.waitFor({state:'visible'});await quickstart.click();await panel.getByRole('heading',{name:'FEDViz user guide',exact:true}).waitFor();
 await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
 assert.equal(await quickstart.evaluate(e=>document.activeElement===e),true);
 await helpLink.click();await panel.locator('h1').waitFor();assert.match(await panel.locator('h1').textContent(),/Load data/i);
 await panel.locator('button[data-guide-page="key.md"]').waitFor({state:'visible'});assert.equal(await panel.locator('button[data-guide-page="key.md"]').textContent(),'Key');
 assert.equal(context.pages().length,1);
 await page.locator('#guideHome').click();await panel.getByRole('heading',{name:'FEDViz user guide',exact:true}).waitFor();
 assert.equal(await panel.locator('.guide-tile').count(),18);await shot('guide-home');
 await panel.locator('[data-guide-page="clustering.md"]').click();await panel.getByRole('heading',{name:'Clustering: understanding behavioral profiles',exact:true}).waitFor();
 await page.locator('#guideBack').click();await panel.getByRole('heading',{name:'FEDViz user guide',exact:true}).waitFor();
 const guideBox=await panel.boundingBox();assert.ok(guideBox&&guideBox.width>=900,'Desktop help dialog should be wide');
 assert.ok(Math.abs(guideBox.x+guideBox.width/2-720)<=2,'Help dialog not horizontally centered');
 assert.ok(Math.abs(guideBox.y+guideBox.height/2-500)<=2,'Help dialog not vertically centered');
 await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
 await helpLink.click();await panel.locator('h1').waitFor();
 await panel.locator('h1').click();assert.ok(await panel.isVisible(),'Inside click should not dismiss guide');
 await page.mouse.click(5,5);await panel.waitFor({state:'hidden'});
 await page.locator('#loadSampleData').click();
 await page.waitForFunction(()=>files.length===40);
 await page.locator('#loadedRecordingsCard').waitFor({state:'visible'});await quickstart.waitFor({state:'hidden'});
 await shot('02-loaded-recordings');
 for(const [name,help,file] of [
 ['Key','key.md','03-key'],['Data Selection','filtering-and-qc.md','04-filter'],['Quality Control','quality-control.md','05-quality-control'],['Analysis','analyses.md','06-analysis'],['Circadian','circadian-beam.md','07-circadian'],['Meal analysis','meals.md','08-meals'],['Learning','learning.md','09-learning'],['Correlational analyses','exploration.md','10-correlations'],['PCA','clustering.md','11-clustering'],['Stats','statistics.md','12-stats']
 ]){await tab(name,help);await shot(file);}
 await tab('PCA','clustering.md');await helpLink.click();await panel.getByRole('heading',{name:'Clustering: understanding behavioral profiles',exact:true}).waitFor();
 assert.equal(await panel.locator('img').count(),3);await panel.locator('img').first().waitFor();await page.locator('#guideClose').click();await panel.waitFor({state:'hidden'});
 await tab('Stats','statistics.md');await helpLink.click();await panel.getByRole('heading',{name:'Stats',exact:true}).waitFor();
 assert.equal(context.pages().length,1);await shot('12-help-panel');
 await page.locator('#guideClose').click();await panel.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 await writeFile(dir+'/manifest.json',JSON.stringify({version,viewport:'1440x1000',dataset:'40 synthetic Bandit80 recordings',source:process.env.GITHUB_SHA||'local'},null,2));
}finally{await browser.close();}
