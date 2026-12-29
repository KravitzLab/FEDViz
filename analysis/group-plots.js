// FEDViz — analysis/group-plots.js
// Snapshot metric values and group labels once per plot; never persist mutable metadata.
function metricPlotRecords(m,fs){return fs.map(f=>({f,y:summary(f)[m],primary:group(f,gx),secondary:group(f,gh,'secondary')}))}
const metricDisplaySnapshots=new WeakMap();
function refreshMetricDisplay(){const plots=[...$('body').querySelectorAll('.plot')];for(const el of plots){const snap=metricDisplaySnapshots.get(el);if(snap)plotMetric(el.id,snap.m,snap.fs,snap.extra,snap.records,snap.test)}}
function taskComparisonCI(values){const v=values.filter(finite),n=v.length;if(n<2)return null;const m=mean(v);return jStat.studentt.inv(.975,n-1)*Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/(n*(n-1)))}
// Exploratory independent-recording contrasts. Compare displayed bars, including
// secondary levels only when they define separate bars; do not pool those bars.
function taskComparisonWelch(records,groups,hues,splitSecondary){
 const bars=groups.flatMap(g=>(splitSecondary?hues:[null]).map(h=>({label:h===null?g:g+' | '+h,values:records.filter(r=>r.primary===g&&(h===null||r.secondary===h)&&finite(r.y)).map(r=>r.y)}))).filter(b=>b.values.length);
 const comparisons=[];
 for(let i=0;i<bars.length;i++)for(let j=i+1;j<bars.length;j++){
  const a=bars[i],b=bars[j],result=welchTest(a.values,b.values);
  comparisons.push({a:a.label,b:b.label,p:result&&finite(result.p)?result.p:null});
 }
 return comparisons;
}
function taskComparisonWelchAnnotations(comparisons){
 const dark=document.documentElement.dataset.theme==='dark',base={xref:'paper',yref:'paper',x:.5,y:1,yanchor:'bottom',xanchor:'center',showarrow:false,font:{size:10,color:dark?'#cbd5e1':'#233448'}};
 return comparisons.map((c,i)=>({...base,yshift:26+16*(comparisons.length-1-i),text:esc(c.a)+' vs '+esc(c.b)+' · '+(c.p===null?'p unavailable':c.p<.001?'p = '+c.p.toExponential(2):'p = '+c.p.toFixed(3)),font:{...base.font,color:c.p!==null&&c.p<.05?(dark?'#ff777e':'#c62828'):base.font.color}}));
}
function plotMetric(id,m,fs,extra={},cachedRecords=null,cachedTest=undefined){const records=cachedRecords??metricPlotRecords(m,fs),eligible=records.filter(r=>finite(r.y));let groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh,'secondary'),samples=groups.map(g=>eligible.filter(r=>r.primary===g).map(r=>r.y)),test=cachedTest===undefined?recordingGroupTest(records.map(r=>({y:r.y,f:[r.primary,r.secondary]}))):cachedTest,data=[{type:'bar',x:groups.map((_,i)=>i),y:samples.map(mean),marker:{color:groups.map(color)},opacity:.45,showlegend:false}];metricDisplaySnapshots.set($(id),{m,fs,extra,records,test});const splitPrimary=multiTask()||primaryGroupDisplay==='Bars',splitSecondary=!!gh&&secondaryGroupDisplay==='Bars';
 const displayGroups=splitPrimary||multiTask()?groups:['All'];const crowded=multiTask()&&displayGroups.length*(splitSecondary?hues.length:1)>=8;
 const position=r=>{const g=splitPrimary?groups.indexOf(r.primary):0,h=splitSecondary?hues.indexOf(r.secondary):0;return g+(splitSecondary?(h-(hues.length-1)/2)*.76/hues.length:0)};
 const width=splitSecondary?.72/hues.length:.62;
 const comparisons=multiTask()?taskComparisonWelch(eligible,groups,hues,splitSecondary):[],comparisonAnnotations=taskComparisonWelchAnnotations(comparisons),comparisonHead=comparisons.length?32+16*comparisons.length:0;
 data=(splitSecondary?hues:['All']).map((h,hi)=>{
  const positions=[],values=[],fills=[],outlines=[],errors=[];
  for(const [gi,g] of displayGroups.entries()){
   const sub=eligible.filter(r=>(!splitPrimary||r.primary===g)&&(!splitSecondary||r.secondary===h));
   const c=splitSecondary?(secondaryColor(h)||(splitPrimary?color(g):palette[hi%palette.length])):splitPrimary?color(g):'#8795a5';
   const marker=splitPrimary&&splitSecondary&&!secondaryColor(h)?secondaryCircleMarker(c,hi):{color:c,line:{color:c,width:1}};
   positions.push(gi+(splitSecondary?(hi-(hues.length-1)/2)*.76/hues.length:0));values.push(mean(sub.map(r=>r.y)));errors.push(taskComparisonCI(sub.map(r=>r.y)));fills.push(marker.color);outlines.push(marker.line.color);
  }
  return {type:'bar',x:positions,y:values,width,...(crowded?{error_y:{type:'data',array:errors,visible:errors.some(finite),thickness:1,width:3},name:h,showlegend:splitSecondary}:{}),marker:{color:fills,line:{color:outlines,width:splitPrimary&&splitSecondary&&hi%4!==0?1.8:1}},opacity:.65,showlegend:crowded&&splitSecondary,...(splitSecondary?{legendgroup:h}:{})};
 });
 if(!crowded)for(let [i,h] of hues.entries()){let sub=eligible.filter(r=>r.secondary===h);const grayKey=!!gh&&gh.toLowerCase()==='sex'&&!secondaryColor(h);data.push({mode:'markers',x:sub.map((r,j)=>position(r)+((j*0.61803399)%1-.5)*Math.min(.25,width*.7)),y:sub.map(r=>r.y),text:sub.map(({f})=>esc(f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop())),customdata:sub.map(({f})=>({fedRecording:f.name})),hovertemplate:'%{text} · %{y:.4g}<extra></extra>',hoverlabel:{bgcolor:document.documentElement.dataset.theme==='dark'?'rgba(27,37,53,0.92)':'rgba(255,255,255,0.92)',bordercolor:'rgba(0,0,0,0)',font:{size:11,color:document.documentElement.dataset.theme==='dark'?'#dbe4ef':'#334155'}},name:h,showlegend:!!gh&&!grayKey,legendgroup:h,marker:groupMarker(sub.map(r=>color(r.primary)),h,i,{size:6,opacity:.85})});if(grayKey&&sub.length)data.push({type:'scatter',mode:'markers',x:[null],y:[null],name:h,legendgroup:h,showlegend:true,hoverinfo:'skip',marker:secondaryCircleMarker('#808080',i,{size:6})})}if(!splitPrimary&&gx)for(const g of groups)data.push({type:'scatter',mode:'markers',x:[null],y:[null],name:esc(g),marker:{color:color(g),symbol:'circle',size:6},showlegend:true,hoverinfo:'skip'});if(!eligible.length){$(id).innerHTML='<p class="empty-state">No eligible values.</p>';return}$(id).dataset.helpMetric=m;plot(id,data,'',m,{height:330,legend:{orientation:'h',x:.5,xanchor:'center',y:test?1.15:1.02,yanchor:'bottom'},annotations:comparisons.length?comparisonAnnotations:barTestAnnotations(test, false),margin:{l:55,r:12,t:test?72:42,b:45},xaxis:{tickmode:'array',tickvals:displayGroups.map((_,i)=>i),tickangle:multiTask()&&displayGroups.length>=4?-35:0,tickfont:{size:multiTask()?10:12},automargin:true,ticktext:displayGroups.map((g,i)=>esc(g)+'<br><span style="font-size:10px">n='+(splitPrimary?samples[i].length:eligible.length)+'</span>'),showgrid:false,zeroline:false},yaxis:{title:axisLabel(m),automargin:true,showline:true,showgrid:false,zeroline:false,...(m.includes('Accuracy')?{range:[0,1]}:m.startsWith('Meal_pct_')?{rangemode:'tozero'}:{})},shapes:m.includes('Accuracy')?[chanceLine]:[],barmode:'overlay',bargap:.38,...extra,height:(extra.height||330)+comparisonHead+(comparisons.length&&gh?45:0),margin:{l:55,r:12,t:test?72:42,b:45,...extra.margin,b:(multiTask()&&displayGroups.length>=4?100:extra.margin?.b||45)+(comparisons.length&&gh?45:0),t:Math.max(extra.margin?.t||0,test?72:42)+comparisonHead},legend:{orientation:'h',x:.5,xanchor:'center',yanchor:'bottom',...extra.legend,font:{size:multiTask()?9:11},y:comparisons.length&&gh?-.28:test?1.15:1.02,groupclick:'togglegroup'}},{traceFaithful:true,groups,colors:groups.map(color),label:axisLabel(m),rows:eligible.map(r=>({filename:r.f.name,group:r.primary,value:r.y,...(gh?{secondary_group:r.secondary}:{})})),secondary:gh?'secondary_group':null})}
function barTestAnnotations(test, primaryGroupOnly) {
  if (!test) return [];
  const prefix = primaryGroupOnly ? 'Primary · ' : '';
  const base = {
    xref: 'paper', yref: 'paper', x: 0.5, y: 1,
    yanchor: 'bottom', yshift: 7, showarrow: false,
    font: {size: 11, color: document.documentElement.dataset.theme==='dark'?'#cbd5e1':'#233448'}
  };
  if (!(test.p < 0.05)) return [{...base, xanchor: 'center', text: prefix + test.label}];
  return [
    {...base, xanchor: 'right', xshift: -3, text: prefix + test.name + ' ·'},
    {
      ...base, xanchor: 'left', text: test.pLabel,
      font: {...base.font, color: document.documentElement.dataset.theme==='dark'?'#ffbabe':'#bd626a'}
    }
  ];
}

function metricPlotTest(m,fs,samples){return recordingGroupTest(fs.map(f=>({y:summary(f)[m],f:[group(f,gx),group(f,gh,'secondary')]})));}
function recordingGroupTest(pts){if(multiTask())return null;pts=pts.filter(r=>finite(r.y));const groups=uniq(pts.map(r=>r.f[0]));if(groups.length<2)return null;if(groups.length===2&&(!gh||uniq(pts.map(r=>r.f[1])).length<=1))return barTest(groups.map(g=>pts.filter(r=>r.f[0]===g).map(r=>r.y)));const row=modelStats(pts,[gx||'Group',gh||'Hue']).find(r=>r.Effect===(gx||'Group'));if(!row||!finite(row.p))return null;const name='ANOVA: '+(gx||'Group'),p=row.p,pLabel=p<.001?'p < 0.001':'p = '+p.toFixed(3);return {name,p,pLabel,label:name+' · '+pLabel}}
