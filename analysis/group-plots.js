// FEDViz — analysis/group-plots.js
// Snapshot metric values and group labels once per plot; never persist mutable metadata.
function metricPlotRecords(m,fs){return fs.map(f=>({f,y:summary(f)[m],primary:group(f,gx),secondary:group(f,gh)}))}
function plotMetric(id,m,fs,extra={}){const records=metricPlotRecords(m,fs),eligible=records.filter(r=>finite(r.y));let groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh),samples=groups.map(g=>eligible.filter(r=>r.primary===g).map(r=>r.y)),test=recordingGroupTest(records.map(r=>({y:r.y,f:[r.primary,r.secondary]}))),data=[{type:'bar',x:groups.map((_,i)=>i),y:samples.map(mean),marker:{color:groups.map(color)},opacity:.45,showlegend:false}];for(let [i,h] of hues.entries()){let sub=eligible.filter(r=>r.secondary===h);const grayKey=!!gh&&gh.toLowerCase()==='sex',symbol=['circle','x','diamond','square'][i%4];data.push({mode:'markers',x:sub.map((r,j)=>groups.indexOf(r.primary)+((j*0.61803399)%1-.5)*.25),y:sub.map(r=>r.y),text:sub.map(({f})=>esc(f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop())),customdata:sub.map(({f})=>({fedRecording:f.name})),hovertemplate:'%{text} · %{y:.4g}<extra></extra>',hoverlabel:{bgcolor:document.documentElement.dataset.theme==='dark'?'rgba(27,37,53,0.92)':'rgba(255,255,255,0.92)',bordercolor:'rgba(0,0,0,0)',font:{size:11,color:document.documentElement.dataset.theme==='dark'?'#dbe4ef':'#334155'}},name:h,showlegend:!!gh&&!grayKey,legendgroup:h,marker:{size:9,opacity:0.5,color:sub.map(r=>color(r.primary)),symbol,line:{color:'#233448',width:1}}});if(grayKey&&sub.length)data.push({type:'scatter',mode:'markers',x:[null],y:[null],name:h,legendgroup:h,showlegend:true,hoverinfo:'skip',marker:{size:9,color:'#808080',symbol,line:{color:'#434343',width:1}}})}if(!eligible.length){$(id).innerHTML='<p class="empty-state">No eligible values.</p>';return}$(id).dataset.helpMetric=m;plot(id,data,'',m,{height:330,legend:{orientation:'h',x:.5,xanchor:'center',y:test?1.15:1.02,yanchor:'bottom'},annotations:barTestAnnotations(test, false),margin:{l:55,r:12,t:test?72:42,b:45},xaxis:{tickmode:'array',tickvals:groups.map((_,i)=>i),ticktext:groups.map((g,i)=>esc(g)+'<br><span style="font-size:10px">n='+samples[i].length+'</span>'),showgrid:false,zeroline:false},yaxis:{title:axisLabel(m),automargin:true,showline:true,showgrid:false,zeroline:false,...(m.includes('Accuracy')?{range:[0,1]}:m.startsWith('Meal_pct_')?{rangemode:'tozero'}:{})},shapes:m.includes('Accuracy')?[chanceLine]:[],bargap:.38,...extra,margin:{l:55,r:12,t:test?72:42,b:45,...extra.margin,t:Math.max(extra.margin?.t||0,test?72:42)},legend:{orientation:'h',x:.5,xanchor:'center',yanchor:'bottom',...extra.legend,y:test?1.15:1.02}},{groups,colors:groups.map(color),label:axisLabel(m),rows:eligible.map(r=>({filename:r.f.name,group:r.primary,value:r.y,...(gh?{secondary_group:r.secondary}:{})})),secondary:gh?'secondary_group':null})}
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

function metricPlotTest(m,fs,samples){return recordingGroupTest(fs.map(f=>({y:summary(f)[m],f:[group(f,gx),group(f,gh)]})));}
function recordingGroupTest(pts){pts=pts.filter(r=>finite(r.y));const groups=uniq(pts.map(r=>r.f[0]));if(groups.length<2)return null;if(groups.length===2&&(!gh||uniq(pts.map(r=>r.f[1])).length<=1))return barTest(groups.map(g=>pts.filter(r=>r.f[0]===g).map(r=>r.y)));const row=modelStats(pts,[gx||'Group',gh||'Hue']).find(r=>r.Effect===(gx||'Group'));if(!row||!finite(row.p))return null;const name='ANOVA: '+(gx||'Group'),p=row.p,pLabel=p<.001?'p < 0.001':'p = '+p.toFixed(3);return {name,p,pLabel,label:name+' · '+pLabel}}
