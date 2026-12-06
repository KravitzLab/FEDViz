// Shared deterministic permutation kernel, used by both the page and its same-origin worker.
function crossPermutationRng(seed=2026){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function crossPermutationKernel(x,inputY,blocks,B,rng){
 const y=inputY.slice();let xx=0,yy=0,xy=0;
 for(let i=0;i<x.length;i++){xx+=x[i]*x[i];yy+=y[i]*y[i];xy+=x[i]*y[i]}
 const denom=Math.sqrt(xx*yy);if(!(denom>0&&Number.isFinite(denom)))return NaN;
 const target=Math.abs(xy/denom)-1e-12;let hits=0;
 for(let k=0;k<B;k++){
  for(const ix of blocks)for(let j=ix.length-1;j>0;j--){const z=Math.floor(rng()*(j+1)),a=ix[j],b=ix[z],v=y[a];y[a]=y[b];y[b]=v}
  let dot=0;for(let j=0;j<x.length;j++)dot+=x[j]*y[j];
  if(Math.abs(dot/denom)>=target)hits++;
 }
 return (hits+1)/(B+1);
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=e=>{
  const {jobs,B,seed}=e.data,rng=crossPermutationRng(seed),values=[];
  for(let i=0;i<jobs.length;i++){const j=jobs[i];values.push(crossPermutationKernel(j.x,j.y,j.blocks,B,rng));self.postMessage({type:'progress',done:i+1})}
  self.postMessage({type:'result',values});
 };
}
