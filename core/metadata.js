// FEDViz — core/metadata.js
function normalizedKeyPath(v){return String(v||'').trim().replace(/\\/g,'/').replace(/^\.\//,'').replace(/\.csv$/i,'').toLowerCase()}
// ZIP imports prepend the archive path to the full member path. Only remove
// that container prefix; arbitrary directory suffixes are not interchangeable.
function archiveRelativeKeyPath(path){
 const boundary=path.indexOf('.zip/');
 return boundary<0?'':path.slice(boundary+5);
}
function keyMatches(f,entries,recordings){
 const path=normalizedKeyPath(f.name),base=path.split('/').pop();
 const named=entries.filter(k=>k.filename).map(k=>({k,path:normalizedKeyPath(k.filename)}));
 const at=path=>named.filter(o=>o.path===path).map(o=>o.k);
 const recordingPath=r=>normalizedKeyPath(r.name);
 // A direct recording path takes precedence over an archive-relative alias.
 // A full internal path shared by multiple archives needs a qualified Key.
 function archiveHits(path,project=recordingPath,repeatedPath=false){
  const relative=archiveRelativeKeyPath(path);
  if(!relative.includes('/'))return [];
  const hits=at(relative);
  if(!hits.length)return [];
  const others=recordings.filter(r=>r!==f).map(project);
  if(others.includes(relative))return [];
  return others.some(p=>(!repeatedPath||p!==path)&&archiveRelativeKeyPath(p)===relative)?null:hits;
 }
 let hits=at(path);
 if(hits.length){
  if(path.includes('/')?recordings.filter(r=>recordingPath(r)===path).length>1:recordings.filter(r=>stem(r.name)===base).length>1)return null;
  return hits;
 }
 hits=archiveHits(path);
 if(hits===null||hits.length)return hits;
 // Fall back to a basename only when the Key deliberately has no directory.
 hits=at(base);
 if(hits.length){
  if(recordings.filter(r=>stem(r.name)===base).length>1)return null;
  return hits;
 }
 // BEAM daily exports append YYYYMMDDHH to a stable recording name.
 // Preserve a stable basename Key, but if it specifies a directory, keep it.
 if(isBeam(f)){
  const dailyPath=r=>recordingPath(r).replace(/_20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])$/,'');
  const stable=dailyPath(f);
  if(stable!==path){
   hits=at(stable);
   if(hits.length)return hits;
   hits=archiveHits(stable,dailyPath,true);
   if(hits===null||hits.length)return hits;
   hits=at(stable.split('/').pop());
   if(hits.length)return hits;
  }
 }
 const ids=entries.filter(k=>!k.filename&&(k.id||k.Mouse_ID));
 const token=k=>String(k.Mouse_ID||k.id||'').trim().toLowerCase();
 const known=[f.meta.Mouse_ID,f.meta.id].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
 hits=ids.filter(k=>known.includes(token(k)));if(hits.length)return hits;
 const parts=base.split(/[^a-z0-9]+/).filter(Boolean);
 return ids.filter(k=>{const id=token(k);if(!id)return false;const escaped=id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(?:^|[^a-z0-9])'+escaped+'(?:$|[^a-z0-9])','i').test(base)});
}
function match(f,recordings=files){if(!key.length)return;const hits=keyMatches(f,key,recordings);f.status=hits===null||hits.length>1?'Ambiguous':hits.length===1?'Matched':'Unmatched';if(hits?.length===1){const {filename,...meta}=hits[0];Object.assign(f.meta,meta);if(String(meta.Mouse_ID||meta.id||'').trim()){f.meta.Mouse_ID=String(meta.Mouse_ID||meta.id).trim();delete f.generatedMouseID}}}

function keyRow(r){let out={},canonical={exclude:'Exclude',id:'id',group:'Group',filename:'filename',file:'filename',mouseid:'Mouse_ID',sessiontype:'Session_type',sex:'Sex',genotype:'Genotype',strain:'Strain',weight5friday:'Weight5_Friday',weightbaseline:'Weight_Baseline',weightfinal:'Weight_Final',weightgain:'Weight_gain',weightgainpct:'Weight_gain_pct'};for(let [k,v] of Object.entries(r)){let n=norm(k);if(n&&v!=null&&String(v).trim())out[canonical[n]||k.replace(/\$/g,'').trim()]=String(v).trim()}return out}

// Prefer explicit identifiers. Strip only recognizable recording dates, task labels and FED device prefixes when a subject label remains.
function inferredMouseID(filename){
 const base=String(filename||'').split(/[\\/]/).pop().replace(/\.csv$/i,'');
 let id=base.replace(/(^|[_ -])(?:20\d{2}[-_]\d{2}[-_]\d{2}|20\d{6}|\d{6})(?=$|[_ -])/g,'$1').replace(/(^|[_ -])(?:FR1|PR1|PRexp|PR|ProgRev|Bandit\d*|FREE_FEED)(?=$|[_ -])/gi,'$1').replace(/[_ -]+$/,'').replace(/[_ -]{2,}/g,'_');
 const subject=id.replace(/^FED\d+[_ -]+/i,'');
 // A device number, date or run number alone is not a reliable animal identifier.
 if(subject&&/[a-z]/i.test(subject)&&/\d/.test(subject)&&!/^(?:WT|HET|KO|CTRL|HFD|CHOW|M|F)$/i.test(subject))return subject;
 return base;
}
function fillMissingMouseIDs(recordings){
 for(const f of recordings){
  if(String(f.meta.Mouse_ID||'').trim()&&f.meta.Mouse_ID!==f.generatedMouseID)continue;
  const explicit=String(f.meta.id||'').trim();
  // Restore explicit key IDs even when an older session marked the same value as generated.
  const hits=key.length?keyMatches(f,key,recordings):[];
  const keyID=hits?.length===1?String(hits[0].Mouse_ID||hits[0].id||'').trim():'';
  if(keyID||explicit){f.meta.Mouse_ID=keyID||explicit;delete f.generatedMouseID;continue}
  // Repeated IDs are expected across tasks. Cross-task matching rejects duplicates within a task.
  // Keep BEAM inference conservative: never concatenate generated IDs.
  const guess=inferredMouseID(f.name);
  f.meta.Mouse_ID=guess;f.generatedMouseID=guess;
 }
}

// One identity policy; callers explicitly choose whether inferred identities are acceptable.
function resolveMouseIdentity(f,{allowInferred=false}={}){
 const mouse=String(f.meta?.Mouse_ID||'').trim(),id=String(f.meta?.id||'').trim();
 if(mouse&&mouse!==f.generatedMouseID)return {id:mouse,provenance:'explicit'};
 if(id)return {id,provenance:'explicit'};
 if(mouse&&allowInferred)return {id:mouse,provenance:'inferred'};
 return {id:'',provenance:mouse?'inferred':'missing'};
}
