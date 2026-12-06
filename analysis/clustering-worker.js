/* Local deterministic clustering worker. No recording data leave the browser. */
importScripts('../vendor/umap-js.min.js','clustering-kernel.js?v=1.53.21');
self.onmessage=e=>{try{const {method,z,neighbors,seed}=e.data;const result=method==='umap'?multivariateUMAP(z,neighbors,seed):averageLinkage(z);self.postMessage({result})}catch(error){self.postMessage({error:String(error?.message||error)})}};
