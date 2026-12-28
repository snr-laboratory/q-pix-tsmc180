'use strict';
window.showFieldTrack=async function(data){
 const $=id=>document.getElementById(id);
 const fmt=(n,d=3)=>n.toFixed(d);
 const installed=Boolean(data.installed);
 const temp=r=>r.inputs.temp_k===77?'77 K · exploratory':'298.15 K · room';
 const label=r=>installed?r.name+' · '+temp(r):temp(r);
 const add=(id,items)=>{
   const row=$(id).insertRow();
   for(const s of items)row.insertCell().textContent=s;
 };
 const list=(count,start,step)=>Array.from({length:count},(_,i)=>start+step*i);
 const full={paper_bgcolor:'white',plot_bgcolor:'#ffffff',font:{family:'Helvetica,Arial,sans-serif',size:12,color:'#212126'},
   hovermode:'closest',legend:{orientation:'h',yanchor:'bottom',y:1.02},height:690,dragmode:'zoom',
   margin:{l:73,r:18,t:innerWidth<660?146:84,b:64}};
 const opts={displaylogo:false,responsive:true,scrollZoom:true,toImageButtonOptions:{format:'svg'}};
 const axis=(text,domain)=>({title:{text,standoff:9},domain,automargin:true,gridcolor:'#e5e5e5',zerolinecolor:'#abc1c9'});
 const time=()=>({...axis('Time from detector event (µs)',[0,1]),anchor:'y3'});
 const color=['#245882','#a21d30','#333b45','#865b18','#68717d'];
 const line=(x,y,name,trace,c,extra={})=>({x,y,name,yaxis:trace,type:'scatter',mode:'lines',
    line:{color:color[c],width:1.7},hovertemplate:'%{x:.4f} µs · %{y:.4f}<extra>'+name+'</extra>',...extra});
 const row=data.runs;
 for(const [i,r] of row.entries()){
   $('track-choice').add(new Option(label(r),i));
   const m=r.detector;
   add('track-results',[label(r),r.channels.map(c=>c.event.length).join(' / '),
     ...[m.quantum_c,m.count_only_charge_c,m.integrated_count_error_c,m.clock_bin_error_rms_c,
       m.short_window_charge_error_rms_c].map(v=>fmt(v*1e15)),fmt(100*m.relative_filtered_current_error_rms,1)+'%']);
 }
 for(let i=0;i<40;i++)$('track-block').add(new Option('Block '+i+' · '+fmt(i*3.2-6,1)+' µs',i));
 const plotWire=async()=>{
    const r=row[+$('track-choice').value],v=r.wave,s=r.serial,block=+$('track-block').value;
    const start=block*3.2-6;
    let x0=block<0?-6.2:start-.1,x1=block<0?s.levels.length*.025-5.8:x0+3.4;
    const record=installed&&block>=0?s.packets.find(p=>p.kind===0&&p.tag===block):null;
    const tx=record?[record.start*.025-6,(record.last+1)*.025-6]:null;
    if(installed){
       const choice=$('track-view');
       choice.disabled=!record;
       if(tx&&choice.value!=='ticks'){
          if(choice.value==='transmit')x0=tx[0]-.1;
          x1=tx[1]+.1;
       }
    }
    const tick=list(1281,-6,.1),center=list(1280,-5.95,.1);
    const commands=Array.from(s.levels,a=>a==='0'?-1:+a-2);
    const ctime=list(s.levels.length,-6,.025);
    const band=(x,y,name,extra)=>line(x,y,name,'y',0,{line:{width:.6,color:'#7491b4'},showlegend:false,...extra});
    const signals=[band(center,v.CSA_OUT_1_min,'Minimum (mV)',{}),
       band(center,v.CSA_OUT_1_max,'Clock range',{fill:'tonexty',fillcolor:'rgba(36,88,130,.15)',showlegend:true}),
       line(installed?list(1280,-5.915,.1):tick,v.CSA_OUT_1,installed?'CSA at +85 ns':'CSA at launch','y',0)];
    for(const [i,c] of r.channels.entries()){
       const x=c.ticks.map(k=>k*.1-6);
       signals.push(line(x,x.map(()=>c.ain),'AIN '+c.ain,'y2',installed?1:i,{mode:'markers',
          marker:{size:7,color:color[installed?1:i],symbol:'square'},customdata:c.ticks,
          hovertemplate:'Tick %{customdata} · %{x:.3f} µs<extra>AIN '+c.ain+'</extra>'}));
    }
    signals.push(line(ctime,commands,'Transmitter','y3',2,{line:{shape:'hv',width:1.25,color:color[2]},
        customdata:commands.map((k,i)=>(i%4===0?'Held slot · ':'')+(k===-1?'Disabled':'DATA '+k)),
        hovertemplate:'%{x:.3f} µs<extra>%{customdata}</extra>'}));
    const records=s.decoded.filter(p=>p[2]===block);
    $('track-records').textContent=block<0?s.stats.master_cycles.toLocaleString('en-US')+
        ' master clocks through drain. The FIFO sent '+s.stats.words+' channel masks and one END. '+
        s.stats.sent+' decisions including conditioning were recovered. Lost blocks '+s.stats.missing.length+'.':
        installed?'Block '+block+' covers '+fmt(start,1)+'–'+fmt(start+3.2,1)+' µs. '+
          (tx?'Its DATA word occupies '+fmt(tx[0])+'–'+fmt(tx[1])+' µs including the delimiter'+
           (record.wake?' and training.':'.'):'It has no returns and produces no DATA word. '+
           (block===39?'The run still ends with END.':'Any visible traffic is from another block.')):
          'Block '+block+' contains '+records.filter(p=>p[0]===0).length+' DATA records.';
    const shapes=[[-6,0],[120,x1]].filter(([a,b])=>a<b).map(([a,b])=>({type:'rect',x0:a,x1:b,y0:0,y1:1,
      yref:'paper',line:{width:0},fillcolor:'#f2c480',opacity:.17,layer:'below'}));
    if(installed&&block>=0){
       const band=(a,b,y0,y1,fillcolor)=>({type:'rect',x0:a,x1:b,y0,y1,fillcolor,
            yref:'paper',line:{width:0},opacity:.12,layer:'below'});
       shapes.push(band(start,start+3.2,.3,1,'#4784b3'));
       if(tx)shapes.push(band(...tx,0,.24,'#ae2634'));
    }
    await Plotly.react('track-wire',signals,{...full,height:605,shapes,xaxis:{...time(),range:[x0,x1]},
      yaxis:axis('Δ CSA (mV)',[.60,1]),yaxis2:{...axis('Return',[.30,.54]),range:installed?[56.5,57.5]:[55.4,59.6],dtick:1},
      yaxis3:{...axis('DATA',[0,.24]),range:[-1.25,1.25],tickvals:[-1,0,1],ticktext:['Off','0','1']}},opts);
 };
 const plotAnalog=async()=>{
   const r=row[+$('track-choice').value],v=r.wave,s=r.serial,m=r.detector;
   const fitted=+$('track-gain').value===1,a=r.rescaled;
   const gain=fitted?a.factor:1,q=m.quantum_c*gain*1e15;
   const tick=list(1201,0,.1),center=list(1200,.05,.1);
   const hits=r.channels.find(c=>c.ain===57).event.map(k=>k-r.event_origin);
   const neighbors=r.channels.filter(c=>c.ain!==57).reduce((n,c)=>n+c.event.length,0);
   $('track-result').textContent=label(r)+'. AIN 57 returned '+hits.length+' packets for '+
     fmt(m.source_acquisition_charge_c*1e15)+' fC. '+(installed?'The other 63 inputs to the digital logic stayed low. ':
     'The three neighbors returned '+neighbors+' packets within this event. ')+
     'The decoded 64-bit history matched all 1,280 supplied samples.';
   $('track-scale').textContent='Using '+fmt(q,5)+' fC per return gives '+fmt(q*hits.length)+
      ' fC. RMS errors are '+fmt(fitted?a.bin_rms_fc:m.clock_bin_error_rms_c*1e15)+
      ' fC per 100 ns and '+fmt(fitted?a.sliding_rms_fc:m.short_window_charge_error_rms_c*1e15)+
      ' fC per 1 µs. Filtered current error is '+fmt(100*(fitted?a.relative_rms:m.relative_filtered_current_error_rms),1)+
      '% of signal RMS.'+(fitted?' This fit uses the same event.':' Calibration is independent of this event.');
   const tr=[line(data.stimulus.map(p=>p[0]*1e6),data.stimulus.map(p=>p[1]*1e9),'Injected','y',2),
     line(tick,v.truth.map(n=>n*1e15),'Integrated input','y2',2),
     line(tick,v.integrated.map(n=>n*gain*1e15),'From bits','y2',1,{line:{shape:'hv',color:color[1],width:1.6}}),
     line(hits.map(i=>tick[i+1]),hits.map((i,k)=>q*(k+1)),'Returns','y2',1,{mode:'markers',
       marker:{size:5,color:color[1],symbol:'square'},customdata:hits.map(i=>i+60),
       hovertemplate:'Tick %{customdata} · bin ends at %{x:.2f} µs<br>%{y:.3f} fC<extra>AIN 57</extra>'}),
     line(center,v.truth_current.map(n=>n*1e9),'Filtered input','y3',0),
     line(center,v.decoded.map(n=>n*gain*1e9),'Filtered output','y3',1)];
   await Plotly.react('track-analog',tr,{...full,xaxis:time(),yaxis:axis('Input (nA)',[.73,1]),
       yaxis2:axis('Charge (fC)',[.38,.665]),yaxis3:axis('Filtered (nA)',[0,.31])},opts);
   $('track-frames').replaceChildren();
   for(const [i,[kind,ch,block,mask]]of s.decoded.entries()){
      const ticks=Array.from({length:32},(_,t)=>t).filter(t=>mask>>>t&1).map(t=>32*block+t);
      add('track-frames',[i,kind?'END':'DATA',kind?'—':ch,block,mask.toString(16).padStart(8,'0').toUpperCase(),ticks.join(', ')||'—']);
   }
   if(installed){
     const h=r.raw.settings, y=r.raw.timing;
     $('track-description').textContent=label(r)+', site '+h.site+'. '+fmt(h.external_pf)+' pF external plus '+
         fmt(h.die_pf)+' pF on the die at 10 MHz. Peak CSA displacement '+fmt(r.raw.event_peak_mv)+' mV. Minimum CAPTURE to PHASE gap '+
         fmt(y.capture_guard_ns)+' ns. Supply work per unit time over the event was '+fmt(r.raw.power.total_uw)+
         ' µW for the simulated fixture. ngspice recorded '+r.raw.proof.points.toLocaleString('en-US')+' time points. ';
     $('track-proof').textContent=JSON.stringify({inputs:h,analog:r.raw.proof,checks:r.raw.checks,
         timing:y,calibration:r.raw.calibration,power:r.raw.power,meters:r.raw.meters,metrics:m,
         rescaled:a,digital:s.protocol,recovered:r.raw.recovered,stream:s.stats},null,2);
     return;
   }
   const power=r.power.total;
   $('track-description').textContent='W6 average over 1,280 periods of 100 ns. Supply rails '+
     fmt(power.rail_uw)+' µW, positive drive work '+fmt(power.drives_uw)+' µW, combined '+
     fmt(power.accounted_uw)+' µW. Spectre used '+r.native.actual_threads+' threads and '+
     fmt(r.native.elapsed_s/3600,2)+' hours for '+r.points.toLocaleString('en-US')+' points.';
   $('track-proof').textContent=JSON.stringify({inputs:r.inputs,analog:r.native,receipt:r.receipt,
     physical:r.channels,applied:r.applied,acceptance:r.checks,power:r.power,metrics:m,rescaled:a,
     digital:s.protocol,stream:s.stats},null,2);
 };
 const both=async()=>{await plotAnalog();await plotWire()};
 const controls=[['track-choice',both],['track-gain',plotAnalog],['track-block',plotWire]];
 if(installed)controls.push(['track-view',plotWire]);
 for(const [name,render]of controls)
   $(name).addEventListener('change',()=>render().catch(e=>{
     (window.REPORT_STATUS?.errors||window.PROTOTYPE_ERRORS).push(String(e));$('track-result').textContent=String(e);
   }));
 await both();
};
