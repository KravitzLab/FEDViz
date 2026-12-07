function multivariateRandom(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function multivariateUMAP(z,neighbors,seed){
 if(z.length<5||neighbors<2||neighbors>=z.length)throw Error('UMAP requires at least five observations and fewer neighbors than observations.');
 if(typeof UMAP!=='function')throw Error('The local UMAP library did not load.');
 return new UMAP({nComponents:2,nNeighbors:neighbors,minDist:.1,random:multivariateRandom(seed)}).fit(z);
}
// Average linkage, Euclidean distances in the standardized original feature space.
// Pairwise distances update by cluster size (UPGMA); ties resolve by input order.
function averageLinkage(z){
 const n=z.length,active=new Map(Array.from({length:n},(_,i)=>[i,{id:i,size:1,height:0,leaves:[i]}])),merges=[],dist=new Map(),heap=[];
 const key=(a,b)=>Math.min(a,b)+':'+Math.max(a,b);
 const less=(a,b)=>a.d<b.d||(a.d===b.d&&(a.a<b.a||a.a===b.a&&a.b<b.b));
 function push(a,b,d){const e={a:Math.min(a,b),b:Math.max(a,b),d};dist.set(key(a,b),d);let i=heap.length;heap.push(e);while(i){const p=(i-1)>>1;if(!less(heap[i],heap[p]))break;[heap[i],heap[p]]=[heap[p],heap[i]];i=p}}
 function pop(){const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){let j=i*2+1;if(j>=heap.length)break;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],heap[i]))break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j}}return top}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)push(i,j,Math.sqrt(z[i].reduce((s,v,k)=>s+(v-z[j][k])**2,0)));
 while(active.size>1){
  let e;do{e=pop()}while(e&&(!active.has(e.a)||!active.has(e.b)));
  if(!e)throw Error('No finite cluster pair');
  const a=active.get(e.a),b=active.get(e.b),c={id:n+merges.length,size:a.size+b.size,height:e.d,leaves:[...a.leaves,...b.leaves],left:a,right:b};
  active.delete(a.id);active.delete(b.id);dist.delete(key(a.id,b.id));
  for(const d of active.values()){const ka=key(a.id,d.id),kb=key(b.id,d.id);push(c.id,d.id,(a.size*dist.get(ka)+b.size*dist.get(kb))/c.size);dist.delete(ka);dist.delete(kb)}
  merges.push(c);active.set(c.id,c);
 }
 const root=active.values().next().value;return {root,merges,order:root?.leaves||[]};
}
