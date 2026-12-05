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
  test('Partial block omission does not change QC trial or switch counts',[4,1,2],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:36,timeMin:36,requireFull:false,omitFinalBlock:true});const f=rec([row(0,'Left',{bpc:0}),row(12,'Left',{bpc:20}),row(24,'Right',{bpc:0,rich:'Right'}),row(36,'Right',{bpc:2,rich:'Right'})]);const p=profile(qcSlice(f));return [p.trials,p.switches,sliceRows(f).filter(choice).length]}finally{Object.assign(slice,old)}});
  test('Partial final block does not reduce hours or trial eligibility',[true,true,36,2],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:36,timeMin:36,requireFull:false,omitFinalBlock:true});const a=[row(0,'Left',{bpc:0}),row(12,'Left',{bpc:20}),row(24,'Right',{bpc:0,rich:'Right'}),row(36,'Right',{bpc:2,rich:'Right'})],f=rec(a);const hours=meetsWindow(f),duration=qcHours(f);Object.assign(slice,{mode:'Trials',timeEdge:null,trialEdge:'First',trialN:4,trialMin:4});return [hours,meetsWindow(f),duration,sliceRows(f).filter(choice).length]}finally{Object.assign(slice,old)}});
  test('Minimum and maximum trials retain shorter eligible recordings',[true,false],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Trials',trialEdge:'First',trialN:10,trialMin:2,requireFull:false});const f=rec([row(0,'Left'),row(1,'Right'),row(2,'Left')]);const yes=meetsWindow(f);slice.trialMin=4;return [yes,meetsWindow(f)]}finally{Object.assign(slice,old)}});
  test('Minimum and maximum hours retain shorter eligible recordings',[true,false],()=>{const old={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Time',timeEdge:'First',timeN:48,timeMin:12,requireFull:false});const f=rec([row(0),row(24)]);const yes=meetsWindow(f);slice.timeMin=30;return [yes,meetsWindow(f)]}finally{Object.assign(slice,old)}});
  test('PCA prioritizes all recordings over incomplete metrics',[4,['a','b'],['c','d'],true],()=>{const rows=[{v:{a:1,b:2,c:1,d:1}},{v:{a:2,b:4,c:2,d:1}},{v:{a:3,b:1,c:NaN,d:1}},{v:{a:4,b:3,c:4,d:1}}],p=fullCohortPCASelection(rows,['a','b','c','d']);return [p.rows.length,p.keys,p.omitted.map(o=>o.metric),!!p.result]});
  test('PCA never drops recordings to recover a fit',[4,1,false],()=>{const p=fullCohortPCASelection([{v:{a:1,b:2}},{v:{a:2,b:4}},{v:{a:3,b:1}},{v:{a:4,b:NaN}}],['a','b']);return [p.rows.length,p.keys.length,!!p.result]});
  test('Default filters keep incomplete blocks',[false,false],()=>[sliceDefaults.omitInitialBlock,sliceDefaults.omitFinalBlock]);
  test('Group-adjusted Discovery applies its minimum after dropping singleton groups',[0,4,true,20],()=>{
   const rows=[...Array.from({length:20},(_,i)=>({group:i<4?'G'+(i>>1):'G'+i,v:{x:i,y:i}})),{group:'G4',v:{x:20}}];
   const d={rows},metrics=['x','y'],run=(min,within)=>discoveryPairs(d,metrics,{min,within});
   const p=run(4,true)[0];
   return [run(20,true).length,p?.rows.length,p?.r===1,run(20,false)[0]?.rows.length];
  });
  test('Timestamp parser',T,()=>time('01:01:2025 18:00:00'));
  test('Invalid calendar date rejected',true,()=>!finite(time('02:30:2025 18:00:00')));
  test('Folder import retains nested CSVs only',2,()=>folderRecordingFiles([{name:'a.csv',webkitRelativePath:'root/a.csv'},{name:'B.CSV',webkitRelativePath:'root/sub/B.CSV'},{name:'notes.txt',webkitRelativePath:'root/notes.txt'},{name:'hidden.csv',webkitRelativePath:'root/__MACOSX/hidden.csv'}]).length);
  test('Folder import preserves relative path','root/sub/a.csv',()=>recordingUploadPath({name:'a.csv',webkitRelativePath:'root/sub/a.csv'}));
  test('Generic PR pokes resolve binary side and counter fallback',['Right','Left','Poke'],()=>{const base={e:'Poke',concat:0,t:2,lc:1,rc:2};return [resolvePokeSide(base,{binaryleftpokes:0,binaryrightpokes:1},null),resolvePokeSide(base,{}, {...base,t:1,lc:0}),resolvePokeSide(base,{},null)]});
  test('CSV parser and pellet/poke totals',[2,1],()=>{const f=parse('validation.csv','DateTime,Event,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Prob_left,Prob_right\n01:01:2025 18:00:01,Left,0,1,0,Bandit,100,0\n01:01:2025 18:00:02,Pellet,1,1,0,Bandit,100,0\n01:01:2025 18:00:03,Right,1,1,1,Bandit,100,0');return [f.m.Total_pokes,f.m.Total_pellets]});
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
  Object.assign(slice,{mode:'Time',trialEdge:null,timeEdge:'First',timeN:24,syncMode:'ClockTime',syncMinute:1080});
  const aligned=rec([row(1),row(25),row(49),row(70,'Status')]);
  test('Circadian start alignment',24,()=> (alignedBounds(aligned).start-T)/H);
  slice.timeEdge='Last';test('Circadian end alignment',48,()=> (alignedBounds(aligned).end-T)/H);
  test('End-aligned 24h interval',[25],()=>sliceRows(aligned).filter(choice).map(r=>(r.t-T)/H));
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
  test('Daily gaps crossing the start are retained after clipping',[],()=>daysOf(dailyRec([row(-7,'Status'),...[2,6,12,18,23].map(h=>row(h,'Pellet')),row(24+dt,'Status')])));
  test('Daily genuinely partial day is included',[[1,4]],()=>daysOf(dailyRec(dailyFixture.rows.filter(r=>r.t<T+23*H))));
  Object.assign(slice,sliceDefaults,{syncMode:'None'});
  test('RTC detects backward timestamps',true,()=>rtcIssues(rec([row(2),row(1)])).length>0);
  test('RTC detects invalid timestamps',true,()=>rtcIssues(rec([row(0),row(1,'Left',{t:NaN})])).length>0);
  test('RTC issues do not automatically exclude recordings',false,()=>failures(rec([row(2),row(1)])).includes('Possible RTC issue'));
  test('RTC warning remains available without automatic exclusion',true,()=>{const f=rec([row(2),row(1)]);return rtcIssues(f).length>0&&!failures(f).includes('Possible RTC issue')});
  test('Mouse ID fallback removes device prefix when subject remains','C57_LAP_HET2',()=>inferredMouseID('FED061_C57_LAP_HET2.csv'));
  test('Mouse ID fallback preserves explicit ID','Mouse123',()=>{const a={name:'FED061_C57_LAP_HET2.csv',meta:{Mouse_ID:'Mouse123'}};fillMissingMouseIDs([a]);return a.meta.Mouse_ID});
  test('Mouse ID fallback does not merge ambiguous filenames',true,()=>{const a={name:'a/FED061_C57_LAP_HET2.csv',meta:{}},b={name:'b/FED062_C57_LAP_HET2.csv',meta:{}};fillMissingMouseIDs([a,b]);return a.meta.Mouse_ID!==b.meta.Mouse_ID});
  test('Shortcut rejects FED event table',0,()=>shortcutKeyRows([{filename:'m1.csv',Event:'Pellet'}]).length);
  test('Shortcut accepts filename key',1,()=>shortcutKeyRows([{File:'m1.csv',Group:'Chow'}]).length);
  test('Naive prioritized in default group order',['Naive','LAP','Sham'],()=>defaultGroupOrder(['LAP','Naive','Sham'].map(g=>({meta:{Group:g}})),'Group'));
  test('Group drag moves category without changing membership',['Naive','Sham','LAP'],()=>movedGroupOrder(['LAP','Naive','Sham'],0,2));
  test('Metadata exact path wins','A',()=>keyMatches(rec([],'a/m1.csv'),[{filename:'a/m1.csv',Group:'A'},{filename:'b/m1.csv',Group:'B'}],[])[0].Group);
  test('Metadata rejects substring ID',0,()=>keyMatches(rec([],'m10.csv'),[{id:'m1'}],[]).length);
  test('Metadata accepts delimited ID',1,()=>keyMatches(rec([],'FED_m1_run.csv'),[{id:'m1'}],[]).length);
  test('Metadata flags duplicate basename',null,()=>keyMatches(rec([],'a/m1.csv'),[{filename:'m1.csv'}],[rec([],'a/m1.csv'),rec([],'b/m1.csv')]));
  test('Pre-reversal accuracy',1,()=>behavior([...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Post reversal accuracy and perseveration',true,()=>{const a=[...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:10},(_,i)=>row((11+i)/3600,i<2?'Left':'Right',{rich:'Right'}))],m=reversalMetrics(a);return m.Bandit_reversals===1&&m.PostReversalAccuracy5===.6&&m.Perseveration_choices===2&&m.Trials_to_criterion===6});
  test('Win-stay and lose-shift',[1,1],()=>{const b=behavior([row(0),row(1/3600,'Pellet'),row(2/3600),row(3/3600,'Right')]);return [b['Win-stay'],b['Lose-shift']]});
  test('Meal detection and grazing',[1,2,1],()=>{const m=mealData(rec([row(0,'Pellet'),row(10/3600,'Pellet'),row(120/3600,'Pellet')])).metrics;return [m.Meal_count,m.Meal_pellets_within,m.Meal_pellets_outside]});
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
  test('PR session aliases do not match unrelated tasks',false,()=>['FR1','Bandit100','PR2'].some(isPRSession));
  test('PR1 excludes unfinished final run',2,()=>prMetrics(prRows).MaxBreakPoint);
  test('PR1 completed breakpoint median',2,()=>prMetrics(prRows).MedianBreakPoint);
  test('PR1 completed run count',1,()=>prMetrics(prRows).Numberofblocks);
  test('PR1 no completed blocks',0,()=>prMetrics([prRow(0,1),prRow(1,2)]).Numberofblocks);
  test('PR1 no completed breakpoint',true,()=>Number.isNaN(prMetrics([prRow(0,1)]).MaxBreakPoint));
  test('PR1 multiple completed blocks',3,()=>prMetrics([...prRows.slice(0,4),prRow(4,1),prRow(5,4),prRow(6,0,'Status'),prRow(7,10)]).MedianBreakPoint);
  test('PR1 segment transition is not a completed block',0,()=>prMetrics([prRow(0,2,'Pellet','a'),prRow(1,0,'Startup','b')]).Numberofblocks);
  const makePRExp=(runs,final=[])=>{let i=0;return [prRow(i++,0,'Status'),...runs.flatMap(prices=>[...prices.map((fr,b)=>({...prRow(i++,b+1),fr})),prRow(i++,0,'Status')]),...final.map((fr,b)=>({...prRow(i++,b+1),fr}))]};
  test('PRExp price reach counts repeated FR once per run',[[1,2,3,4],[1,2,4],4,6],()=>{const o=prExpSummary(makePRExp([[1,1],[1,1,2,2],[1,1,2,2,3,4]],[1,100]));return [o.prices,o.endsFR,o.metrics.PRExp_max_breakpoint_FR,o.metrics.PRExp_max_run_pellets]});
  test('PRExp never substitutes ordinal for missing or invalid FR',[3,0,2,true],()=>{const m=prExpSummary(makePRExp([[undefined,3],[2,1],[1,0]])).metrics;return [m.Numberofblocks,m.PRExp_priced_runs,m.PRExp_median_run_pellets,Number.isNaN(m.PRExp_max_breakpoint_FR)]});
  test('PRExp half-reach fit uses logged price, not the equivalent ordinal',true,()=>{const counts=[1,2,3,4,5,6,7,8,9],a=prExpSummary(makePRExp(counts.map(n=>Array.from({length:n},(_,i)=>i+1)))).metrics,b=prExpSummary(makePRExp(counts.map(n=>Array.from({length:n},(_,i)=>10*(i+1))))).metrics;return Math.abs(b.PRExp_alpha_FR/a.PRExp_alpha_FR-10)<.001});
  test('PRExp half-reach fit is absent without observed decline',true,()=>Number.isNaN(prExpSummary(makePRExp(Array.from({length:6},()=>[1,1,2,3]))).metrics.PRExp_alpha_FR));
  test('PRExp rewrites neither missing counters nor reset offer price',[1,2],()=>{const rows=makePRExp([[1,2],[1,5]]);rows[3].fr=99;rows[5].bpc=3;const m=prExpSummary(rows).metrics;return [m.PRExp_priced_runs,m.PRExp_max_breakpoint_FR]});
  test('PR1 fit requires three prices',null,()=>prFit([1,2],[100,50],true));
  test('PR1 fit recovers synthetic midpoint',true,()=>{const p=[1,2,4,8,16],q=p.map(x=>100/(1+(x/4)**2)),fit=prFit(p,q,true);return !!fit&&Math.abs(fit.alpha-4)<.01&&Math.abs(fit.beta-2)<.01});
  test('Correlation perfect positive',1,()=>correlationFit([1,2,3],[2,4,6]).r2);
  test('Correlation perfect negative slope',-2,()=>correlationFit([1,2,3],[6,4,2]).slope);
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
  test('Absolute satiety requires all four bins',true,()=>Number.isNaN(mealSatietyFit([{size:2,gap:10}]).index));
  test('Meal initiation fixed one-minute gap',[60,1,89],()=>[mealInitiationGap,mealInitiationCohort([]).edges[0],mealInitiationSurvival(Array.from({length:5},()=>({duration:100,event:false})),90).rmst]);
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
  test('QC switch ignores startup',0,()=>profile(rec([row(0),row(1,'Startup'),row(2,'Right',{rich:'Right'})])).switches);
  test('Poke rate includes distinct event types',true,()=>{const f=rec([row(0),row(1/60,'LeftWithPellet')]);calc(f);return f.m.All_pokes===2&&Math.abs(f.m.Pokes_per_minute-1)<1e-8&&Math.abs(f.m.All_pokes_per_minute-2)<1e-8});
  test('Same-second distinct pellets retained',2,()=>mealData(rec([row(0,'Pellet',{pc:1}),row(0,'Pellet',{pc:2})])).metrics.Meal_pellets_within);
  test('Explicit synchronization preserved',true,()=>{const saved={...slice};try{slice.syncManual=true;slice.syncMode='ClockTime';applyDefaultSynchronization([rec([row(0),row(.25)])]);return slice.syncMode==='ClockTime'}finally{Object.assign(slice,saved)}});
  test('Empirical reward rate known synthetic',.5,()=>{const f=rec([row(0),row(1/3600,'Pellet'),row(2/3600)]);calc(f);return f.m.Empirical_high_reward_probability});
  test('Short recordings default to no synchronization','None',()=>defaultSynchronization([rec([row(0),row(.25)])]));
  test('Multiday recordings default to clock synchronization','ClockTime',()=>defaultSynchronization([rec([row(0),row(48)])]));
  test('Mixed durations protect short recordings','None',()=>defaultSynchronization([rec([row(0),row(48)]),rec([row(0),row(.25)])]));
  test('Empty analysis identifies alignment problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'ClockTime',syncMinute:1080});return emptyAnalysisReasons([rec([row(1),row(1.25)])])[0][0].startsWith('Circadian synchronization')}finally{Object.assign(slice,saved)}});
  test('Empty analysis identifies trial window problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Trials',trialEdge:'First',trialN:300});return emptyAnalysisReasons([rec([row(0),row(.25)])])[0][0].startsWith('Data selection')}finally{Object.assign(slice,saved)}});
  test('PR1 excludes partial initial run',0,()=>prMetrics([prRow(0,5),prRow(1,0,'Status'),prRow(2,1)]).Numberofblocks);
  test('PR1 excludes unfinished earlier segment',2,()=>prMetrics([prRow(0,0,'Startup','a'),prRow(1,9,'Pellet','a'),prRow(2,0,'Startup','b'),prRow(3,2,'Pellet','b'),prRow(4,0,'Status','b')]).MaxBreakPoint);
  test('Reward not carried across restart',false,()=>trials([row(0),row(1/3600,'Startup'),row(2/3600,'Pellet')])[0].reward);
  test('Delayed pellet not attributed to old choice',false,()=>trials([row(0),row(121/3600,'Pellet')])[0].reward);
  test('Bandit schedules distinguished','Bandit 80/20',()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:20,pr:80})])));
  test('Bandit mixed schedule flagged',true,()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:0,pr:100})])).startsWith('Bandit mixed'));
  test('Pre-reversal accuracy excludes final choice',0,()=>behavior([...Array.from({length:10},(_,i)=>row(i/3600,'Right')) ,row(10/3600),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Mouse aggregation excludes conflicting groups and averages repeats',[3,7],()=>mouseStatsPoints([{mouse:'A',y:2,f:['x','']},{mouse:'A',y:4,f:['x','']},{mouse:'B',y:7,f:['y','']},{mouse:'C',y:1,f:['x','']},{mouse:'C',y:2,f:['y','']}]).map(p=>p.y));
  test('FR1 side metrics are registered',true,()=>corePlotMetrics.has('Left_Poke')&&corePlotMetrics.has('Right_Poke'));
  test('BEAM cosinor reference',[10,6,6],()=>{const f=beamCosFit(Array.from({length:24},(_,h)=>10+3*Math.cos((h-6)*Math.PI/12)));return [f.mesor,f.range,f.peak].map(x=>Math.round(x))});
  test('Learning common window with unequal recordings',[300,20,300,500,false],()=>{const old=learningBinTrials,oldG=gx,oldH=gh;try{learningBinTrials=100;gx='Group';gh='';const make=(acc,name)=>rec(acc.flatMap((p,i)=>Array.from({length:100},(_,j)=>row((i*100+j)/3600,j<p*100?'Left':'Right'))),name);const {records}=learningCohortRecords([make([.4,.6,.8,.6,.4],'long.csv'),make([.5,.6,.7],'medium.csv'),make([.5,.5],'short.csv')]);const v=records[0].v;return [v.Learning_common_trials,Math.round(v.Learning_index_pp_per_100_trials),v.Learning_progress_bins*100,v.Learning_valid_trials,records[2].v.Learning_included]}finally{learningBinTrials=old;gx=oldG;gh=oldH}});
  test('FR1 and PR1 accuracy learning slope',[20,20],()=>{const old=learningBinTrials,oldG=gx,oldH=gh;try{learningBinTrials=100;gx='Group';gh='';return ['FR1','PR1'].map(mode=>{const fs=[0,1].map(i=>({...rec([.4,.6,.8].flatMap((p,b)=>Array.from({length:100},(_,j)=>({...row((b*100+j)/3600,j<p*100?'Left':'Right'),rich:'Left'}))),mode+i+'.csv'),sessionType:mode,meta:{Session_type:mode},baseMeta:{Session_type:mode}}));return Math.round(instrumentalLearningRecords(fs,mode,100).records[0].v.Learning_index_pp_per_100_pokes)})}finally{learningBinTrials=old;gx=oldG;gh=oldH}});
  test('BEAM concatenation preserves gaps, provenance and mouse weighting', [1,3,4,2,0.433333],()=>{const make=(name,t,a)=>({name,sessionType:'BEAM',meta:{Mouse_ID:'M1',Group:'A'},rows:t.map((h,i)=>({t:T+h*H,e:'BEAM',activity:a[i]}))});const x=beamMouseCohort([make('b.csv',[4],[.6]),make('a.csv',[0,1],[.2,.4])],'Group','').recordings;return [x.length,x[0].rows.length,(x[0].rows.at(-1).t-x[0].rows[0].t)/H,x[0].beamSources.length,+x[0].m.BEAM_activity_mean.toFixed(6)]});
  test('BEAM exact overlapping samples deduplicated, conflicting overlap rejected',[2,1,0,0],()=>{const make=(name,rows,Group='A')=>({name,sessionType:'BEAM',meta:{Mouse_ID:'M2',Group},rows:rows.map(([h,activity])=>({t:T+h*H,e:'BEAM',activity}))});const a=make('a',[[0,.2],[1,.3]]),b=make('b',[[1,.3]]),x=beamMouseCohort([a,b],'Group','').recordings[0];return [x.rows.length,x.beamDuplicateSamples,beamMouseCohort([a,make('c',[[1,.8]])],'Group','').recordings.length,beamMouseCohort([a,make('d',[[2,.4]],'B')],'Group','').recordings.length]});
  test('BEAM inferred mouse ID is not merged',0,()=>beamMouseCohort([{name:'a',meta:{Mouse_ID:'guess'},generatedMouseID:'guess',rows:[{t:T,activity:.5}]}],'Group','').recordings.length);
  test('Duration histogram always has at least two visible ticks',true,()=>[[2.1,3.7,2],[2.91,3.04,1],[0,.4,12],[30,100,24],[0,10,1]].every(([lo,hi,step])=>{const ticks=durationHistogramTicks(lo,hi,step);return ticks.length>=2&&ticks.every(t=>t>=lo-1e-9&&t<=hi+1e-9)}));
  test('BEAM invalid activity fraction rejected',true,()=>!finite(beamFraction(101))&&beamFraction(.5)===.5);
  test('Generated mouse ID provenance round trip','mouse1',()=>restoredGeneratedMouseID({name:'mouse1.csv',baseMeta:{}},{meta:{Mouse_ID:'mouse1'},generatedMouseID:'mouse1'}));
  test('Welch reference equal sample variance',0.070483996910,()=>barTest([[1,2,3],[3,4,5]]).p,1e-7);
  test('One-way ANOVA reference F',12,()=>modelStats([1,2,3,3,4,5,5,6,7].map((y,i)=>({y,f:[String(Math.floor(i/3))]})),['Group'])[0].F,1e-7);
 }finally{Object.assign(slice,snapshot.slice);Object.assign(qc,snapshot.qc);mealGap=snapshot.gap;mealMinimum=snapshot.minimum;logs.splice(0,logs.length,...snapshot.logs)}
 return results;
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
 const results=runScientificValidation();
 const categories=[{"name":"Parsing & recording metrics","tests":["Timestamp parser","Invalid calendar date rejected","Generic PR pokes resolve binary side and counter fallback","CSV parser and pellet/poke totals","Folder import retains nested CSVs only","Folder import preserves relative path","Recording duration (actual retained timestamps)","Daily pellet normalization","Timing filters retrieval outliers","Timing filters invalid poke durations","Probability percent and fraction equivalent","Fractional probability pair normalized","Probability side inferred correctly","Poke rate includes distinct event types"]},{"name":"Data selection & alignment","tests":["First two trials","Free feeding ignores trial limits","Trial selection depends on recording, not selected protocol","PR1 block selection retains completed run and reset","PR1 block selection omits incomplete beginning","Bandit block selection retains full twenty-pellet block","Incomplete block controls can both be disabled","Last two trials","Combined limits reject insufficient retained trials","Combined limits allow incomplete when requested","Circadian start alignment","Circadian end alignment","End-aligned 24h interval","Short recordings default to no synchronization","Multiday recordings default to clock synchronization","Mixed durations protect short recordings","Empty analysis identifies alignment problem","Empty analysis identifies trial window problem","Explicit synchronization preserved"]},{"name":"Quality control","tests":["RTC detects backward timestamps","RTC detects invalid timestamps","RTC issues do not automatically exclude recordings","RTC warning remains available without automatic exclusion","QC switch ignores segment boundary","QC switch ignores startup","Non-bandit session has zero minimum switches","Bandit session uses configured switch threshold","Unknown session has zero minimum switches"]},{"name":"Metadata matching & numeric fields","tests":["Mouse ID fallback removes device prefix when subject remains","Mouse ID fallback preserves explicit ID","Mouse ID fallback does not merge ambiguous filenames","Shortcut rejects FED event table","Shortcut accepts filename key","Naive prioritized in default group order","Group drag moves category without changing membership","Metadata exact path wins","Metadata rejects substring ID","Metadata accepts delimited ID","Metadata flags duplicate basename","Metadata numeric exponent","Metadata blank is missing","Metadata nonnumeric rejected"]},{"name":"Bandit behavior","tests":["Pre-reversal accuracy","Win-stay and lose-shift","No rich-side accuracy undefined","Win-stay accepts ten-minute interval","Win-stay rejects interval over ten minutes","Lose-shift retains two-minute limit","Empirical reward rate known synthetic","Reward not carried across restart","Delayed pellet not attributed to old choice","Bandit schedules distinguished","Bandit mixed schedule flagged","Pre-reversal accuracy excludes final choice"]},{"name":"PR1 demand & breakpoints","tests":["PR session aliases route to PR1","PR session aliases do not match unrelated tasks","PR1 excludes unfinished final run","PR1 completed breakpoint median","PR1 completed run count","PR1 no completed blocks","PR1 no completed breakpoint","PR1 multiple completed blocks","PR1 segment transition is not a completed block","PR1 fit requires three prices","PR1 fit recovers synthetic midpoint","PR1 excludes partial initial run","PR1 excludes unfinished earlier segment"]},{"name":"Circadian analysis","tests":["Meal spanning hourly boundary","Circadian accuracy pooled by trials","Circadian zero-event observed hour","Circadian excessive span guarded"]},{"name":"Daily analysis","tests":["Daily clock alignment includes partial final day","Daily clock alignment preserves three-day labels","Daily first 24 hours keeps complete day without boundary events","Daily gaps crossing the start are retained after clipping","Daily genuinely partial day is included"]},{"name":"Meal analysis & grazing","tests":["Meal detection and grazing","Meal no pellets undefined fraction","Meal cutoff separates events","Meal segment boundary separates events","Same-second distinct pellets retained"]},{"name":"Statistics","tests":["Correlation perfect positive","Correlation perfect negative slope","Correlation constant metric rejected","Correlation insufficient observations","Correlation reference p-value","Welch reference equal sample variance","One-way ANOVA reference F"]},{"name":"Principal component analysis","tests":["PCA variance explained","PCA orthogonal scores","PCA wide matrix supported","PCA constant metric rejected","PCA collinear components rejected"]},{"name":"Session files & PDF export","tests":["VIZ session recording round-trip","VIZ invalid format rejected","VIZ version matches displayed release","Vector PDF converter loaded"]}];
 const listed=new Set(categories.flatMap(c=>c.tests));const unlisted=results.filter(r=>!listed.has(r.Test));if(unlisted.length)categories.push({name:'Additional validation tests',tests:unlisted.map(r=>r.Test)});
 const lookup=new Map(results.map(r=>[r.Test,r])),ordered=[],entries=[];
 for(const category of categories){
  const matches=category.tests.map(name=>lookup.get(name)).filter(Boolean);
  if(!matches.length)continue;
  const section=document.createElement('section');section.className='validation-category';section.hidden=true;
  const heading=document.createElement('h3');heading.className='validation-category-heading';heading.textContent=category.name;
  const count=document.createElement('span');count.className='validation-category-count';count.textContent='0 / '+matches.length+' passed';heading.appendChild(count);section.appendChild(heading);
  const content=document.createElement('div');content.innerHTML=table(matches);section.appendChild(content);output.appendChild(section);
  const rows=Array.from(content.querySelectorAll('tbody tr'));rows.forEach(tr=>tr.hidden=true);
  const group={section,count,passed:0,failed:0,total:matches.length};
  matches.forEach((result,i)=>{ordered.push({Category:category.name,...result});entries.push({result,tr:rows[i],group})});
 }
 let passed=0,failed=0;
 for(let i=0;i<entries.length;i++){
  await delay(30);
  if(run!==validationRun||!dialog.open)return;
  const {result,tr,group}=entries[i],pass=result.Status==='PASS';
  group.section.hidden=false;
  if(pass){passed++;group.passed++}else{failed++;group.failed++}
  if(tr){tr.hidden=false;tr.classList.add(pass?'validation-pass':'validation-fail');
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&tr.animate)tr.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:100,easing:'ease-out'});
  }
  group.count.textContent=group.passed+' / '+group.total+' passed'+(group.failed?' · '+group.failed+' failed':'');
  group.count.classList.toggle('validation-category-fail',group.failed>0);
  group.count.classList.toggle('validation-category-pass',group.passed===group.total);
  summary.textContent=(i+1)+' of '+entries.length+' completed · '+passed+' passed · '+failed+' failed';
 }
 summary.textContent=passed+' of '+results.length+' tests passed · '+version;
 download.onclick=()=>save('FEDViz_validation',ordered.map(r=>({Version:version,...r})));
 download.disabled=false;
}
$('validationDialog').addEventListener('close',()=>{validationRun++});
// Dismiss on a backdrop click, but not when dragging from within the dialog.
{const dialog=$('validationDialog');let backdropDown=false;const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};dialog.addEventListener('pointerdown',e=>{backdropDown=outside(e)});dialog.addEventListener('click',e=>{if(backdropDown&&outside(e))dialog.close();backdropDown=false});}

