// Within-recording OLS: subsequent interval (min) versus meal size (pellets).
function mealSatietyFit(pairs){
 const m=Math.max(2,mealMinimum),valid=pairs.filter(p=>finite(p.gap)&&p.gap>0&&finite(p.size));
 const bins=Array.from({length:4},()=>[]);
 for(const p of valid)bins[Math.min(3,Math.max(0,p.size-m))].push(p.gap);
 const counts=bins.map(a=>a.length),values=bins.map(a=>a.length>=3?median(a):NaN);
 // Preserve original category coordinates even when some bins are missing.
 const supported=values.map((v,i)=>({v,i})).filter(o=>finite(o.v));
 const index=supported.length>=2?correlationLine(supported.map(o=>o.i),supported.map(o=>o.v))?.slope??0:NaN;
 return {values,counts,index};
}
function microstructureRecord(f){
 const eventSource=mealEventSource(f),seg=dynamicsSegments(f.rows),meals=[],pairs=[],within=[],satiationMeals=[];if(secondsOK(f))for(const rows of seg){
  const data=mealData({...f,rows},mealGap,mealMinimum,eventSource),runs=data.meals||[];meals.push(...runs);
  // Require observation of both meal boundaries within the same valid segment.
  for(const a of runs)if(a[0]-rows[0].t>=mealGap*1000&&rows.at(-1).t-a.at(-1)>=mealGap*1000)satiationMeals.push(a.length);
  for(const a of runs)for(let j=1;j<a.length;j++){const dt=(a[j]-a[j-1])/1000;if(dt>0)within.push({position:j,dt})}
  // Interior meals are less vulnerable to observation-window censoring.
  for(let i=1;i<runs.length-1;i++){const a=runs[i],next=runs[i+1],gap=(next[0]-a.at(-1))/60000;if(gap>0)pairs.push({size:a.length,gap})}
 }
 const rates=meals.filter(a=>a.length>=2&&a.at(-1)>a[0]).map(a=>60*(a.length-1)/((a.at(-1)-a[0])/1000));
 const satiety=mealSatietyFit(pairs),absolute=satiety;
 return {f,meals,pairs,within,satiationMeals,satiety,v:{Meal_termination_at_minimum_pct:mealSatiationSummary({satiationMeals}),Meal_satiety_index_min_per_bin:absolute.index,Meal_satiety_small_interval_min:absolute.values[0],Meal_satiety_medium_interval_min:absolute.values[1],Meal_satiety_large_interval_min:absolute.values[2],Meal_satiety_extra_large_interval_min:absolute.values[3],Meal_satiety_small_n:absolute.counts[0],Meal_satiety_medium_n:absolute.counts[1],Meal_satiety_large_n:absolute.counts[2],Meal_satiety_extra_large_n:absolute.counts[3],Meal_mean_size_microstructure:mean(meals.map(a=>a.length)),Meal_size_CV:dynamicsCV(meals.map(a=>a.length)),Meal_within_rate_per_min:mean(rates),Meal_intermeal_interval_min:mean(pairs.map(p=>p.gap)),Meal_satiety_ratio_min_per_pellet:mean(pairs.map(p=>p.gap/p.size)),Meal_microstructure_meals:meals.length,Meal_intermeal_pairs:pairs.length}};
}
function mealSatiationSummary(r){const n=r.satiationMeals.length;return n>=5?100*r.satiationMeals.filter(k=>k===Math.max(2,mealMinimum)).length/n:NaN}
function mealMicrostructure(fs){
 const records=fs.filter(secondsOK).map(microstructureRecord),container=document.createElement('section');container.id='mealMicrostructure';
 container.innerHTML='<h2>Meal microstructure</h2>'+dynamicsGrid(['mealSizeDist','mealWithinCurve'])+'<h2>Satiety analysis</h2><p class="pca-method">Do larger meals lead to longer breaks before the next meal? The curve shows typical waiting times for different meal sizes. The satiety index summarizes whether waiting time tends to increase with meal size. Different recordings may contribute to different meal sizes. These patterns can reflect activity, time of day or other factors, not just fullness.</p>'+dynamicsGrid(['mealSatietyScatter','mealSatietySlope'])+'<details><summary>Methods</summary><p>Uses the selected meal interval and minimum size. Microstructure excludes intervals across startup, concatenation, backward timestamps and gaps >8 h. Size distribution weights each recording equally and shows mean ± 95% t confidence intervals. Mean meal size is the average pellet count across qualifying meals within each recording. First and last meals in each segment are not index meals; the final meal may serve as the next onset. Meal-size categories: minimum-sized, minimum + 1, minimum + 2, and minimum + 3 or more pellets; index = slope of median subsequent intervals (min/bin). Each bin requires ≥3 eligible pairs per recording. The curve includes every recording with a supported bin, with sample size varying by bin. The index uses at least two supported bins at their original category positions; missing bins are not imputed. Indices based on different size ranges may not be directly comparable. Curves show group means ± 95% t confidence intervals. Medians reduce the influence of unusually long gaps; no recordings are excluded based on the index value. This exploratory association is not a direct measure of physiological satiety and may reflect time of day, activity or grazing. </p></details>';
 $('body').append(container);
 const maxSize=Math.max(0,...records.map(r=>r.meals.reduce((m,a)=>Math.max(m,a.length),0))),cap=Math.min(maxSize,50),minimum=Math.max(2,mealMinimum),x=Array.from({length:Math.max(0,cap-minimum+1)},(_,i)=>i+minimum);
 const meanMarkers=dynamicsGroups(records).map((g,i)=>{const values=g.a.map(r=>r.v.Meal_mean_size_microstructure).filter(finite);return {g,i,m:mean(values)}}).filter(o=>finite(o.m));
 const meanShapes=meanMarkers.map(({g,m})=>({type:'line',xref:'x',yref:'paper',x0:Math.min(50,m),x1:Math.min(50,m),y0:0,y1:.88,line:{color:seriesGroupColor(g.g,g.h),width:1.2,dash:'dot'},opacity:.55}));
 const meanNotes=meanMarkers.map(({g,i,m})=>({xref:'paper',yref:'paper',x:.98,y:.93-i*.055,xanchor:'right',yanchor:'top',showarrow:false,text:esc(g.name)+': mean '+m.toFixed(2)+' pellets',font:{size:11,color:seriesGroupColor(g.g,g.h)},opacity:.8}));
 dynamicsCurve('mealSizeDist',records,x,(r,k)=>r.meals.length?100*r.meals.filter(a=>k===50?a.length>=50:a.length===k).length/r.meals.length:NaN,cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)','Meals (%)',{shadedCI:true,xaxis:{title:cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)',type:'log',range:[Math.log10(minimum-.15),Math.log10(Math.max(minimum+.5,cap+.5))],tickmode:'array',tickvals:[...new Set([minimum,3,4,5,6,8,10,15,20,30,40,50])].filter(k=>k>=minimum&&k<=Math.max(minimum,cap)).sort((a,b)=>a-b),showgrid:false},yaxis:{title:'Meals (%)',rangemode:'tozero',showgrid:false},shapes:meanShapes,annotations:meanNotes});
 dynamicsScalar('mealWithinCurve',records,'Meal_mean_size_microstructure','Mean meal size (pellets)',{yaxis:{title:'Mean meal size (pellets)',rangemode:'tozero',showgrid:false}});
 const labels=['Small<br>('+minimum+' pellets)','Medium<br>('+(minimum+1)+' pellets)','Large<br>('+(minimum+2)+' pellets)','Extra large<br>(≥'+(minimum+3)+' pellets)'],satietyRecords=records.filter(r=>finite(r.satiety.index)),intervalLabel='Median subsequent interval (min)',indexLabel='Satiety Index';
 dynamicsCurve('mealSatietyScatter',records,labels,(r,k,j)=>r.satiety.values[j],'Meal size (pellets)',intervalLabel,{shadedCI:true,xaxis:{title:'Meal size (pellets)',type:'category',categoryorder:'array',categoryarray:labels},yaxis:{title:intervalLabel,autorange:true,rangemode:'normal'}});
 dynamicsScalar('mealSatietySlope',satietyRecords,'Meal_satiety_index_min_per_bin',indexLabel,{shapes:[{type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0,y1:0,line:{color:'#999',dash:'dash',width:1}}]});
 const coverage=document.createElement('p');coverage.style.cssText='font-size:11px;color:var(--mute);margin:4px 0';coverage.textContent=satietyRecords.length+' of '+records.length+' recordings eligible for the index (≥2 supported bins; ≥3 pairs per bin). Curve sample sizes by bin: '+dynamicsGroups(records).map(g=>g.name+' '+labels.map((_,i)=>g.a.filter(r=>finite(r.satiety.values[i])).length).join('/')).join(' · ')+'. Index coverage: '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.satiety.index)).length+'/'+g.a.length).join(' · ');$('mealSatietySlope').after(coverage);

}
function mealAnalysisWithMicrostructure(fs){
 mealAnalysis(fs);mealMicrostructure(fs);let pending=0;const slider=$('mealGap');
 const redraw=()=>{pending=0;if(!slider.isConnected||view!=='Meal analysis')return;mealAnalysis(fs,true);const old=$('mealMicrostructure');if(old){old.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));old.remove()}mealMicrostructure(fs)};
 for(const id of ['mealGap','mealMinimum']){const el=$(id);const apply=()=>{const v=+el.value;if(!finite(v)||v<=0)return;if(id==='mealGap')mealGap=Math.round(v*60);else mealMinimum=Math.round(v);$(id+'Value').textContent=el.value};el.oninput=()=>{apply();if(!pending)pending=requestAnimationFrame(redraw)};el.onchange=()=>{apply();if(pending)cancelAnimationFrame(pending);redraw();savePreferences()}}
}



