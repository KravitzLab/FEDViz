// FEDViz — core/sidebar.js
const metricSidebarUi={search:'',closed:new Set()};
function sidebar(){
 const analysis=view==='Analysis'||view==='Correlational analyses'||view==='PCA'||view==='Circadian'||view==='Daily Analysis'||view==='Meal analysis'||view==='Learning'||view==='Reinforcement Learning'||view==='Meal Initiation'||view==='Stats',qcTab=view==='Quality Control';
 document.querySelectorAll('#plotSidebarOptions > .field').forEach(el=>el.style.display=analysis?'':'none');
 if(view==='Cross-task'){$('analysisFilters').replaceChildren();return}if(!analysis){$('analysisFilters').innerHTML=qcTab?exclusionPanel():'';if(qcTab){$('analysisFilters').insertAdjacentHTML('afterbegin','<section id="qcSidebarControls" aria-label="Quality control thresholds"></section>');bindExclusions()}return}
 if(multiTask()){if(gx==='Task')gx='';if(gh==='Task')gh=''}let c=multiTask()?cols().filter(k=>k!=='Task'):cols();for(let [id,val,set] of [['plotQuickGroup',gx,v=>{gx=v;autoGroup=false}],['plotQuickGroupSecond',gh,v=>{gh=v;autoSex=false}]]){let el=$(id);el.innerHTML=opts(uniq(['',...c,...(val?[val]:[])]),val);el.options[0].textContent=id==='plotQuickGroup'?(multiTask()?'Task only':beamOnly()?'All mice':'All recordings'):'None';el.onchange=()=>{set(el.value);render()}}
 for(const [id,value,set] of [['primaryGroupDisplay',primaryGroupDisplay,v=>primaryGroupDisplay=v],['secondaryGroupDisplay',secondaryGroupDisplay,v=>secondaryGroupDisplay=v]]){const el=$(id);const disabled=['Stats','PCA','Correlational analyses'].includes(view)||(id==='primaryGroupDisplay'?!gx:!gh);el.title=disabled?'Not applicable to this view or grouping':'Bar: separate group means. Marker: combine bars and distinguish individual recordings. Time-series lines stay separate.';el.querySelectorAll('button').forEach(button=>{button.disabled=disabled;button.setAttribute('aria-pressed',String(button.dataset.mode===value));button.onclick=()=>{if(button.getAttribute('aria-pressed')==='true')return;set(button.dataset.mode);el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));savePreferences();refreshGroupPlots()}})}
const stats=view==='Stats',showMetrics=!['Reinforcement Learning','Meal Initiation'].includes(view);
const units=selectedAnalysisUnits(),groups=uniqueGroups(units,gx),includedUnits=analyzed(),column=groupFilterColumn(),values=groups.map(g=>groupFilterValue(units.find(f=>group(f,gx)===g),column));
let names=stats?statsMetricNames():showMetrics?availableMetricNames():[],prefKey=metricPreferenceKey();if(!Array.isArray(metricPrefs[prefKey]))metricPrefs[prefKey]=protocolDefaults(prefKey);picked=[...metricPrefs[prefKey]];
names=[...defaultMetrics.filter(m=>names.includes(m)),...names.filter(m=>!defaultMetrics.includes(m))];if(multiTask()&&!stats)names=uniq([...names,...corePlotMetrics]);
const selected=()=>stats?names.filter(statsMetricVisible):(metricPrefs[prefKey]||picked),compatible=m=>stats||multiTaskMetricCompatible(m);
const applySelection=next=>{if(stats)setStatsMetricSelection(names,next);else{picked=next;metricPrefs[prefKey]=[...picked]}savePreferences();dashboard()};
const metricsContext={selected,compatible,applySelection,defaults:()=>stats?names:protocolDefaults(prefKey)};
$('analysisFilters').innerHTML='<section class="permanent-colors" aria-label="Group Order and Color"><div class="permanent-colors-title">Group colors · included n</div><div class="fed-group-selection-controls"><button type="button" id="groupSelectAll">Select all</button><button type="button" id="groupSelectNone">Select none</button></div><small class="fed-group-filter-summary">'+(hiddenGroupFilters.size?esc([...hiddenGroupFilters].map(([k,v])=>(k||'All groups')+': '+v.size+' hidden').join(' · ')):'')+'</small>'+groups.map((g,i)=>{const enabled=!hiddenGroupFilters.get(column)?.has(values[i]);return '<div class="fed-color-row'+(enabled?'':' group-hidden')+'" data-group-order="'+i+'"><span class="fed-order-handle" draggable="false" tabindex="'+(groups.length>1?'0':'-1')+'" role="button" aria-label="Move '+esc(g)+'; use Up or Down arrow keys" title="Drag to reorder groups">⠿</span><button type="button" class="fed-color-swatch" data-color="'+i+'" style="--swatch:'+esc(color(g))+'" aria-label="Change color for '+esc(g)+'" aria-expanded="false"></button><label class="fed-group-toggle"><input type="checkbox" data-group-visible="'+i+'" '+(enabled?'checked':'')+' aria-label="Include '+esc(g)+' in analyses"><span class="fed-order-label">'+esc(g)+'</span></label><small class="group-count" title="Included after QC and filters">n='+includedUnits.filter(f=>group(f,gx)===g).length+'</small></div>'}).join('')+'</section>'+secondaryColorPanel(units)+groupJoinPanel()+(showMetrics?'<details open><summary>Metrics <span id="metricSelectedCount"></span> <a href="#metricDefinitionsDialog" id="metricDefinitionsLink" class="metric-definitions-link">Definitions</a></summary><div class="metric-display-controls"><input id="metricSearch" type="search" placeholder="Search metrics…" aria-label="Search metrics"><button type="button" id="metricDefaults">'+(stats?'All metrics':'Defaults')+'</button></div><div class="metric-scroll">'+(view==='Daily Analysis'?'<label><input type="checkbox" checked disabled> Recording duration (hours)</label>':'')+metricCategoryMarkup(names,selected(),compatible)+'</div></details>':'');
$('groupSelectAll').onclick=()=>{hiddenGroupFilters.clear();groupFiltersChanged();$('groupSelectAll')?.focus({preventScroll:true})};$('groupSelectNone').onclick=()=>{values.forEach(v=>setGroupVisible(column,v,false));groupFiltersChanged();$('groupSelectNone')?.focus({preventScroll:true})};
document.querySelectorAll('[data-group-visible]').forEach(el=>el.onchange=()=>{const i=Number(el.dataset.groupVisible);setGroupVisible(column,values[i],el.checked);groupFiltersChanged();document.querySelector('[data-group-visible="'+i+'"]')?.focus({preventScroll:true})});
if(showMetrics){bindMetricSearch(names,metricsContext);$('metricDefinitionsLink').onclick=e=>{e.preventDefault();e.stopPropagation();showMetricDefinitions()};document.querySelectorAll('[data-met]').forEach(el=>el.onchange=()=>{let m=names[el.dataset.met],previous=selected();applySelection(el.checked?uniq([...previous,m]):previous.filter(v=>v!==m));updateMetricSelectedCount(names,metricsContext)})}
document.querySelectorAll('[data-color]').forEach(el=>el.onclick=()=>openGroupColorPicker(el,groups[Number(el.dataset.color)]));bindSidebarGroupOrder(groups,gx);const hues=uniqueGroups(units,gh,'secondary');document.querySelectorAll('[data-secondary-color]').forEach(el=>el.onclick=()=>openGroupColorPicker(el,hues[Number(el.dataset.secondaryColor)],true));bindGroupJoinPanel(units)}

function secondaryColorPanel(units){if(!gh)return '';return '<section class="permanent-colors" aria-label="Secondary group colors"><div class="permanent-colors-title">Secondary colors · '+esc(gh)+'</div>'+uniqueGroups(units,gh,'secondary').map((h,i)=>{const c=secondaryColor(h);return '<div class="fed-color-row"><button type="button" class="fed-color-swatch'+(c?'':' inherited-color')+'" data-secondary-color="'+i+'" style="--swatch:'+esc(c||'#8795a5')+'" aria-label="Change secondary color for '+esc(h)+'" aria-expanded="false"></button><span class="fed-secondary-label">'+esc(h)+'</span><small class="group-count">'+(c?'':'Inherit')+'</small></div>'}).join('')+'</section>'}
function groupJoinPanel(){const fields=uniq([gh,gx].filter(c=>c&&c!=='Task'&&c!=='Session_type'));if(!fields.length&&!groupJoins.length)return '';return '<section class="permanent-colors fed-group-joins" aria-label="Joined groups">'+(fields.length?'<button type="button" id="joinGroups" class="fed-join-button">Join groups…</button>':'')+groupJoins.map((r,i)=>'<div class="fed-join-row"><span><strong>'+esc(r.label)+'</strong><small>'+esc(r.field+': '+r.values.join(' + ')+(r.scopeField?' · '+r.scopeField+' = '+r.scopeValue:' · All groups'))+'</small></span><button type="button" data-undo-join="'+i+'" aria-label="Undo join '+esc(r.label)+'">Undo</button></div>').join('')+'</section>'}
function bindGroupJoinPanel(units){if($('joinGroups'))$('joinGroups').onclick=()=>openGroupJoinDialog(units);document.querySelectorAll('[data-undo-join]').forEach(b=>b.onclick=()=>{groupJoins.splice(Number(b.dataset.undoJoin),1);groupJoinsChanged()})}
function openGroupJoinDialog(units){
 const fields=uniq([gh,gx].filter(c=>c&&c!=='Task'&&c!=='Session_type'));if(!fields.length)return;
 const d=document.createElement('dialog');d.className='fed-group-join-dialog';d.setAttribute('aria-labelledby','joinGroupsTitle');
 d.innerHTML='<form><h2 id="joinGroupsTitle">Join groups</h2><p>Pool observations from selected groups in plots and statistics. Original metadata stays unchanged.</p><label>Grouping field<select id="joinField">'+fields.map((c,i)=>'<option value="'+i+'">'+esc(c)+'</option>').join('')+'</select></label><label>Apply within<select id="joinScope"></select></label><div id="joinValues" class="fed-join-values"></div><label>Combined group name<input id="joinLabel" type="text" maxlength="80" required placeholder="e.g. Hom + Hemi"></label><p id="joinError" class="fed-join-error" role="alert"></p><div class="actions"><button type="button" id="cancelJoin">Cancel</button><button type="submit" id="applyJoin">Join groups</button></div></form>';
 document.body.append(d);const field=d.querySelector('#joinField'),scope=d.querySelector('#joinScope'),values=d.querySelector('#joinValues'),label=d.querySelector('#joinLabel'),error=d.querySelector('#joinError');let scopes=[],options=[],edited=false;
 function selectedValues(){return [...values.querySelectorAll('input:checked')].map(b=>options[Number(b.value)])}
 function refreshValues(){const c=fields[Number(field.value)],s=scope.value===''?null:scopes[Number(scope.value)];if(!s){options=[];values.innerHTML='<small>Choose where to apply the join.</small>';label.value='';error.textContent='';return}const matching=units.filter(f=>!s.scopeField||rawGroupValue(f,s.scopeField)===s.scopeValue);options=uniq(matching.map(f=>rawGroupValue(f,c))).sort((a,b)=>a.localeCompare(b));values.innerHTML=options.map((v,i)=>'<label><input type="checkbox" value="'+i+'"> '+esc(v)+' <small title="Loaded analysis units">n='+matching.filter(f=>rawGroupValue(f,c)===v).length+'</small></label>').join('');edited=false;label.value='';error.textContent='';}
 function refreshScopes(){const c=fields[Number(field.value)],other=c===gh?gx:gh,usable=other&&other!==c&&other!=='Task'&&other!=='Session_type';scopes=[{scopeField:'',scopeValue:''},...(usable?uniq(units.map(f=>rawGroupValue(f,other))).sort((a,b)=>a.localeCompare(b)).map(v=>({scopeField:other,scopeValue:v})):[])];scope.innerHTML=(scopes.length>1?'<option value="" disabled selected>Choose scope…</option>':'')+'<option value="0">All groups</option>'+scopes.slice(1).map((s,i)=>'<option value="'+(i+1)+'">'+esc(s.scopeField+' = '+s.scopeValue)+'</option>').join('');const visible=usable?uniq(analyzed().map(f=>rawGroupValue(f,other))):[];if(visible.length===1){const i=scopes.findIndex(s=>s.scopeValue===visible[0]);if(i>0)scope.value=String(i)}refreshValues()}
 field.onchange=refreshScopes;scope.onchange=refreshValues;values.onchange=()=>{if(!edited)label.value=selectedValues().join(' + ');error.textContent=''};label.oninput=()=>{edited=true;error.textContent=''};
 d.querySelector('#cancelJoin').onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.querySelector('form').onsubmit=e=>{e.preventDefault();if(scope.value===''){error.textContent='Choose where to apply the join.';return}const r={field:fields[Number(field.value)],...scopes[Number(scope.value)],values:selectedValues(),label:label.value.trim()};if(r.values.length<2){error.textContent='Select at least two groups.';return}if(!r.label||options.includes(r.label)||files.some(f=>joinScopeMatches(f,r)&&rawGroupValue(f,r.field)===r.label)){error.textContent='Choose a new group name distinct from the existing groups.';return}if(groupJoins.some(a=>overlappingJoin(a,r))){error.textContent='These groups overlap an existing join. Undo that join first.';return}groupJoins.push(r);d.close();groupJoinsChanged()};refreshScopes();d.showModal();
}
let defaultColorLookup=null;
function resetColorLookup(){defaultColorLookup=null}
function color(g){if(colors[g])return colors[g];if(!defaultColorLookup)defaultColorLookup=new Map(uniqueGroups(selectedAnalysisUnits(),gx).map((name,i)=>[name,palette[i%palette.length]]));return defaultColorLookup.get(g)||palette[0]}

let activeGroupColorPicker=null;
function openGroupColorPicker(anchor,g,secondary=false){
 if(activeGroupColorPicker){const same=activeGroupColorPicker.anchor===anchor;activeGroupColorPicker.close();if(same)return}
 const panel=document.createElement('div');panel.className='fed-color-picker';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Color for '+g);
 const shades=['#38ad86','#819ffc','#c693e1','#8b6bab','#b78332','#587b85','#78b9a4','#a9c2d8','#e2a3ac','#ddac70','#b0b5bd','#545f70','#d87878','#6eaece','#a49a68','#6379a6','#222222','#dddddd'];
 const current=secondary?(secondaryColor(g)||'#8795a5'):color(g);
 panel.innerHTML='<div class="fed-color-palette">'+shades.map(c=>'<button type="button" data-swatch="'+c+'" style="--swatch:'+c+'" aria-label="'+c+'" title="'+c+'" '+(c.toLowerCase()===current.toLowerCase()?'class="selected"':'')+'></button>').join('')+'</div><form class="fed-color-custom"><label>Hex <input aria-label="Custom hex color" value="'+esc(current)+'" maxlength="7" pattern="#?[0-9a-fA-F]{6}" required></label><button type="submit">Apply</button></form>'+(secondary?'<button type="button" class="fed-color-inherit">Use primary colors</button>':'');
 document.body.append(panel);anchor.setAttribute('aria-expanded','true');
 const r=anchor.getBoundingClientRect(),w=panel.offsetWidth,height=panel.offsetHeight;
 panel.style.left=Math.max(6,Math.min(r.left,window.innerWidth-w-6))+'px';
 panel.style.top=Math.max(6,Math.min(r.bottom+5,window.innerHeight-height-6))+'px';
 function close(){panel.remove();anchor.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);window.removeEventListener('resize',close);document.removeEventListener('scroll',close,true);activeGroupColorPicker=null}
 function outside(e){if(!panel.contains(e.target)&&!anchor.contains(e.target))close()}
 function escape(e){if(e.key==='Escape'){close();anchor.focus()}}
 function apply(c){if(!/^#[0-9a-f]{6}$/i.test(c))return;if(secondary)secondaryGroupColors.set(secondaryColorKey(g),c);else colors[g]=c;anchor.style.setProperty('--swatch',c);close();savePreferences();refreshGroupPlots(secondary)}
 activeGroupColorPicker={anchor,close};document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);window.addEventListener('resize',close);document.addEventListener('scroll',close,true);
 panel.querySelectorAll('[data-swatch]').forEach(b=>b.onclick=()=>apply(b.dataset.swatch));
 if(secondary)panel.querySelector('.fed-color-inherit').onclick=()=>{secondaryGroupColors.delete(secondaryColorKey(g));close();savePreferences();refreshGroupPlots(true)};
 panel.querySelector('form').onsubmit=e=>{e.preventDefault();let c=panel.querySelector('input').value.trim();apply(c.startsWith('#')?c:'#'+c)};
}

function bindSidebarGroupOrder(groups,column){
 if(groups.length<2||(!column&&!multiTask()))return;
 const rows=[...document.querySelectorAll('#analysisFilters [data-group-order]')],parent=rows[0].parentElement;
 let drag=null;
 function finish(e,cancel=false){
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;
  const to=[...parent.querySelectorAll('[data-group-order]')].indexOf(d.row);
  d.row.classList.remove('fed-order-floating');d.row.style.removeProperty('transform');
  parent.classList.remove('fed-order-active');
  try{d.handle.releasePointerCapture(e.pointerId)}catch{}
  if(cancel||to===d.from){for(const row of rows)parent.append(row);return}
  reorderPlotGroups(groups,d.from,to,column);
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;if(!parent.isConnected)return;
  e.preventDefault();
  const desired=e.clientY-d.offset;
  // Move the actual row through its siblings while the pointer is held.
  const before=new Map(rows.filter(r=>r!==d.row).map(r=>[r,r.getBoundingClientRect().top]));
  const others=[...parent.querySelectorAll('[data-group-order]')].filter(r=>r!==d.row);
  const center=desired+d.height/2;
  const next=others.find(r=>{const rect=r.getBoundingClientRect();return center<rect.top+rect.height/2});
  if(next){if(d.row.nextElementSibling!==next)parent.insertBefore(d.row,next)}
  else if(parent.lastElementChild!==d.row)parent.append(d.row);
  // Reset transform to measure the new layout slot, then follow the pointer.
  d.row.style.transform='none';
  d.row.style.transform='translateY('+(desired-d.row.getBoundingClientRect().top)+'px)';
  for(const r of others){const delta=before.get(r)-r.getBoundingClientRect().top;if(Math.abs(delta)>1)r.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:150,easing:'ease-out'});}
 }
 for(const [i,row] of rows.entries()){
  for(const handle of row.querySelectorAll('.fed-order-handle')){
   handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag)return;
    e.preventDefault();if(activeGroupColorPicker)activeGroupColorPicker.close();
    const rect=row.getBoundingClientRect();drag={id:e.pointerId,row,handle,from:i,offset:e.clientY-rect.top,height:rect.height};
    // Capture on the stable parent, not a row which is moved in the DOM.
    drag.handle=parent;parent.setPointerCapture(e.pointerId);
    row.classList.add('fed-order-floating');parent.classList.add('fed-order-active');
   });
  }
  row.querySelector('.fed-order-handle').addEventListener('keydown',e=>{
   if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;e.preventDefault();const j=i+(e.key==='ArrowUp'?-1:1);
   if(j<0||j>=groups.length)return;reorderPlotGroups(groups,i,j,column);document.querySelector('#analysisFilters [data-group-order="'+j+'"] .fed-order-handle')?.focus({preventScroll:true});
  });
 }
 parent.addEventListener('pointermove',move);
 parent.addEventListener('pointerup',e=>finish(e));
 parent.addEventListener('pointercancel',e=>finish(e,true));
 parent.addEventListener('lostpointercapture',e=>finish(e,true));
}

function metricUiCategory(m){if(/^BEAM_/.test(m))return /temperature|humidity|pressure|lux|battery/i.test(m)?'Environment':'Activity & rhythms';if(/Meal|IPI|satiety/i.test(m))return 'Meals';if(/Accuracy|Win.stay|Lose.shift|ChoiceHistory|Learning|Reversal|Perseveration|criterion/i.test(m))return 'Task performance';if(/BreakPoint|Demand|PRExp|Numberofblocks/i.test(m))return 'Progressive ratio';if(/RetrievalTime|PokeTime|Recording_hours|duration/i.test(m))return 'Timing';if(/pellet|poke/i.test(m))return 'Feeding & responding';return 'Other metrics'}
function metricCategoryMarkup(names,selected=picked,compatible=multiTaskMetricCompatible){return '<div class="metric-all-category" style="display:flex;justify-content:space-between;align-items:center;padding:4px 0"><span>All metrics</span><input type="checkbox" class="metric-category-toggle" data-metric-category="All metrics" aria-label="Select or clear all metrics"></div>'+uniq(names.map(metricUiCategory)).map(c=>'<details '+(metricSidebarUi.closed.has(c)?'':'open')+' class="metric-category"><summary><span>'+esc(c)+'</span><input type="checkbox" class="metric-category-toggle" data-metric-category="'+esc(c)+'" aria-label="Select or clear all '+esc(c)+' metrics" title="Select or clear all metrics in this category"></summary>'+names.map((m,i)=>metricUiCategory(m)===c?'<label '+(!compatible(m)?'style="opacity:.45" title="Not comparable across selected tasks"':'')+'><input type="checkbox" data-met="'+i+'" '+(!compatible(m)?'disabled':selected.includes(m)?'checked':'')+'> '+esc(metricSelectionLabel(m,view))+'</label>':'').join('')+'</details>').join('')}
function updateMetricSelectedCount(names,context={selected:()=>picked,compatible:multiTaskMetricCompatible}){const selected=context.selected(),compatible=context.compatible,el=$('metricSelectedCount');if(el)el.textContent='('+names.filter(m=>compatible(m)&&selected.includes(m)).length+' selected)';for(const box of document.querySelectorAll('#analysisFilters [data-metric-category]')){const state=metricCategorySelection(names,selected,box.dataset.metricCategory,compatible);box.checked=state.all;box.indeterminate=state.some&&!state.all;box.disabled=!state.count}}
function bindMetricSearch(names,context){updateMetricSelectedCount(names,context);const input=$('metricSearch');if(!input)return;input.value=metricSidebarUi.search;for(const section of $('analysisFilters').querySelectorAll('.metric-category'))section.addEventListener('toggle',()=>{if(!section.isConnected)return;const c=section.querySelector('[data-metric-category]').dataset.metricCategory;if(section.open)metricSidebarUi.closed.delete(c);else metricSidebarUi.closed.add(c)});const refresh=()=>{const q=input.value.trim().toLowerCase();for(const section of document.querySelectorAll('.metric-category')){let visible=0;for(const label of section.querySelectorAll('label')){const show=(label.textContent.toLowerCase().includes(q)||names[Number(label.querySelector('input').dataset.met)].toLowerCase().includes(q));label.hidden=!show;if(show)visible++}section.hidden=!visible}};input.oninput=()=>{metricSidebarUi.search=input.value;refresh()};refresh();
 const sync=()=>{$('analysisFilters').querySelectorAll('[data-met]').forEach(el=>{el.checked=context.selected().includes(names[Number(el.dataset.met)])});updateMetricSelectedCount(names,context);refresh()};
 for(const box of document.querySelectorAll('#analysisFilters [data-metric-category]')){box.addEventListener('click',e=>e.stopPropagation());box.addEventListener('keydown',e=>e.stopPropagation());box.onchange=()=>{context.applySelection(toggleMetricCategory(names,context.selected(),box.dataset.metricCategory,context.compatible));sync()}}$('metricDefaults').onclick=()=>{context.applySelection(context.defaults());sync()};document.querySelectorAll('[data-met]').forEach(el=>el.addEventListener('click',()=>queueMicrotask(refresh)));}
function metricCategorySelection(names,selected,category,compatible=multiTaskMetricCompatible){const metrics=names.filter(m=>compatible(m)&&(category==='All metrics'||metricUiCategory(m)===category)),n=metrics.filter(m=>selected.includes(m)).length;return {metrics,count:metrics.length,all:metrics.length>0&&n===metrics.length,some:n>0}}
function toggleMetricCategory(names,selected,category,compatible=multiTaskMetricCompatible){const state=metricCategorySelection(names,selected,category,compatible);return state.all?selected.filter(m=>!state.metrics.includes(m)):uniq([...selected,...state.metrics])}
