import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Run against the actual patched shared metadata module, not a duplicate
// implementation. The parser's path helpers and non-BEAM fixture are injected.
const norm=s=>s.replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const stem=s=>s.split(/[\\/]/).pop().replace(/\.csv$/i,'').toLowerCase();
const context=vm.createContext({norm,stem,isBeam:()=>false});
vm.runInContext(await readFile(new URL('../core/metadata.js',import.meta.url),'utf8')+'\nthis.metadata={keyMatches,buildKeyMatchIndex,applyKeyHits,mergeAppendedKeys,keyRow,githubKeyScope,recordingKeyScope,importedKeyFields};',context);
const {keyMatches,applyKeyHits,mergeAppendedKeys,keyRow,importedKeyFields}=context.metadata;
const a='github.com/KravitzLab/FEDViz/'+'a'.repeat(40),b='github.com/Other/Data/'+'b'.repeat(40),c='github.com/KravitzLab/FEDViz/'+'c'.repeat(40);
const paths=['Chow/M1.csv','Chow/day2/M2.csv','HFD/M1.csv','HFD/day2/M2.csv'];
const f=name=>({name,meta:{},baseMeta:{},status:'No key'});
const fixtures=()=>{
 const fs=paths.map(p=>f(a+'/examples/multiple-folders/'+p));
 const rows=fs.map((r,i)=>({filename:r.name,Group:i<2?'Chow':'HFD',Mouse_ID:['C1','C2','H1','H2'][i],_fedvizGitHubKeyScope:a.toLowerCase()}));
 return {fs,rows};
};
test('four explicit paths with duplicate basenames match the proper groups',()=>{
 const {fs,rows}=fixtures();assert.ok(fs.every((r,i)=>keyMatches(r,rows,fs)?.[0]===rows[i]));
});
test('ambiguous basename in the same snapshot is not assigned',()=>{
 const {fs}=fixtures();assert.equal(keyMatches(fs[0],[{filename:'M1.csv',Group:'Wrong',_fedvizGitHubKeyScope:a.toLowerCase()}],fs),null);
});
test('a basename alias is scoped to one repository snapshot',()=>{
 const {fs}=fixtures(),other=f(b+'/examples/multiple-folders/Chow/M1.csv'),rows=[{filename:'M1.csv',Group:'Chow',_fedvizGitHubKeyScope:a.toLowerCase()}];
 assert.equal(keyMatches(fs[0],rows,[fs[0],other])?.length,1);assert.equal(keyMatches(other,rows,[fs[0],other])?.length,0);
});
test('ID alias from another revision cannot match',()=>{
 const other=f(c+'/examples/multiple-folders/Chow/M1.csv'),rows=[{Mouse_ID:'M1',Group:'Chow',_fedvizGitHubKeyScope:a.toLowerCase()}];assert.equal(keyMatches(other,rows,[other])?.length,0);
});
test('append without Key preserves previous local metadata and refuses cross-scope alias',()=>{
 const old=f('M1.csv'),next=f(b+'/M1.csv'),rows=[{filename:'M1.csv',Group:'Local'}];applyKeyHits(old,keyMatches(old,rows,[old]));const m=mergeAppendedKeys(rows,[],[old],[next],true);
 assert.equal(old.meta.Group,'Local');assert.equal(m.newHits.get(next)?.length,0);assert.ok(m.rows.some(x=>x.filename==='M1.csv'&&x.Group==='Local'));
});
test('append from a different repository preserves existing GitHub Key matches',()=>{
 const {fs,rows}=fixtures();for(const r of fs)applyKeyHits(r,keyMatches(r,rows,fs));const next=f(b+'/examples/multiple-folders/Chow/M1.csv');const m=mergeAppendedKeys(rows,[],fs,[next],true);
 assert.equal(m.newHits.get(next)?.length,0);assert.ok(fs.every((r,i)=>r.status==='Matched'&&r.meta.Group===(i<2?'Chow':'HFD')));
});
test('existing SSP scope remains isolated by Behavior line',()=>{
 const l=f('Behavior/001_A/FR1/L1/a.zip/raw/M1.csv'),r=f('Behavior/002_B/FR1/L1/b.zip/raw/M1.csv'),rows=[{filename:'M1.csv',Group:'A',_fedvizSSPKeyScope:'behavior/001_a'}];assert.equal(keyMatches(l,rows,[l,r])?.length,1);assert.equal(keyMatches(r,rows,[l,r])?.length,0);
});
test('internal scope cannot leak into user metadata or be injected from an imported Key',()=>{
 const {fs,rows}=fixtures(),r=fs[0];applyKeyHits(r,[rows[0]]);assert.ok(!('_fedvizGitHubKeyScope' in r.meta));assert.ok(!('_fedvizGitHubKeyScope' in importedKeyFields(rows[0])));assert.ok(!('_fedvizGitHubKeyScope' in keyRow({_fedvizGitHubKeyScope:'injected'})));
});
