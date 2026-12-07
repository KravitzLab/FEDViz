import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function downloadHours(page) {
 const pending=page.waitForEvent('download');
 await page.evaluate(()=>$('circCSV').click());
 const download=await pending;
 const [header,...lines]=(await readFile(await download.path(),'utf8')).trim().split(/\r?\n/);
 const columns=header.split(',');
 return lines.map(line=>Object.fromEntries(line.split(',').map((value,i)=>[columns[i],value])));
}

export async function checkCircadianMedians(page) {
 const plots=await page.evaluate(()=>{
  const t=Date.UTC(2025,0,1,10),h=3600000,d=24*h;
  const rows=[[t-h,'Startup','',''],
   ...Array.from({length:11},(_,i)=>[t+1000*(i+1),'Pellet',1,.1]),
   [t+5*h,'Status','',''],[t+11*h,'Status','',''],[t+17*h,'Status','',''],[t+d-h,'Startup','',''],
   [t+d+60000,'Pellet',9,.9],[t+d+660000,'Pellet',9,.9],
   [t+d+h,'Startup','',''],[t+d+h+60000,'Pellet',3,.3],[t+d+h+360000,'Pellet',3,.3],
   [t+d+2*h,'Status',10,1]];
  const src=['DateTime,Event,Session_Type,Retrieval_Time,Poke_Time,Pellet_Count',
   ...rows.map(([ts,e,r,p],i)=>[new Date(ts).toISOString().slice(0,19),e,'Free',r,p,i].join(','))].join('\n');
  const f=parse('circ-median.csv',src);
  picked=['Meal_median_IPI_s','RetrievalTime','PokeTime','Meal_mean_IPI_s'];
  circadian([f]);
  return picked.map((_,i)=>i===3?null:{
   hour:$('circMetric'+i).data.find(t=>t.name).y[4],
   phase:$('circMetric'+i+'Phase').data.find(t=>t.type==='scatter').y[0]
  });
 });
 assert.deepEqual(plots.slice(0,3),[{hour:1,phase:1},{hour:1,phase:1},{hour:.1,phase:.1}]);
 const hour=(await downloadHours(page)).find(row=>+row.Clock_hour===10);
 assert.equal(+hour.Meal_median_IPI_s,1);
 assert.equal(+hour.RetrievalTime,1);
 assert.equal(+hour.PokeTime,.1);
 assert.ok(Math.abs(+hour.Meal_mean_IPI_s-610/11)<1e-8);
}

export async function checkCircadianPRRuns(page) {
 const counts=await page.evaluate(()=>{
  const t=Date.UTC(2025,0,1,10),m=60000;
  const template=[[-21,'Startup',0],[-11,'Left',0],[-1,'Pellet',1],[1,'Pellet',2],[11,'Status',0],[20,'Status',0]];
  const recordings=[-30,0,30].map((shift,i)=>parse('pr-'+i+'.csv',['DateTime,Event,Session_Type,Block_Pellet_Count',
   ...template.map(([offset,e,bpc])=>[new Date(t+m*(offset+shift)).toISOString().slice(0,19),e,'PR1',bpc].join(','))].join('\n')));
  picked=['Numberofblocks'];
  circadian(recordings);
  return recordings.map(f=>({runs:f.m.Numberofblocks,breakpoint:f.m.MedianBreakPoint}));
 });
 assert.deepEqual(counts,Array(3).fill({runs:1,breakpoint:2}));
 const hours=await downloadHours(page);
 const observed=name=>hours.filter(r=>r.filename===name&&+r.Observed_hours>0);
 const totals=Array.from({length:3},(_,i)=>observed('pr-'+i+'.csv').reduce((n,r)=>n+ (+r.Observed_hours)*(+r.Numberofblocks_per_hour),0));
 for(const n of totals)assert.ok(Math.abs(n-1)<1e-8);
 assert.deepEqual(observed('pr-1.csv').map(r=>[+r.Clock_hour,+r.Numberofblocks_per_hour]),[[9,0],[10,3]]);
}
