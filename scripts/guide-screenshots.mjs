import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.FEDVIZ_TEST_URL||'http://127.0.0.1:8000/';
const dir='test-results/guide-screenshots';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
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
 await tab('Upload','quick-start.md');await shot('01-load-data');
 // Use a harmless intercepted document instead of contacting GitHub in tests.
 await context.route('https://github.com/KravitzLab/FEDViz/blob/main/docs/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Guide test</title>'}));
 const helpLink=page.locator('#contextGuide');
 const popupPromise=page.waitForEvent('popup');await helpLink.click();const helpTab=await popupPromise;
 await helpTab.waitForURL('**/quick-start.md');assert.equal(await helpTab.evaluate(()=>window.opener),null);
 await page.bringToFront();await helpLink.click();await helpTab.waitForURL('**/quick-start.md');assert.equal(context.pages().length,2);
 await page.bringToFront();
 await page.locator('#loadSampleData').click();
 await page.waitForFunction(()=>files.length===40);
 await page.locator('#loadedRecordingsCard').waitFor({state:'visible'});
 await shot('02-loaded-recordings');
 for(const [name,help,file] of [
 ['Key','data-and-key.md','03-key'],['Data Selection','filtering-and-qc.md','04-filter'],['Quality Control','filtering-and-qc.md','05-quality-control'],['Analysis','analyses.md','06-analysis'],['Circadian','circadian-beam.md','07-circadian'],['Meal analysis','meals.md','08-meals'],['Learning','learning.md','09-learning'],['Correlational analyses','exploration.md','10-correlations'],['Stats','statistics.md','11-stats']
 ]){await tab(name,help);await shot(file);}
 await page.bringToFront();await helpLink.click();await helpTab.waitForURL('**/statistics.md');assert.equal(context.pages().length,2);
 await helpTab.close();await page.bringToFront();const reopened=page.waitForEvent('popup');await helpLink.click();const newHelp=await reopened;await newHelp.waitForURL('**/statistics.md');await newHelp.close();
 assert.deepEqual(errors,[]);
 await writeFile(dir+'/manifest.json',JSON.stringify({version,viewport:'1440x1000',dataset:'40 synthetic Bandit80 recordings',source:process.env.GITHUB_SHA||'local'},null,2));
}finally{await browser.close();}
