// Center on an observed value first so identical decimal samples have exactly zero spread.
function withinGroupSumSquares(values){
 const origin=values[0],center=values.reduce((sum,x)=>sum+(x-origin),0)/values.length;
 return values.reduce((sum,x)=>sum+((x-origin)-center)**2,0);
}
// Shared two-sided Welch test for plot annotations and statistical tables.
function welchTest(u,v){
 if(u.length<2||v.length<2)return null;
 const diff=mean(u)-mean(v),a=withinGroupSumSquares(u)/((u.length-1)*u.length),b=withinGroupSumSquares(v)/((v.length-1)*v.length),se=Math.sqrt(a+b);
 if(!(se>0))return null;
 const df=(a+b)**2/(a*a/(u.length-1)+b*b/(v.length-1)),t=diff/se;
 const p=jStat.ibeta(df/(df+t*t),df/2,.5),crit=jStat.studentt.inv(.975,df);
 const pooled=Math.sqrt(((u.length-1)*a*u.length+(v.length-1)*b*v.length)/(u.length+v.length-2));
 return {Effect:'Welch t-test',t,df,p,Mean_difference:diff,CI95_low:diff-crit*se,CI95_high:diff+crit*se,Hedges_g:pooled>0?(1-3/(4*(u.length+v.length)-9))*diff/pooled:NaN};
}
// FEDViz — analysis/statistics.js
function barTest(samples) {
  const groups = samples.filter(v => v.length);
  if (groups.length < 2) return null;
  const two = groups.length === 2;
  const name = two ? 'Welch t-test' : 'One-way ANOVA';
  const unavailable = reason => ({label: name + ' · ' + reason});
  if (groups.some(v => v.length < 2)) return unavailable('insufficient n');
  const means = groups.map(mean);
  let p;
  if (two) {
    const result=welchTest(...groups);
    if(!result)return unavailable('zero within-group variance');
    p=result.p;
  } else {
    const n = groups.reduce((sum,v) => sum+v.length,0);
    const grand = means.reduce((sum,v,i) => sum+v*groups[i].length,0)/n;
    const within = groups.reduce((sum,group)=>sum+withinGroupSumSquares(group),0);
    if (within === 0) return unavailable('zero within-group variance');
    const between = means.reduce((sum,v,i) => sum+groups[i].length*(v-grand)**2,0);
    const d1 = groups.length-1, d2 = n-groups.length;
    const f = (between/d1)/(within/d2);
    p = jStat.ibeta(d2/(d2+d1*f),d2/2,d1/2);
  }
  if (!Number.isFinite(p)) return unavailable('undefined');
  const pLabel = p < 0.001 ? 'p < 0.001' : 'p = ' + p.toFixed(3);
  return {label: name + ' · ' + pLabel, name, p, pLabel};
}
const chanceLine={type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0.5,y1:0.5,line:{color:'#bfc3c8',width:1,dash:'dash'}};

// Primary-group contrasts within each selected secondary-factor level.
function stratifiedWelchComparisons(pts,a,b,secondary=false){
 const levels=secondary?uniq(pts.filter(p=>[a,b].includes(p.f[0])).map(p=>p.f[1])):[null];
 return levels.flatMap(level=>{const rows=pts.filter(p=>level===null||p.f[1]===level),u=rows.filter(p=>p.f[0]===a).map(p=>p.y),v=rows.filter(p=>p.f[0]===b).map(p=>p.y),result=welchTest(u,v);return result&&finite(result.t)?[{level,nA:u.length,nB:v.length,result}]:[]});
}
