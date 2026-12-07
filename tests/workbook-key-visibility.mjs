import assert from 'node:assert/strict';

const headers=['Filename','Mouse_ID','Group'];
const primary=['FED001.csv','001','Chow'];
const secondary=['FED002.csv','002','HFD'];
function recordingCSV(minute){
 return 'DateTime,Event,Session_Type,Left_Poke_Count,Pellet_Count\n'+
  '2025-01-01 08:'+minute+':01,Left,FR1,1,0\n'+
  '2025-01-01 08:'+minute+':02,Pellet,FR1,1,1\n'+
  '2025-01-01 22:'+minute+':01,Left,FR1,2,1\n'+
  '2025-01-01 22:'+minute+':02,Pellet,FR1,2,2\n';
}
const recordings=[
 {name:primary[0],text:recordingCSV('00')},
 {name:secondary[0],text:recordingCSV('01')}
];
async function workbook(page,bookType,visibleDuplicate){
 return await page.evaluate(({headers,primary,secondary,bookType,visibleDuplicate})=>{
  const wb=XLSX.utils.book_new();
  const sheet=(name,row,visibility)=>{
   XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([headers,row]),name);
   XLSX.utils.book_set_sheet_visibility(wb,name,visibility);
  };
  sheet('Old copy',primary,1);
  sheet('Current Chow',primary,0);
  sheet('Archive',secondary,2);
  sheet('Current HFD',secondary,0);
  if(visibleDuplicate)sheet('Visible duplicate',primary,0);
  // Write and re-read real bytes to test the bundled SheetJS parser.
  return [...new Uint8Array(XLSX.write(wb,{type:'array',bookType}))];
 },{headers,primary,secondary,bookType,visibleDuplicate});
}

export async function checkWorkbookKeyVisibility({fresh,tab}){
 // Cover both workbook types and both user entry points.
 for(const [bookType,drop] of [['xlsx',false],['biff8',true],['biff8',false],['xlsx',true]]){
  const {page,context,errors}=await fresh();
  try{
   if(!drop){
    await page.locator('#fileInput').setInputFiles(recordings.map(({name,text})=>({name,mimeType:'text/csv',buffer:Buffer.from(text)})));
    await page.waitForFunction(()=>files.length===2&&!importInProgress());
    await tab(page,'Key');
   }
   for(const visibleDuplicate of [false,true]){
    const name=(visibleDuplicate?'visible-overlap':'hidden-overlap')+(bookType==='xlsx'?'.xlsx':'.xls');
    const bytes=await workbook(page,bookType,visibleDuplicate);
    const mimeType=bookType==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/vnd.ms-excel';
    if(drop){
     await page.evaluate(({recordings,bytes,name,mimeType})=>{
      const dataTransfer=new DataTransfer();
      for(const r of recordings)dataTransfer.items.add(new File([r.text],r.name,{type:'text/csv'}));
      dataTransfer.items.add(new File([Uint8Array.from(bytes)],name,{type:mimeType}));
      document.getElementById('fedDropZone').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
     },{recordings,bytes,name,mimeType});
    }else await page.locator('#keyInput').setInputFiles({name,mimeType,buffer:Buffer.from(bytes)});
    await page.waitForFunction(n=>files.length===2&&keyMsg===n&&!importInProgress(),name);
    const result=await page.evaluate(()=>files.map(f=>({name:f.name,status:f.status,id:f.meta.Mouse_ID,group:f.meta.Group})));
    assert.equal(result[0].name,primary[0]);
    if(visibleDuplicate){
     assert.equal(result[0].status,'Ambiguous','Visible duplicate must remain ambiguous');
     assert.notEqual(result[0].group,primary[2]);
    }else assert.deepEqual(result[0],{name:primary[0],status:'Matched',id:primary[1],group:primary[2]});
    assert.deepEqual(result[1],{name:secondary[0],status:'Matched',id:secondary[1],group:secondary[2]});
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
}
