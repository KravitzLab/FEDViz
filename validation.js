// FEDViz — validation.js
function runScientificValidation(){
 const results=[],snapshot={slice:{...slice},qc:{...qc},gap:mealGap,minimum:mealMinimum,logs:[...logs]};
 const H=3600000,T=Date.UTC(2025,0,1,18),row=(h,e='Left',extra={})=>({t:T+h*H,e,rich:'Left',concat:null,pc:NaN,lc:NaN,rc:NaN,bpc:NaN,rt:NaN,pt:NaN,mt:NaN,pr:0,pl:100,...extra});
 const rec=(rows,name='validation.csv')=>({name,rows,meta:{Session_type:'Bandit'},baseMeta:{Session_type:'Bandit'},sessionType:'Bandit',secondsOK:true,profile:null});
 const test=(name,expected,fn,tol=1e-8)=>{
  try{const actual=fn(),pass=typeof expected==='number'?finite(actual)&&Math.abs(actual-expected)<=tol:JSON.stringify(actual)===JSON.stringify(expected);results.push({Test:name,Status:pass?'PASS':'FAIL',Expected:JSON.stringify(expected),Actual:JSON.stringify(actual)??String(actual)})}
  catch(e){results.push({Test:name,Status:'FAIL',Expected:JSON.stringify(expected),Actual:String(e.message||e)})}
 };
 try{
  Object.assign(slice,sliceDefaults,{syncMode:'None',omitInitialBlock:false,omitFinalBlock:false});Object.assign(qc,qcDefaults);mealGap=60;mealMinimum=2;
  test('Task comparison keeps implicit primary Task separate from identical secondary metadata',[true,true,true,true,true],()=>{
   const old=[selectedProtocol,gx,gh];try{
    selectedProtocol='Tasks:'+JSON.stringify(['FR1','Bandit100']);gx='';gh='';
    const a={name:'a.csv',rows:[row(0)],sessionType:'FR1',meta:{Session_type:'FR1',Group:'A'}},b={name:'b.csv',rows:[row(0)],sessionType:'Bandit100',meta:{Session_type:'Bandit100',Group:'A'}};
    const separate=group(a,gx)!==group(b,gx),none=group(a,gh,'secondary')==='All'&&group(b,gh,'secondary')==='All';
    const count=uniqueGroups([a,b],gx).length===2;
    gx=gh='Group';return [separate,none,count,group(a,gx)!==group(b,gx),uniqueGroups([a,b],gh,'secondary').join(',')==='A'];
   }finally{[selectedProtocol,gx,gh]=old}
  });
  test('Task comparison CI is undefined for fewer than two recordings',[null,null,0],()=>[taskComparisonCI([]),taskComparisonCI([1]),taskComparisonCI([1,1])]);
  test('Trace-faithful Python metric export retains precise values, secondary observations and confidence intervals',[true,true,true,true],()=>{
   const script=pythonPlotCode('test',[{type:'bar',x:[0,1],y:[.123456789,2],width:.3,marker:{color:['#123456','#654321']},error_y:{array:[null,.23456789],visible:true}}],{xaxis:{tickvals:[0,1],ticktext:['A','B']}},{rows:[{filename:'a',group:'A',secondary_group:'M',value:.123456789}]});
   return [script.includes('0.123456789'),script.includes('"secondary_group": "M"'),script.includes('ax.errorbar'),script.includes('0.23456789')&&script.includes('"ci": None')];
  });
  test('Partial block omission does not change QC trial or switch counts',[4,1,2],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:36,timeMin:36,requireFull:false,omitFinalBlock:true});const f=rec([row(0,'Left',{bpc:0}),row(12,'Left',{bpc:20}),row(24,'Right',{bpc:0,rich:'Right'}),row(36,'Right',{bpc:2,rich:'Right'})]);const p=profile(qcSlice(f));return [p.trials,p.switches,sliceRows(f).filter(choice).length]}finally{Object.assign(slice,old)}});
  test('Partial final block does not reduce hours or trial eligibility',[true,true,36,2],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:36,timeMin:36,requireFull:false,omitFinalBlock:true});const a=[row(0,'Left',{bpc:0}),row(12,'Left',{bpc:20}),row(24,'Right',{bpc:0,rich:'Right'}),row(36,'Right',{bpc:2,rich:'Right'})],f=rec(a);const hours=meetsWindow(f),duration=qcHours(f);Object.assign(slice,{mode:'Trials',timeEdge:null,trialEdge:'First',trialN:4,trialMin:4});return [hours,meetsWindow(f),duration,sliceRows(f).filter(choice).length]}finally{Object.assign(slice,old)}});
  test('Minimum and maximum trials retain shorter eligible recordings',[true,false],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Trials',trialEdge:'First',trialN:10,trialMin:2,requireFull:false});const f=rec([row(0,'Left'),row(1,'Right'),row(2,'Left')]);const yes=meetsWindow(f);slice.trialMin=4;return [yes,meetsWindow(f)]}finally{Object.assign(slice,old)}});
  test('Middle hour window retains exact boundaries and excludes short recordings',[true,false,5,[1,2,3,6],[2,3,6]],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'Window',timeStart:1,timeN:6,requireFull:false});const f=rec([row(0),row(1),row(2),row(3),row(6),row(7)]),short=rec([row(0),row(4)]);const a=[meetsWindow(f),meetsWindow(short),qcHours(f),sliceRows(f).map(r=>(r.t-T)/H)];slice.timeStart=2;return [...a,sliceRows(f).map(r=>(r.t-T)/H)]}finally{Object.assign(slice,old)}});
  test('Minimum and maximum hours retain shorter eligible recordings',[true,false],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:48,timeMin:12,requireFull:false});const f=rec([row(0),row(24)]);const yes=meetsWindow(f);slice.timeMin=30;return [yes,meetsWindow(f)]}finally{Object.assign(slice,old)}});
  test('PCA prioritizes all recordings over incomplete metrics',[4,['a','b'],['c','d'],true],()=>{const rows=[{v:{a:1,b:2,c:1,d:1}},{v:{a:2,b:4,c:2,d:1}},{v:{a:3,b:1,c:NaN,d:1}},{v:{a:4,b:3,c:4,d:1}}],p=fullCohortPCASelection(rows,['a','b','c','d']);return [p.rows.length,p.keys,p.omitted.map(o=>o.metric),!!p.result]});
  test('PCA never drops recordings to recover a fit',[4,1,false],()=>{const p=fullCohortPCASelection([{v:{a:1,b:2}},{v:{a:2,b:4}},{v:{a:3,b:1}},{v:{a:4,b:NaN}}],['a','b']);return [p.rows.length,p.keys.length,!!p.result]});
  test('Shared correlation registry deduplicates metric IDs',[1,true],()=>{const k=Object.keys(correlationExtraLabels)[0],names=correlationMetricNames([k,k,'Total_pellets']);return [names.filter(m=>m===k).length,names.includes('Total_pellets')]});
  test('Metric plot snapshots retain zero, missing values and current grouping',[true,true,true,true],()=>{const oldG=gx,oldH=gh;try{gx='Group';gh='Sex';const f={name:'a',meta:{Group:'A',Sex:'F'},analysisValues:{Accuracy:0}},g={name:'b',meta:{Group:'B',Sex:'M'},analysisValues:{Accuracy:NaN}},a=metricPlotRecords('Accuracy',[f,g]);f.meta.Group='C';f.analysisValues.Accuracy=.5;const b=metricPlotRecords('Accuracy',[f,g]);return [a[0].y===0,Number.isNaN(a[1].y),a[0].primary==='A'&&a[0].secondary==='F',b[0].y===.5&&b[0].primary==='C']}finally{gx=oldG;gh=oldH}});
  test('Shared metric availability preserves order and zero',['b','a'],()=>metricsWithFiniteValues(['b','c','a'],[{a:0,b:NaN,c:NaN},{b:1}]));
  test('Shared Discovery classification preserves behavioral eligibility',[true,false,true,false,true,false],()=>['Total_pellets','Weight_Final','BEAM_activity_Light','BEAM_temperature_C','BEAM_cosinor_R2','Recording_hours'].map(isBehavioralMetric));
  test('Cross-task registry includes BEAM phase and extra metrics',[true,true,true],()=>{const names=crossTaskMetricNames();return ['BEAM_activity_Light','BEAM_cosinor_R2','Meal_init_rmst_90_min'].map(m=>names.includes(m))});
  test('Registry protocol defaults remain independent arrays',[true,true,true],()=>{const a=protocolDefaults('FR1');a.pop();return [protocolDefaults('FR1').includes('Meal_pct_outside'),protocolDefaults('BEAM').includes('BEAM_activity_mean'),protocolDefaults('PRExp').includes('Demand_alpha_FR')]});
  test('Registry preserves axis and selector labels',['Total accuracy','Total accuracy','Total accuracy','Pre-reversal accuracy (Day)','custom_field'],()=>[axisLabel('Accuracy'),metricSelectionLabel('Accuracy','Analysis'),metricSelectionLabel('Accuracy','Correlational analyses'),axisLabel('PeakAccuracy_Day'),axisLabel('custom_field')]);
  test('Recovery slope uses exactly the plotted reversal windows and keeps negative slopes',true,()=>{const make=(post)=>[...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:11},(_,i)=>row((11+i)/3600,post[i]?'Right':'Left',{rich:'Right'}))];const a=make([0,0,0,1,1,1,1,1,1,1,1]),b=make([1,1,1,0,0,0,0,0,0,0,0]),m=reversalMetrics(a),neg=reversalMetrics(b),short=reversalMetrics(a.slice(0,-1)),p=reversalProfile(a);return Math.abs(m.Reversal_recovery_slope-4.5/17.5)<1e-12&&Math.abs(neg.Reversal_recovery_slope+4.5/17.5)<1e-12&&m.Reversal_recovery_n===p.count[30]&&short.Reversal_recovery_n===0&&Number.isNaN(short.Reversal_recovery_slope)});
  test('Registry definition lookup retains first matching row',true,()=>metricDefinition('PeakAccuracy')===metricDefinitionRows.find(r=>r[0]==='PeakAccuracy')&&!!metricDefinition('PeakAccuracy'));
  test('Shared scatter markers retain QC identity and style',[true,[{fedRecording:'mouse<&'}],[1],[2],7,false],()=>{const t=scatterMarkerTrace({x:[1],y:[2],ids:['mouse<&'],idKey:'fedRecording',name:'G',marker:{size:7},showlegend:false});return [t.text[0]===esc('mouse<&'),t.customdata,t.x,t.y,t.marker.size,t.showlegend]});
  test('Shared scatter mouse identity and escaping',[true,true],()=>{const t=scatterMarkerTrace({x:[1],y:[2],ids:['<m>'],idKey:'mouseID',name:'G',marker:{}});return [t.customdata[0].mouseID==='<m>',t.text[0]===esc('<m>')]});
  test('Shared scatter regression endpoints',[[1,5],[3,11],false],()=>{const t=scatterFitTrace([5,1,3],{intercept:1,slope:2},{color:'#000'});return [t.x,t.y,t.showlegend]});
  test('Circadian idle hours contribute zero active and inactive pokes',[1,0,0,true],()=>{
   const f=rec([row(0,'Startup'),row(.5),row(4,'Status'),row(12,'Status')]);
   const clock=computeCircProfile(f,['Active_Pokes','Inactive_Pokes','Accuracy']);
   return [circValue(clock[18],'Active_Pokes'),circValue(clock[19],'Active_Pokes'),circValue(clock[19],'Inactive_Pokes'),!finite(circValue(clock[19],'Accuracy'))];
  });
  test('BEAM coverage and hourly bins agree with blank edge samples',[2,1,1,[75,75]],()=>{
   const rows=[{t:T,activity:NaN},{t:T+H,activity:.75},{t:T+2*H,activity:NaN}],c=beamCoverage(rows);
   return [c.elapsed,c.observed,c.missing,[...beamHourlyBins(rows,'activity').values()]];
  });
  test('BEAM actigram preserves missing hours and maps activity to ZT',[75,75,null],()=>{
   const t=Date.UTC(2025,0,1,((circLightsOff+12)%24+24)%24);
   const f={rows:[{t,e:'BEAM',activity:NaN},{t:t+H,e:'BEAM',activity:.75},{t:t+2*H,e:'BEAM',activity:NaN}],sessionType:'BEAM',meta:{}};
   return beamActigramMatrix(f)[0].slice(0,3);
  });
  test('BEAM shared phase metrics retain nine-hour coverage threshold',[4,true],()=>{const a=new Map(Array.from({length:9},(_,h)=>[h,h]));const v=beamPhaseValues('activity',a);return [v.BEAM_activity_Light,Number.isNaN(v.BEAM_activity_Dark)]});
  test('BEAM shared rhythm fields preserve missing and fitted values',[true,2,3,4,0.5],()=>{const a=beamRhythmValues(null),b=beamRhythmValues({mesor:2,range:3,peak:4,r2:.5});return [Number.isNaN(a.BEAM_cosinor_mesor),b.BEAM_cosinor_mesor,b.BEAM_cosinor_range,b.BEAM_cosinor_peak_ZT,b.BEAM_cosinor_R2]});
  test('Shared source grouping retains unresolved files and source order',[['m',['a','c']],['',['b']],['',['d']]],()=>groupRecordingSources([{name:'a',id:'m'},{name:'b',id:''},{name:'c',id:'m'},{name:'d',id:''}],f=>f.id).map(g=>[g.id,g.sources.map(f=>f.name)]));
  test('Shared PCA score rows preserve metadata and score order',[{id:'a',PC1:1,PC2:2},{id:'b',PC1:3,PC2:4}],()=>pcaScoreRows(['a','b'],{scores:[[1,2],[3,4]]},id=>({id})));
  test('Shared PCA loading rank and plot order',[['b','a','c'],['C','A','B'],[0,.2,.9]],()=>{const loads=pcaLoadingRows(['a','b','c'],[{weights:[.2,.9,0]},{weights:[.4,.1,.1]}]),t=pcaLoadingTraces(loads,m=>m.toUpperCase());return [loads.map(r=>r.Metric),t[0].y,t[0].x]});
  test('Shared PCA variance labels',['PC1 (60.0%)','PC2 (25.1%)'],()=>pcaVarianceLabels([{variance:60},{variance:25.12}]));
  test('Temporary protocol state restores filters and grouping',[true,true,true],()=>{const s=captureTemporaryProtocolState();try{applyProtocolSettings(null,true);gx='temporary';circLightsOff=6;selectedProtocol='BEAM';return [qc.pellets===0,qc.hours===0,autoGroup===true]}finally{restoreTemporaryProtocolState(s)}});
  test('Temporary protocol state round trip restores saved values',true,()=>{const s=captureTemporaryProtocolState();try{applyProtocolSettings(null,true);selectedProtocol='BEAM';gx='temporary';view='Stats';restoreTemporaryProtocolState(s);return JSON.stringify(captureProtocolSettings())===JSON.stringify(s.settings)&&selectedProtocol===s.protocol&&view===s.view&&JSON.stringify(qc)===JSON.stringify(s.qc)}finally{restoreTemporaryProtocolState(s)}});
  test('Protocol switching applies saved and default analysis options',[true,true,4,7,false,false,1,18],()=>{const s=captureTemporaryProtocolState();try{applyProtocolSettings({...s.settings,excludeCircadianGaps:true,fr1CommonDuration:true,banditSwitchMin:4,circLightsOff:7},true);const a=[excludeCircadianGaps,fr1CommonDuration,banditSwitchMin,circLightsOff];applyProtocolSettings(null,true);return [...a,excludeCircadianGaps,fr1CommonDuration,banditSwitchMin,circLightsOff]}finally{restoreTemporaryProtocolState(s)}});
  test('BEAM derived metric registry uses explicit units',[true,true,true],()=>{const m=correlationMetricNames([]);return [m.includes('BEAM_activity_Light'),m.includes('BEAM_cosinor_R2'),axisLabel('BEAM_activity_Light').includes('%')]});
  test('BEAM correlation metrics share Stats provider',true,()=>{const f={name:'beam-regression',meta:{Session_type:'BEAM'},sessionType:'BEAM',rows:Array.from({length:49},(_,i)=>({t:T+i*H/2,activity:.4+.1*Math.cos(i*Math.PI/24),inactivity:.6-.1*Math.cos(i*Math.PI/24)})),secondsOK:false};calc(f);const a=beamStatsValues(f),b=correlationMetricRows([f])[0].v;return Object.keys(beamDerivedMetricLabels).every(k=>Object.is(a[k],b[k]))&&finite(b.BEAM_activity_Light)});
  test('Secondary grouping stratifies pairwise contrasts',[2,3,3],()=>{const pts=['M','F'].flatMap((s,i)=>['A','B'].flatMap((g,j)=>[0,1,2].map(k=>({f:[g,s],y:i*10+j+k}))));const a=stratifiedWelchComparisons(pts,'A','B',true);return [a.length,a[0].nA,a[1].nB]});
  test('Stats contrasts are tested minus reference, regardless of group order',[true,true,true,true,true],()=>{
   const pts=['Wt','Het'].flatMap((g,i)=>[0,1,2].map(k=>({f:[g,'CDKL5'],y:10*i+k})));
   const [a,b]=statsContrast('Wt','Het','Wt'),x=stratifiedWelchComparisons(pts,a,b,true)[0].result,y=stratifiedWelchComparisons(pts,b,a,true)[0].result;
   return [a==='Het'&&b==='Wt',x.Mean_difference>0&&x.Hedges_g>0&&x.t>0,x.p===y.p,x.CI95_low===-y.CI95_high&&x.CI95_high===-y.CI95_low,statsContrast('Het','Wt','Wt').join(',')==='Het,Wt'];
  });
  test('Scoped genotype joins retain raw metadata, apply across grouping roles and undo',[true,true,true,true,true,true],()=>{
   const old=structuredClone(groupJoins);try{
    const a={meta:{Gene:'CDKL5',Genotype:'Hom'}},b={meta:{Gene:'CDKL5',Genotype:'Hemi'}},c={meta:{Gene:'Other',Genotype:'Hom'}};
    const rule={field:'Genotype',scopeField:'Gene',scopeValue:'CDKL5',values:['Hom','Hemi'],label:'Hom + Hemi'};
    restoreGroupJoins([rule]);const first=joinedGroupValue(a,'Genotype')==='Hom + Hemi'&&joinedGroupValue(b,'Genotype')==='Hom + Hemi';
    const scope=joinedGroupValue(c,'Genotype')==='Hom',raw=a.meta.Genotype==='Hom'&&b.meta.Genotype==='Hemi',composite=joinedGroupValue(a,'Gene ⊕ Genotype')==='CDKL5 | Hom + Hemi';
    const exported=analysisGroupExportFields(a).Analysis_group_Genotype==='Hom + Hemi',collision=overlappingJoin(rule,{...rule,scopeField:'',scopeValue:'',label:'Other merged'});restoreGroupJoins([]);
    return [first,scope,raw,composite,exported,collision&&joinedGroupValue(a,'Genotype')==='Hom'];
   }finally{restoreGroupJoins(old)}
  });
  test('Group visibility is metadata scoped, reversible and independent of QC',[true,true,true,true],()=>{
   const before=[...hiddenGroupFilters].map(([k,v])=>[k,[...v]]);try{
    hiddenGroupFilters.clear();const a={meta:{Gene:'CDKL5',Genotype:'Het'}},b={meta:{Gene:'CDKL5',Genotype:'Wt'}},c={meta:{Gene:'Other',Genotype:'Het'}};
    setGroupVisible('Gene','CDKL5',false);const both=hiddenByGroup(a)&&hiddenByGroup(b)&&!hiddenByGroup(c);setGroupVisible('Genotype','Het',false);const intersection=hiddenByGroup(c);setGroupVisible('Gene','CDKL5',true);const reversible=hiddenByGroup(a)&&!hiddenByGroup(b);restoreGroupFilters([]);return [both,intersection,reversible,!hiddenByGroup(a)&&!hiddenByGroup(c)];
   }finally{restoreGroupFilters(before)}
  });
  test('Observation duration and rate use the same denominator',[4,2,12],()=>{const f=rec([row(1,'Pellet'),row(3,'Pellet')]);f.observedStart=T;f.alignedEnd=T+4*H;calc(f);return [f.m.Recording_hours,f.m.Event_span_hours,f.m.Daily_Pellets]});
  test('Reversal windows never cross startup',[0,0,0],()=>{const a=[...Array.from({length:11},(_,i)=>row(i/3600)),row(11/3600,'Startup'),...Array.from({length:11},(_,i)=>row((12+i)/3600,'Right',{rich:'Right'}))];return [rev(a,11).length,extendedReversals(a).length,reversalMetrics(a).Bandit_reversals]});
  test('Conflicting probability trials remain in raw counts but not accuracy',[2,1,1],()=>{const f=rec([row(0),row(1,'Right',{probConflict:true})]);calc(f);return [f.m.Total_pokes,f.m.Accuracy,f.m.Probability_conflict_trials]});
  test('Conflicting probability trials invalidate reversal windows',[0,0],()=>{const a=[...Array.from({length:11},(_,i)=>row(i/3600,'Left',{probConflict:i===5})),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))];return [rev(a,11).length,extendedReversals(a).length]});
  test('Default filters keep incomplete blocks',[false,false],()=>[sliceDefaults.omitInitialBlock,sliceDefaults.omitFinalBlock]);
  test('Relationship discovery includes within-task metrics and supports scope filters',[true,true,true,true],()=>{
   const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets',c='PR1 · Total_pellets',z='FR1 · Total_pokes';
   const rows=Array.from({length:10},(_,i)=>({v:{[a]:i,[b]:9-i,[c]:1,[z]:i}}));
   const p=anchorCorrelations({rows,metrics:[a,b,c,z]},a);
   return [p.length===2,p.every(v=>Math.abs(v.fit.r2-1)<1e-9),anchorCorrelations({rows,metrics:[a,b,c,z]},a,5,'within')[0]?.b===z,anchorCorrelations({rows,metrics:[a,b,c,z]},a,5,'across')[0]?.b===b];
  });
  test('Cross-task permutation is reproducible and Holm is monotonic',[true,true,true],()=>{
   const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets';
   const rows=Array.from({length:12},(_,i)=>({v:{[a]:i*2,[b]:i}}));
   const p=anchorCorrelations({rows,metrics:[a,b]},a)[0];
   const x=crossPermutationP(p,999,crossPermutationRng()),y=crossPermutationP(p,999,crossPermutationRng());
   const tests=crossAdjustHolm([{permutationP:.01},{permutationP:.03},{permutationP:.04}]);
   return [x===y&&x<=.01,Math.abs(p.fit.slope-2)<1e-9,tests.every((v,i)=>Math.abs(v.holmP-[.03,.06,.06][i])<1e-9)];
  });
  test('Discovery pooled correlations retain between-group relationships',[true,1,8],()=>{const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets',rows=Array.from({length:8},(_,i)=>({group:i<4?'Chow':'HFD',v:{[a]:(i<4?0:10)+[-1,-1,1,1][i%4],[b]:(i<4?0:10)+[-1,1,-1,1][i%4]}})),p=anchorCorrelations({rows,metrics:[a,b]},a)[0];return [p.fit.r2>.9,p.blocks.length,p.rows.length]});
  test('Discovery pooled analysis retains singleton and conflicting display groups',[8,1,1],()=>{const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets',rows=Array.from({length:8},(_,i)=>({group:i<3?'Chow':i<6?'HFD':i===6?'Singleton':'Conflicting groups',inferredTasks:new Set(i===0?['FR1']:[]),v:{[a]:i,[b]:i}})),p=anchorCorrelations({rows,metrics:[a,b]},a)[0];return [p.rows.length,p.blocks.length,p.inferredCount]});
  test('Discovery merged provenance counts only accepted inferred IDs',[1,1,true],()=>{const r=(id,inferred)=>({id,inferred,group:'A',filename:id+'.csv',meta:{},v:{Total_pellets:1}}),d=crossMerge([{task:'FR1',total:3,records:[r('m',true),r('dup',true),r('dup',false)]},{task:'FREE_FEED',total:1,records:[r('m',false)]}]);return [d.rows.length,d.coverage[0]['Inferred IDs used'],d.rows[0].inferredTasks.has('FR1')]});
  test('Discovery metadata coloring does not change pooled statistics',[true,true,true],()=>{const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets',rows=Array.from({length:8},(_,i)=>({group:'All',metadata:{Genotype:new Set([i<4?'WT':'KO'])},v:{[a]:i,[b]:i}})),d={rows,metrics:[a,b]},old=crossGroupField;try{crossGroupField='Group';const p=anchorCorrelations(d,a)[0];crossGroupField='Genotype';const q=anchorCorrelations(d,a)[0];return [discoveryAdjustmentFields(rows).includes('Genotype'),discoveryGroupValue(rows[0],'Genotype')==='WT',JSON.stringify(p.fit)===JSON.stringify(q.fit)&&JSON.stringify(p.blocks)===JSON.stringify(q.blocks)&&crossPermutationP(p,99,crossPermutationRng())===crossPermutationP(q,99,crossPermutationRng())]}finally{crossGroupField=old}});
  test('Discovery adjustment omits missing, conflicting and singleton labels without dropping unrelated-task matches',[8,8,2,3,0],()=>{
   const a='FR1 · Total_pellets',b='FR1 · Total_pokes',c='FREE_FEED · Total_pellets';
   const rec=(i,genotype,v)=>({id:'mouse'+i,group:'Baseline',meta:{Genotype:genotype},v});
   const fr=Array.from({length:11},(_,i)=>rec(i,i<4?'WT':i<8?'Het':i===8?'Singleton':'',{Total_pellets:i,Total_pokes:i*2}));
   const free=fr.map((_,i)=>rec(i,'Unrelated',{Total_pellets:i*3}));
   const d=crossMerge([{task:'FR1',records:fr,total:11},{task:'FREE_FEED',records:free,total:11}]);
   const p=anchorCorrelations(d,a,5,'within','Genotype').find(x=>x.b===b);
   return [p?.rows.length,p?.blocks.flat().length,p?.blocks.length,p?.omitted,anchorCorrelations(d,a,5,'across','Genotype').filter(x=>x.b===c).length];
  });
  test('Discovery preferences round trip and legacy defaults',true,()=>{const old=discoveryPreferenceSnapshot();try{const p={task:'FR1',metric:'FR1 · Total_pellets',scope:'within',field:'Sex',adjustField:'Genotype',allowInferred:false};restoreDiscoveryPreferences(p);const ok=JSON.stringify(p)===JSON.stringify(discoveryPreferenceSnapshot());restoreDiscoveryPreferences(null);return ok&&crossGroupField==='Group'&&!crossAdjustField&&!crossAllowInferred}finally{restoreDiscoveryPreferences(old)}});
  test('PR totals retain incomplete-run left pokes',[3,3],()=>['PR1','PRExp'].map(mode=>{const f=rec([row(0,'Left',{bpc:0}),row(1,'Left',{bpc:1}),row(2,'Left',{bpc:0})]);f.meta.Session_type=mode;f.sessionType=mode;calc(f);return f.m.Left_Poke}));
  test('Final daily boundary event is retained',1,()=>{const f=rec(Array.from({length:5},(_,i)=>row(i*6,i===4?'Pellet':'Status')));return dailyRecords(f).reduce((n,r)=>n+r.m.Total_pellets,0)});
  test('Unresolved poke interrupts reward attribution and choice pairs',[false,true,false],()=>{const a=trials([row(0),row(1/3600,'Poke'),row(2/3600,'Pellet'),row(3/3600,'Right')]);return [a[0].reward,a[0].rewardUnknown,eligibleChoicePair(a[0],a[1])]});
  test('Single-column probabilities use established units or remain ambiguous',['Right','Right',''],()=>[probabilitySide(...normalizeRecordingProbabilities(NaN,.8,'fraction')),probabilitySide(...normalizeRecordingProbabilities(NaN,80,'percent')),probabilitySide(...normalizeRecordingProbabilities(NaN,.8,'ambiguous'))]);
  test('Probability units are established from paired rows',['fraction','percent','ambiguous'],()=>[recordingProbabilityUnits([{probleft:'.2',probright:'.8'}]),recordingProbabilityUnits([{probright:'80'}]),recordingProbabilityUnits([{probright:'.8'}])]);
  test('Legend sample size collapses constant ranges',['20','19–20'],()=>[sampleSizeLabel([20,20]),sampleSizeLabel([20,19,20])]);
  test('Multivariate standardization uses sample variance',true,()=>{const z=standardizedMatrix([[1,4],[2,8],[3,12]]);return z.every((r,i)=>r.every(v=>Math.abs(v-(i-1))<1e-10))});
  test('Average linkage recovers two separated pairs',true,()=>{const t=averageLinkage([[0,0],[0,1],[10,0],[10,1]]);return t.merges.length===3&&t.merges[0].height===1&&t.merges[1].height===1&&t.merges[2].height>10&&new Set(t.order).size===4});
  test('Multivariate preferences round trip and neighbor cap',true,()=>{const old=multivariatePreferenceSnapshot();try{const p={method:'umap',neighbors:100,seed:12345,labels:'mouse'};restoreMultivariatePreferences(p);return JSON.stringify(multivariatePreferenceSnapshot())===JSON.stringify(p)&&effectiveUmapNeighbors(500,150)===100&&effectiveUmapNeighbors(8,100)===7}finally{restoreMultivariatePreferences(old)}});
  test('Average linkage preserves deterministic tie order and weighted distance',true,()=>{const t=averageLinkage([[0],[2],[4],[6]]);return t.merges[0].left.id===0&&t.merges[0].right.id===1&&t.merges[1].left.id===2&&t.merges[1].right.id===3&&t.merges[2].height===4});
  test('Cluster raster uses one pixel per standardized cell',true,()=>clusterRaster([[0,1],[-1,0]],[1,0],2,1).startsWith('data:image/png'));

  test('UMAP local implementation is deterministic',true,()=>{const z=Array.from({length:8},(_,i)=>[Math.sin(i),Math.cos(i),i/8]),a=multivariateUMAP(z,3,2026),b=multivariateUMAP(z,3,2026);return a.length===8&&a.every(r=>r.length===2&&r.every(finite))&&JSON.stringify(a)===JSON.stringify(b)});
  test('UMAP descriptive associations retain signed correlations',true,()=>{const a=umapMetricAssociations([[1,3],[2,2],[3,1]],[[1,3],[2,2],[3,1]],['a','b']);return a.length===2&&a[0].r1===1&&a[0].r2===-1});
  test('Metric category toggle preserves other selections and clears full categories',true,()=>{const names=['Total_pokes','Total_pellets','Accuracy'],category='Feeding & responding',partial=['Total_pokes','Accuracy'],all=toggleMetricCategory(names,partial,category),none=toggleMetricCategory(names,all,category);return metricCategorySelection(names,partial,category).some&&!metricCategorySelection(names,partial,category).all&&all.includes('Total_pellets')&&none.length===1&&none[0]==='Accuracy'});
  test('RL comparisons require strictly more than half passing in every group',[false,true,false],()=>[rlComparisonEligible([{a:[true,false]}],Boolean),rlComparisonEligible([{a:[true,true,false]}],Boolean),rlComparisonEligible([{a:[true,true,true]},{a:[true,false]}],Boolean)]);
  test('RL individual screening rejects poor fits and nonfinite scores',[true,false,false,false,false,false,false],()=>{const g={RL_test_gain:.1,RL_test_auc:.6,RL_boundary_fit:0};return [g,{...g,RL_test_gain:0},{...g,RL_test_auc:.59},{...g,RL_boundary_fit:1},null,{...g,RL_test_gain:Infinity},{...g,RL_boundary_fit:undefined}].map(v=>rlScreenPass({v}))});
  test('RL diagnostic and parameter populations differ',[3,1,1,1,1],()=>{const g={RL_test_gain:.1,RL_test_auc:.6,RL_boundary_fit:0},records=[{v:g},{v:{...g,RL_test_gain:0}},{v:{...g,RL_boundary_fit:1}}],usable=records.filter(rlScreenPass);return ['RL_test_auc',...rlParameterKeys].map(k=>rlPlotRecords(k,records,usable).length)});
  test('RL exports suppress unsupported parameters',[.4,null,null,1,0,0],()=>{const g={RL_alpha:.4,RL_test_gain:.1,RL_test_auc:.7,RL_boundary_fit:0},a=rlExportFields(g,true),b=rlExportFields(g,false),c=rlExportFields({...g,RL_boundary_fit:1},true);return [a.RL_alpha,b.RL_alpha,c.RL_alpha,a.RL_screen_pass,c.RL_screen_pass,b.RL_comparison_gate]});
  test('Discovery scopes reused Mouse IDs without changing unscoped matching',[[['',2],['behavior/001_a',2],['behavior/002_b',1]],[3,2],[1,0]],()=>{
   const a='behavior/001_a',b='behavior/002_b';
   const record=(scope,id='M1')=>({id,scope,filename:id+'.csv',v:{Total_pellets:1}});
   const task=(task,records)=>({task,records,total:records.length});
   const d=crossMerge([task('FR1',[record(a),record(b),record(''),record(a,'duplicate'),record(a,'duplicate')]),task('Bandit 100/0',[record(a),record('')])]);
   return [d.rows.map(r=>[r.scope,r.tasks.size]),d.coverage.map(c=>c['Unique mice']),d.coverage.map(c=>c['Duplicate IDs omitted'])];
  });
  test('Discovery eligibility diagnoses missing overlap and constant metrics',[6,2,1,1,0],()=>{const a='FR1 · Total_pellets',b='FREE_FEED · Total_pellets',c='FR1 · Total_pokes',rows=Array.from({length:6},(_,i)=>({v:{[a]:i,[b]:i<3?i:NaN,[c]:1}})),e=discoveryEligibility({rows,metrics:[a,b,c]},a);return [e.available,e.candidates,e.insufficient,e.constant,e.eligible]});
  test('Satiety index retains recordings missing large meals',true,()=>{const m=Math.max(2,mealMinimum),pairs=[m,m+2].flatMap((size,i)=>Array.from({length:3},()=>({size,gap:10+8*i}))),a=mealSatietyFit(pairs);return a.index===4&&Number.isNaN(a.values[1])&&Number.isNaN(a.values[3])});
  test('QC gap connectors use observed endpoints only',true,()=>{const b=qcGapBridge([0,1,12,13,25],[0,4,5,6,8],3600000);return JSON.stringify(b)===JSON.stringify({x:[1,12,null,13,25,null],y:[4,5,null,6,8,null]})});
  test('Discovery numeric Key outcomes exclude conflicting values and nonnumeric columns',true,()=>{const rows=[{v:{},metadata:{Weight:new Set(['20','20.0']),BMI:new Set(['3']),Sex:new Set(['F'])}},{v:{},metadata:{Weight:new Set(['25','26']),BMI:new Set(['4'])}}],d=discoveryAddKeyOutcomes({rows,metrics:[]},['Weight','BMI','Sex']);return d.keyMetrics.length===2&&rows[0].v['Key metadata · Weight']===20&&!finite(rows[1].v['Key metadata · Weight'])&&rows[1].v['Key metadata · BMI']===4});
  test('Discovery includes numeric metadata with missing and invalid entries',[20,42,true,true],()=>{const rows=[{v:{},metadata:{'BMI (kg.m-2)':new Set(['20']),Age:new Set(['42'])}},{v:{},metadata:{'BMI (kg.m-2)':new Set(['not measured']),Age:new Set(['NA'])}}],d=discoveryAddKeyOutcomes({rows,metrics:[]},['BMI (kg.m-2)','Age']);return [rows[0].v['Key metadata · BMI (kg.m-2)'],rows[0].v['Key metadata · Age'],d.keyMetrics.includes('Key metadata · BMI (kg.m-2)'),!finite(rows[1].v['Key metadata · Age'])]});
  test('Clustering contrast clips colors without changing z scores',true,()=>clusterHeatColor(4,2)===clusterHeatColor(2,2)&&clusterHeatColor(-4,2)===clusterHeatColor(-2,2)&&clusterHeatColor(0,2)==='rgb(238,238,238)');
  test('Timestamp parser',T,()=>time('01:01:2025 18:00:00'));
  test('Malformed AM PM hours rejected and noon midnight preserved',true,()=>['00:00 PM','13:00 PM','25:00 AM'].every(h=>!finite(time('01:01:2025 '+h)))&&time('01:01:2025 12:00 AM')===Date.UTC(2025,0,1)&&time('01:01:2025 12:00 PM')===Date.UTC(2025,0,1,12));
  test('RL unknown reward omitted and next retained choice resets',true,()=>{const a=[row(0),row(1/3600,'Pellet'),row(2/3600),row(3/3600,'Poke'),row(4/3600,'Right'),row(5/3600,'Left'),row(125/3600,'Status')],r=rlTrialData(a);return r.unknown===1&&r.data.length===3&&r.data[0].reward===1&&r.data[1].reset&&!r.data[2].reset});
  test('Reversal attainment includes unsuccessful observed reversals',true,()=>{const a=[row(0),...Array.from({length:5},(_,i)=>row((i+1)/3600,'Right',{rich:'Right'})),...Array.from({length:5},(_,i)=>row((i+6)/3600,'Right',{rich:'Left'}))],m=reversalMetrics(a);return m.Bandit_reversals===2&&m.Reversal_criterion_attainment_pct===50&&m.Reversal_new_side_attainment_pct===50&&m.Trials_to_criterion===5});
  test('FR1 shared observation endpoint includes event-free tail',true,()=>{const f={...rec([row(0),row(1,'Pellet')]),observedStart:T,alignedEnd:T+3*H};return fr1Observation(f).observedTo===3});

  test('Invalid calendar date rejected',true,()=>!finite(time('02:30:2025 18:00:00')));
  test('Folder import retains nested CSVs only',2,()=>folderRecordingFiles([{name:'a.csv',webkitRelativePath:'root/a.csv'},{name:'B.CSV',webkitRelativePath:'root/sub/B.CSV'},{name:'notes.txt',webkitRelativePath:'root/notes.txt'},{name:'hidden.csv',webkitRelativePath:'root/__MACOSX/hidden.csv'}]).length);
  test('Folder import preserves relative path','root/sub/a.csv',()=>recordingUploadPath({name:'a.csv',webkitRelativePath:'root/sub/a.csv'}));
  test('Generic PR pokes resolve binary side and counter fallback',['Right','Left','Poke'],()=>{const base={e:'Poke',concat:0,t:2,lc:1,rc:2};return [resolvePokeSide(base,{binaryleftpokes:0,binaryrightpokes:1},null),resolvePokeSide(base,{}, {...base,t:1,lc:0}),resolvePokeSide(base,{},null)]});
  test('CSV parser and pellet/poke totals',[2,1],()=>{const f=parse('validation.csv','DateTime,Event,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Prob_left,Prob_right\n01:01:2025 18:00:01,Left,0,1,0,Bandit,100,0\n01:01:2025 18:00:02,Pellet,1,1,0,Bandit,100,0\n01:01:2025 18:00:03,Right,1,1,1,Bandit,100,0');return [f.m.Total_pokes,f.m.Total_pellets]});
  test('Filename PR tokens never override explicit recording tasks',true,()=>{
   const load=(name,session)=>parse(name,'DateTime,Event,Session_Type,Active_Poke,Left_Poke_Count,Pellet_Count\n2025-01-01 18:00:01,Left,'+session+',Left,1,0');
   const bandit=load('probe.csv','Bandit'),fr1=load('April.csv','FR1'),explicit=load('M1_PRExp.csv','Bandit'),ordinary=load('April.csv',''),folder=load('PRExp/session.csv',''),fallback=load('M1_PRExp.csv','Unknown'),pr=load('M2-PR-2025.csv','');
   return isBandit(bandit)&&!bandit.rows[0].rich&&isFR1(fr1)&&isBandit(explicit)&&!isPR1(ordinary)&&!isPR1(folder)&&isPRExp(fallback)&&fallback.rows[0].rich==='Left'&&isPR1(pr)&&!isPRExp(pr);
  });
  test('Bandit reward counter audit respects inferred restarts',[[true,1,0],[true,1,0],[false,2,.5]],()=>{
   const header='DateTime,Session_Type,Event,Left_Poke_Count,Right_Poke_Count,Pellet_Count,Block_Pellet_Count,High_prob_poke,Prob_left,Prob_right,Concat';
   const raw=[header,'2025-01-01 08:00:01,Bandit,Status,30,30,30,0,Left,100,0,A','2025-01-01 08:00:03,Bandit,Left,1,0,1,1,Left,100,0,SECOND','2025-01-01 08:00:04,Bandit,Pellet,1,0,2,2,Left,100,0,SECOND','2025-01-01 08:00:05,Bandit,Left,2,0,2,2,Left,100,0,SECOND'].join('\n');
   return [raw.replaceAll('SECOND','A'),raw.replaceAll('SECOND','B'),raw.replaceAll('SECOND','A').replace('Status,30,30,30','Status,0,0,0')].map(csv=>{
    const f=parse('reward-audit.csv',csv);return [recordingSequenceBoundary(f.rows[0],f.rows[1]),f.m.Counter_reward_eligible_trials,f.m.Counter_high_reward_probability];
   });
  });
  test('Recording duration (actual retained timestamps)',2,()=>{const f=rec([row(0),row(2)]);calc(f);return f.m.Recording_hours});
  test('Daily pellet normalization',12,()=>{const f=rec([row(0,'Pellet'),row(2,'Status')]);calc(f);return f.m.Daily_Pellets});
  const f=rec([row(0,'Startup'),row(1),row(2),row(3),row(50),row(60),row(72,'Status')]);
  Object.assign(slice,{mode:'Trials',trialEdge:'First',trialN:2,timeEdge:null});
  test('First two trials',[1,2],()=>sliceRows(f).filter(choice).map(r=>(r.t-T)/H));
  test('Free feeding ignores trial limits',3,()=>{const free={...rec([row(0,'Pellet'),row(1,'Pellet'),row(2,'Pellet')]),meta:{Session_type:'FREE_FEED'}};return sliceRows(free).length});
  test('Trial selection depends on recording, not selected protocol',true,()=>modeTrials(f)&&!modeTrials({...f,meta:{Session_type:'FREE_FEED'}}));
  slice.trialEdge='Last';test('Last two trials',[50,60],()=>sliceRows(f).filter(choice).map(r=>(r.t-T)/H));
  Object.assign(slice,{mode:'Both',trialEdge:'First',trialN:4,timeEdge:'First',timeN:48});
  test('Combined limits reject insufficient retained trials',false,()=>meetsWindow(f));
  slice.requireFull=false;test('Combined limits allow incomplete when requested',true,()=>meetsWindow(f));slice.requireFull=true;
  test('Cached pre-block trial counts refresh with window and source',true,()=>{
   const old={...slice};try{Object.assign(slice,{mode:'Trials',trialEdge:'First',trialN:2,syncMode:'None',omitInitialBlock:false,omitFinalBlock:false});
    const f=rec([row(0,'Startup'),row(1),row(2),row(3),row(4,'Status')]);
    if(preBlockWindow(f).trials!==2||preBlockWindow(f).trials!==2)return false;
    slice.trialN=1;if(preBlockWindow(f).trials!==1)return false;
    f.rows=[row(0,'Status')];return preBlockWindow(f).trials===0;
   }finally{Object.assign(slice,old)}
  });
  test('Single-pass metric inputs preserve event types and eligible choices',true,()=>{
   const rows=[row(0,'Left',{rich:'Left'}),row(1,'Right',{rich:'Left',probConflict:true}),row(2,'Poke'),row(3,'Pellet'),row(4,'LeftinTimeOut'),row(5,'LeftWithPellet'),{...row(6,'Status'),t:NaN}];
   const d=recordingMetricInputs(rows),p=rows.filter(choice),target=p.filter(probabilityChoiceEligible),count=e=>rows.filter(r=>r.e===e).length;
   return d.pellets===count('Pellet')&&d.pokes===p.length+count('Poke')&&d.left===count('Left')&&d.right===count('Right')&&d.leftTimeout===count('LeftinTimeOut')&&d.leftWithPellet===count('LeftWithPellet')&&d.conflicts===p.filter(r=>r.probConflict).length&&d.target===target.length&&d.active===target.filter(r=>r.e===r.rich).length&&d.timed===6&&d.span===5/24;
  });
  test('Trial window preserves event order at tied cutoff and excludes out-of-window timestamps',true,()=>{const old={...slice};try{Object.assign(slice,{mode:'Trials',trialEdge:'First',trialN:2,syncMode:'None',omitInitialBlock:false,omitFinalBlock:false});const f=rec([row(0,'Startup'),row(1),row(2),row(3,'Pellet'),row(3),row(3,'Pellet'),row(4,'Status')]);const w=computeRawSliceWindow(f);return w.rows.length===4&&w.rows.filter(choice).length===2&&w.last===T+3*H&&preBlockWindow(f).minutes===180&&sliceFile(f,false).alignedEnd===w.last}finally{Object.assign(slice,old)}});
  test('Combined last trials and first hours share exposure boundaries',true,()=>{const old={...slice};try{Object.assign(slice,{mode:'Both',trialEdge:'Last',trialN:2,timeEdge:'First',timeN:4,syncMode:'None',omitInitialBlock:false,omitFinalBlock:false});const f=rec([row(0,'Startup'),row(1),row(2),row(3),row(4,'Pellet'),row(5),row(6,'Status')]);const w=computeRawSliceWindow(f);return w.first===T+3*H&&w.last===T+4*H&&w.rows.length===2&&preBlockWindow(f).minutes===60&&sliceFile(f,false).alignedEnd===w.last}finally{Object.assign(slice,old)}});
  test('BEAM range sweep retains nested and touching overlaps only',3,()=>[...beamOverlappingSeries([[0,10],[2,3],[3,4],[11,12]].map(a=>({rows:a.map(t=>({t}))})))].length);
  Object.assign(slice,{mode:'Time',trialEdge:null,timeEdge:'First',timeN:24,syncMode:'ClockTime',syncMinute:1080});
  const aligned=rec([row(1),row(25),row(49),row(70,'Status')]);
  test('Circadian start alignment',24,()=> (alignedBounds(aligned).start-T)/H);
  slice.timeEdge='Last';test('Circadian end alignment',70,()=> (alignedBounds(aligned).end-T)/H);
  test('End-aligned 24h interval',[49],()=>sliceRows(aligned).filter(choice).map(r=>(r.t-T)/H));
  test('First-day clock cutoff is identical for FED and BEAM',[[0,2,48],[0,2,48]],()=>{const old={...slice};try{Object.assign(slice,{mode:'All data',syncMode:'ClockTime',syncMinute:1080,timeEdge:null,trialEdge:null,requireFull:false});return ['Bandit','BEAM'].map(type=>{const f={...rec([row(-2),row(0),row(48)]),sessionType:type,meta:{Session_type:type}};return [(alignedBounds(f).start-T)/H,sliceRows(f).length,preBlockWindow(f).minutes/60]})}finally{Object.assign(slice,old)}});
  test('Late start advances to next day',[true,2,25,24],()=>{const old={...slice};try{Object.assign(slice,{mode:'All data',syncMode:'ClockTime',syncMinute:1080,timeEdge:null,trialEdge:null,requireFull:false});const f=rec([row(1),row(25),row(49)]);return [meetsWindow(f),sliceRows(f).length,preBlockWindow(f).minutes/60,(alignedBounds(f).start-T)/H]}finally{Object.assign(slice,old)}});
  test('Filtered metrics recalculate for every recording in either order',[[2,3],[3,2]],()=>{
   const oldFiles=files,oldProtocol=selectedProtocol,oldSlice={...slice};
   try{
    Object.assign(slice,{mode:'Time',syncMode:'None',timeEdge:'First',timeN:12});
    const make=(n,name)=>{const f={...rec([row(0,'Startup'),...Array.from({length:n},(_,i)=>row(i+1,'Pellet')),row(18,'Pellet'),row(24,'Status')],name),meta:{Session_type:'Free_feed'},sessionType:'Free_feed'};calc(f);return f};
    files=[make(2,'FEDViz validation filter A.csv'),make(3,'FEDViz validation filter B.csv')];selectedProtocol='FREE_FEED';
    const totals=()=>analyzed().map(f=>f.m.Total_pellets),first=totals();
    // Use fresh records so a prior metrics cache cannot mask an order-dependent failure.
    files=[make(3,'FEDViz validation filter B.csv'),make(2,'FEDViz validation filter A.csv')];
    return [first,totals()];
   }finally{files=oldFiles;selectedProtocol=oldProtocol;Object.assign(slice,oldSlice)}
  });
  const dt=1/120,dailyRec=(rows)=>({...rec(rows),meta:{Session_type:'FR1'},sessionType:'FR1'});
  const dailyFixture=dailyRec([row(-dt,'Status'),...[dt,6,12,18,24-dt].map(h=>row(h,'Pellet')),row(24+dt,'Status')]);
  Object.assign(slice,{mode:'All data',syncMode:'ClockTime',syncMinute:1080});
  const daysOf=f=>dailyRecords(sliceFile(f,false)).map(r=>[r.dailyDay,r.m.Total_pellets]);
  test('Daily clock alignment includes partial final day',[[1,5],[2,0]],()=>daysOf(dailyFixture));
  const three=dailyRec([row(-dt,'Status'),...[4,5,6].flatMap((n,i)=>Array.from({length:n},(_,j)=>row(24*i+dt+j*(24-2*dt)/(n-1),'Pellet'))),row(72+dt,'Status')]);
  test('Daily clock alignment preserves three-day labels',[[1,4],[2,5],[3,6],[4,0]],()=>daysOf(three));
  Object.assign(slice,{mode:'Time',timeEdge:'First',timeN:24});
  test('Daily first 24 hours keeps complete day without boundary events',[[1,5]],()=>daysOf(dailyFixture));
  test('Daily gaps crossing the start are retained after clipping',[[1,5]],()=>daysOf(dailyRec([row(-7,'Status'),...[2,6,12,18,23].map(h=>row(h,'Pellet')),row(24+dt,'Status')])));
  test('Daily probable restarts match Startup without dropping observed pellets',[[true,2,2,2,1],[false,2,2,2,1],[false,4,0,2,0.5]],()=>{
   return ['probable','startup','continuous'].map(kind=>{
    const counts=(lc,rc,pc)=>({lc,rc,pc}),reset=kind!=='continuous';
    const rows=[row(0,'Status',counts(99,99,99)),row(1,'Pellet',counts(100,100,100)),
     row(3,kind==='startup'?'Startup':'Status',reset?counts(0,0,0):counts(100,100,100)),
     row(3.25,'Left',reset?counts(1,0,0):counts(101,100,100)),
     row(3.5,'Pellet',reset?counts(1,0,1):counts(101,100,101)),
     row(4,'Status',reset?counts(1,0,1):counts(101,100,101))];
    markCounterRestarts(rows);
    const [day]=dailyRecords(dailyRec(rows)),values=dailyValues(day);
    return [inferredCounterRestarts.has(rows[2]),day.dailyHours,day.dailyMissingHours,values.Total_pellets,values.Pellets_per_hour];
   });
  });
  test('Daily clips probable-restart downtime to the selected window',[1,1,1,1],()=>{
   const rows=[row(0,'Status',{lc:50,rc:50,pc:50}),row(1,'Pellet',{lc:51,rc:51,pc:51}),
    row(3,'Status',{lc:0,rc:0,pc:0}),row(3.5,'Pellet',{lc:0,rc:0,pc:1}),row(4,'Status',{lc:0,rc:0,pc:1})];
   markCounterRestarts(rows);
   const f={...dailyRec(rows.slice(2)),observedStart:T+2*H,alignedEnd:T+4*H};
   sliceSourceRows.set(f,rows);
   const [day]=dailyRecords(f),values=dailyValues(day);
   return [day.dailyHours,day.dailyMissingHours,values.Total_pellets,values.Pellets_per_hour];
  });
  test('Daily genuinely partial day is included',[[1,4]],()=>daysOf(dailyRec(dailyFixture.rows.filter(r=>r.t<T+23*H))));
  Object.assign(slice,sliceDefaults,{syncMode:'None'});
  test('RTC detects backward timestamps',true,()=>rtcIssues(rec([row(2),row(1)])).length>0);
  test('RTC detects invalid timestamps',true,()=>rtcIssues(rec([row(0),row(1,'Left',{t:NaN})])).length>0);
  test('RTC issues do not automatically exclude recordings',false,()=>failures(rec([row(2),row(1)])).includes('Possible RTC issue'));
  test('RTC warning remains available without automatic exclusion',true,()=>{const f=rec([row(2),row(1)]);return rtcIssues(f).length>0&&!failures(f).includes('Possible RTC issue')});
  test('Discovery rejects device-only generated IDs even when enabled',true,()=>['FED001_20261201_FR1.csv','FED001_20261202_Bandit100.csv','FED001.csv','FED001_03.csv','BEAM001_20261201_FR1.csv'].every(name=>{const guess=inferredMouseID(name);return !resolveMouseIdentity({name,meta:{Mouse_ID:guess},generatedMouseID:guess},{allowInferred:true}).id}));
  test('Discovery rejects stale device-only generated ID', '',()=>resolveMouseIdentity({name:'FED001_20261201_FR1.csv',meta:{Mouse_ID:'FED001'},generatedMouseID:'FED001'},{allowInferred:true}).id);
  test('Discovery explicit device-like ID remains valid','FED001',()=>resolveMouseIdentity({name:'FED001_20261201_FR1.csv',meta:{Mouse_ID:'FED001'}},{allowInferred:false}).id);
  test('Discovery plausible inferred ID requires opt in',true,()=>{const f={name:'FED001_C57_LAP_HET2.csv',meta:{Mouse_ID:'C57_LAP_HET2'},generatedMouseID:'C57_LAP_HET2'};return !resolveMouseIdentity(f).id&&resolveMouseIdentity(f,{allowInferred:true}).id==='C57_LAP_HET2'});
  test('Correlation compact summaries reconstruct exact pairwise cohorts',true,()=>{const rows=[{g:'A',v:{a:1,b:2}},{g:'A',v:{a:2,b:4}},{g:'A',v:{a:3,b:6}},{g:'B',v:{a:4,b:8}},{g:'B',v:{a:5,b:NaN}}],sets=[{name:'A'},{name:'B'}],p=correlationPairSummary(rows,'a','b',sets,true),d=correlationPairDetail(rows,p,true);return !('valid' in p)&&p.fits.every(o=>!('x' in o)&&!('y' in o))&&p.fits[0].n===3&&p.fits[0].fit.r2===1&&p.fits[1].n===1&&p.fits[1].fit===null&&d.valid.length===4&&d.fits[0].x.join(',')==='1,2,3'&&d.fits[1].x.join(',')==='4'});
  test('Mouse ID fallback removes device prefix when subject remains','C57_LAP_HET2',()=>inferredMouseID('FED061_C57_LAP_HET2.csv'));
  test('Mouse ID fallback strips nested ZIP path task and date','MYT1L_001_9_14',()=>inferredMouseID('L1/001_MYT1L_Bandit100_L1.zip/MYT1L_001_9_14_Bandit100_20250303.csv'));
  test('Mouse ID fallback matches across FED tasks',true,()=>{const a={name:'MYT1L_001_9_14_Bandit100_20250303.csv',meta:{}},b={name:'MYT1L_001_9_14_FR1_20250304.csv',meta:{}};fillMissingMouseIDs([a,b]);return a.meta.Mouse_ID===b.meta.Mouse_ID&&a.meta.Mouse_ID==='MYT1L_001_9_14'});
  test('Mouse ID fallback preserves explicit ID','Mouse123',()=>{const a={name:'FED061_C57_LAP_HET2.csv',meta:{Mouse_ID:'Mouse123'}};fillMissingMouseIDs([a]);return a.meta.Mouse_ID});
  test('Reset metadata clears generated ID provenance',true,()=>{const f={name:'FED001.csv',baseMeta:{Mouse_ID:'M1'},meta:{Mouse_ID:'M1'},generatedMouseID:'M1'};resetRecordingMetadata(f);return resolveMouseIdentity(f).id==='M1'&&!f.generatedMouseID});
  test('Cached filtered recording refreshes explicit mouse identity',true,()=>{const f=rec([row(0),row(1)]);f.meta.Mouse_ID='M1';f.generatedMouseID='M1';const a=sliceFile(f,false);delete f.generatedMouseID;const b=sliceFile(f,false);return a===b&&resolveMouseIdentity(b).id==='M1'});
  test('Saved session recognizes registered beta analysis tabs',true,()=>restoredSessionView('Meal Initiation')==='Meal Initiation'&&restoredSessionView('Reinforcement Learning')==='Reinforcement Learning'&&restoredSessionView('invalid')==='Data Selection');
  test('Mixed approval restores only exact recording membership',true,()=>{const old=[...approvedMixed];try{const f=rec([row(0,'Left',{pl:100,pr:0}),row(1,'Right',{pl:20,pr:80})]);const p=recordingProtocol(f);if(!p.startsWith('Bandit mixed'))return false;approvedMixed.clear();approvedMixed.add(p);const saved=mixedApprovalSnapshot([f]);restoreMixedApprovals(saved,[f]);const ok=approvedMixed.has(p);restoreMixedApprovals(saved,[f,{...f,name:'another.csv'}]);return ok&&!approvedMixed.has(p)}finally{approvedMixed.clear();for(const p of old)approvedMixed.add(p)}});

  test('Mouse ID fallback preserves stable subject across filenames',true,()=>{const a={name:'a/FED061_C57_LAP_HET2.csv',meta:{}},b={name:'b/FED062_C57_LAP_HET2.csv',meta:{}};fillMissingMouseIDs([a,b]);return a.meta.Mouse_ID===b.meta.Mouse_ID});
  test('Shortcut rejects FED event table',0,()=>shortcutKeyRows([{filename:'m1.csv',Event:'Pellet'}]).length);
  test('Shortcut accepts filename key',1,()=>shortcutKeyRows([{File:'m1.csv',Group:'Chow'}]).length);
  test('Naive prioritized in default group order',['Naive','LAP','Sham'],()=>defaultGroupOrder(['LAP','Naive','Sham'].map(g=>({meta:{Group:g}})),'Group'));
  test('Group drag moves category without changing membership',['Naive','Sham','LAP'],()=>movedGroupOrder(['LAP','Naive','Sham'],0,2));
  test('BEAM undated Key rejects conflicting original identities and paths',[null,null,1],()=>{
   const beam=(name,id)=>({name,sessionType:'BEAM',meta:{Mouse_ID:'M1'},baseMeta:{Mouse_ID:id}});
   const a=beam('A/BEAM01_2026120100.csv','M1'),b=beam('A/BEAM01_2026120200.csv','M1'),c=beam('B/BEAM01_2026120300.csv','M2'),d=beam('A/BEAM01_2026120400.csv','M2');
   const key=[{filename:'BEAM01.csv',Mouse_ID:'M1'}];
   return [keyMatches(a,key,[a,b,c]),keyMatches(a,key,[a,b,d]),keyMatches(a,key,[a,b]).length];
  });
  test('Behavioral dynamics splits inferred restarts and preserves ordinary intervals',[2,1,2],()=>{
   const a=[row(0,'Pellet',{lc:20,rc:20,pc:20}),row(.001,'Status',{lc:0,rc:0,pc:0}),row(.002,'Pellet',{lc:1,rc:0,pc:1})];
   markCounterRestarts(a);
   return [dynamicsSegments(a).length,dynamicsSegments([row(0),row(1)]).length,dynamicsSegments([row(0),row(9)]).length];
  });
  test('Choice history cohorts preserve secondary groups',[2,1,1],()=>{
   const old=[gx,gh];try{gx='Group';gh='Sex';const a=rec([],'a'),b=rec([],'b');a.meta={Group:'A',Sex:'M'};b.meta={Group:'A',Sex:'F'};const groups=dynamicsGroups([{f:a},{f:b}]);return [groups.length,...groups.map(g=>g.a.length)]}finally{[gx,gh]=old}
  });
  test('Metadata metric cache reuses unchanged columns and detects edits and built-in collisions',true,()=>{
   const fs=[{meta:{Age:'20',BMI:'2.5',Sex:'F',Code:'bad'},m:{},rl:{}},{meta:{Age:'21',BMI:'NA',Sex:'M',Code:'2'},m:{},rl:{}}];
   const a=metadataColumnResult(fs,null);
   if(JSON.stringify(a.result)!==JSON.stringify(['Age','BMI'])||metadataColumnResult(fs,a)!==a)return false;
   fs[0].meta.Sex='M';if(metadataColumnResult(fs,a)!==a)return false;
   fs[0].meta.Age='bad';const b=metadataColumnResult(fs,a);if(b===a||b.result.includes('Age'))return false;
   fs[0].rl.BMI=1;const c=metadataColumnResult(fs,b);if(c.result.includes('BMI'))return false;
   const d=metadataColumnResult(fs.slice(1),c);return d!==c&&d.result.includes('Age')&&d.result.includes('Code')&&!d.result.includes('BMI');
  });
  test('Selection preview cache respects retained rows, anchor, gaps and source replacement',true,()=>{
   const f={rows:[{t:0,pc:0,e:'Left',concat:0},{t:1000,pc:0,e:'Right',concat:0},{t:2000,pc:1,e:'Pellet',concat:0},{t:1000,pc:0,e:'Left',concat:1}]};
   const kept=f.rows.slice(1,3),a=cachedSelectionPreviewData(f,false,0,kept);
   if(a!==cachedSelectionPreviewData(f,false,0,kept)||!a.x.includes(null)||a.ry[0]!==null||a.ry[1]!==0)return false;
   if(JSON.stringify(a)!==JSON.stringify(computeSelectionPreviewData(f,false,0,kept)))return false;
   const b=cachedSelectionPreviewData(f,false,0,null),c=cachedSelectionPreviewData(f,false,1000,kept);
   if(b===a||b.ry.some(v=>v!==null)||c===a||c.x[0]!==-1000/3600000)return false;
   f.rows=[{t:0,pc:9,e:'Pellet'}];return cachedSelectionPreviewData(f,false,0,f.rows).y[0]===9;
  });
  test('Selection preview cache preserves BEAM smoothing and retained boundaries',true,()=>{
   const f={rows:Array.from({length:12},(_,i)=>({t:i*1800000,activity:i%2?.4:.2}))};
   const kept=f.rows.slice(3,8),a=cachedSelectionPreviewData(f,true,0,kept),b=cachedSelectionPreviewData(f,true,0,kept);
   return a===b&&a.ry.some(v=>v!==null)&&a.y.some(v=>v!==null)&&JSON.stringify(a)===JSON.stringify(computeSelectionPreviewData(f,true,0,kept))&&cachedSelectionPreviewData(f,true,0,null)!==a;
  });
  test('Upload preview cache preserves FED gaps, fallback and source replacement',true,()=>{
   const f={rows:[{t:0,e:'Pellet',pc:1,concat:'a'},{t:3600000,e:'Pellet',pc:2,concat:'a'},{t:0,e:'Pellet',pc:0,concat:'b'},{t:3600000,e:'Status',pc:0,concat:'b'}]};
   const a=cachedUploadPreviewData(f,false,true),b=cachedUploadPreviewData(f,false,true);
   if(a!==b||JSON.stringify(a)!==JSON.stringify(computeUploadPreviewData(f,false,true))||!a.x.includes(null))return false;
   const absolute=cachedUploadPreviewData(f,false,false);if(absolute===a||typeof absolute.x[0]!=='string')return false;
   f.rows=[{t:0,e:'Pellet',pc:NaN},{t:1000,e:'Status',pc:NaN}];
   const c=cachedUploadPreviewData(f,false,true);if(c.hasCounter||c.y[0]!==1||c===a)return false;
   f.rows.push({t:2000,e:'Pellet',pc:NaN});return cachedUploadPreviewData(f,false,true).y.at(-1)===2;
  });
  test('Upload preview cache preserves BEAM hourly values and axis modes',true,()=>{
   const f={rows:Array.from({length:16},(_,i)=>({t:1800000+i*900000,activity:i%2?.4:.2}))};
   const a=cachedUploadPreviewData(f,true,true),b=cachedUploadPreviewData(f,true,true),c=cachedUploadPreviewData(f,true,false);
   return a===b&&a!==c&&a.x.length>0&&JSON.stringify(a)===JSON.stringify(computeUploadPreviewData(f,true,true))&&JSON.stringify(c)===JSON.stringify(computeUploadPreviewData(f,true,false));
  });
  test('Indexed metadata matching preserves mixed candidate order and live identity',true,()=>{
   const rows=[{id:'A+1'},{id:'m1'},{id:'a+1'},{filename:'x/m2.csv'},{filename:'m2.csv'}],a={name:'m1_A+1.csv',meta:{}},b={name:'x/m2.csv',meta:{}},recordings=[a,b],index=buildKeyMatchIndex(rows,recordings);
   const first=keyMatches(a,rows,recordings,index);a.meta.Mouse_ID='m1';const next=keyMatches(a,rows,recordings,index);
   return first.length===3&&first.every((k,i)=>k===rows[i])&&next.length===1&&next[0]===rows[1]&&keyMatches(b,rows,recordings,index)[0]===rows[3];
  });
  test('Indexed metadata matches 1000 qualified filenames',true,()=>{
   const recordings=Array.from({length:1000},(_,i)=>({name:'folder'+i+'/m.csv',meta:{}})),rows=recordings.map((r,i)=>({filename:r.name,Group:String(i)})),index=buildKeyMatchIndex(rows,recordings);
   return recordings.every((r,i)=>keyMatches(r,rows,recordings,index)[0]===rows[i]);
  });
  test('Metadata exact path wins','A',()=>keyMatches(rec([],'a/m1.csv'),[{filename:'a/m1.csv',Group:'A'},{filename:'b/m1.csv',Group:'B'}],[])[0].Group);
  test('Metadata rejects substring ID',0,()=>keyMatches(rec([],'m10.csv'),[{id:'m1'}],[]).length);
  test('Metadata accepts delimited ID',1,()=>keyMatches(rec([],'FED_m1_run.csv'),[{id:'m1'}],[]).length);
  test('Metadata flags duplicate basename',null,()=>keyMatches(rec([],'a/m1.csv'),[{filename:'m1.csv'}],[rec([],'a/m1.csv'),rec([],'b/m1.csv')]));
  test('Pre-reversal accuracy',1,()=>behavior([...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Post reversal accuracy and perseveration',true,()=>{const a=[...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:10},(_,i)=>row((11+i)/3600,i<2?'Left':'Right',{rich:'Right'}))],m=reversalMetrics(a);return m.Bandit_reversals===1&&m.PostReversalAccuracy5===.6&&m.Perseveration_choices===2&&m.Trials_to_criterion===6});
  test('Win-stay and lose-shift',[1,1],()=>{const b=behavior([row(0),row(1/3600,'Pellet'),row(2/3600),row(3/3600,'Right')]);return [b['Win-stay'],b['Lose-shift']]});
  test('Meal detection and grazing',[1,2,1],()=>{const m=mealData(rec([row(0,'Pellet'),row(10/3600,'Pellet'),row(120/3600,'Pellet')])).metrics;return [m.Meal_count,m.Meal_pellets_within,m.Meal_pellets_outside]});
  test('Meal intervals never bridge suspected recording gaps',true,()=>{const f=rec([row(0,'Pellet'),row(10/3600,'Pellet'),row(12,'Pellet'),row(12+10/3600,'Pellet')]),m=mealData(f);return m.metrics.Meal_count===2&&m.ipi.length===2&&m.ipi.every(x=>Math.abs(x-10)<1e-6)});
  test('Filtered meal event source does not fall back to pellet delivery',true,()=>{const f=rec([row(0,'Pellet'),row(10/3600,'Pellet'),row(20/3600,'PelletTaken')]),g={...f,rows:f.rows.slice(0,2)};sliceSourceRows.set(g,f.rows);return mealData(g).metrics.Meal_pellets_within===0&&mealData(g).metrics.Meal_pellets_outside===0});
  test('Circadian phase requires nine distinct hours of coverage',true,()=>{const f=rec([row(0)]),clock=Array.from({length:24},()=>({exposure:0,sums:{},weights:{}})),p={f,clock};for(let i=0;i<8;i++)clock[(circLightsOff+12+i)%24]={exposure:2,sums:{Total_pellets:2},weights:{Total_pellets:2}};if(finite(circPhaseValue(p,'Total_pellets',0)))return false;clock[(circLightsOff+20)%24]={exposure:1,sums:{Total_pellets:1},weights:{Total_pellets:1}};return circPhaseValue(p,'Total_pellets',0)===12});
  test('Daily restart keeps events and subtracts missing duration',true,()=>{const f=rec([row(0,'Status'),row(1,'Pellet'),row(1.5,'Startup'),row(2,'Pellet'),row(3,'Status')]),a=dailyRecords(f);return a.length===1&&a[0].m.Total_pellets===2&&a[0].dailyHours===2.5&&a[0].m.Recording_hours===2.5&&Math.abs(a[0].m.Daily_Pellets-19.2)<1e-8});

  test('Meal spanning hourly boundary',[1,1,1],()=>{const c=circProfile(rec([row(0,'Startup'),row(3590/3600,'Pellet'),row(3610/3600,'Pellet'),row(2,'Status')]),['Meal_count','Meal_pellets_within']);return [circValue(c[18],'Meal_count'),circValue(c[18],'Meal_pellets_within'),circValue(c[19],'Meal_pellets_within')]});
  test('Circadian accuracy pooled by trials',51/101,()=>{const rows=[row(0),...Array.from({length:100},(_,i)=>row(24+(i+1)/3600,i<50?'Left':'Right')),row(25,'Status')];return circValue(circProfile(rec(rows),['Accuracy'])[18],'Accuracy')});
  test('Circadian zero-event observed hour',0,()=>circValue(circProfile(rec([row(0,'Startup'),row(2,'Status')]),['Total_pellets'])[19],'Total_pellets'));
  test('Circadian excessive span guarded',null,()=>circProfile(rec([row(0),row(367*24)]),['Total_pellets']));
  test('PCA variance explained',100,()=>computePCA([[1,1],[1,-1],[-1,1],[-1,-1]]).components.reduce((sum,c)=>sum+c.variance,0));
  test('PCA orthogonal scores',0,()=>{const p=computePCA([[1,1],[1,-1],[-1,1],[-1,-1]]);return p.scores.reduce((sum,r)=>sum+r[0]*r[1],0)});
  test('PCA wide matrix supported',4,()=>computePCA([[1,2,3,4],[2,1,4,3],[4,3,1,2]]).components[0].weights.length);
  test('VIZ session recording round-trip',[2,1,true],()=>{const f=rec([row(0),row(1,'Pellet')]);const d=JSON.parse(JSON.stringify({format:VIZ_FORMAT,schema:VIZ_SCHEMA,preferences:{},state:{meta:[{name:f.name,meta:f.meta}]},recordings:[f]}));const o=decodeVizSession(d)[0];return [o.rows.length,o.m.Total_pellets,Number.isNaN(o.rows[0].pc)]});
  test('VIZ invalid format rejected',true,()=>{try{decodeVizSession({format:'other'});return false}catch{return true}});
  const prRow=(i,b,e='Pellet',concat=null)=>row(i/3600,e,{bpc:b,concat});
  const prRows=[prRow(0,0,'Startup'),prRow(1,1),prRow(2,2),prRow(3,0,'Status'),prRow(4,1),prRow(5,9)];
  test('PR1 block selection retains completed run and reset',[0,1,2,0],()=>trimIncompleteBlocks({...rec(prRows),meta:{Session_type:'PR1'}},prRows,true,true).map(r=>r.bpc));
  test('PR1 block selection omits incomplete beginning',[0,1,0],()=>{const a=[prRow(0,9),prRow(1,0,'Status'),prRow(2,1),prRow(3,0,'Status'),prRow(4,1)];return trimIncompleteBlocks({...rec(a),meta:{Session_type:'PR1'}},a,true,true).map(r=>r.bpc)});
  test('Bandit block selection retains full twenty-pellet block',[0,20],()=>{const a=[row(0,'Left',{bpc:9}),row(1,'Right',{bpc:0,rich:'Right'}),row(2,'Right',{bpc:20,rich:'Right'}),row(3,'Left',{bpc:0}),row(4,'Left',{bpc:2})];return trimIncompleteBlocks(rec(a),a,true,true).map(r=>r.bpc)});
  test('Bandit variable block size uses observed reset',[0,7],()=>{const a=[row(0,'Left',{bpc:0}),row(1,'Left',{bpc:7}),row(2,'Right',{bpc:0,rich:'Right'}),row(3,'Right',{bpc:30,rich:'Right'})];return trimIncompleteBlocks(rec(a),a,true,true).map(r=>r.bpc)});
  test('Bandit terminal block is not assumed complete',0,()=>{const a=[row(0,'Left',{bpc:0}),row(1,'Left',{bpc:20})];return trimIncompleteBlocks(rec(a),a,true,true).length});
  test('Metadata literal regex punctuation matches',1,()=>keyMatches({name:'mouse.A+1.csv',meta:{}},[{Mouse_ID:'A+1'}],[]).length);
  test('Incomplete block controls can both be disabled',true,()=>trimIncompleteBlocks(rec(prRows),prRows,false,false)===prRows);
  test('PR analysis label follows session type',['PRExp','PR1','PR'],()=>{const make=s=>({...rec(prRows),meta:{Session_type:s},sessionType:s});return [analysisProtocolLabel('PR1',[make('PRexp')]),analysisProtocolLabel('PR1',[make('PR1')]),analysisProtocolLabel('PR1',[make('PRexp'),make('PR1')])]});
  test('PRExp uses a separate dataset without changing PR switch rules',true,()=>['PRexp','PR1','PR','ProgRev',' preXP '].every(s=>{const f={...rec(prRows),meta:{Session_type:s},sessionType:s};return isPR1(f)&&recordingProtocol(f)===(isPRExp(f)?'PRExp':'PR1')&&minimumSwitches(f)===0}));
  test('PR session aliases do not match unrelated tasks',false,()=>['FR1','Bandit100','FREE_FEED','BEAM','Unknown'].some(isPRSession));
  test('PR2 is recognized as progressive ratio',true,()=>isPRSession('PR2'));
  test('PR1 excludes unfinished final run',2,()=>prMetrics(prRows).MaxBreakPoint);
  test('PR1 completed breakpoint median',2,()=>prMetrics(prRows).MedianBreakPoint);
  test('PR1 completed run count',1,()=>prMetrics(prRows).Numberofblocks);
  test('PR1 no completed blocks',0,()=>prMetrics([prRow(0,1),prRow(1,2)]).Numberofblocks);
  test('PR1 no completed breakpoint',true,()=>Number.isNaN(prMetrics([prRow(0,1)]).MaxBreakPoint));
  test('PR1 multiple completed blocks',3,()=>prMetrics([...prRows.slice(0,4),prRow(4,1),prRow(5,4),prRow(6,0,'Status'),prRow(7,10)]).MedianBreakPoint);
  test('PR1 segment transition is not a completed block',0,()=>prMetrics([prRow(0,2,'Pellet','a'),prRow(1,0,'Startup','b')]).Numberofblocks);
  test('All PR session variants use the same analysis metrics',true,()=>['PR1','PRExp','PR2','PR_custom','ProgRev'].every(isPRSession)&&!isPRSession('FR1')&&JSON.stringify(protocolDefaults('PRExp'))===JSON.stringify(protocolDefaults('PR1')));
  const makePRExp=(runs,final=[])=>{let i=0;return [prRow(i++,0,'Status'),...runs.flatMap(prices=>[...prices.map((fr,b)=>({...prRow(i++,b+1),fr})),prRow(i++,0,'Status')]),...final.map((fr,b)=>({...prRow(i++,b+1),fr}))]};
  test('PR aligned bins pool effort and preserve completed run order',[3,2,2],()=>{const runs=[{breakpoint:2,rows:[row(0,'Left'),row(1,'Left'),row(2,'Pellet'),row(3,'Pellet'),row(4,'Status')]},{breakpoint:4,rows:[row(5,'Right'),row(6,'Right'),row(7,'Left'),row(8,'Left'),row(9,'Pellet'),row(10,'Status')]}];return [prRunBinValue(runs,'MedianBreakPoint'),prRunBinValue(runs,'PokesPerPellet'),prRunBinValue(runs,'Left_Poke')*3]});
  test('PR Learning Stats and CSV use identical run-aligned slopes',[10,20,-10,-20,true],()=>{
   const old=[selectedProtocol,gx,gh,picked,learningPRAlignment,learningBinRuns,learningCoveragePct];try{
    selectedProtocol='PR1';gx='Group';gh='';picked=['MedianBreakPoint'];learningPRAlignment='runs';learningBinRuns=1;learningCoveragePct=100;
    const fs=[[1,2,3],[1,3,5],[5,4,3],[5,3,1]].map((counts,i)=>{const f={...rec(makePRExp(counts.map(n=>Array.from({length:n},(_,j)=>j+1))),'pr'+i+'.csv'),sessionType:'PR1',meta:{Session_type:'PR1',Group:i<2?'A':'B'}};calc(f);return f});
    const key=prBreakpointLearningSpec.key,rows=selectedLearningMetricRows(fs),pts=statsDatasets(fs).find(d=>d.source==='Learning'&&d.metric===key)?.pts;
    return [...fs.map(f=>rows.get(f)[key]),JSON.stringify(pts?.map(p=>p.y))===JSON.stringify(fs.map(f=>rows.get(f)[key]))];
   }finally{[selectedProtocol,gx,gh,picked,learningPRAlignment,learningBinRuns,learningCoveragePct]=old}
  });
  test('PR shared learning excludes missing metrics from every curve',true,()=>{const oldG=gx,oldH=gh,oldCoverage=learningCoveragePct;try{gx='Group';gh='';learningCoveragePct=100;const make=(name,valid)=>({name,meta:{Group:'A'},rows:makePRExp([[1,2],[1,3],[1,4]]).map(r=>({...r,rt:valid?.5:NaN}))});const specs=[prBreakpointLearningSpec,{...secondaryLearningSpecs.find(s=>s.metric==='RetrievalTime'),run:true}],result=prSharedLearning([make('good',true),make('missing',false)],specs,1);return [...result.values()].every(r=>r.cutoff===3&&r.included.length===1&&r.included[0].f.name==='good')}finally{gx=oldG;gh=oldH;learningCoveragePct=oldCoverage}});
  test('PR breakpoint learning preserves chronological order and median bins',[[2,4,3,1],[3,2]],()=>{const rows=makePRExp([[1,2],[1,2,3,4],[1,2,3],[1]],[1,100]);return [breakpointLearningBins(rows,false,1),breakpointLearningBins(rows,false,2)]});
  test('PRExp breakpoint learning uses completed valid prices in chronological order',[[8,2,6],[5]],()=>{const rows=makePRExp([[1,8],[1,2],[2,1],[1,6]],[1,100]);return [breakpointLearningBins(rows,true,1),breakpointLearningBins(rows,true,2)]});
  test('PR breakpoint learning slope uses runs rather than trials',10,()=>secondaryLearningSlopeFactor(prBreakpointLearningSpec));
  test('PRExp price reach counts repeated FR once per run',[[1,2,3,4],[1,2,4],4,6],()=>{const o=prExpSummary(makePRExp([[1,1],[1,1,2,2],[1,1,2,2,3,4]],[1,100]));return [o.prices,o.endsFR,o.metrics.PRExp_max_breakpoint_FR,o.metrics.PRExp_max_run_pellets]});
  test('PRExp never substitutes ordinal for missing or invalid FR',[3,0,2,true],()=>{const m=prExpSummary(makePRExp([[undefined,3],[2,1],[1,0]])).metrics;return [m.Numberofblocks,m.PRExp_priced_runs,m.PRExp_median_run_pellets,Number.isNaN(m.PRExp_max_breakpoint_FR)]});
  test('PRExp half-reach fit uses logged price, not the equivalent ordinal',true,()=>{const counts=[1,2,3,4,5,6,7,8,9],a=prExpSummary(makePRExp(counts.map(n=>Array.from({length:n},(_,i)=>i+1)))).metrics,b=prExpSummary(makePRExp(counts.map(n=>Array.from({length:n},(_,i)=>10*(i+1))))).metrics;return Math.abs(b.PRExp_alpha_FR/a.PRExp_alpha_FR-10)<.001});
  test('PRExp half-reach fit is absent without observed decline',true,()=>Number.isNaN(prExpSummary(makePRExp(Array.from({length:6},()=>[1,1,2,3]))).metrics.PRExp_alpha_FR));
  test('PRExp rewrites neither missing counters nor reset offer price',[1,2],()=>{const rows=makePRExp([[1,2],[1,5]]);rows[3].fr=99;rows[5].bpc=3;const m=prExpSummary(rows).metrics;return [m.PRExp_priced_runs,m.PRExp_max_breakpoint_FR]});
  test('PR1 fit requires three prices',null,()=>prFit([1,2],[100,50],true));
  test('PR1 fit recovers synthetic midpoint',true,()=>{const p=[1,2,4,8,16],q=p.map(x=>100/(1+(x/4)**2)),fit=prFit(p,q,true);return !!fit&&Math.abs(fit.alpha-4)<.01&&Math.abs(fit.beta-2)<.01});
  test('Correlation perfect positive',1,()=>correlationFit([1,2,3],[2,4,6]).r2);
  test('Correlation perfect negative slope',-2,()=>correlationFit([1,2,3],[6,4,2]).slope);
  test('Correlation fractional constants never create false associations',true,()=>[3,6,7,10,11,12].every(n=>{const x=Array(n).fill(.1),y=Array(n).fill(.2);return correlationFit(x,y)===null&&correlationFit(x,Array.from({length:n},(_,i)=>i))===null&&correlationCentered(x).every(v=>v===0)}));
  test('Correlation retains genuine small variation',1,()=>correlationFit([.1,.1+1e-12,.1+2e-12],[1,2,3]).r2,1e-8);
  test('Correlation stratified constant decimal blocks center exactly',[0,0,0,0,0,0],()=>correlationCentered([.1,.1,.1,.2,.2,.2],[[0,1,2],[3,4,5]]));
  test('Correlation constant metric rejected',null,()=>correlationFit([1,1,1],[1,2,3]));
  test('Correlation insufficient observations',null,()=>correlationFit([1,2],[3,4]));
  test('Correlation reference p-value',0.2,()=>correlationFit([1,2,3,4],[1,3,2,4]).p,1e-7);
  test('Timing filters retrieval outliers',2,()=>timingMetrics([row(0,'Pellet',{rt:2}),row(1,'Pellet',{rt:12})]).RetrievalTime);
  test('Timing filters invalid poke durations',.2,()=>timingMetrics([row(0,'Left',{pt:.2}),row(1,'Left',{pt:0}),row(2,'Left',{pt:2})]).PokeTime);
  test('No rich-side accuracy undefined',true,()=>{const f=rec([row(0,'Left',{rich:''})]);calc(f);return Number.isNaN(f.m.Accuracy)});
  test('Metadata numeric exponent',100,()=>metadataNumber('1e2'));
  test('Metadata blank is missing',true,()=>Number.isNaN(metadataNumber(' ')));
  test('Metadata nonnumeric rejected',true,()=>Number.isNaN(metadataNumber('12 mg')));
  test('PCA constant metric rejected',true,()=>{try{computePCA([[1,2],[1,3],[1,4]]);return false}catch{return true}});
  test('PCA collinear components rejected',true,()=>{try{computePCA([[1,2],[2,4],[3,6]]);return false}catch{return true}});
  test('Meal no pellets undefined fraction',true,()=>Number.isNaN(mealData(rec([row(0)])).metrics.Meal_pct_outside));
  test('Absolute satiety four categories',[3,3,3,3],()=>{const pairs=[2,3,4,5].flatMap(size=>Array.from({length:3},()=>({size,gap:10})));return mealSatietyFit(pairs).counts});
  test('Absolute satiety requires at least two supported bins',true,()=>Number.isNaN(mealSatietyFit([{size:2,gap:10}]).index));
  test('Meal initiation fixed one-minute gap',[60,1,89],()=>[mealInitiationGap,mealInitiationCohort([]).edges[0],mealInitiationSurvival(Array.from({length:5},()=>({duration:100,event:false})),90).rmst]);
  test('An observed terminal meal remains an event regardless of a later nonmeal row',[5,0,58,5,0,58,0],()=>{
   const terminal=(latePoke,secondMeal=true)=>{
    const rows=Array.from({length:5},(_,concat)=>[[0,'Startup'],[3.5,'PelletTaken'],[4,'PelletTaken'],[63,'PelletTaken'],[63.5,secondMeal?'PelletTaken':'Left'],[latePoke,'Right']].map(([m,e])=>row(m/60,e,{concat}))).flat();
    const intervals=mealInitiationIntervals(rec(rows)),metrics=mealInitiationMetrics(intervals);
    return [intervals.filter(o=>o.event).length,metrics.Meal_init_meal_free_60_pct,metrics.Meal_init_rmst_90_min];
   };
   return [...terminal(63.75),...terminal(66),terminal(63.75,false)[0]];
  });
  test('Meal cutoff separates events',[0,2],()=>{const m=mealData(rec([row(0,'Pellet'),row(60/3600,'Pellet')])).metrics;return [m.Meal_count,m.Meal_pellets_outside]});
  test('Meal segment boundary separates events',0,()=>mealData(rec([row(0,'Pellet',{concat:'a'}),row(1/3600,'Pellet',{concat:'b'})])).metrics.Meal_count);
  test('VIZ version matches displayed release',true,()=>sessionSnapshot().appVersion===document.querySelector('.app-version').textContent.trim().replace(/^v\.?/i,''));
  test('Vector PDF converter loaded',true,()=>typeof new jspdf.jsPDF().svg==='function');
  test('Win-stay accepts ten-minute interval',1,()=>behavior([row(0),row(1/3600,'Pellet'),row(10/60)])['Win-stay']);
  test('Win-stay rejects interval over ten minutes',true,()=>Number.isNaN(behavior([row(0),row(1/3600,'Pellet'),row(601/3600)])['Win-stay']));
  test('Lose-shift retains two-minute limit',true,()=>Number.isNaN(behavior([row(0),row(3/60,'Right')])['Lose-shift']));
  test('Probability percent and fraction equivalent',true,()=>JSON.stringify(normalizeProbabilities(.8,.2))===JSON.stringify(normalizeProbabilities(80,20)));
  test('Fractional probability pair normalized',[20,80],()=>normalizeProbabilities(.2,.8));
  test('Probability side inferred correctly','Right',()=>probabilitySide(...normalizeProbabilities(.2,.8)));
  test('QC switch ignores segment boundary',0,()=>profile(rec([row(0,'Left',{concat:'a'}),row(1,'Right',{concat:'b',rich:'Right'})])).switches);
  test('Non-bandit session has zero minimum switches',0,()=>minimumSwitches({meta:{Session_type:'FR2'}}));
  test('Bandit session uses configured switch threshold',true,()=>minimumSwitches({meta:{Session_type:'custom_BaNdIt100'}})===banditSwitchMin);
  test('Unknown session has zero minimum switches',0,()=>minimumSwitches({meta:{Session_type:'Unknown'}}));
  test('Legacy session 20 supports minimum switches and excludes insufficient reversals',true,()=>{const old=banditSwitchMin;try{banditSwitchMin=2;const f={...rec([row(0,'Left',{rich:'Left'}),row(1,'Right',{rich:'Right'})]),meta:{Session_type:'20'},sessionType:'20'};return supportsSwitchMinimum(f)&&minimumSwitches(f)===2&&profile(f).switches===1&&failures(f).includes('Too few switches')&&recordingProtocol(f)==='20'&&!supportsSwitchMinimum({meta:{Session_type:'FR1'}})}finally{banditSwitchMin=old}});
  test('QC switch ignores startup',0,()=>profile(rec([row(0),row(1,'Startup'),row(2,'Right',{rich:'Right'})])).switches);
  test('Bandit ignores a side change across a probable device restart',[0,0,1,1],()=>{
   const rows=restart=>[
    row(0,'Left',{lc:30,rc:26,pc:22,bpc:18}),
    row(1.9,'Right',{lc:restart?0:30,rc:restart?1:27,pc:restart?0:22,bpc:0,rich:'Right'}),
    row(2,'Right',{lc:restart?0:30,rc:restart?2:28,pc:restart?0:22,bpc:0,rich:'Right'})
   ];
   return [true,false].flatMap(reset=>{const a=rows(reset);markCounterRestarts(a);return [profile(rec(a)).switches,reversalMetrics(a).Bandit_reversals]});
  });
  test('Poke rate includes distinct event types',true,()=>{const f=rec([row(0),row(1/60,'LeftWithPellet')]);calc(f);return f.m.All_pokes===2&&Math.abs(f.m.Pokes_per_minute-1)<1e-8&&Math.abs(f.m.All_pokes_per_minute-2)<1e-8});
  test('Same-second distinct pellets retained',2,()=>mealData(rec([row(0,'Pellet',{pc:1}),row(0,'Pellet',{pc:2})])).metrics.Meal_pellets_within);
  test('Explicit synchronization preserved',true,()=>{const saved={...slice};try{slice.syncManual=true;slice.syncMode='ClockTime';applyDefaultSynchronization([rec([row(0),row(.25)])]);return slice.syncMode==='ClockTime'}finally{Object.assign(slice,saved)}});
  test('Empirical reward rate known synthetic',.5,()=>{const f=rec([row(0),row(1/3600,'Pellet'),row(2/3600),row(122/3600,'Status')]);calc(f);return f.m.Empirical_high_reward_probability});
  test('Short recordings default to no synchronization','None',()=>defaultSynchronization([rec([row(0),row(.25)])]));
  test('Multiday recordings default to clock synchronization','ClockTime',()=>defaultSynchronization([rec([row(0),row(48)])]));
  test('Mixed durations protect short recordings','None',()=>defaultSynchronization([rec([row(0),row(48)]),rec([row(0),row(.25)])]));
  test('Empty analysis identifies alignment problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'ClockTime',syncMinute:1080});return emptyAnalysisReasons([rec([row(1),row(1.25)])])[0][0].startsWith('Circadian synchronization')}finally{Object.assign(slice,saved)}});
  test('Empty analysis identifies trial window problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Trials',trialEdge:'First',trialN:300});return emptyAnalysisReasons([rec([row(0),row(.25)])])[0][0].startsWith('Data selection')}finally{Object.assign(slice,saved)}});
  test('PR1 excludes partial initial run',0,()=>prMetrics([prRow(0,5),prRow(1,0,'Status'),prRow(2,1)]).Numberofblocks);
  test('PR1 excludes unfinished earlier segment',2,()=>prMetrics([prRow(0,0,'Startup','a'),prRow(1,9,'Pellet','a'),prRow(2,0,'Startup','b'),prRow(3,2,'Pellet','b'),prRow(4,0,'Status','b')]).MaxBreakPoint);
  test('Time-filtered reward attribution preserves original choice outcomes and retained pellet totals',[true,true,1,1,2],()=>{
   const source=[row(0),row(1/3600,'Pellet'),row(2/3600),row(3/3600,'Pellet')],retained=source.slice(0,3);registerTrialSource(retained,source);const f=rec(retained);calc(f);const a=trials(retained);
   return [a[0].reward,a[1].reward,f.m.Total_pellets,f.m.Empirical_high_reward_probability,rlTrialData(retained).data.filter(t=>t.reward===1).length];
  });
  test('Unobserved terminal choice is unknown',[true,1,0],()=>{const a=[row(0),row(1/3600,'Status')],r=rlTrialData(a);return [trials(a)[0].rewardUnknown,r.unknown,r.data.length]});
  test('Probable PR restart never completes a run but ordinary block reset does',[true,0,0,false,1,1],()=>{
   const make=restart=>[row(0,'Status',{lc:0,rc:0,pc:0,bpc:0}),row(1/3600,'Pellet',{lc:20,rc:20,pc:12,bpc:12}),row(2/3600,'Status',{lc:restart?0:20,rc:restart?0:20,pc:restart?0:12,bpc:0}),row(3/3600,'Left',{lc:restart?1:21,rc:restart?0:20,pc:restart?0:12,bpc:0})];
   return [true,false].flatMap(reset=>{const a=make(reset);markCounterRestarts(a);return [inferredCounterRestarts.has(a[2]),completedPRRuns(a).length,recordingBlocks(a,true).filter(b=>b.complete).length]});
  });
  test('Reward not carried across restart',false,()=>trials([row(0),row(1/3600,'Startup'),row(2/3600,'Pellet')])[0].reward);
  test('Delayed pellet not attributed to old choice',false,()=>trials([row(0),row(121/3600,'Pellet')])[0].reward);
  test('Bandit schedules distinguished','Bandit 80/20',()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:20,pr:80})])));
  test('Bandit mixed schedule flagged',true,()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:0,pr:100})])).startsWith('Bandit mixed'));
  test('Pre-reversal accuracy excludes final choice',0,()=>behavior([...Array.from({length:10},(_,i)=>row(i/3600,'Right')) ,row(10/3600),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Pre-reversal accuracy includes terminal observed switch without future choices',true,()=>{const a=[...Array.from({length:11},(_,i)=>row(i/3600)),row(11/3600,'Right',{rich:'Right'})];return behavior(a).PeakAccuracy===1&&preReversalObservations(a).length===1&&rev(a,11).length===0&&rollingPreReversalAccuracy(a).values[0]===1});
  test('Pre-reversal observations reject segment boundaries',0,()=>preReversalObservations([...Array.from({length:11},(_,i)=>row(i/3600)),row(11/3600,'Startup'),row(12/3600,'Right',{rich:'Right'})]).length);
  test('Learning common window flags omitted groups and respects finite prefixes',true,()=>{const oldG=gx,oldH=gh;try{gx='Group';gh='';const r=(g,values)=>({f:{meta:{Group:g}},progress:{values}}),a=[r('A',[1,2,3,4]),r('A',[1,2,3]),r('A',[1,2,NaN,4]),r('B',[1])],w=learningCommonWindow(a,50);return w.cutoff===3&&w.omittedGroups.join(',')==='B'&&!w.complete(a[2],3)&&w.complete(a[1],3)}finally{gx=oldG;gh=oldH}});

  test('Mouse aggregation excludes conflicting groups and averages repeats',[3,7],()=>mouseStatsPoints([{mouse:'A',y:2,f:['x','']},{mouse:'A',y:4,f:['x','']},{mouse:'B',y:7,f:['y','']},{mouse:'C',y:1,f:['x','']},{mouse:'C',y:2,f:['y','']}]).map(p=>p.y));
  test('FR1 side metrics are registered',true,()=>corePlotMetrics.has('Left_Poke')&&corePlotMetrics.has('Right_Poke'));
  test('BEAM hourly environmental values preserve native units',[50,23,1012],()=>{const f={rows:[0,1,2].map(h=>({t:T+h*H,activity:.5,temperature:23,pressure:1012})),meta:{},sessionType:'BEAM'};return ['activity','temperature','pressure'].map(k=>beamHourly(f,k,false).get(0))});
  test('BEAM cosinor reference',[10,6,6],()=>{const f=beamCosFit(Array.from({length:24},(_,h)=>10+3*Math.cos((h-6)*Math.PI/12)));return [f.mesor,f.range,f.peak].map(x=>Math.round(x))});
  test('Learning common window with unequal recordings',[300,20,300,500,false],()=>{const old=learningBinTrials,oldCoverage=learningCoveragePct,oldG=gx,oldH=gh;try{learningBinTrials=100;learningCoveragePct=50;gx='Group';gh='';const make=(acc,name)=>rec(acc.flatMap((p,i)=>Array.from({length:100},(_,j)=>row((i*100+j)/3600,j<p*100?'Left':'Right'))),name);const {records}=learningCohortRecords([make([.4,.6,.8,.6,.4],'long.csv'),make([.5,.6,.7],'medium.csv'),make([.5,.5],'short.csv')]);const v=records[0].v;return [v.Learning_common_trials,Math.round(v.Learning_index_pp_per_100_trials),v.Learning_progress_bins*100,v.Learning_valid_trials,records[2].v.Learning_included]}finally{learningBinTrials=old;learningCoveragePct=oldCoverage;gx=oldG;gh=oldH}});
  test('Learning coverage defaults to all eligible recordings and supports per-group thresholds',true,()=>{const oldG=gx,oldH=gh,oldCoverage=learningCoveragePct;try{gx='Group';gh='';learningCoveragePct=100;const r=(g,n)=>({f:{meta:{Group:g}},progress:{values:Array.from({length:n},()=>1)}}),a=[r('A',8),r('A',6),r('A',3),r('B',7),r('B',4),r('B',1)],all=learningCommonWindow(a),half=learningCommonWindow(a,50),three=learningCommonWindow(a,75);return all.cutoff===3&&a.filter(r=>all.complete(r,all.cutoff)).length===5&&half.cutoff===6&&three.cutoff===3&&learningRecordingCoverage(a,a.filter(r=>all.complete(r,all.cutoff))).includes('5 of 6 recordings included')}finally{gx=oldG;gh=oldH;learningCoveragePct=oldCoverage}});
  test('Bandit learning caches separate bins and metrics and protect returned values',[true,true,true,true,true,true],()=>{const rows=Array.from({length:100},(_,i)=>({...row(i/3600,i<50?'Left':'Right'),rich:'Left'})),f={...rec(rows,'cache-bandit.csv'),sessionType:'Bandit80',meta:{Session_type:'Bandit80'},baseMeta:{Session_type:'Bandit80'}},a=banditLearningBins(f.rows,50),b=banditLearningBins(f.rows,50),c=banditLearningBins(f.rows,25),spec=learningAccuracySpec,left=secondaryLearningSpecs.find(s=>s.metric==='Left_Poke'),x=secondaryLearningBins(f,spec,50),y=secondaryLearningBins(f,spec,50),z=secondaryLearningBins(f,left,50),r=secondaryLearningRecords([f],spec,50);r.records[0].progress.values[0]=-999;return [a===b,a!==c,x===y,x!==z,secondaryLearningRecords([f],spec,50).records[0].progress.values[0]!==-999,secondaryLearningBins({...f,rows:f.rows.slice()},spec,50)!==x]});
  test('Instrumental learning cache respects bin size, row identity and independent output',[true,true,true,true],()=>{const rows=Array.from({length:100},(_,i)=>({...row(i/3600,i<50?'Left':'Right'),rich:'Left'})),a=instrumentalLearningBins(rows,50),b=instrumentalLearningBins(rows,50),c=instrumentalLearningBins(rows,25),d=instrumentalLearningBins(rows.slice(),25);const f={...rec(rows,'cache.csv'),sessionType:'FR1',meta:{Session_type:'FR1'},baseMeta:{Session_type:'FR1'}},r=instrumentalLearningRecords([f],'FR1',50);r.records[0].progress.values[0]=-999;return [a===b,c!==a,d!==c,instrumentalLearningRecords([f],'FR1',50).records[0].progress.values[0]!==-999]});
  test('FR1 and PR1 accuracy learning slope',[20,20],()=>{const old=learningBinTrials,oldG=gx,oldH=gh;try{learningBinTrials=100;gx='Group';gh='';return ['FR1','PR1'].map(mode=>{const fs=[0,1].map(i=>({...rec([.4,.6,.8].flatMap((p,b)=>Array.from({length:100},(_,j)=>({...row((b*100+j)/3600,j<p*100?'Left':'Right'),rich:'Left'}))),mode+i+'.csv'),sessionType:mode,meta:{Session_type:mode},baseMeta:{Session_type:mode}}));return Math.round(instrumentalLearningRecords(fs,mode,100).records[0].v.Learning_index_pp_per_100_pokes)})}finally{learningBinTrials=old;gx=oldG;gh=oldH}});
  test('Discovery combines BEAM source files only within the same Behavior line',[2,[[2,0.3],[1,0.8]]],()=>{
   const make=(name,offset,activity)=>({name:'test.zip/Behavior/'+name,sessionType:'BEAM',meta:{Session_type:'BEAM',Mouse_ID:'M1',Group:'A'},rows:[0,1].map(h=>({t:T+(offset+h)*H,e:'BEAM',activity}))});
   const {total,recordings}=discoveryBeamCohort([make('001_A/BEAM/p1.csv',0,0.2),make('001_A/BEAM/p2.csv',2,0.4),make('002_B/BEAM/p1.csv',0,0.8)]);
   return [total,recordings.map(f=>[f.beamSources.length,+f.m.BEAM_activity_mean.toFixed(6)])];
  });
  test('Standard BEAM cohort separates reused IDs across Behavior lines',[2,2,2,true,true,true],()=>{
   const make=(line,name,offset,activity,Group='A')=>({name:'test.zip/Behavior/'+line+'/BEAM/'+name,sessionType:'BEAM',meta:{Mouse_ID:'M1',Group},rows:[0,1].map(h=>({t:T+(offset+h)*H,e:'BEAM',activity}))});
   const a=make('001_A','a.csv',0,.2),b=make('001_A','b.csv',2,.4),c=make('002_B','a.csv',0,.8,'B');
   const groups=beamSourceGroups([a,b,c]),cohort=beamMouseCohort([a,b,c],'Group','').recordings;
   return [groups.length,cohort.length,cohort[0].beamSources.length,cohort.every(f=>f.meta.Mouse_ID==='M1'),new Set(cohort.map(f=>f.name)).size===2,cohort.every(f=>groups.some(g=>g.id===scopedMouseIdentity(f)))];
  });
  test('BEAM concatenation preserves gaps, provenance and mouse weighting', [1,3,4,2,0.433333],()=>{const make=(name,t,a)=>({name,sessionType:'BEAM',meta:{Mouse_ID:'M1',Group:'A'},rows:t.map((h,i)=>({t:T+h*H,e:'BEAM',activity:a[i]}))});const x=beamMouseCohort([make('b.csv',[4],[.6]),make('a.csv',[0,1],[.2,.4])],'Group','').recordings;return [x.length,x[0].rows.length,(x[0].rows.at(-1).t-x[0].rows[0].t)/H,x[0].beamSources.length,+x[0].m.BEAM_activity_mean.toFixed(6)]});
  test('BEAM exact overlapping samples deduplicated, conflicting overlap rejected',[2,1,0,0],()=>{const make=(name,rows,Group='A')=>({name,sessionType:'BEAM',meta:{Mouse_ID:'M2',Group},rows:rows.map(([h,activity])=>({t:T+h*H,e:'BEAM',activity}))});const a=make('a',[[0,.2],[1,.3]]),b=make('b',[[1,.3]]),x=beamMouseCohort([a,b],'Group','').recordings[0];return [x.rows.length,x.beamDuplicateSamples,beamMouseCohort([a,make('c',[[1,.8]])],'Group','').recordings.length,beamMouseCohort([a,make('d',[[2,.4]],'B')],'Group','').recordings.length]});
  test('BEAM source grouping counts mice rather than files and retains unresolved sources',[3,2,1,1],()=>{const make=(name,id,generatedMouseID)=>({name,meta:{Mouse_ID:id},generatedMouseID});const groups=beamSourceGroups([make('a','M1'),make('b','M1'),make('c','M2'),make('d','guess','guess')]);return [groups.length,...groups.map(g=>g.sources.length)]});
  test('BEAM inferred mouse ID is not merged',0,()=>beamMouseCohort([{name:'a',meta:{Mouse_ID:'guess'},generatedMouseID:'guess',rows:[{t:T,activity:.5}]}],'Group','').recordings.length);
  test('Duration histogram always has at least two visible ticks',true,()=>[[2.1,3.7,2],[2.91,3.04,1],[0,.4,12],[30,100,24],[0,10,1]].every(([lo,hi,step])=>{const ticks=durationHistogramTicks(lo,hi,step);return ticks.length>=2&&ticks.every(t=>t>=lo-1e-9&&t<=hi+1e-9)}));
  test('BEAM invalid activity fraction rejected',true,()=>!finite(beamFraction(101))&&beamFraction(.5)===.5);
  test('Generated mouse ID provenance round trip','mouse1',()=>restoredGeneratedMouseID({name:'mouse1.csv',baseMeta:{}},{meta:{Mouse_ID:'mouse1'},generatedMouseID:'mouse1'}));
  test('Welch reference equal sample variance',0.070483996910,()=>barTest([[1,2,3],[3,4,5]]).p,1e-7);
  test('Welch plot and table agreement',0,()=>Math.abs(barTest([[1,2,4,8],[2,3,5]]).p-welchTest([1,2,4,8],[2,3,5]).p),1e-12);
  test('Welch rejects zero variance',true,()=>welchTest([1,1],[2,2])===null);
  test('Group statistics reject constant decimals in plot and table paths',true,()=>{
   const a=[.1,.1,.1],b=[.2,.2,.2],c=[.3,.3,.3],varying=[.2,.20001,.20002];
   const pts=(groups)=>groups.flatMap((group,i)=>group.map(y=>({y,f:[String(i)]})));
   const factorial=[a,b,c,[.4,.4,.4]].flatMap((group,i)=>group.map(y=>({y,f:[String(i>>1),String(i%2)]})));
   return /zero within-group variance/.test(barTest([a,b]).label)&&/zero within-group variance/.test(barTest([a,b,c]).label)
    &&!stratifiedWelchComparisons(pts([a,b]),'0','1').length&&!modelStats(pts([a,b,c]),['Group']).length&&!modelStats(factorial,['Group','Sex']).length
    &&finite(barTest([a,varying]).p)&&finite(barTest([a,varying,c]).p)&&finite(modelStats(pts([a,varying,c]),['Group'])[0]?.F);
  });
  test('One-way ANOVA reference F',12,()=>modelStats([1,2,3,3,4,5,5,6,7].map((y,i)=>({y,f:[String(Math.floor(i/3))]})),['Group'])[0].F,1e-7);
 }finally{Object.assign(slice,snapshot.slice);Object.assign(qc,snapshot.qc);mealGap=snapshot.gap;mealMinimum=snapshot.minimum;logs.splice(0,logs.length,...snapshot.logs)}
 return results;
}
function validationScaleBenchmarks(){
 const snapshot={slice:{...slice},logs:[...logs]};
 try{
  const t=Date.UTC(2025,0,1,18),bench=[];
  for(const n of [100,500,1000]){
   const start=performance.now(),recordings=Array.from({length:n},(_,i)=>{const rows=['DateTime,Event,Session_Type,Active_Poke,Pellet_Count'];for(let j=0;j<60;j++){const ts=new Date(t+j*60000).toISOString().slice(0,19);rows.push([ts,j%3?'Left':'Pellet','FR1','Left',Math.floor(j/3)+1].join(','))}const f=parse('scale-'+i+'.csv',rows.join('\n'));f.meta={...f.meta,Mouse_ID:'M'+i,Group:i%2?'A':'B'};return f});
   const parseMs=performance.now()-start;Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});const a=performance.now();const sliced=recordings.map(f=>sliceFile(f));const sliceMs=performance.now()-a;
   const b=performance.now(),matrix=sliced.map((f,i)=>[i,Math.sin(i),Math.cos(i),i%7]);const p=computePCA(matrix),pcaMs=performance.now()-b;
   const c=performance.now();if(n<=500)averageLinkage(standardizedMatrix(matrix));const clusterMs=n<=500?performance.now()-c:null;
   bench.push({n,parseMs,sliceMs,pcaMs,clusterMs,correct:sliced.every(f=>f.m.Total_pellets===20&&f.m.Total_pokes===40)&&p.scores.length===n});
  }

 return bench;
 }finally{Object.assign(slice,snapshot.slice);logs.splice(0,logs.length,...snapshot.logs)}
}
function validationIndependentReferences(){
 const out=[],snap={slice:{...slice},qc:{...qc},logs:[...logs]};
 const check=(name,expected,fn,tol=1e-6)=>{
  try{const actual=JSON.parse(JSON.stringify(fn()));
   const equal=(a,b)=>Array.isArray(b)?Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>equal(a[i],v)):b!==null&&typeof b==='object'?a!=null&&Object.entries(b).every(([k,v])=>equal(a[k],v)):typeof b==='number'?typeof a==='number'&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)):a===b;
   out.push({Test:name,Status:equal(actual,expected)?'PASS':'FAIL',Expected:JSON.stringify(expected),Actual:JSON.stringify(actual),Tolerance:tol});
  }catch(error){out.push({Test:name,Status:'FAIL',Expected:JSON.stringify(expected),Actual:String(error),Tolerance:tol})}
 };
 try{
 Object.assign(slice,sliceDefaults,{syncMode:'None',syncManual:true});Object.assign(qc,qcDefaults);
 // Expected Welch values generated with scipy.stats.ttest_ind(equal_var=False).
 const cases=[
 [[1,2,3],[3,4,5],[-2.449489742783178,4,.07048399691021992,-4.266957935527519,.2669579355275191]],
 [[1,2,4,8],[2,3,5],[.2338901348624939,4.54543278124796,.8252342754329659,-4.303964434381676,5.137297767715008]],
 [[2,4,8,9],[1,2,3,4,5,6],[1.2362450755382013,4.301586941479407,.27958221908865605,-2.6665042887999277,7.166504288799928]]];
 cases.forEach(([a,b,expected],i)=>check('SciPy Welch reference '+(i+1),expected,()=>{const r=welchTest(a,b);return [r.t,r.df,r.p,r.CI95_low,r.CI95_high]}));
 const matrix=[[1,2],[2,1],[3,5],[4,3],[6,8]];
 check('NumPy PCA variance reference',[92.62213265014073,7.377867349859278],()=>computePCA(matrix).components.map(c=>c.variance));
 check('SciPy average-linkage reference',[.632566518352339,.888679238955648,1.4745511106565043,2.657106274670945],()=>averageLinkage(standardizedMatrix(matrix)).merges.map(m=>m.height));
 check('Independent Kaplan–Meier RMST reference',[.2,31],()=>{const r=mealInitiationSurvival([10,20,30,40,100].map((duration,i)=>({duration,event:i<4})),60);return [r.survival,r.rmst]});
 for(const peak of [3.5,12,23])check('Analytic cosinor reference (peak '+peak+' h)',[35,24,peak,1],()=>{const r=beamCosFit(Array.from({length:24},(_,h)=>35+12*Math.cos((h-peak)*Math.PI/12)));return [r.mesor,r.range,r.peak,r.r2]});
 }finally{Object.assign(slice,snap.slice);Object.assign(qc,snap.qc);logs.splice(0,logs.length,...snap.logs)}
 return out;
}
function validationSummaryGraphics(output,results,bench){
 const panel=document.createElement('section');panel.style.cssText='padding:12px 0;display:grid;gap:8px';
 const passed=results.filter(r=>r.Status==='PASS').length,failed=results.length-passed;
 const percent=results.length?100*passed/results.length:0,displayPercent=failed?Math.min(99.9,Math.round(percent*10)/10):percent;
 const hero=document.createElement('div');hero.style.cssText='display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:4px 0 12px';
 const ring=document.createElement('div');ring.style.cssText='position:relative;width:96px;height:96px;flex:0 0 96px;display:grid;place-items:center';ring.setAttribute('role','img');ring.setAttribute('aria-label',passed+' of '+results.length+' checks passed');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('aria-hidden','true');svg.style.cssText='position:absolute;inset:0;width:100%;height:100%';
 const circle=(stroke)=>{const c=document.createElementNS(ns,'circle');for(const [k,val] of Object.entries({cx:50,cy:50,r:44,fill:'none',stroke,'stroke-width':8}))c.setAttribute(k,val);return c};
 svg.append(circle(failed?'#e35e5e':'rgba(128,128,128,.22)'));const arc=circle('#38ad86');arc.setAttribute('pathLength','100');arc.setAttribute('stroke-dasharray',percent+' 100');arc.setAttribute('transform','rotate(-90 50 50)');svg.append(arc);ring.append(svg);
 const center=document.createElement('div');center.style.cssText='position:relative;text-align:center;line-height:1.15';const number=document.createElement('strong');number.style.fontSize='23px';number.textContent=displayPercent+'%';const sub=document.createElement('div');sub.style.fontSize='11px';sub.textContent='passed';center.append(number,sub);ring.append(center);hero.append(ring);
 const copy=document.createElement('div');copy.style.cssText='display:grid;gap:5px;flex:1;min-width:160px';const headline=document.createElement('h3');headline.textContent=failed?'Validation needs attention':'All tests passed';headline.style.cssText='margin:0;font-size:20px;color:'+(failed?'#e35e5e':'#38ad86');copy.append(headline);
 const release=document.createElement('strong');release.textContent='FEDViz '+document.querySelector('.app-version').textContent;copy.append(release);
 const count=document.createElement('div');count.textContent=passed+'/'+results.length+' checks passed in this browser';copy.append(count);
 const numerical=results.filter(r=>r.Tolerance!==undefined),mismatches=numerical.filter(r=>r.Status!=='PASS').length;
 if(numerical.length){const note=document.createElement('div');note.textContent=mismatches?mismatches+' independent numerical reference check'+(mismatches===1?'':'s')+' failed':'Zero failed independent numerical reference checks';note.style.fontSize='13px';copy.append(note)}
 hero.append(copy);panel.append(hero);
 const info=document.createElement('small');info.textContent='Synthetic inputs only. Independent reference examples are a subset of the full GitHub Actions suite. Timings are device-specific and exclude interface rendering.';panel.append(info);
 if(bench.length){const title=document.createElement('strong');title.textContent='Performance · 60 events per simulated recording';panel.append(title);
 for(const [key,label] of [['parseMs','Parsing'],['sliceMs','Filtering'],['pcaMs','PCA'],['clusterMs','Clustering']]){
  const heading=document.createElement('small');heading.textContent=label;panel.append(heading);
  const max=Math.max(1,...bench.map(r=>r[key]??0));
  for(const r of bench){const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:80px 1fr 75px;align-items:center;gap:8px;font-size:12px';
   const name=document.createElement('span');name.textContent=r.n+' mice';const track=document.createElement('div');track.style.cssText='height:10px;background:rgba(128,128,128,.15);border-radius:4px;overflow:hidden';const value=document.createElement('span');value.textContent=r[key]===null?'Not run':r[key].toFixed(1)+' ms';if(r[key]!==null){const fill=document.createElement('div');fill.style.cssText='height:100%;background:#9583ce;width:'+(100*r[key]/max)+'%';track.append(fill)}row.append(name,track,value);panel.append(row)}
 }
 }
 output.prepend(panel);
}
let validationRun=0;
async function showValidation(){
 const run=++validationRun,dialog=$('validationDialog'),summary=$('validationSummary'),output=$('validationResults'),download=$('validationDownload');
 const version=document.querySelector('.app-version').textContent;
 output.replaceChildren();summary.textContent='Running validation tests · '+version;download.disabled=true;download.onclick=null;
 if(!dialog.open)dialog.showModal();
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 await delay(60);
 if(run!==validationRun||!dialog.open)return;
 const results=[...runScientificValidation(),...validationIndependentReferences()];
 let bench=[];try{bench=validationScaleBenchmarks();for(const r of bench)results.push({Test:'Scale benchmark: '+r.n+' recordings',Status:r.correct?'PASS':'FAIL',Expected:'20 pellets, 40 pokes per recording; correct PCA score count',Actual:JSON.stringify(r)})}catch(e){results.push({Test:'Scale benchmarks',Status:'FAIL',Expected:'Successful computation',Actual:String(e)})}
 const categories=[{"name":"Parsing & recording metrics","tests":["Timestamp parser","Invalid calendar date rejected","Generic PR pokes resolve binary side and counter fallback","Filename PR tokens never override explicit recording tasks","CSV parser and pellet/poke totals","Folder import retains nested CSVs only","Folder import preserves relative path","Recording duration (actual retained timestamps)","Daily pellet normalization","Timing filters retrieval outliers","Timing filters invalid poke durations","Probability percent and fraction equivalent","Fractional probability pair normalized","Probability side inferred correctly","Poke rate includes distinct event types"]},{"name":"Data selection & alignment","tests":["First two trials","Free feeding ignores trial limits","Trial selection depends on recording, not selected protocol","PR1 block selection retains completed run and reset","PR1 block selection omits incomplete beginning","Bandit block selection retains full twenty-pellet block","Incomplete block controls can both be disabled","Last two trials","Combined limits reject insufficient retained trials","Combined limits allow incomplete when requested","Circadian start alignment","Circadian end alignment","End-aligned 24h interval","Short recordings default to no synchronization","Multiday recordings default to clock synchronization","Mixed durations protect short recordings","Empty analysis identifies alignment problem","Empty analysis identifies trial window problem","Explicit synchronization preserved"]},{"name":"Quality control","tests":["RTC detects backward timestamps","RTC detects invalid timestamps","RTC issues do not automatically exclude recordings","RTC warning remains available without automatic exclusion","QC switch ignores segment boundary","QC switch ignores startup","Bandit ignores a side change across a probable device restart","Non-bandit session has zero minimum switches","Bandit session uses configured switch threshold","Unknown session has zero minimum switches"]},{"name":"Metadata matching & numeric fields","tests":["Mouse ID fallback removes device prefix when subject remains","Mouse ID fallback preserves explicit ID","Mouse ID fallback does not merge ambiguous filenames","Shortcut rejects FED event table","Shortcut accepts filename key","Naive prioritized in default group order","Group drag moves category without changing membership","Metadata exact path wins","Metadata rejects substring ID","Metadata accepts delimited ID","Metadata flags duplicate basename","Metadata numeric exponent","Metadata blank is missing","Metadata nonnumeric rejected"]},{"name":"Bandit behavior","tests":["Pre-reversal accuracy","Win-stay and lose-shift","No rich-side accuracy undefined","Win-stay accepts ten-minute interval","Win-stay rejects interval over ten minutes","Lose-shift retains two-minute limit","Empirical reward rate known synthetic","Reward not carried across restart","Bandit reward counter audit respects inferred restarts","Delayed pellet not attributed to old choice","Bandit schedules distinguished","Bandit mixed schedule flagged","Pre-reversal accuracy excludes final choice"]},{"name":"PR1 demand & breakpoints","tests":["PR session aliases route to PR1","PR session aliases do not match unrelated tasks","PR1 excludes unfinished final run","PR1 completed breakpoint median","PR1 completed run count","PR1 no completed blocks","PR1 no completed breakpoint","PR1 multiple completed blocks","PR1 segment transition is not a completed block","PR1 fit requires three prices","PR1 fit recovers synthetic midpoint","PR1 excludes partial initial run","PR1 excludes unfinished earlier segment"]},{"name":"Circadian analysis","tests":["Meal spanning hourly boundary","Circadian accuracy pooled by trials","Circadian zero-event observed hour","Circadian excessive span guarded"]},{"name":"Daily analysis","tests":["Daily clock alignment includes partial final day","Daily clock alignment preserves three-day labels","Daily first 24 hours keeps complete day without boundary events","Daily gaps crossing the start are retained after clipping","Daily probable restarts match Startup without dropping observed pellets","Daily clips probable-restart downtime to the selected window","Daily genuinely partial day is included"]},{"name":"Meal analysis & grazing","tests":["Meal detection and grazing","Meal no pellets undefined fraction","Meal cutoff separates events","Meal segment boundary separates events","Same-second distinct pellets retained"]},{"name":"Statistics","tests":["Correlation perfect positive","Correlation perfect negative slope","Correlation constant metric rejected","Correlation insufficient observations","Correlation reference p-value","Welch reference equal sample variance","Group statistics reject constant decimals in plot and table paths","One-way ANOVA reference F"]},{"name":"Principal component analysis","tests":["PCA variance explained","PCA orthogonal scores","PCA wide matrix supported","PCA constant metric rejected","PCA collinear components rejected"]},{"name":"Session files & PDF export","tests":["VIZ session recording round-trip","VIZ invalid format rejected","VIZ version matches displayed release","Vector PDF converter loaded"]}];
 categories.unshift({name:'Independent numerical references',tests:results.filter(r=>r.Tolerance!==undefined).map(r=>r.Test)},{name:'Performance benchmarks',tests:results.filter(r=>r.Test.startsWith('Scale benchmark')).map(r=>r.Test)});
 const listed=new Set(categories.flatMap(c=>c.tests));const unlisted=results.filter(r=>!listed.has(r.Test));if(unlisted.length)categories.push({name:'Additional validation tests',tests:unlisted.map(r=>r.Test)});
 const lookup=new Map(results.map(r=>[r.Test,r])),ordered=[],entries=[];
 for(const category of categories){
  const matches=category.tests.map(name=>lookup.get(name)).filter(Boolean);
  if(!matches.length)continue;
  const section=document.createElement('section');section.className='validation-category';section.hidden=true;
  const heading=document.createElement('h3');heading.className='validation-category-heading';heading.textContent=category.name;
  const count=document.createElement('span');count.className='validation-category-count';count.textContent='0 / '+matches.length+' passed';heading.appendChild(count);section.appendChild(heading);
  const meter=document.createElement('progress');meter.max=matches.length;meter.value=0;meter.setAttribute('aria-label',category.name+' passed');meter.style.cssText='width:100%;height:8px;accent-color:#38ad86';section.appendChild(meter);
  const details=document.createElement('details');const toggle=document.createElement('summary');toggle.textContent='Test details';details.append(toggle);const content=document.createElement('div');content.innerHTML=table(matches);details.appendChild(content);section.appendChild(details);output.appendChild(section);
  const rows=Array.from(content.querySelectorAll('tbody tr'));rows.forEach(tr=>tr.hidden=true);
  const group={section,count,meter,details,passed:0,failed:0,total:matches.length};
  matches.forEach((result,i)=>{ordered.push({Category:category.name,...result});entries.push({result,tr:rows[i],group})});
 }
 let passed=0,failed=0;
 for(let i=0;i<entries.length;i++){
  if(i%12===0)await delay(16);
  if(run!==validationRun||!dialog.open)return;
  const {result,tr,group}=entries[i],pass=result.Status==='PASS';
  group.section.hidden=false;
  if(pass){passed++;group.passed++}else{failed++;group.failed++}
  if(tr){tr.hidden=false;tr.classList.add(pass?'validation-pass':'validation-fail');
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&tr.animate)tr.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:100,easing:'ease-out'});
  }
  group.meter.value=group.passed;if(group.failed)group.details.open=true;
  group.count.textContent=group.passed+' / '+group.total+' passed'+(group.failed?' · '+group.failed+' failed':'');
  group.count.classList.toggle('validation-category-fail',group.failed>0);
  group.count.classList.toggle('validation-category-pass',group.passed===group.total);
  summary.textContent=(i+1)+' of '+entries.length+' completed · '+passed+' passed · '+failed+' failed';
 }
 summary.textContent=passed+' of '+results.length+' tests passed · '+version;
 validationSummaryGraphics(output,results,bench);
 const date=new Date().toISOString();download.onclick=()=>save('FEDViz_validation',ordered.map(r=>({Version:version,Date:date,Browser:navigator.userAgent,...r})));
 download.disabled=false;
}
$('validationDialog').addEventListener('close',()=>{validationRun++});
// Dismiss on a backdrop click, but not when dragging from within the dialog.
bindDialogBackdrop($('validationDialog'));

