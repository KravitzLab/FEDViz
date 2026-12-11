// FEDViz — analysis/statistics-model.js
function modelStats(rows,names){rows=rows.filter(r=>finite(r.y));let levels=names.map((_,i)=>uniq(rows.map(r=>r.f[i])));let terms=[];for(let m=1;m<(1<<names.length);m++){let factors=names.map((_,i)=>i).filter(i=>m>>i&1);if(factors.some(i=>levels[i].length<2))continue;let cols=[rows.map(()=>1)];for(let i of factors)cols=cols.flatMap(v=>levels[i].slice(1).map(g=>v.map((a,j)=>a*+(rows[j].f[i]===g))));terms.push({m,cols,label:factors.map(i=>names[i]).join(' × ')})}
function fit(ts){let Q=[],v=rows.map(r=>r.y);for(let col of [rows.map(()=>1),...ts.flatMap(t=>t.cols)]){let u=col.slice();for(let q of Q){let proj=numeric.dot(q,u);u=u.map((a,i)=>a-proj*q[i])}let len=numeric.norm2(u);if(len<1e-8)continue;u=u.map(a=>a/len);Q.push(u);let proj=numeric.dot(v,u);v=v.map((a,i)=>a-proj*u[i])}return {s:numeric.dot(v,v),rank:Q.length}}
if(rows.length<3||!terms.length)return [];let full=fit(terms),df=rows.length-full.rank;if(df<=0||1+terms.reduce((n,t)=>n+t.cols.length,0)!==full.rank)return [];
// The full factorial is saturated across the observed factor cells. Use their
// actual within-cell spread, not tiny projection residuals on constant data.
const cells=new Map();
for(const row of rows){const key=JSON.stringify(names.map((_,i)=>row.f[i]));if(!cells.has(key))cells.set(key,[]);cells.get(key).push(row.y)}
const within=[...cells.values()].reduce((sum,cell)=>sum+withinGroupSumSquares(cell),0);
if(!(within>0))return [];
return terms.map(t=>{let sub=terms.filter(a=>(a.m&t.m)!==t.m),lo=fit(sub),hi=fit([...sub,t]),ss=Math.max(0,lo.s-hi.s),d=hi.rank-lo.rank,F=ss/d/(within/df);return {Effect:t.label,df:d,df_error:df,F,p:finite(F)?1-jStat.centralF.cdf(F,d,df):F===Infinity?0:NaN,partial_eta2:ss/(ss+within)}})}
