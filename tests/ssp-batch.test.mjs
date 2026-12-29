import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';

// Load only pure helpers; no browser or file reads during folder planning.
const context={};
runInNewContext(readFileSync(new URL('../core/sspsygene-drive.js',import.meta.url),'utf8'),context);
const metadata=readFileSync(new URL('../core/metadata.js',import.meta.url),'utf8');
const upload=readFileSync(new URL('../core/upload.js',import.meta.url),'utf8');
runInNewContext(metadata.slice(0,metadata.indexOf('// Batch-local structural lookup.'))+upload.slice(upload.indexOf('function combineSSPKeys'),upload.indexOf('async function load(list,'))+'\nthis.combine=combineSSPKeys;',context);
test('estimates use faster task-specific defaults and learn from successful imports',()=>{
 const beam=Array.from({length:26},()=>({task:'BEAM'})),fed=Array.from({length:26},()=>({task:'FR1'}));
 assert.equal(context.sspImportEstimate([]),'');
 assert.equal(context.sspImportEstimate([{task:'BEAM'}]),'~3s–5s');
 assert.equal(context.sspImportEstimate(beam),'~25s–55s');
 assert.equal(context.sspImportEstimate(fed),'~25s–1m 25s');
 const preferences=context.sspReadPreferences(null);
 assert.equal(context.sspRecordTiming(preferences,beam,13),true);
 assert.equal(context.sspImportEstimate(beam,preferences.timings),'~9s–20s');
 assert.equal(context.sspImportEstimate(fed,preferences.timings),'~25s–1m 25s');
 assert.equal(context.sspRecordTiming(preferences,beam,-5),false);
 assert.equal(context.sspRecordTiming(preferences,[],1),false);
 for(let i=0;i<8;i++)context.sspRecordTiming(preferences,beam,26);
 assert.equal(preferences.timings.BEAM.length,5);
});
test('saved selections preserve deliberately empty choices and validate stale or malformed values',()=>{
 const initial=context.sspReadPreferences(null);
 assert.equal(initial.genes,null);
 assert.equal(initial.tasks.length,5);
 const saved=context.sspReadPreferences(JSON.stringify({genes:['001_A','001_A','bad'],tasks:[],timings:{BEAM:[1,-2,2,'3'],unknown:[4]}}));
 assert.deepEqual(Array.from(saved.genes),['001_A']);
 assert.deepEqual(Array.from(saved.tasks),[]);
 assert.deepEqual(Array.from(saved.timings.BEAM),[1,2]);
 assert.equal(saved.timings.unknown,undefined);
 const empty=context.sspReadPreferences('{"genes":[],"tasks":["FR1","missing"]}');
 assert.deepEqual(Array.from(empty.genes),[]);
 assert.deepEqual(Array.from(empty.tasks),['FR1']);
});
test('planning reads only task and L1 directory entries, never opens files',async()=>{
 const file=name=>({name,kind:'file',getFile(){throw Error('unexpected file read')}});
 const directory=(name,entries)=>({name,kind:'directory',async *entries(){for(const child of entries)yield [child.name,child]},async getDirectoryHandle(name){const child=entries.find(e=>e.name===name);if(!child)throw Error('missing');return child}});
 const a=directory('001_A',[directory('2_FR1',[directory('L1',[file('a.zip'),file('movie.mp4')])]),file('A Key.xlsx')]);
 const b=directory('002_B',[directory('2_FR1',[directory('L1',[file('a.zip')])]),file('B Key.xlsx')]);
 const plans=await Promise.all([context.sspDrivePlan(a,'Behavior'),context.sspDrivePlan(b,'Behavior')]);
 assert.deepEqual(Array.from(plans.flatMap(p=>p.archives),a=>a.path),['Behavior/001_A/2_FR1/L1/a.zip','Behavior/002_B/2_FR1/L1/a.zip']);
 assert.equal(plans.flatMap(p=>p.keys).length,2);
});
test('planning selected tasks never opens excluded assay directories and retains the gene Key',async()=>{
 const opened=[];
 const assay=(task,zip)=>({name:task,kind:'directory',async getDirectoryHandle(name){opened.push(task);assert.equal(name,'L1');return {async *entries(){yield [zip,{kind:'file'}]}}}});
 const line={name:'001_A',async *entries(){for(const entry of [assay('1_Bandit100_0','bandit.zip'),assay('3_BEAM','beam.zip'),assay('5_PR','pr.zip'),{name:'Key.xlsx',kind:'file'}])yield [entry.name,entry]}};
 const plan=await context.sspDrivePlan(line,'Behavior',['BEAM','PR']);
 assert.deepEqual(opened,['3_BEAM','5_PR']);
 assert.deepEqual(Array.from(plan.archives,a=>a.name),['beam.zip','pr.zip']);
 assert.equal(plan.keys.length,1);
 assert.equal(plan.issues.length,0);
 const empty=await context.sspDrivePlan(line,'Behavior',[]);
 assert.equal(empty.archives.length,0);
 assert.deepEqual(opened,['3_BEAM','5_PR']);
});
test('independent gene keys combine; same-scope conflicts stay excluded',()=>{
 const a={name:'Behavior/001_A/A Key.xlsx',rows:[{Mouse_ID:'M1',Genotype:'Het',_fedvizSSPKeyScope:'behavior/001_a'}]};
 const b={name:'Behavior/002_B/B Key.xlsx',rows:[{Mouse_ID:'M1',Genotype:'WT',_fedvizSSPKeyScope:'behavior/002_b'}]};
 const warnings=[];
 assert.deepEqual(Array.from(context.combine([a,b],warnings).rows),[...a.rows,...b.rows]);
 assert.equal(warnings.length,0);
 const competing={...a,name:'Behavior/001_A/second Key.xlsx'};
 assert.deepEqual(Array.from(context.combine([a,b,competing],warnings).rows),b.rows);
 assert.match(warnings[0],/multiple matching metadata Keys/);
 assert.equal(context.combine([a,competing],[]),null);
});
