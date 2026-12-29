// Secondary groups share circular silhouettes; primary colors remain on the outline.
function secondaryCircleMarker(primary,index=0,options={}){
 const variant=Math.max(0,index)%4,white='#ffffff';
 const tint=c=>{if(!/^#[0-9a-f]{6}$/i.test(c))return '#d5d5d5';return '#'+[1,3,5].map(i=>Math.round((parseInt(c.slice(i,i+2),16)+255)/2).toString(16).padStart(2,'0')).join('')};
 const fill=variant===0?primary:variant===1?(Array.isArray(primary)?primary.map(tint):tint(primary)):white;
 return {...options,color:fill,symbol:variant===3?'circle-dot':'circle',line:{color:primary,width:variant===0?1:1.8}};
}
// Optional secondary-category overrides are scoped by metadata field.
const secondaryGroupColors=new Map();
function secondaryColorKey(h,column=gh){return JSON.stringify([column,h])}
function secondaryColor(h){return gh?secondaryGroupColors.get(secondaryColorKey(h)):undefined}
function restoreSecondaryColors(entries){secondaryGroupColors.clear();for(const item of Array.isArray(entries)?entries:[])if(Array.isArray(item)&&typeof item[0]==='string'&&/^#[0-9a-f]{6}$/i.test(item[1]))secondaryGroupColors.set(item[0],item[1])}
function seriesGroupColor(g,h){return secondaryColor(h)||color(g)}
function groupMarker(primary,h,index=0,options={}){const marker=secondaryCircleMarker(primary,index,options),over=secondaryColor(h);return over?{...marker,color:over,line:{...marker.line,color:primary}}:marker}
function groupDisplayCells(records,getFile=r=>r.f){
 const fs=records.map(getFile),primary=multiTask()||primaryGroupDisplay==='Bars',secondary=!!gh&&secondaryGroupDisplay==='Bars',groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh,'secondary');
 return (primary?groups:[null]).flatMap(g=>(secondary?hues:[null]).map(h=>{const a=records.filter(r=>(g===null||group(getFile(r),gx)===g)&&(h===null||group(getFile(r),gh,'secondary')===h));return {g,h,a,name:[g,h].filter(v=>v!==null).join(' | ')||'All',c:h!==null?(secondaryColor(h)||(g!==null?color(g):palette[hues.indexOf(h)%palette.length])):g!==null?color(g):'#8795a5'}})).filter(cell=>cell.a.length)
}
// Shared scatter traces preserve recording/mouse provenance for QC previews.
function scatterMarkerTrace({x,y,ids,idKey,name,marker,...options}){
 return {type:'scatter',mode:'markers',x,y,text:ids.map(id=>esc(id)),customdata:ids.map(id=>({[idKey]:id})),name,marker,...options};
}
function scatterFitTrace(x,fit,line,options={}){
 const lo=x.reduce((a,b)=>Math.min(a,b),Infinity),hi=x.reduce((a,b)=>Math.max(a,b),-Infinity);
 return {type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>fit.intercept+fit.slope*v),line,showlegend:false,...options};
}
// FEDViz — core/plotting.js
const groupJoins=[];
function rawGroupComponent(f,c){return String(c==='Task'&&multiTask()?recordingProtocol(f):c==='Session_type'?(String(f.meta[c]||f.sessionType||'').trim().toUpperCase()||'Unassigned'):f.meta[c]||'Unassigned')}
function rawGroupValue(f,col){return col?col.split(' ⊕ ').map(c=>rawGroupComponent(f,c)).join(' | '):'All'}
function joinScopeMatches(f,r){return !r.scopeField||rawGroupValue(f,r.scopeField)===r.scopeValue}
function joinedGroupComponent(f,col,raw){const rule=groupJoins.find(r=>r.field===col&&r.values.includes(raw)&&joinScopeMatches(f,r));return rule?rule.label:raw}
function joinedGroupValue(f,col){if(!col||!groupJoins.length)return rawGroupValue(f,col);const raw=rawGroupValue(f,col),whole=joinedGroupComponent(f,col,raw);if(whole!==raw||!col.includes(' ⊕ '))return whole;return col.split(' ⊕ ').map(c=>joinedGroupComponent(f,c,rawGroupComponent(f,c))).join(' | ')}
function overlappingJoin(a,b){return a.field===b.field&&(!a.scopeField||!b.scopeField||a.scopeField!==b.scopeField||a.scopeValue===b.scopeValue)&&[a.label,...a.values].some(v=>[b.label,...b.values].includes(v))}
function restoreGroupJoins(rules){groupJoins.length=0;for(const r of Array.isArray(rules)?rules:[]){if(!r||typeof r.field!=='string'||!r.field||typeof r.label!=='string'||!r.label.trim()||!Array.isArray(r.values)||r.values.some(v=>typeof v!=='string')||uniq(r.values).length<2||r.values.includes(r.label)||typeof r.scopeField!=='string'||typeof r.scopeValue!=='string'||r.field===r.scopeField)continue;const rule={field:r.field,scopeField:r.scopeField,scopeValue:r.scopeValue,values:uniq(r.values),label:r.label};if(!groupJoins.some(a=>overlappingJoin(a,rule)))groupJoins.push(rule)}}
function groupJoinsChanged(){crossDiscoveryCache.clear();savePreferences();rememberMetadata();refreshGroupPlots(true)}
function analysisGroupExportFields(f){return Object.fromEntries(uniq(groupJoins.map(r=>r.field)).map(c=>['Analysis_group_'+c,joinedGroupValue(f,c)]))}
function analysisGroupingMetadata(f){const out={...f.meta};for(const c of uniq(groupJoins.map(r=>r.field)))if(Object.hasOwn(out,c)||c.includes(' ⊕ '))Object.defineProperty(out,c,{value:joinedGroupValue(f,c),enumerable:true,writable:true,configurable:true});return out}
const group=(f,col,role=col===gx?'primary':'metadata')=>{const value=joinedGroupValue(f,col);return multiTask()&&role==='primary'&&col!=='Task'?recordingProtocol(f)+(col&&value!==recordingProtocol(f)?' | '+value:''):value},palette=['#38ad86','#819ffc','#c693e1','#8b6bab','#b78332','#587b85'],uniqueGroups=(fs,c,role)=>orderedGroups(defaultGroupOrder(fs,c,role),groupOrderKey(c,role)),section=(title,html)=>'<section><h2>'+esc(title)+'</h2>'+html+'</section>',btn=(label,id)=>'<button id="'+id+'">'+esc(label)+'</button>',plotDiv=id=>'<div class="plot" id="'+id+'"></div>',active=(includeHidden=false)=> (beamOnly()?beamSelectedCohort().recordings:selectedFiles()).filter(f=>!excludedFile(f)&&(includeHidden||!hiddenByGroup(f))),summary=f=>f.analysisValues||({filename:f.name,...f.meta,...f.m,...mealMetrics(f),...(isBandit(f)?{ChoiceHistory_AUC:choiceHistory(f.rows)?.auc??NaN}:{}),Weight:num(f.meta.Weight5_Friday),...(f.rl||{}),...Object.fromEntries(metadataMetrics().map(k=>[k,metadataNumber(f.meta[k])]))});
const groupOrders=new Map(),hiddenGroupFilters=new Map();
function groupFilterColumn(){return gx||(multiTask()?'Task':'')}
function groupFilterValue(f,column){return column==='Task'?recordingProtocol(f):group(f,column,'metadata')}
function hiddenByGroup(f){for(const [column,values] of hiddenGroupFilters)if(values.has(groupFilterValue(f,column))||(column!=='Task'&&groupJoins.length&&values.has(rawGroupValue(f,column))))return true;return false}
function setGroupVisible(column,value,visible){if(!hiddenGroupFilters.has(column))hiddenGroupFilters.set(column,new Set());const values=hiddenGroupFilters.get(column);if(visible)values.delete(value);else values.add(value);if(!values.size)hiddenGroupFilters.delete(column)}
function groupFiltersChanged(){crossDiscoveryCache.clear();savePreferences();rememberMetadata();refreshGroupPlots(true)}
function restoreGroupFilters(entries){hiddenGroupFilters.clear();for(const entry of Array.isArray(entries)?entries:[]){if(Array.isArray(entry)&&typeof entry[0]==='string'&&Array.isArray(entry[1]))for(const v of entry[1])if(typeof v==='string')setGroupVisible(entry[0],v,false)}}
function groupOrderKey(column,role=column===gx?'primary':'metadata'){return multiTask()&&role==='primary'? 'Multi-task:'+column:column}
function defaultGroupOrder(fs,c,role){return uniq(fs.map(f=>group(f,c,role))).sort((a,b)=>Number(/^(wt|ctrl|control|naive|naïve|niave)$/i.test(b))-Number(/^(wt|ctrl|control|naive|naïve|niave)$/i.test(a))||a.localeCompare(b))}
function orderedGroups(groups,column){const saved=groupOrders.get(column)||[];return [...saved.filter(g=>groups.includes(g)),...groups.filter(g=>!saved.includes(g))]}
function movedGroupOrder(groups,from,to){const out=[...groups];if(from===to||from<0||to<0||from>=out.length||to>=out.length)return out;out.splice(to,0,out.splice(from,1)[0]);return out}
function reorderPlotGroups(shown,from,to,column){
 if(from===to||column!==gx)return;
 const all=uniqueGroups(selectedFiles(),column),next=movedGroupOrder(shown,from,to);
 // Preserve default colors before the category positions change.
 for(const g of all)if(!Object.prototype.hasOwnProperty.call(colors,g))colors[g]=color(g);
 const present=new Set(shown);let i=0;
 groupOrders.set(groupOrderKey(column,'primary'),all.map(g=>present.has(g)?next[i++]:g));
 savePreferences();refreshGroupPlots(true);
}
// Keep the viewport and sidebar state stable during cosmetic group changes.
function refreshGroupPlots(reorder=false){
 resetColorLookup();
 const scroller=document.querySelector('.app-scroll'),body=$('body');
 const top=scroller?.scrollTop??0,left=scroller?.scrollLeft??0;
 const metricScroll=document.querySelector('#analysisFilters .metric-scroll');
 const metricTop=metricScroll?.scrollTop??0;
 const expanded=document.querySelector('#analysisFilters details')?.open;
 const oldMin=body.style.minHeight,oldAnchor=scroller?.style.overflowAnchor??'';
 if(scroller)scroller.style.overflowAnchor='none';
 body.style.minHeight=body.getBoundingClientRect().height+'px';
 const pending=[];
 const previous=groupPlotRefreshPending;groupPlotRefreshPending=pending;
 try{
  if(reorder){sidebar();const details=document.querySelector('#analysisFilters details');if(details&&expanded!==undefined)details.open=expanded;const list=document.querySelector('#analysisFilters .metric-scroll');if(list)list.scrollTop=metricTop;}
  dashboard();
 }finally{
  groupPlotRefreshPending=previous;
  if(scroller){scroller.scrollTop=top;scroller.scrollLeft=left}
  const settle=()=>{body.style.minHeight=oldMin;if(scroller){scroller.scrollTop=top;scroller.scrollLeft=left;scroller.style.overflowAnchor=oldAnchor}};
  Promise.allSettled(pending).then(settle);
 }
}
let groupPlotRefreshPending=null;
// Coalesce slider input and commit events for the lifetime of a rendered view.
function bindPlotSliderRedraw(slider,update,draw,initialDraw=true){
 let pending=0,lastDrawn;
 const redraw=()=>{pending=0;if(!slider.isConnected)return;const value=slider.value;if(value===lastDrawn)return;draw();lastDrawn=value};
 slider.oninput=()=>{update();if(!pending)pending=requestAnimationFrame(redraw)};
 slider.onchange=()=>{update();if(pending)cancelAnimationFrame(pending);redraw();savePreferences()};
 if(initialDraw)redraw();else lastDrawn=slider.value;
}

function plot(id,data,x,y,extra={},exportData=null){if(!data.some(t=>(t.x||t.y||[]).length)){ $(id).innerHTML='<p>No eligible observations for this view.</p>';return}plotWithCode(id,data,{height:370,margin:{l:75,r:30,t:25,b:85},font:{family:'Inter, Arial',color:'#21364c'},colorway:palette,legend:{orientation:'h',y:-.24},xaxis:{title:x,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:y,showline:true,showgrid:false,zeroline:false,automargin:true},...extra},{responsive:true,displayModeBar:false,displaylogo:false,toImageButtonOptions:{format:'png',scale:3,filename:'FED3_'+id},modeBarButtonsToAdd:[{name:'Download SVG',icon:Plotly.Icons.disk,click:gd=>Plotly.downloadImage(gd,{format:'svg',filename:'FED3_'+id+'_'+plotDownloadStamp()})}]},exportData)}

// Export the actual displayed trace values (including individual points, CIs and fits).
function pythonPlotCode(id,data,layout,observations=null){
 const py=v=>v===null||v===undefined||(typeof v==='number'&&!Number.isFinite(v))?'None':typeof v==='boolean'?(v?'True':'False'):typeof v==='number'?String(v):typeof v==='string'?JSON.stringify(v):Array.isArray(v)||ArrayBuffer.isView(v)?'['+Array.from(v,py).join(', ')+']':'{'+Object.entries(v).map(([k,x])=>py(k)+': '+py(x)).join(', ')+'}';
 const plain=v=>String(v?.text??v??'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
 const arr=v=>Array.isArray(v)||ArrayBuffer.isView(v),at=(v,i)=>arr(v)?v[i]:v;
 const css=v=>{if(typeof v!=='string')return null;const m=v.match(/^rgba?\(([^)]+)\)$/);if(!m)return v;const a=m[1].split(',').map(Number);return '#'+a.slice(0,3).map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join('')};
 const lines=['# FEDViz: '+id,'# pip install pandas matplotlib seaborn','import pandas as pd','import matplotlib.pyplot as plt','import seaborn as sns','','# Data used in the figure (one row per plotted point).','df = ['];
 const specs=[];
 data.forEach((t,i)=>{
  const x=t.x||[],y=t.y||[],n=Math.max(x.length||0,y.length||0);
  const mode=t.mode||'lines',kind=t.type==='bar'?'bar':t.type==='histogram'?'histogram':t.fill==='tonexty'?'band':mode.includes('lines')&&mode.includes('markers')?'line+points':mode.includes('markers')?'points':'line';
  const name=plain(t.name||t.legendgroup||''),color=css(at(t.marker?.color,0)||t.line?.color)||palette[i%palette.length];
  const invisible=kind==='line'&&t.line?.width===0;
  specs.push({kind,name,color,label:t.showlegend!==false&&!!name,alpha:t.opacity??(kind==='bar'?.45:1),width:t.line?.width??1.8,dash:({'dash':'--','dot':':','dashdot':'-.'})[t.line?.dash]||'-',marker:({'circle':'o','x':'x','diamond':'D','square':'s','triangle-up':'^'})[at(t.marker?.symbol,0)]||'o',size:t.marker?.size??8,pointAlpha:t.marker?.opacity??.7,horizontal:t.orientation==='h',invisible,fillAlpha:Number(String(t.fillcolor||'').match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/)?.[1]||.2),pattern:({'/':'/','x':'x','.':'.'})[t.marker?.pattern?.shape]||''});
  for(let j=0;j<n;j++){
   const row={trace:i,group:name,x:x[j]??null,y:y[j]??null};
   if(arr(t.text))row.subject=plain(t.text[j]);
   if(arr(t.customdata))row.n=t.customdata[j];
   if(arr(t.marker?.color))row.color=css(t.marker.color[j]);
   if(t.width!==undefined)row.width=at(t.width,j);
   if(t.marker?.line?.color!==undefined)row.edgecolor=css(at(t.marker.line.color,j));
   if(t.error_y?.visible!==false&&t.error_y?.array)row.ci=at(t.error_y.array,j);
   lines.push('    '+py(row)+',');
  }
 });
 lines.push(']','df = pd.DataFrame(df)');
 if(observations)lines.push('','# Original recording-level observations (not rounded).','observations = pd.DataFrame('+py(observations.rows)+')');
 lines.push('','# Plot settings — change these to customize the figure.','sns.set_theme(style="ticks", context="notebook")','fig, ax = plt.subplots(figsize=(6, 4))','');
 const sub=i=>'df[df["trace"] == '+i+']';
 specs.forEach((s,i)=>{
  if(s.invisible)return;
  lines.push('# '+(s.name||s.kind)+' (trace '+i+')','d = '+sub(i));
  const label=s.label?', label='+py(s.name):'',col='color='+py(s.color),pointColor=arr(data[i].marker?.color)?'d["color"].fillna('+py(s.color)+')':py(s.color),edgeColor=data[i].marker?.line?.color!==undefined?', edgecolor=d["edgecolor"].fillna('+py(s.color)+')':'';
  if(s.kind==='bar'){
   const width=data[i].width!==undefined?'d["width"]':String(Math.max(.1,1-(layout.bargap??.35)));
   let shift=0;if(layout.barmode==='group'&&s.horizontal){const bars=specs.filter(z=>z.kind==='bar'&&z.horizontal);shift=(bars.indexOf(s)-(bars.length-1)/2)*.35}
   if(s.horizontal&&shift){lines.push('positions = list(range(len(d)))','ax.barh([v + '+shift+' for v in positions], d["x"], height=0.35, '+col+', alpha='+s.alpha+label+')','ax.set_yticks(positions, d["y"])')}
   else lines.push(s.horizontal?'ax.barh(d["y"], d["x"], color='+pointColor+', alpha='+s.alpha+label+')':'ax.bar(d["x"], d["y"], width='+width+', color='+pointColor+', alpha='+s.alpha+', hatch='+py(s.pattern)+edgeColor+label+')');
   if(!s.horizontal&&data[i].error_y?.visible!==false&&data[i].error_y?.array)lines.push('ci = d.dropna(subset=["x", "y", "ci"])','if not ci.empty:','    ax.errorbar(ci["x"], ci["y"], yerr=ci["ci"], fmt="none", ecolor="gray", capsize=3, zorder=4)');
  }else if(s.kind==='band'&&i>0){
   lines.push('lower = '+sub(i-1),'ax.fill_between(d["x"].to_numpy(dtype=float), lower["y"].to_numpy(dtype=float), d["y"].to_numpy(dtype=float), color='+py(css(data[i].fillcolor)||s.color)+', alpha='+s.fillAlpha+', linewidth=0)');
  }else if(s.kind==='histogram'){
   lines.push('ax.hist(d["x"].dropna(), '+col+', alpha='+s.alpha+label+')');
  }else{
   if(s.kind!=='points')lines.push('ax.plot(d["x"], d["y"], '+col+', linewidth='+s.width+', linestyle='+py(s.dash)+', alpha='+s.alpha+label+')');
   if(s.kind!=='line')lines.push('ax.scatter(d["x"], d["y"], color='+pointColor+', marker='+py(s.marker)+', s='+Number(at(s.size,0)||8)**2+', alpha='+Number(at(s.pointAlpha,0)||.7)+(s.kind==='points'?label:'')+edgeColor+', zorder=3)');
  }
  lines.push('');
 });
 for(const shape of layout.shapes||[]){
  const color=py(css(shape.line?.color||shape.fillcolor)||'#999999'),style=py(({dash:'--',dot:':',dashdot:'-.'})[shape.line?.dash]||'-');
  if(shape.type==='rect'&&shape.yref==='paper'&&Number.isFinite(shape.x0)&&Number.isFinite(shape.x1))lines.push('ax.axvspan('+shape.x0+', '+shape.x1+', color='+color+', alpha='+(shape.opacity??.15)+', zorder=0)');
  if(shape.type==='line'&&shape.x0===shape.x1&&Number.isFinite(shape.x0))lines.push('ax.axvline('+shape.x0+', color='+color+', linestyle='+style+', linewidth='+(shape.line?.width??1)+')');
  else if(shape.type==='line'&&shape.y0===shape.y1&&Number.isFinite(shape.y0))lines.push('ax.axhline('+shape.y0+', color='+color+', linestyle='+style+', linewidth='+(shape.line?.width??1)+')');
 }
 for(const [axis,l] of [['x',layout.xaxis||{}],['y',layout.yaxis||{}]]){
  if(l.type==='log')lines.push('ax.set_'+axis+'scale("log")');
  if(l.title)lines.push('ax.set_'+axis+'label('+py(plain(l.title))+')');
  if(l.range?.length===2&&l.range.every(Number.isFinite))lines.push('ax.set_'+axis+'lim('+l.range.map(v=>l.type==='log'?10**v:v).join(', ')+')');
  if(l.tickvals?.length&&l.ticktext?.length===l.tickvals.length)lines.push('ax.set_'+axis+'ticks('+py(l.tickvals)+', '+py(l.ticktext.map(plain))+')');
 }
 if(layout.title)lines.push('ax.set_title('+py(plain(layout.title))+')');
 const anns=(layout.annotations||[]).filter(a=>a.text&&!a.showarrow);
 const paper=anns.filter(a=>a.xref==='paper'&&a.yref==='paper');if(paper.length)lines.push('ax.text(0.5, 1.02, '+py(paper.map(a=>plain(a.text)).join(' '))+', transform=ax.transAxes, ha="center", va="bottom", fontsize=9)');
 for(const a of anns.filter(a=>a.xref!=='paper'&&a.yref==='paper'&&Number.isFinite(a.x)&&Number.isFinite(a.y)))lines.push('ax.text('+a.x+', '+a.y+', '+py(plain(a.text))+', transform=ax.get_xaxis_transform(), ha="center", fontsize=9)');
 if(specs.some(s=>s.label))lines.push('ax.legend(frameon=False)');
 lines.push('sns.despine(ax=ax)','fig.tight_layout()','# fig.savefig("'+id.replace(/[^a-z0-9_-]/gi,'_')+'.pdf", bbox_inches="tight")','plt.show()','');
 return lines.join('\n');
}
// Export observation-level tables for categorical and paired plots, not rendering traces.
function observationPlotCode(id,info,layout){
 const py=v=>v===null||v===undefined||(typeof v==='number'&&!Number.isFinite(v))?'None':typeof v==='number'?String(v):typeof v==='boolean'?(v?'True':'False'):JSON.stringify(String(v));
 const list=values=>'['+values.map(py).join(', ')+']';
 if(info.heatmap)return ['# FEDViz: '+id,'# pip install matplotlib numpy','import matplotlib.pyplot as plt','from matplotlib.colors import LinearSegmentedColormap','import numpy as np','',
  'activity = np.array(['+info.heatmap.map(list).join(',\n')+'], dtype=float)',
  'cmap = LinearSegmentedColormap.from_list("FEDViz", '+list(info.colorscale)+')',
  'fig, ax = plt.subplots()', 'image = ax.imshow(activity, aspect="auto", interpolation="nearest", extent=(-0.5, 23.5, len(activity)+0.5, 0.5), vmin=0, vmax=100, cmap=cmap)',
  'ax.set(xlabel="ZT (h)", ylabel="Recording day")','ax.set_xticks([0, 6, 12, 18])','fig.colorbar(image, ax=ax, label='+py(info.label)+')','fig.tight_layout()','plt.show()',''].join('\n');
 const plain=v=>String(v?.text??v??'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
 const ungrouped=info.rows.every(r=>!r.group||r.group==='Unassigned'||r.group==='All');
 const columns=['filename',...(!ungrouped?['group']:[]),...(info.paired?['phase']:[]),...(info.daily?['day','hours']:[]),'value'];
 if(info.secondary&&info.rows.some(r=>r[info.secondary]&&r[info.secondary]!=='Unassigned'&&r[info.secondary]!=='All'))columns.push(info.secondary);
 const metric=plain(info.label||layout.yaxis?.title)||'value';
 const metricColumn=columns.filter(k=>k!=='value').includes(metric)?metric+' (value)':metric;
 const headers=columns.map(k=>k==='value'?metricColumn:k);
 const lines=['# FEDViz: '+id,'import pandas as pd','import matplotlib.pyplot as plt','import seaborn as sns','','df = [','    # '+headers.join(', ').replace(/[\r\n]+/g,' ')];
 for(const row of info.rows)lines.push('    ('+columns.map(k=>k==='value'&&Number.isFinite(row[k])&&!info.daily?row[k].toFixed(2):py(row[k])).join(', ')+'),');
 lines.push(']','df = pd.DataFrame(df, columns='+list(headers)+')','','sns.set_theme(style="ticks")','fig, ax = plt.subplots(figsize=(6, 4))');
 if(info.daily){
  if(ungrouped){lines.push('sns.barplot(data=df, x="day", y='+py(metricColumn)+', color='+py(info.colors[0]||'#38ad86')+', errorbar="se", capsize=0.08, alpha=0.75, ax=ax)');if(info.showRaw)lines.push('sns.stripplot(data=df, x="day", y='+py(metricColumn)+', color="gray", alpha=0.5, ax=ax)')}
  else {lines.push('order = '+list(info.groups),'colors = '+list(info.colors),'sns.barplot(data=df, x="day", y='+py(metricColumn)+', hue="group", hue_order=order, palette=colors, errorbar="se", capsize=0.08, alpha=0.75, ax=ax)');if(info.showRaw)lines.push('sns.stripplot(data=df, x="day", y='+py(metricColumn)+', hue="group", hue_order=order, palette=colors, dodge=True, legend=False, alpha=0.5, ax=ax)')}
 }else if(ungrouped&&info.paired){
  lines.push('order = ["Day", "Night"]','sns.barplot(data=df, x="phase", y='+py(metricColumn)+', order=order, color='+py(info.colors[0]||'#38ad86')+', errorbar=None, alpha=0.45, ax=ax)','sns.lineplot(data=df, x="phase", y='+py(metricColumn)+', units="filename", estimator=None, color="gray", marker="o", linewidth=0.6, alpha=0.5, sort=False, ax=ax)');
 }else if(ungrouped){
  lines.push('sns.barplot(data=df, y='+py(metricColumn)+', color='+py(info.colors[0]||'#38ad86')+', errorbar=None, alpha=0.45, ax=ax)','sns.stripplot(data=df, y='+py(metricColumn)+', color="gray", alpha=0.5, jitter=0.15, ax=ax)','ax.set_xticks([])');
 }else if(info.paired){
  const order=info.groups.flatMap(g=>['Day','Night'].map(p=>g+' | '+p));
  const colors=info.groups.flatMap((g,i)=>[info.colors[i],info.colors[i]]);
  lines.push('df["condition"] = df["group"] + " | " + df["phase"]','order = '+list(order),'colors = '+list(colors),'sns.barplot(data=df, x="condition", y='+py(metricColumn)+', order=order, hue="condition", palette=colors, legend=False, errorbar=None, alpha=0.45, ax=ax)','sns.lineplot(data=df, x="condition", y='+py(metricColumn)+', units="filename", estimator=None, hue="group", palette='+list(info.colors)+', marker="o", linewidth=0.6, alpha=0.5, legend=False, sort=False, ax=ax)');
 }else{
  lines.push('order = '+list(info.groups),'colors = '+list(info.colors),'sns.barplot(data=df, x="group", y='+py(metricColumn)+', order=order, hue="group", palette=colors, legend=False, errorbar=None, alpha=0.45, ax=ax)');
  lines.push('sns.stripplot(data=df, x="group", y='+py(metricColumn)+', order=order, color="gray", alpha=0.5, jitter=0.15, ax=ax)');
 }
 lines.push('ax.set_xlabel("")','ax.set_ylabel('+py(plain(info.label||layout.yaxis?.title))+')');
 if(layout.yaxis?.range?.length===2&&layout.yaxis.range.every(Number.isFinite))lines.push('ax.set_ylim('+layout.yaxis.range.join(', ')+')');
 for(const sh of layout.shapes||[])if(sh.type==='line'&&sh.y0===sh.y1&&Number.isFinite(sh.y0))lines.push('ax.axhline('+sh.y0+', color="gray", linestyle="--", linewidth=1)');
 const notes=(layout.annotations||[]).filter(a=>a.xref==='paper'&&a.yref==='paper'&&a.text).map(a=>plain(a.text));if(notes.length)lines.push('ax.set_title('+py(notes.join(' '))+', fontsize=10)');
 lines.push('sns.despine()','fig.tight_layout()','plt.show()','');return lines.join('\n');
}
// One secondary-group legend per visual row of bar plots, including responsive layouts.
let barLegendFrame=0;
function scheduleBarRowLegends(){
 if(barLegendFrame)return;
 barLegendFrame=requestAnimationFrame(()=>{
  barLegendFrame=0;
  const plots=[...document.querySelectorAll('#body .plot[data-bar-row-legend]')].filter(el=>el._fullLayout&&el.getClientRects().length);
  const rows=[];
  for(const el of plots){
   const rect=el.getBoundingClientRect(),parent=el.closest('.dashboard-grid,.pr-overview,.bandit-overview,.meal-plots,.dynamics-grid')||el.parentElement;
   let row=rows.find(r=>r.parent===parent&&Math.abs(r.top-rect.top)<8);
   if(!row){row={parent,top:rect.top,plots:[]};rows.push(row)}
   row.plots.push({el,left:rect.left});
  }
  for(const row of rows){
   row.plots.sort((a,b)=>a.left-b.left);
   for(const {el} of row.plots){
    const show=el===row.plots.at(-1).el;
    if(el._fullLayout.showlegend!==show)Plotly.relayout(el,{showlegend:show});
   }
  }
 });
}
window.addEventListener('resize',scheduleBarRowLegends);
const plotCodeRequests=new WeakMap();
function plotWithCode(id,data,layout,config={},exportData=null,{nativeLegend=false}={}){
 const el=typeof id==='string'?$(id):id;
 if(!el)return;
 const token={};plotCodeRequests.set(el,token);
 const barLegend=!nativeLegend&&data.some(t=>t.type==='bar')&&data.some(t=>t.showlegend===true&&t.mode==='markers')&&!!(gx||gh);
 if(barLegend){el.dataset.barRowLegend='';layout={...layout,legend:{...layout.legend,orientation:'v',x:1.02,xanchor:'left',y:1,yanchor:'top'},showlegend:true}}
 else delete el.dataset.barRowLegend;
 const existing=el.querySelector('.fed-plot-code');if(existing)existing.remove();
 const result=(el._fullLayout?Plotly.react:Plotly.newPlot)(el,data,layout,{...config,displayModeBar:false});
 if(groupPlotRefreshPending)groupPlotRefreshPending.push(Promise.resolve(result));
 Promise.resolve(result).then(()=>{
  if(!el.isConnected||plotCodeRequests.get(el)!==token)return;
  if(barLegend)scheduleBarRowLegends();
  
  const button=document.createElement('button');button.type='button';button.className='fed-plot-code';button.textContent='Export plot code';button.title='Download Python script with the plotted dataframe and code';
  button.onclick=()=>{const script=exportData?.traceFaithful?pythonPlotCode(el.id,data,layout,exportData):exportData?observationPlotCode(el.id,exportData,layout):pythonPlotCode(el.id,data,layout),blob=new Blob([script],{type:'text/x-python;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FEDViz_'+String(el.id).replace(/[^a-z0-9_-]/gi,'_')+'_'+plotDownloadStamp()+'.py';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  el.append(button);
  if(el._fedInspectHandler&&el.removeListener)el.removeListener('plotly_click',el._fedInspectHandler);
  // Only Plotly's click event opens the full QC preview (a tap on touch screens).
  el._fedInspectHandler=ev=>{const point=ev.points?.find(p=>typeof p.customdata?.fedRecording==='string'),name=point?.customdata?.fedRecording;if(typeof name==='string'){if(point.customdata.clusterMetric&&typeof el._fedMetricInspector==='function')el._fedMetricInspector(point.customdata);else inspectRecordingPoint(name)}};
  if(data.some(t=>Array.isArray(t.customdata)&&t.customdata.some(v=>v&&typeof v.fedRecording==='string')))el.on?.('plotly_click',el._fedInspectHandler);
 }).catch(err=>console.error('Plot rendering failed',err));
 return result;
}

 // Label synthetic figures in the plot itself, including direct QC and upload
 // previews and image exports. The demo flag is also restored from .viz files.
 function syntheticPlotLayout(layout={}){
  const annotations=(layout.annotations||[]).filter(a=>a.name!=='fedviz-synthetic-label');
  if(!demoMode)return {...layout,annotations};
  return {...layout,annotations:[...annotations,{name:'fedviz-synthetic-label',text:'Synthetic data',xref:'paper',yref:'paper',x:1,y:1,xanchor:'right',yanchor:'top',xshift:-4,yshift:-3,showarrow:false,font:{size:10,color:'#888888'},opacity:.85}]};
 }
 // Reserve a small readout above the plot; hover never opens the inspector.
 function bindQuietHover(node){
  if(!node?.on)return;
  if(node._fedQuietHover&&node.removeListener){node.removeListener('plotly_hover',node._fedQuietHover);node.removeListener('plotly_unhover',node._fedQuietUnhover)}
  let note=node._fedHoverNote;
  if(!note?.isConnected){note=document.createElement('div');note.className='fed-hover-note';note.setAttribute('aria-live','off');node.append(note);node._fedHoverNote=note}
  const layout=node._fullLayout,stats=(layout?.annotations||[]).some(a=>a.xref==='paper'&&a.yref==='paper'&&a.y===1&&/Welch|ANOVA|p\s*[=<]/i.test(String(a.text||'')));
  // Reserve the readout below the statistical line, above the data rectangle.
  const inPlot=stats&&layout._size?.t>=24;
  // Keep the readout inside its plot: sibling notes become unintended grid cells.
  node.append(note);note.classList.add('fed-hover-inplot');node.classList.toggle('fed-hover-above',!inPlot);
  note.style.top=inPlot?(layout._size.t-17)+'px':'-18px';note.style.left=inPlot?layout._size.l+'px':'0';note.style.width=inPlot?layout._size.w+'px':'100%';
  const fmt=v=>typeof v==='number'&&finite(v)?Number(v.toPrecision(4)).toString():String(v??'');
  node._fedQuietHover=ev=>{
   const p=ev.points?.[0];if(!p)return;
   const name=p.customdata?.fedRecording,f=typeof name==='string'?(files.find(r=>r.name===name)||(beamOnly()?beamSelectedCohort().recordings.find(r=>r.name===name):null)):null;
   const id=f?String(f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop().replace(/\.csv$/i,'')):String(p.customdata?.mouseID||'');
   if(id){const cell=p.customdata;note.textContent=id+(cell?.clusterMetric?(finite(cell.raw)?' · '+cell.metric+': '+fmt(cell.raw):''):(finite(p.y)?' · '+fmt(p.y):''));return}
   if(node.id==='selectionDurationHistogram'&&Array.isArray(p.customdata)){note.textContent=fmt(p.customdata[0])+'–'+fmt(p.customdata[1])+' · '+fmt(p.y)+' files';return}
   const trace=p.data||{},label=trace.name&&!/^trace \d+$/.test(trace.name)?trace.name:'';
   note.textContent=[label,fmt(p.x),fmt(p.y)].filter(Boolean).join(' · ');
  };
  node._fedQuietUnhover=()=>{if(!node._fedTouchState?.keep)note.textContent=''};
  note.textContent='';
  node.on('plotly_hover',node._fedQuietHover);node.on('plotly_unhover',node._fedQuietUnhover);
  bindTouchExplore(node);
 }
 // Use Plotly's calculated axis coordinates, not the raw data scale.
 function touchObservation(node,x,y,radius=30){
  const rect=node.getBoundingClientRect(),layout=node._fullLayout;let best=null,dist=radius*radius;
  if(!layout)return null;
  for(const [i,trace] of (node._fullData||[]).entries()){
   if(trace.visible!==true||!['scatter','scattergl'].includes(trace.type)||!trace.customdata?.some(v=>v?.fedRecording||v?.mouseID))continue;
   const xa=layout[(trace.xaxis||'x').replace('x','xaxis')],ya=layout[(trace.yaxis||'y').replace('y','yaxis')];
   if(!xa||!ya)continue;
   for(const c of node.calcdata?.[i]||[]){
    const j=c.i??c.index;if(!Number.isInteger(j))continue;
    const customdata=trace.customdata[j];if(!customdata?.fedRecording&&!customdata?.mouseID)continue;
    const px=rect.left+xa._offset+xa.c2p(c.x),py=rect.top+ya._offset+ya.c2p(c.y);
    if(!finite(px)||!finite(py)||px<rect.left+xa._offset||px>rect.left+xa._offset+xa._length||py<rect.top+ya._offset||py>rect.top+ya._offset+ya._length)continue;
    const d=(px-x)**2+(py-y)**2;if(d<=dist){dist=d;best={data:trace,customdata,x:trace.x[j],y:trace.y[j],px:px-rect.left,py:py-rect.top}}
   }
  }
  return best;
 }
 function bindTouchExplore(node){
  const enabled=(node._fullData||[]).some(t=>t.customdata?.some(v=>v?.fedRecording||v?.mouseID));
  node.classList.toggle('fed-touch-explore',enabled);node.querySelector('.fed-touch-ring')?.remove();
  if(node._fedTouchBound)return;
  node._fedTouchBound=true;
  const state=node._fedTouchState={id:null,keep:false,dragged:false};
  const consume=e=>{if(e.cancelable)e.preventDefault();e.stopImmediatePropagation()};
  const update=t=>{const point=touchObservation(node,t.clientX,t.clientY);if(point){state.point=point;node._fedQuietHover?.({points:[point]});let ring=node.querySelector('.fed-touch-ring');if(!ring){ring=document.createElement('span');ring.className='fed-touch-ring';ring.setAttribute('aria-hidden','true');node.append(ring)}ring.style.left=point.px+'px';ring.style.top=point.py+'px'}return point};
  node.addEventListener('touchstart',e=>{
   if(!node.classList.contains('fed-touch-explore')||e.touches.length!==1||!e.target.closest('.draglayer .nsewdrag'))return;
   const t=e.changedTouches[0];Object.assign(state,{id:t.identifier,x:t.clientX,y:t.clientY,dragged:false,keep:true,point:null});consume(e);update(t);
  },{capture:true,passive:false});
  node.addEventListener('touchmove',e=>{
   const t=Array.from(e.changedTouches).find(t=>t.identifier===state.id);if(!t)return;
   consume(e);if(e.touches.length!==1||Math.hypot(t.clientX-state.x,t.clientY-state.y)>8)state.dragged=true;update(t);
  },{capture:true,passive:false});
  node.addEventListener('touchend',e=>{
   const t=Array.from(e.changedTouches).find(t=>t.identifier===state.id);if(!t)return;
   consume(e);const point=update(t);const tap=!state.dragged&&Math.hypot(t.clientX-state.x,t.clientY-state.y)<=8;state.id=null;
   if(tap&&point?.customdata?.fedRecording)inspectRecordingPoint(point.customdata.fedRecording);
  },{capture:true,passive:false});
  node.addEventListener('touchcancel',e=>{if(state.id===null)return;consume(e);state.id=null;state.dragged=true},{capture:true,passive:false});
  node.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){state.keep=false;node.querySelector('.fed-touch-ring')?.remove()}},{passive:true});
 }
 for(const method of ['newPlot','react']){
  const original=Plotly[method];
  Plotly[method]=function(el,data,layout,config){
   const locked=syntheticPlotLayout(layout);if((locked.annotations||[]).some(a=>a.xref==='paper'&&a.yref==='paper'&&a.y===1&&/Welch|ANOVA|p\s*[=<]/i.test(String(a.text||'')))){locked.margin={...locked.margin,t:Math.max(locked.margin?.t||0,58)};locked.annotations=locked.annotations.map(a=>a.xref==='paper'&&a.yref==='paper'&&a.y===1&&a.name!=='fedviz-synthetic-label'?{...a,yshift:Math.max(a.yshift||0,23)}:a)}const zoomable=(typeof el==='string'?el:el?.id)==='selectionRawPlot';if(!zoomable){locked.dragmode=false;for(const k of Object.keys(locked))if(/^[xy]axis\d*$/.test(k))locked[k]={...locked[k],fixedrange:true};for(const k of ['xaxis','yaxis'])locked[k]={...locked[k],fixedrange:true};}const quietData=data.map(t=>({...t,hoverinfo:t.hoverinfo==='skip'?'skip':'none',hovertemplate:null}));const result=original.call(this,el,quietData,locked,{...config,scrollZoom:false,doubleClick:zoomable?'reset+autosize':false});Promise.resolve(result).then(gd=>{const node=gd&&gd.nodeType===1?gd:typeof el==='string'?document.getElementById(el):el;if(node?.isConnected){bindPlotMetricHelp(node,node.dataset.helpMetric,node.dataset.helpXMetric,node.dataset.helpContext);bindQuietHover(node)}}).catch(()=>{});return result;
  };
 }

// Clock-time dark phases, clipped to the observed time window.
function previewNightShapes(start,end,unit=3600000){
 const H=3600000,shapes=[];if(!finite(start)||!finite(end)||end<=start)return shapes;
 const day=Math.floor(start/(24*H))*24*H;
 for(let t=day+(circLightsOff-24)*H;t<end&&shapes.length<3660;t+=24*H){
  const lo=Math.max(start,t),hi=Math.min(end,t+12*H);
  if(hi>lo)shapes.push({type:'rect',xref:'x',yref:'paper',x0:(lo-start)/unit,x1:(hi-start)/unit,y0:0,y1:1,fillcolor:'#888888',opacity:.16,line:{width:0},layer:'below'});
 }return shapes;
}
// Within-recording reference: constant average pellet rate or sample mean activity.
function previewMeanTrace(end,value,name){
 return {type:'scatter',mode:'lines',x:[0,end],y:name==='Mean pellet rate'?[0,value]:[value,value],name,line:{color:'#9299a5',dash:'dash',width:1.3},hovertemplate:name+'<extra></extra>',showlegend:false};
}
function inspectorReference(panel,text){if(!text)return;const note=document.createElement('div');note.className='inspector-reference';note.textContent=text;panel.append(note)}
function inspectRecordingPoint(name){
 const f=files.find(r=>r.name===name)||(beamOnly()?beamSelectedCohort().recordings.find(r=>r.name===name):null);if(!f)return;
 const dialog=$('recordingInspector'),panel=$('recordingInspectorPlot');
 dialog.classList.remove('metric-inspector');
 $('recordingInspectorTitle').textContent=f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop();
 for(const p of panel.querySelectorAll('.js-plotly-plot'))Plotly.purge(p);panel.replaceChildren();
 if(!dialog.open)dialog.showModal();
 // Match the analyzed window, including any incomplete-block trimming.
 const selected=sliceFile(f,false),rows=selected.rows;
 if(isBandit(f)||isPR1(f)){
  const p=profile(selected),node=document.createElement('div');panel.append(node);
  if(isBandit(f)){
   inspectorReference(panel,p.trials+' trials · '+p.switches+' switches');
   banditQCPlot(f,node,true,rows);
  }else{
   inspectorReference(panel,completedPRRuns(rows).length+' completed runs · '+rows.filter(r=>r.e==='Pellet').length+' pellets');
   prQCPlot(f,node,Math.max(0.01,p.minutes/60||0),true,rows);
  }
  const warnings=investigationWarnings(f);if(warnings.length){const note=document.createElement('div');note.className='inspector-qc-warnings';note.textContent=warnings.map(w=>w[0]+': '+w[1]).join(' · ');panel.append(note)}
  return;
 }
 const a=qcSlice(f).rows.filter(r=>finite(r.t)),beam=isBeam(f);
 if(!a.length){panel.textContent='No valid timestamps.';return}
 const start=a.reduce((m,r)=>Math.min(m,r.t),Infinity),span=a.reduce((m,r)=>Math.max(m,r.t),start)-start,unit=span>48*3600000?86400000:3600000;
 const x=[],y=[],jams=[],jamY=[],shapes=[];let count=0,prev=null;
 for(const r of a){
  const t=(r.t-start)/unit;
  if(prev!==null&&r.t-prev>28800000){shapes.push({type:'rect',xref:'x',yref:'paper',x0:(prev-start)/unit,x1:t,y0:0,y1:1,fillcolor:'rgba(220,150,55,.23)',line:{width:0},layer:'below'});x.push(t);y.push(null)}
  if(r.e==='Pellet')count++;
  const v=beam?(finite(r.activity)?r.activity*100:null):count;
  x.push(t);y.push(v);
  if(!beam&&finite(r.mt)&&r.mt>50){jams.push(t);jamY.push(v)}
  prev=r.t;
 }
 const traces=[{type:'scatter',mode:'lines',x,y,line:{color:'#7796bb',width:2,shape:beam?'linear':'hv'},name:beam?'Activity':'Pellets',showlegend:false,connectgaps:false}];
 if(jams.length)traces.push({type:'scatter',mode:'markers',x:jams,y:jamY,name:'Potential jam',marker:{color:'#d66b6b',size:8,symbol:'diamond'},hovertemplate:'Potential pellet jam<extra></extra>'});
 if(shapes.length)traces.push({type:'scatter',mode:'markers',x:[null],y:[null],name:'Gap >8 h',marker:{color:'#dca037',symbol:'square',size:9}});
 const gapCount=shapes.length;shapes.unshift(...previewNightShapes(start,start+span,unit));
 const reference=beam?mean(a.map(r=>r.activity).filter(finite))*100:count;
 const hasReference=span>0&&finite(reference);
 if(hasReference)traces.unshift({...previewMeanTrace(span/unit,reference,beam?'Mean activity':'Mean pellet rate'),name:beam?'Mean activity':'Average pellet rate',showlegend:true});
 const node=document.createElement('div');panel.append(node);
 Plotly.newPlot(node,traces,{height:190,margin:{l:48,r:10,t:22,b:35},showlegend:!!(hasReference||jams.length||gapCount),legend:{orientation:'h',x:1,xanchor:'right',y:1.02,yanchor:'bottom',bgcolor:'rgba(0,0,0,0)',font:{size:9,color:'#9299a5'}},xaxis:{title:unit===86400000?'Days':'Hours',showgrid:false},yaxis:{title:beam?'Activity (%)':'Pellets',rangemode:'tozero',showgrid:false},shapes,font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
 if(f.beamSources)inspectorReference(panel,f.beamSources.length+' source files: '+f.beamSources.join(' · '));
 const warnings=investigationWarnings(f);if(warnings.length){const note=document.createElement('div');note.className='inspector-qc-warnings';note.textContent=warnings.map(w=>w[0]+': '+w[1]).join(' · ');panel.append(note)}
}

// Use a single sample size when coverage is constant across plotted bins.
function sampleSizeLabel(counts){const lo=Math.min(...counts),hi=Math.max(...counts);return lo===hi?String(lo):lo+'–'+hi}
