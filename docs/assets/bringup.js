'use strict';
window.BRINGUP_STATUS=window.REPORT_STATUS={ready:false,errors:[]};
(async function(){
 const $=name=>document.getElementById(name);
 const data=window.QPIX_BRINGUP;
 const states=['shadow valid','active ready','pending','transaction error','ready','finished','drained','alert'];
 const refresh=(name,cb)=>{
    $(name).addEventListener('change',()=>Promise.resolve().then(cb).catch(fail));
    return cb();
 };
 const maps={
   167:[QPIX_WELL.pins167,'well-167.csv','well-factory.png','well-167.svg'],
   196:[QPIX_WELL.pins196,'well-196.csv','well-project.png','well-196.svg']
 };
 let table=[];
 const selector=$('bench-pin');
 const current=()=>table.find(r=>r.site===Number(selector.value));
 function describe(){
   const pin=current(), group=$('bench-map').value;
   $('pin-description').textContent=group+' bonds · site '+pin.site+' · '+pin.signal+' · '+
      ({N:'north',E:'east',S:'south',W:'west'})[pin.side]+' · '+pin.direction+'. '+pin.function;
 }
 refresh('bench-map',()=>{
   const selected=current();
   const [items,csv,die,sch]=maps[$('bench-map').value];
   table=items;
   selector.replaceChildren(...table.map(p=>new Option(p.site+' · '+p.signal,p.site)));
   const next=items.find(p=>p.signal===selected?.signal && p.direction!=='power')||
       items.find(p=>p.signal==='AVDWELL_EXT')||items.find(p=>p.signal==='AIN_57');
   selector.value=String(next.site);
   $('bench-sites').href='data/'+csv;
   $('bench-die').href='figures/'+die;
   $('bench-top').href='figures/'+sch;
   describe();
 });
 refresh('bench-pin',describe);
 const state=()=>{
   const w=$('state').value.trim();
   $('decoded').textContent=/^[0-9a-f]{2}$/i.test(w)?
     states.filter((s,i)=>parseInt(w,16)&1<<i).join(' · ')||'No bits set':'Enter two hex digits';
 };
 $('state').addEventListener('input',state);state();
 for(const [label] of data.frames) $('preset').add(new Option(label,label));
 refresh('preset',()=>{
   const [name,op,hex,expected]=data.frames.find(a=>a[0]===$('preset').value);
   $('bench-word').textContent=hex.match(/.{1,32}/g).map(row=>row.match(/../g).join(' ')).join('\n').toUpperCase();
   const field=BigInt('0x'+hex.slice(12,-4));
   const n=(bit,count=1)=>Number((field>>BigInt(bit))&((1n<<BigInt(count))-1n));
   const count=Array.from({length:64},(_,i)=>n(256+8*i)).reduce((a,b)=>a+b,0);
   const digit=v=>v.toString(16).toUpperCase();
   const mode=n(63)?'Armed · '+count+' recorded · quiet slot'+(n(193)?' · wait for SYNC':'')+
     (n(908)?' · SPY_A and spy clock':' · spies off'):
     n(768,8)?'Disarmed · LAB 0x'+digit(n(768,8)).padStart(2,'0')+' · AUX 0x'+digit(n(844,4)):
     'Disarmed · tests parked';
   $('frame-summary').textContent=op==='01'?mode+'. WRITE CRC '+hex.slice(-4).toUpperCase()+
     ' · expected image reply CRC '+expected.slice(-4).toUpperCase()+'.':
     name+' · op '+op+' · zero payload · request CRC '+hex.slice(-4).toUpperCase()+'.';
 });
 for(const key of ['warm','cold']){
   if($('scan-'+key).textContent!==data.scan[key]) throw Error('Replica word mismatch');
 }
 const config={displaylogo:false,responsive:true,scrollZoom:true,toImageButtonOptions:{format:'svg'}};
 const base={dragmode:'zoom',font:{family:'system-ui,sans-serif',size:12,color:'#193649'},
   plot_bgcolor:'#f3f7fa',paper_bgcolor:'white',hoverlabel:{align:'left'},height:365,
   margin:{l:73,r:17,b:56,t:32}};
 const edges=()=>{
   const e=data.timing[Number($('edge-source').value)];
   const names=['Launch','EVAL','CAPTURE','PHASE','Read EVENT'];
   const times=[[-1,0,0,30],[e[0],e[3]],[e[1],e[2]],[e[4],e[5]],[25,25]];
   const ys=[4,3,2,1,0];
   const traces=times.map((v,i)=>{
     const instant=i===4;
     const x=instant?[25,25]:i===0?[-1,0,0,30]:[-1,v[0],v[0],v[1],v[1],30];
     return {x,y:(instant?[0,.58]:i===0?[0,0,.58,.58]:[0,0,.58,.58,0,0]).map(a=>a+ys[i]),
       mode:instant?'lines+markers':'lines',name:names[i],type:'scatter',
       line:{width:2.7,color:['#314560','#12797a','#cc6818','#675298','#314560'][i]},
       hovertemplate:'%{x:.3f} ns<extra>%{fullData.name}</extra>'};
   });
   $('bench-timing').textContent='From launch, EVAL is high at '+e[0].toFixed(3)+'–'+e[3].toFixed(3)+
    ' ns and CAPTURE at '+e[1].toFixed(3)+'–'+e[2].toFixed(3)+' ns. PHASE lasts '+
    (e[5]-e[4]).toFixed(3)+' ns. The readout edge follows PHASE by '+(25-e[5]).toFixed(3)+
    ' ns. The shaded interval marks the reserved transmit slot.';
   return Plotly.react('bench-pulses',traces,{...base,showlegend:false,margin:{l:108,r:12,b:55,t:19},
     xaxis:{title:{text:'Time from launch (ns)'},range:[-1,30],zeroline:false,automargin:true},
     yaxis:{tickmode:'array',tickvals:ys.map(a=>a+.26),ticktext:names,range:[-.16,4.85],showgrid:false,zeroline:false},
     shapes:[{type:'rect',layer:'below',x0:0,x1:25,yref:'paper',y0:0,y1:1,fillcolor:'#e0efeb',line:{width:0}}]},config);
 };
 await refresh('edge-source',edges);
 const result=QPIX_ISOLATION.idle.cases;
 const traces=[];
 for(const key of ['w','c']){
   const q=result['idle'+key+'04'],ref=result['idle'+key+'03'];
   const total=a=>a.rails_nw.AVDD+a.rails_nw.DVDD;
   const name=key==='w'?'298.15 K':'77 K';
   const row=$('north-rail').insertRow();
   row.insertCell().textContent=name;
   for(const v of [q.rails_nw.AVDD,q.rails_nw.DVDD,total(q),total(ref)])row.insertCell().textContent=v.toFixed(2)+' nW';
   for(const c of [q,ref]){
     const tests=c.samples_nw;
     traces.push({x:tests.map(r=>(r[0]+125)*.001),y:tests.map(r=>r[1]+r[2]),name:name+(c===q?'':' control'),
       type:'scatter',mode:'lines',line:{width:2.3,dash:c===q?'solid':'dot',color:key==='w'?'#bc6420':'#107b79'},
       hovertemplate:'%{x:.3f} µs · %{y:.2f} nW<extra>%{fullData.name}</extra>'});
   }
 }
 await Plotly.react('idle-plot',traces,{...base,legend:{orientation:'h',y:1.05},margin:{l:70,r:20,t:78,b:59},
   xaxis:{title:{text:'Time from start of simulation (µs)'},automargin:true},yaxis:{title:{text:'Supply power (nW)'},type:'log',automargin:true},
   shapes:[{type:'rect',x0:8,x1:10,yref:'paper',y0:0,y1:1,layer:'below',line:{width:0},fillcolor:'#e0efeb'}]},config);
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 window.BRINGUP_STATUS.ready=true;
 function fail(e){
   REPORT_STATUS.errors.push(String(e));
   $('error').hidden=false;
   $('error').textContent=String(e);
 }
})().catch(e=>{
 REPORT_STATUS.errors.push(String(e));
 const p=document.getElementById('error');
 p.hidden=false;p.textContent=String(e);
});
