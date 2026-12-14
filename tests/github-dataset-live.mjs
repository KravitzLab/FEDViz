// Optional network-dependent regression; not run in regular offline CI.
// Run from this review bundle or patched FEDViz checkout, with network access:
// node tests/github-dataset-live.mjs [--all]
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../core/github-dataset.js',import.meta.url),'utf8');
const ctx=vm.createContext({URL,AbortController,DOMException,File,TextDecoder,TextEncoder,setTimeout,clearTimeout,fetch});
vm.runInContext(source+'\nthis.connector=githubDataset;',ctx);
const {connector}=ctx,sha='cb3a3c998ae19b16934fa7b0345abbdc9f79581e';
const plan=await connector.scan('https://github.com/KravitzLab/Barrett2024/tree/'+sha);
assert.equal(plan.sha,sha);assert.equal(plan.entries.length,532);
const chosen=connector.defaults(plan.entries),curated=[...chosen].filter(e=>e.path.startsWith('Data/Fig4/CurratedData_Renamed/'));
assert.equal(curated.length,212);assert.equal([...chosen].filter(e=>/Filtered_(FR1|Free)_Folders\//.test(e.path)).length,0);
const labs={Andrews:14,CreedJeremy:9,DelevichKlappenbach:15,DelevichWestbrook:11,FobbsSC:18,FobbsWUSTL:8,KravitzCasey:10,Maloney:8,McCutcheon:6,Sutton:7};
const groups={};for(const e of curated){const g=connector.groupForPath(e.path),task=e.path.split('/').at(-2);(groups[g]??={FR1:0,Free:0})[task]++}
assert.deepEqual(groups,Object.fromEntries(Object.entries(labs).map(([g,n])=>[g,{FR1:n,Free:n}])));
const selected=process.argv.includes('--all')?curated:[...new Map(curated.map(e=>[connector.parent(e.path),e])).values()];
const start=performance.now(),wrappers=await connector.download(plan,selected);
const normalize=s=>s.trim().toLowerCase().replace(/[^a-z0-9]/g,'');
for(const w of wrappers){const header=(await w.text()).split(/\r?\n/,1)[0].split(',').map(normalize);assert.equal(connector.csvKind(header,w.name),'recording',w.name);assert.ok(w.webkitRelativePath.startsWith(plan.scope+'/'))}
const combined=plan.entries.find(e=>e.path==='Data/Fig4/raw_data.csv');
assert.ok(combined,'combined dataset fixture exists');
const [combinedFile]=await connector.download(plan,[combined]);
const combinedHeader=(await combinedFile.text()).split(/\r?\n/,1)[0].split(',').map(normalize);
assert.equal(connector.csvKind(combinedHeader,combined.path),'other');
assert.match(connector.combinedReason(combinedHeader),/combined dataset/);
console.log(JSON.stringify({combinedExcluded:combined.path,commit:sha,treeCandidates:plan.entries.length,defaultCandidates:chosen.size,curated:curated.length,groups,downloadedAndHeaderChecked:wrappers.length,downloadMs:Math.round(performance.now()-start)},null,2));
