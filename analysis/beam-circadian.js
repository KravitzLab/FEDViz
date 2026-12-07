 // BEAM circadian dashboard. Preserve native fractions internally; display percentages.
 function beamHourlyBins(rows,key,{origin=0,fold=h=>h,accept=h=>true,step}={}){
 const bins=new Map(),H=3600000,fraction=['activity','inactivity'].includes(key),scale=fraction?100:1;
 for(const {r,lo,hi} of beamSampleSupport(rows,step)){
  const v=r[key];if(!finite(v)||(fraction&&(v<0||v>1)))continue;
  for(let t=lo;t<hi;){const h=Math.floor((t-origin)/H),end=Math.min(hi,origin+(h+1)*H);if(end<=t)break;
   const k=fold(h),w=(end-t)/H;if(accept(k)){const bin=bins.get(k)||{sum:0,weight:0};bin.sum+=scale*v*w;bin.weight+=w;bins.set(k,bin)}t=end;
  }
 }
 return new Map([...bins].filter(([,a])=>a.weight>=.5).map(([h,a])=>[h,a.sum/a.weight]));
}
function beamHourly(f,key,rolled){
 return beamHourlyBins(f.rows,key,{origin:rolled?0:profile(f).first,step:beamNominalStep(f),fold:rolled?h=>((h-circLightsOff+12)%24+24)%24:h=>h,accept:h=>h>=0&&h<=100000});
}
 function beamPhaseMean(m,lo,hi){const a=[...m].filter(([h,v])=>h>=lo&&h<hi&&finite(v)).map(([,v])=>v);return a.length>=9?mean(a):NaN}
 function beamPhaseValues(key,hours){return {['BEAM_'+key+'_Light']:beamPhaseMean(hours,0,12),['BEAM_'+key+'_Dark']:beamPhaseMean(hours,12,24)}}
 function beamRhythmValues(fit){return {BEAM_cosinor_mesor:fit?.mesor??NaN,BEAM_cosinor_range:fit?.range??NaN,BEAM_cosinor_peak_ZT:fit?.peak??NaN,BEAM_cosinor_R2:fit?.r2??NaN}}
  function beamDashboard(fs){
  const environment=new Set(['BEAM_temperature_C','BEAM_humidity_pct','BEAM_pressure_hPa','BEAM_lux','BEAM_battery_V']);
  const timeMetrics=[['activity','Activity','%','BEAM_activity_mean'],['inactivity','Inactivity','%','BEAM_inactivity_mean'],['temperature','Temperature','°C','BEAM_temperature_C'],['humidity','Humidity','%','BEAM_humidity_pct'],['pressure','Pressure','hPa','BEAM_pressure_hPa'],['lux','Light','lux','BEAM_lux'],['battery','Battery','V','BEAM_battery_V']].filter(([key])=>fs.some(f=>f.rows.some(r=>finite(r[key]))));
  const prefixFor=key=>'beam'+key[0].toUpperCase()+key.slice(1);
  const visibleMetrics=timeMetrics.filter(([key,,,metric])=>picked.includes(metric));
  const computedMetrics=timeMetrics.filter(([key,,,metric])=>picked.includes(metric)||key==='activity'||key==='inactivity');

  const metricRow=(title,items)=>items.length?'<h2>'+title+'</h2><div class="dashboard-grid beam-metric-row">'+items.map(m=>'<div class="mini-card">'+plotDiv('beamMetric'+picked.indexOf(m))+'</div>').join('')+'</div>':'';
  const metricRows=metricRow('BEAM metrics',picked.filter(m=>!environment.has(m)&&!timeMetrics.some(t=>t[3]===m)))+metricRow('Environment',picked.filter(m=>environment.has(m)&&!timeMetrics.some(t=>t[3]===m)));
  $('body').innerHTML='<div class="circadian-row"><div class="circ-slider"><label for="beamLights">Lights off (ZT12): <output id="beamLightsValue">'+String(circLightsOff).padStart(2,'0')+':00</output></label><input id="beamLights" type="range" min="6" max="30" step="1" value="'+(circLightsOff<6?circLightsOff+24:circLightsOff)+'"><div class="circ-ticks"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span><span>02:00</span><span>06:00</span></div></div></div>'+visibleMetrics.map(([key])=>'<div class="circadian-row">'+plotDiv(prefixFor(key)+'ZT')+plotDiv(prefixFor(key)+'Phase')+'</div>').join('')+'<details><summary>Additional analyses</summary><h2>Multi-day activity</h2>'+dynamicsGrid(['beamActivityElapsed','beamInactivityElapsed'])+'<p id="beamNightNote" class="stats-compact-note"></p>'+'<h2>Actigram</h2><p class="pca-method">An actigram shows how activity changes across days. Each cell shows the time-weighted activity in one hour. Blank cells have less than 30 minutes of valid activity. ZT0 is lights on.</p><label>Recording <select id="beamActRecording"></select></label>'+plotDiv('beamActigram')+'<h2>24-hour cosinor rhythm</h2><p class="pca-method">This analysis fits a smooth daily wave to activity. It estimates the average level, the difference between peak and trough, the time of peak activity, and how closely the wave follows the observed data. ZT0 means lights on; ZT12 means lights off.</p><div class="actions"><label><input type="checkbox" id="beamWT" '+(beamWTMode?'checked':'')+'> WT-referenced normalization</label><button id="beamRhythmCSV">Download rhythm metrics CSV</button></div><p id="beamWTNotice" class="stats-compact-note"></p>'+dynamicsGrid(['beamCosmesor','beamCosrange','beamCospeak_ZT','beamCosR2','beamRhythmlight','beamRhythmdark'])+'<label>Recording <select id="beamCosRecording"></select></label>'+plotDiv('beamCosFit')+'</details>'+metricRows+'<details><summary>Methods</summary><p>Native activity and inactivity fractions are multiplied by 100 for these time-series and phase plots. Environmental and battery measurements retain their native units. Each mouse contributes a time-weighted hourly mean (sample support capped at the nominal interval estimated before filtering; at least 30 observed minutes per bin) after concatenation of eligible source files; group curves show means and 95% t confidence intervals across mice. Missing hours are not zeros. ZT0 is lights on and ZT12 is lights off. Elapsed time is relative to each retained recording start. Phase means require at least 9 of 12 eligible clock-hour bins and weight those bins equally. Summary metric bars retain source units. Cosinor fits a fixed 24-hour sinusoid to observed hourly means (at least 18 of 24 eligible hourly bins with nonconstant activity); peak-to-trough is twice the fitted amplitude. Optional WT normalization uses pooled valid WT samples within Gene, falling back to raw activity for all recordings if a reference is missing. Acrophase is circular and displayed descriptively without a linear group test.</p></details>';
  const slider=$('beamLights');let pending=0;
  slider.oninput=()=>{circLightsOff=+slider.value%24;$('beamLightsValue').textContent=String(circLightsOff).padStart(2,'0')+':00';if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(slider.isConnected)drawBeamCircadian()})};
  slider.onchange=()=>savePreferences();
  $('circCSV').style.display='';$('circCSV').disabled=false;
  function drawBeamCircadian(){
  const records=fs.map(f=>({f,v:{},hours:{}})),exportRows=[];
  const shade=[{type:'rect',xref:'x',yref:'paper',x0:12,x1:24,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'}];
  for(const [key,title,unit] of computedMetrics){
   for(const r of records){
    const z=beamHourly(r.f,key,true),elapsed=beamHourly(r.f,key,false);r.hours[key]={z,elapsed};
    for(const [h,v] of elapsed)exportRows.push({Filename:r.f.name,Group:group(r.f,gx),Hue:group(r.f,gh),Metric:key,Time_basis:'Elapsed hour',Hour:h,Value:v,Unit:unit});
    for(const [h,v] of z)exportRows.push({Filename:r.f.name,Group:group(r.f,gx),Hue:group(r.f,gh),Metric:key,Time_basis:'ZT hour',Hour:h,Value:v,Unit:unit});
    Object.assign(r.v,beamPhaseValues(key,z));
   }
   const prefix=prefixFor(key),label=title+' ('+unit+')',zt=Array.from({length:25},(_,i)=>i+6),max=Math.max(0,...records.flatMap(r=>[...r.hours[key].elapsed.keys()])),elapsed=Array.from({length:Math.min(max+1,10001)},(_,i)=>i);
   const clockProfiles=records.map(r=>({f:r.f,clock:Array.from({length:24},(_,h)=>{const value=r.hours[key].z.get((h-circLightsOff+36)%24);return {sums:{[key]:finite(value)?value:0},weights:{[key]:finite(value)?1:0}}})}));
   const nightShapes=[circLightsOff-24,circLightsOff,circLightsOff+24].map(h=>[Math.max(6,h),Math.min(30,h+12)]).filter(([a,b])=>b>a).map(([x0,x1])=>({...shade[0],x0,x1}));
   if($(prefix+'ZT'))dynamicsCurve(prefix+'ZT',records,zt,(r,h)=>r.hours[key].z.get((h-circLightsOff+36)%24),'Clock time (hours)',label,{shadedCI:true,height:370,shapes:nightShapes,xaxis:{title:'Clock time (hours)',range:[6,30],tickmode:'array',tickvals:[6,10,14,18,22,26,30],ticktext:['06:00','10:00','14:00','18:00','22:00','02:00','06:00'],showgrid:false,zeroline:false,showline:true},yaxis:{title:label,showgrid:false,zeroline:false,showline:true,...(['activity','inactivity','humidity','lux'].includes(key)?{rangemode:'tozero'}:{})}});
   if($(prefix+'Phase'))circPhasePlot(prefix+'Phase',clockProfiles,key,label);
   if($(prefix+'Elapsed'))dynamicsCurve(prefix+'Elapsed',records,elapsed,(r,h)=>r.hours[key].elapsed.get(h),'Elapsed hours',label,{shadedCI:true,shapes:beamSharedNightShapes(records,elapsed.length),xaxis:{title:'Elapsed hours',range:[0,Math.max(1,elapsed.length)],dtick:24,showgrid:false,zeroline:false},yaxis:{title:label,rangemode:'tozero',showgrid:false,zeroline:false}});

  }
  const starts=records.map(r=>profile(r.f).first).filter(finite);$('beamNightNote').textContent=starts.length&&starts.some(t=>Math.abs(((t-starts[0])%86400000+86400000)%86400000)>60000&&Math.abs(((t-starts[0])%86400000+86400000)%86400000-86400000)>60000)?'Multi-day shading marks hours when all recordings are in darkness.':'';
  if(computedMetrics.some(([key])=>key==='activity'))beamRhythm(records);
  $('circCSV').onclick=()=>save('FEDViz_BEAM_hourly',exportRows);
  }
  drawBeamCircadian();
  $('body').querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)requestAnimationFrame(()=>d.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.Plots.resize(p)))}));
  $('beamWT').onchange=e=>{beamWTMode=e.target.checked;drawBeamCircadian()};
  picked.forEach((m,i)=>{if($('beamMetric'+i))plotMetric('beamMetric'+i,m,fs)});
 }

let beamWTMode=false;
function beamCosFit(a){
 const dat=a.map((y,h)=>({h,y})).filter(d=>finite(d.y));if(dat.length<18||!(dynamicsSD(dat.map(d=>d.y))>1e-12))return null;
 const M=Array.from({length:3},()=>[0,0,0,0]);
 for(const {h,y} of dat){const v=[1,Math.cos(h*Math.PI/12),Math.sin(h*Math.PI/12)];for(let i=0;i<3;i++){for(let j=0;j<3;j++)M[i][j]+=v[i]*v[j];M[i][3]+=v[i]*y}}
 for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;[M[i],M[p]]=[M[p],M[i]];const d=M[i][i];if(Math.abs(d)<1e-12)return null;for(let j=i;j<4;j++)M[i][j]/=d;for(let j=0;j<3;j++)if(j!==i){const v=M[j][i];for(let k=i;k<4;k++)M[j][k]-=v*M[i][k]}}
 const [mesor,B,C]=M.map(r=>r[3]),amp=Math.hypot(B,C),peak=(Math.atan2(C,B)*12/Math.PI+24)%24,predict=h=>mesor+B*Math.cos(h*Math.PI/12)+C*Math.sin(h*Math.PI/12),m=mean(dat.map(d=>d.y)),ss=dat.reduce((s,d)=>s+(d.y-m)**2,0);
 return {mesor,range:2*amp,peak,r2:1-dat.reduce((s,d)=>s+(d.y-predict(d.h))**2,0)/ss,n:dat.length,predict};
}
function beamRhythm(records){
 const refs=new Map(),gene=f=>String(f.meta.Gene||'').trim(),wt=f=>/^(wt|wildtype|wild[ -]type|control|ctrl|con)$/i.test(String(f.meta.Genotype||'').trim());
 for(const {f} of records)if(wt(f)){const k=gene(f);if(!refs.has(k))refs.set(k,[]);for(const r of f.rows)if(finite(r.t)&&finite(r.activity)&&r.activity>=0&&r.activity<=1)refs.get(k).push(100*r.activity)}
 const stats=new Map([...refs].map(([k,a])=>[k,{m:mean(a),sd:dynamicsSD(a)}]));
 const useWT=beamWTMode&&records.length>0&&records.every(({f})=>stats.get(gene(f))?.sd>0),scale=useWT?'WT z-score':'%';
 $('beamWTNotice').textContent=beamWTMode&&!useWT?'WT reference unavailable for one or more genes; using raw activity for all recordings.':'Rhythm scale: '+scale; $('beamWTNotice').textContent+=' · '+records.filter(r=>r.hours.activity.z.size<18).length+' of '+records.length+' mice have fewer than 18 eligible clock-hour bins.';
 for(const r of records){const ref=stats.get(gene(r.f)),a=Array.from({length:24},(_,h)=>r.hours.activity.z.get(h)??NaN);r.rhythm=a.map(v=>useWT?(v-ref.m)/ref.sd:v);r.fit=beamCosFit(r.rhythm);const fit=r.fit;Object.assign(r.v,beamRhythmValues(fit));r.v.BEAM_cosinor_hours=fit?.n??a.filter(finite).length;r.v.BEAM_rhythm_light=beamPhaseMean(new Map(r.rhythm.map((v,h)=>[h,v])),0,12);r.v.BEAM_rhythm_dark=beamPhaseMean(new Map(r.rhythm.map((v,h)=>[h,v])),12,24)}
 for(const [k,label] of [['mesor','Cosinor MESOR ('+scale+')'],['range','Cosinor peak-to-trough ('+scale+')'],['peak_ZT','Acrophase (ZT hours)'],['R2','Cosinor R²']]){if(k==='peak_ZT'){plot('beamCos'+k,dynamicsGroups(records).map(g=>({x:g.a.filter(r=>r.fit).map(()=>g.name),y:g.a.filter(r=>r.fit).map(r=>r.fit.peak),mode:'markers',type:'scatter',name:g.name,marker:{color:color(g.g),size:8}})),'Group',label,{yaxis:{title:label,range:[0,24],dtick:6}})}else dynamicsScalar('beamCos'+k,records,'BEAM_cosinor_'+k,label)}
 for(const phase of ['light','dark'])dynamicsScalar('beamRhythm'+phase,records,'BEAM_rhythm_'+phase,'Rhythm '+phase+' ('+scale+')');
 const sel=$('beamCosRecording');sel.innerHTML=records.map((r,i)=>'<option value="'+i+'">'+esc(subject(r.f))+'</option>').join('');
 const draw=()=>{const r=records[+sel.value];if(!r)return;const x=Array.from({length:24},(_,i)=>i),t=[{x,y:r.rhythm,mode:'markers+lines',name:'Observed',connectgaps:false}];if(r.fit){const h=Array.from({length:241},(_,i)=>i/10);t.push({x:h,y:h.map(r.fit.predict),mode:'lines',name:'24 h fit'})}plot('beamCosFit',t,'ZT (h)','Activity ('+scale+')',{xaxis:{title:'ZT (h)',range:[0,24]},shapes:[{type:'rect',xref:'x',yref:'paper',x0:12,x1:24,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'}]})};sel.onchange=draw;draw();
 $('beamRhythmCSV').onclick=()=>save('FEDViz_BEAM_rhythm',records.map(r=>({filename:r.f.name,...r.f.meta,Analysis_scale:scale,Lights_off:circLightsOff,...r.v})));
 const act=$('beamActRecording');act.innerHTML=sel.innerHTML;
 const drawAct=()=>{const r=records[+act.value];if(r)beamActigramPlot(r.f)};
 act.onchange=drawAct;drawAct();
}

const beamActigramColors=['#440154','#31688e','#35b779','#fde725'];
function beamActigramMatrix(f){
 const H=3600000,first=profile(f).first;
 if(!finite(first))return [];
 const offset=(circLightsOff-12)*H,origin=Math.floor((first-offset)/(24*H))*24*H+offset;
 const last=profile(f).last,days=Math.min(366,Math.max(1,Math.ceil((last-origin)/(24*H))));
 const bins=beamHourlyBins(f.rows,'activity',{origin,step:beamNominalStep(f),accept:h=>h>=0&&h<days*24});
 return Array.from({length:days},(_,d)=>Array.from({length:24},(_,h)=>bins.get(d*24+h)??null));
}
function beamActigramPlot(f){
 const z=beamActigramMatrix(f),gd=$('beamActigram');
 if(!z.some(day=>day.some(finite))){
  if(gd._fullLayout)Plotly.purge(gd);
  gd.textContent='No hours with at least 30 minutes of valid activity.';
  return;
 }
 // Plotly Basic does not implement heatmap traces. Embed a crisp one-pixel
 // image per cell and keep a Plotly colorbar, axes and image exports.
 const canvas=document.createElement('canvas');canvas.width=24;canvas.height=z.length;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(24,z.length);
 const rgb=beamActigramColors.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 z.forEach((day,y)=>day.forEach((v,x)=>{
  if(!finite(v))return;
  const at=Math.max(0,Math.min(rgb.length-1,v*(rgb.length-1)/100)),i=Math.min(rgb.length-2,Math.floor(at)),t=at-i;
  image.data.set([...rgb[i].map((a,j)=>Math.round(a+(rgb[i+1][j]-a)*t)),255],4*(y*24+x));
 }));
 ctx.putImageData(image,0,0);
 const colorscale=beamActigramColors.map((c,i)=>[i/(rgb.length-1),c]);
 const scale={type:'scatter',mode:'markers',x:[0,0],y:[1,1],showlegend:false,hoverinfo:'skip',marker:{size:1,opacity:0,color:[0,100],cmin:0,cmax:100,colorscale,showscale:true,colorbar:{title:'Activity (%)',thickness:12}}};
 const layout={height:Math.min(650,Math.max(260,z.length*20+100)),margin:{l:62,r:78,t:18,b:56},
  xaxis:{title:'ZT (h)',range:[-.5,23.5],dtick:6,showgrid:false,zeroline:false},yaxis:{title:'Recording day',range:[z.length+.5,.5],dtick:Math.max(1,Math.ceil(z.length/20)),showgrid:false,zeroline:false},
  images:[{source:canvas.toDataURL('image/png'),xref:'x',yref:'y',x:-.5,y:.5,sizex:24,sizey:z.length,xanchor:'left',yanchor:'top',sizing:'stretch',layer:'below'}]};
 plotWithCode(gd,[scale],layout,{responsive:true},{heatmap:z,colorscale:beamActigramColors,label:'Activity (%)'});
}

function beamSharedNightShapes(records,span){const H=3600000,starts=records.map(r=>profile(r.f).first).filter(finite);if(!starts.length)return [];const offsets=starts.map(t=>((t/H-circLightsOff)%24+24)%24),edges=[0,span];for(const o of new Set(offsets))for(let t=-o;t<span;t+=24){if(t>0)edges.push(t);if(t+12>0&&t+12<span)edges.push(t+12)}const sorted=[...new Set(edges)].sort((a,b)=>a-b),shapes=[];for(let i=1;i<sorted.length;i++){const a=sorted[i-1],b=sorted[i],mid=(a+b)/2;if(offsets.every(o=>(o+mid)%24<12)){const last=shapes.at(-1);if(last&&last.x1===a)last.x1=b;else shapes.push({type:'rect',xref:'x',yref:'paper',x0:a,x1:b,y0:0,y1:1,fillcolor:'#888',opacity:.15,line:{width:0},layer:'below'})}}return shapes}

// Shared raw-scale BEAM metrics for Stats, Correlations, PCA and Discovery.
function beamStatsValues(f){const a=beamHourly(f,'activity',true),b=beamHourly(f,'inactivity',true),fit=beamCosFit(Array.from({length:24},(_,h)=>a.get(h)??NaN));return {...summary(f),...beamPhaseValues('activity',a),...beamPhaseValues('inactivity',b),...beamRhythmValues(fit),BEAM_lights_off:circLightsOff}}
