import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import assert from 'node:assert/strict';
const source=await readFile('definitions.js','utf8');
const start=source.indexOf('const metricDefinitions='),end=source.indexOf('\nfunction isBanditAnalysis',start);
assert.ok(start>=0&&end>start,'metricDefinitions boundaries changed');
const expression=source.slice(start+'const metricDefinitions='.length,end).trim().replace(/;$/,'');
const tokens=expression.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[\[\],]/g);
let i=0;
function parse(){
 const t=tokens[i++];
 assert.ok(t,'Unexpected end of metric definition');
 if(t==='['){const a=[];while(tokens[i]!==']'){if(tokens[i]===','){i++;continue}a.push(parse())}i++;return a}
 assert.ok(t[0]==='"'||t[0]==="'",'Expected string');
 return t[0]==='"'?JSON.parse(t):t.slice(1,-1).replace(/\\'/g,"'").replace(/\\\\/g,'\\');
}
const groups=parse();
assert.equal(i,tokens.length);
assert.ok(groups.length>=10&&groups.every(g=>typeof g[0]==='string'&&Array.isArray(g[1])&&g[1].every(m=>m.length===3&&m.every(s=>typeof s==='string'))));
const safe=s=>s.replace(/\|/g,'\\|').replace(/\n/g,' ');
const header='# Metric reference\n\n[Guide home](README.md)\n\nReference generated from the literal metricDefinitions array in [definitions.js](../definitions.js). The in-app definitions and implementation remain authoritative. Undefined metrics should not be interpreted as zeros.\n\n';
const output=header+groups.map(([name,rows])=>'## '+name+'\n\n| Metric / export field | Calculation | Interpretation |\n|---|---|---|\n'+rows.map(m=>'| `'+safe(m[0])+'` | '+safe(m[1])+' | '+safe(m[2])+' |').join('\n')).join('\n\n')+'\n';
const target='docs/metric-reference.md';
if(process.argv.includes('--write'))await writeFile(target,output);
else assert.equal(await readFile(target,'utf8'),output,'Metric reference stale: run node scripts/check-docs.mjs --write');
const files=(await readdir('docs')).filter(f=>extname(f)==='.md');
for(const f of files){
 const body=await readFile('docs/'+f,'utf8');
 for(const m of body.matchAll(/!?\[[^\]\n]*\]\(([^)\s]+)\)/g)){
  const href=m[1];if(/^(?:https?:|mailto:|#)/.test(href))continue;
  const dest=resolve(dirname('docs/'+f),decodeURIComponent(href.split('#')[0]));
  try{await stat(dest)}catch{throw Error('Broken link in '+f+': '+href)}
 }
}
console.log('Documentation checked: '+files.length+' pages, '+groups.reduce((n,g)=>n+g[1].length,0)+' metrics');
