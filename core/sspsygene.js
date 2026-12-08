// Local, read-only SSPsyGene SQLite explorer. Does not create raw FEDViz recordings.
(()=>{
const by=id=>document.getElementById(id), key='fedviz-sspsygene-enabled';
const toggle=by('sspToggle'), panel=by('sspPanel'), input=by('sspFile'), gene=by('sspGene'), assay=by('sspAssay'), status=by('sspStatus'), load=by('sspLoad'), out=by('sspResults'), download=by('sspDownload');
let db=null, rows=[], engine=null, epoch=0;
const rawTabs=new Set(['Data Selection','Quality Control','Circadian','Meal analysis','Learning','Daily Analysis','Meal Initiation','Reinforcement Learning']);
const metricsTabs=new Set(['Key','Analysis','Correlational analyses','PCA','Stats','Cross-task']);
function metricMode(){return !panel.hidden&&rows.length>0&&!files.length}
function refreshTabs(){for(const b of document.querySelectorAll('.top-nav button[data-tab]')){const blocked=metricMode()&&rawTabs.has(b.dataset.tab);b.classList.toggle('ssp-raw-required',blocked);if(blocked){b.setAttribute('aria-disabled','true');b.title='Requires raw recordings'}else if(b.getAttribute('aria-disabled')==='true'&&b.dataset.sspBlocked==='yes'){b.removeAttribute('aria-disabled');b.title=b.dataset.sspTitle||''}if(blocked&&b.dataset.sspBlocked!=='yes'){b.dataset.sspTitle=b.dataset.sspTitle??b.textContent.trim();b.dataset.sspBlocked='yes'}else if(!blocked)delete b.dataset.sspBlocked}}

function openMetricTab(tab){
 page=tab==='Key'?2:1;view=tab;render();
}
globalThis.sspMetricMode=metricMode;
globalThis.sspRenderMetricTab=()=>{
 const host=by('sspAnalysisPanel');host.replaceChildren();sspMetricView(host,page===2?'Key':view,rows);
};

globalThis.sspRefreshTabs=refreshTabs;
document.querySelector('.top-nav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b||!metricMode())return;if(rawTabs.has(b.dataset.tab)){e.preventDefault();e.stopImmediatePropagation();appAlert('This tab requires raw behavioral recordings. Load the original FED or BEAM files from Box to use it.')}else if(metricsTabs.has(b.dataset.tab)){e.preventDefault();e.stopImmediatePropagation();openMetricTab(b.dataset.tab)}},true);

function show(on){panel.hidden=!on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent='SSPsyGene loader: '+(on?'On':'Off');try{localStorage.setItem(key,on?'1':'0')}catch{}}
let enabled=false;try{enabled=localStorage.getItem(key)==='1'}catch{}show(enabled);
toggle.onclick=()=>{show(panel.hidden);refreshTabs()};
function sql(query,params=[]){const st=db.prepare(query);try{st.bind(params);const result=[];while(st.step())result.push(st.getAsObject());return result}finally{st.free()}}
const joins=' FROM mouse_session s JOIN mouse_subject u ON s.subject_id=u.subject_id JOIN mouse_model m ON u.model_id=m.model_id JOIN meta_gene g ON m.gene_id=g.gene_id JOIN meta_assay a ON s.assay_id=a.assay_id ';
function choices(el,items,all){el.replaceChildren(new Option(all,''));for(const x of items)el.add(new Option(String(x.label),String(x.id)))}
function clear(){rows=[];out.replaceChildren();download.disabled=true;refreshTabs()}
function filters(){const p=[],w=[];if(gene.value){w.push('g.gene_id=?');p.push(gene.value)}if(assay.value){w.push('a.assay_id=?');p.push(assay.value)}return [w.length?' WHERE '+w.join(' AND '):'',p]}
function update(){clear();if(!db)return;const [where,p]=filters();const n=sql('SELECT count(*) sessions,count(DISTINCT u.subject_id) mice'+joins+where,p)[0];status.textContent=n.mice+' mice · '+n.sessions+' sessions';load.disabled=!n.sessions}
async function sqlite(){if(!engine){engine=(async()=>{if(!globalThis.initSqlJs){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/sql-asm.js';script.crossOrigin='anonymous';script.onload=resolve;script.onerror=()=>reject(Error('Local SQLite engine unavailable'));document.head.append(script)})}return globalThis.initSqlJs()})();engine.catch(()=>{engine=null})}return engine}
input.onchange=async()=>{const file=input.files[0];if(!file)return;const id=++epoch;clear();load.disabled=true;gene.disabled=assay.disabled=true;status.textContent='Opening database…';if(db){db.close();db=null}try{const SQL=await sqlite();const bytes=new Uint8Array(await file.arrayBuffer());if(id!==epoch)return;db=new SQL.Database(bytes);const genes=sql('SELECT gene_id id,symbol label FROM meta_gene ORDER BY symbol');const assays=sql('SELECT assay_id id,code label FROM meta_assay ORDER BY code');sql('SELECT v.value,t.name FROM features_metric_value v JOIN meta_metric t ON v.metric_id=t.metric_id LIMIT 1');choices(gene,genes,'All genes');choices(assay,assays,'All assays');gene.disabled=assay.disabled=false;update()}catch(e){if(id!==epoch)return;if(db){db.close();db=null}status.textContent='Could not open database: '+e.message}};
gene.onchange=assay.onchange=update;
load.onclick=()=>{if(!db)return;clear();try{const [where,p]=filters();rows=sql('SELECT g.symbol gene,u.subject_id,u.mouse_id,u.genotype,u.sex,u.cohort,u.dob,s.session_id,a.code assay,s.raw_uri,t.metric_id,t.name metric,t.unit,v.value'+joins+' JOIN features_metric_value v ON v.session_id=s.session_id JOIN meta_metric t ON t.metric_id=v.metric_id AND t.assay_id=s.assay_id'+where+' ORDER BY g.symbol,a.code,u.mouse_id,s.session_id,t.name',p);status.textContent=rows.length.toLocaleString()+' extracted metric values loaded';download.disabled=!rows.length;refreshTabs();const h=document.createElement('p');h.textContent='Preview (first 50 metric values). Raw recordings are not loaded.';out.append(h);const table=document.createElement('table');if(rows.length){const keys=['gene','mouse_id','genotype','sex','assay','metric','value','unit'];const head=table.createTHead().insertRow();for(const k of keys){const th=document.createElement('th');th.textContent=k;head.append(th)}const body=table.createTBody();for(const row of rows.slice(0,50)){const tr=body.insertRow();for(const k of keys)tr.insertCell().textContent=row[k]??''}out.append(table)}}catch(e){status.textContent='Could not load metrics: '+e.message}};
download.onclick=()=>{if(!rows.length)return;const keys=Object.keys(rows[0]);const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';const csv=[keys.map(quote).join(','),...rows.map(r=>keys.map(k=>quote(r[k])).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='SSPsyGene-metrics.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
})();
