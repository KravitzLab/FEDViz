function multivariateRandom(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function multivariateUMAP(z,neighbors,seed){
 if(z.length<5||neighbors<2||neighbors>=z.length)throw Error('UMAP requires at least five observations and fewer neighbors than observations.');
 if(typeof UMAP!=='function')throw Error('The local UMAP library did not load.');
 return new UMAP({nComponents:2,nNeighbors:neighbors,minDist:.1,random:multivariateRandom(seed)}).fit(z);
}
// Average linkage, Euclidean distances in the standardized original feature space.
// Pairwise distances update by cluster size (UPGMA); ties resolve by input order.
function averageLinkage(z){
 const n=z.length,active=Array.from({length:n},(_,i)=>({id:i,size:1,height:0,leaves:[i]})),merges=[],dist=new Map(),key=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)dist.set(key(i,j),Math.sqrt(z[i].reduce((s,v,k)=>s+(v-z[j][k])**2,0)));
 while(active.length>1){
  let ai=0,bi=1,best=Infinity;
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){const d=dist.get(key(active[i].id,active[j].id));if(d<best){best=d;ai=i;bi=j}}
  const a=active[ai],b=active[bi],c={id:n+merges.length,size:a.size+b.size,height:best,leaves:[...a.leaves,...b.leaves],left:a,right:b};
  for(const d of active)if(d!==a&&d!==b)dist.set(key(c.id,d.id),(a.size*dist.get(key(a.id,d.id))+b.size*dist.get(key(b.id,d.id)))/c.size);
  merges.push(c);active.splice(bi,1);active.splice(ai,1);active.push(c);
 }
 return {root:active[0],merges,order:active[0]?.leaves||[]};
}
