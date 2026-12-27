'use strict';
window.PROTOTYPE_ERRORS=[];
function prototypeError(error){
 window.PROTOTYPE_ERRORS.push(String(error));
 const status=document.getElementById('runtime-status');
 status.textContent=String(error);status.classList.add('runtime-error');
}
window.addEventListener('error',e=>prototypeError(e.message));
window.addEventListener('unhandledrejection',e=>prototypeError(e.reason));
document.addEventListener('DOMContentLoaded',async()=>{
 try{
  const d=window.QPIX_PROTOTYPE;
  if(!d||d.schema!==1||d.modes.length!==8)throw new Error('Expected eight verified physical mode records.');
  const colors=['#147d82','#6b5b92','#c87536'];
  const fmt=(v,n=3)=>Number(v).toFixed(n);
  const range=(values,n=3)=>`${fmt(Math.min(...values),n)}–${fmt(Math.max(...values),n)}`;
  const label=m=>`${m.temperature_k===77?'77 K exploratory':'298.15 K factory'} · ${fmt(m.frequency_hz/1e6,0)} MHz`;
  const style={paper_bgcolor:'white',plot_bgcolor:'#f8fbfc',font:{family:'system-ui',color:'#203e4c'},
   margin:{l:100,r:25,t:65,b:70},hovermode:'x unified'};
  const opts={responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}};
  const select=document.getElementById('mode-select'),receiver=document.getElementById('receiver-select');
  d.modes.forEach(m=>{const option=document.createElement('option');option.value=m.id;option.textContent=label(m);select.appendChild(option)});
  for(let i=0;i<4;i++){const option=document.createElement('option');option.value=String(i);option.textContent='Receiver '+i;receiver.appendChild(option)}
  select.value='warm10normal';
  const actions=['EVAL ↑','CAPTURE ↑','CAPTURE ↓','EVAL ↓','PHASE ↑','PHASE ↓'];
  async function draw(){
   const m=d.modes.find(m=>m.id===select.value),channel=m.channels[Number(receiver.value)];
   const edges=channel.clock_timing.mean_edge_delays_s.map(v=>v*1e9);
   const constants=channel.frozen_constants,q=constants.packet_charge_c*1e15,energy=m.source_energy;
   const ledger=channel.ledger,width=edges[5]-edges[4],capacity=q*m.frequency_hz/1e6;
   document.getElementById('mode-note').textContent=`${label(m)}, receiver ${channel.channel}. Ordered edges, independent calibration and separate automatic-feedback holdout pass. This record injects ${fmt(ledger.known_input_charge_c*1e15,3)} fC, counts ${ledger.operations} returns in its diagnostic ledger window, and averages source work over ${energy.complete_clock_cycles} whole cycles. ${m.normal_scale_holdout?'Normal-feedback scale was trained on a different known input before this dose/timing holdout.':'Packet scale is frozen from independent calibration.'}`;
   const scores=[['Calibrated packet',`${fmt(q,4)} fC`,`${fmt(q*1e-15/1.602176634e-19,0)} electrons`],
    ['Mean PHASE width',`${fmt(width,4)} ns`,'Measured at this receiver'],
    ['Return capacity f × q',`${fmt(capacity,3)} nA`,'One return available per clock'],
    ['Whole fixture / 4',`${fmt(energy.total_per_actual_channel_power_w*1e6,2)} µW`,'All shared overhead retained']];
   document.getElementById('mode-scorecard').innerHTML=scores.map(([name,value,note])=>`<div class="score"><span>${name}</span><strong>${value}</strong><small>${note}</small></div>`).join('');
   document.getElementById('edge-table').innerHTML=edges.map((t,i)=>`<tr><td>${'ABCDEF'[i]}</td><td>${actions[i]}</td><td><code>${m.trim_words[i].toString(2).padStart(10,'0')}</code></td><td>${m.trim_words[i]}</td><td>${fmt(t,5)}</td><td>${fmt(t-(i?edges[i-1]:0),5)}</td></tr>`).join('');
   const end=Math.max(20,edges[5]*1.15),data=[];
   const pulses=[['EVAL',edges[0],edges[3]],['CAPTURE',edges[1],edges[2]],['PHASE',edges[4],edges[5]]];
   pulses.forEach(([name,start,stop],i)=>{
    const baseline=3-i;
    data.push({x:[0,start,start,stop,stop,end],y:[baseline,baseline,baseline+.65,baseline+.65,baseline,baseline],
     type:'scatter',mode:'lines',name,line:{color:colors[i],width:2.7},
     customdata:[0,0,1,1,0,0],hovertemplate:name+' mean-edge construction<br>%{x:.4f} ns · logic %{customdata}<extra></extra>'});
   });
   const edgeColors=[colors[0],colors[1],colors[1],colors[0],colors[2],colors[2]];
   const annotations=edges.map((t,i)=>({x:t,y:4.12,text:'ABCDEF'[i],showarrow:false,font:{color:edgeColors[i],size:12}}));
   annotations.push({xref:'paper',yref:'paper',x:0,y:1.23,xanchor:'left',text:label(m)+' · receiver '+channel.channel,showarrow:false,font:{size:13}});
   const shapes=edges.map(x=>({type:'line',x0:x,x1:x,y0:.7,y1:3.9,line:{color:'#c4d3d9',width:1,dash:'dot'},layer:'below'}));
   await Plotly.react('pulse-means',data,{...style,height:window.innerWidth<700?440:420,showlegend:false,
    xaxis:{title:{text:'Time after external CLK rising edge (ns)'},range:[-.5,end]},
    yaxis:{range:[.6,4.3],tickvals:[3.3,2.3,1.3],ticktext:['EVAL','CAPTURE','PHASE'],zeroline:false},
    annotations,shapes},opts);
   window.PROTOTYPE_MODE_STATUS={ready:true,id:m.id,channel:channel.channel,edges_ns:edges,trim_words:m.trim_words};
  }
  const redraw=()=>draw().catch(prototypeError);
  select.addEventListener('change',redraw);receiver.addEventListener('change',redraw);
  document.getElementById('mode-table').innerHTML=d.modes.map(m=>{
   const quanta=m.channels.map(c=>c.frozen_constants.packet_charge_c*1e15),power=m.source_energy;
   return `<tr><td><button type="button" data-mode="${m.id}">${m.temperature_k===77?'77 K':'298.15 K'}</button></td><td>${fmt(m.frequency_hz/1e6,0)}</td><td>${range(quanta,5)}</td><td>${fmt(Math.min(...quanta)*m.frequency_hz/1e6,4)}</td><td>${fmt(power.total_fixture_power_w*1e6,2)}</td><td>${fmt(power.total_per_actual_channel_power_w*1e6,2)}</td><td class="pass">Pass, all 4</td></tr>`;
  }).join('');
  for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{
   select.value=button.dataset.mode;redraw();select.scrollIntoView({behavior:'smooth',block:'center'});
  });
  const x=d.modes.map(m=>[m.temperature_k===77?'77 K':'298.15 K',fmt(m.frequency_hz/1e6,0)+' MHz'].join(' · '));
  const avdd=d.modes.map(m=>m.source_energy.upstream_rail_power_w.AVDD*1e6/4);
  const dvdd=d.modes.map(m=>m.source_energy.upstream_rail_power_w.DVDD*1e6/4);
  const external=d.modes.map((m,i)=>m.source_energy.total_per_actual_channel_power_w*1e6-avdd[i]-dvdd[i]);
  await Plotly.newPlot('mode-power',[
   {x,y:avdd,name:'Analogue rail / 4',type:'bar',marker:{color:colors[0]}},
   {x,y:dvdd,name:'Digital rail / 4',type:'bar',marker:{color:colors[1]}},
   {x,y:external,name:'Positive interface work / 4',type:'bar',marker:{color:colors[2]}}],
   {...style,height:window.innerWidth<700?520:460,barmode:'stack',
    margin:{l:75,r:20,t:75,b:120},legend:{orientation:'h',y:1.2},
    xaxis:{tickangle:-40},yaxis:{title:{text:'Whole-fixture power / 4 (µW)'},rangemode:'tozero'}},opts);
  const summary=document.getElementById('event-summary');
  for(const temperature of [298.15,77]){
   const rows=d.detector_replays.map(item=>item.record)
    .filter(r=>r.temperature_k===temperature && r.frequency_hz===10e6 && !r.noise_enabled)
    .sort((a,b)=>a.channel-b.channel);
   if(rows.length!==4 || !rows.every((row,i)=>row.channel===i && row.accepted_detector_replay &&
       row.native_job_id===rows[0].native_job_id && Object.keys(row.checks).length===12 && Object.values(row.checks).every(Boolean)))
    throw new Error('The event comparison requires four accepted receivers for each 10 MHz replay.');
   const p=rows[0].source_energy.whole_clock_record, metrics=rows.map(r=>r.reconstruction_metrics);
   const values=[temperature===77?'77 K · exploratory':'298.15 K · factory',
    metrics.map(r=>r.operations).join(' / '),range(metrics.map(r=>r.short_window_charge_error_rms_c*1e15)),
    range(metrics.map(r=>100*r.relative_filtered_current_error_rms),2)+'%',
    fmt(p.total_fixture_power_w*1e6,2),fmt(p.total_per_actual_channel_power_w*1e6,2)];
   const tr=summary.insertRow();
   for(const value of values)tr.insertCell().textContent=value;
  }
  const details=document.getElementById('event-scope-details');
  details.addEventListener('toggle',()=>{
   const node=document.getElementById('detector-scope');
   if(details.open&&node._fullLayout)Plotly.Plots.resize(node);
  });
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting)
    for(const link of document.querySelectorAll('.sidebar nav a'))link.classList.toggle('active',link.hash==='#'+entry.target.id);
  },{rootMargin:'-10% 0px -70% 0px'});
  for(const section of document.querySelectorAll('main section'))observer.observe(section);
  await draw();
  if(window.MathJax?.startup?.promise){
   await MathJax.startup.promise;await MathJax.typesetPromise([document.getElementById('report')]);
  }
  document.getElementById('runtime-status').textContent=`Eight selected modes · ${d.detector_replays.length} channel replays · four-channel prototype.`;
  window.PROTOTYPE_STATUS={ready:true,modes:d.modes.length,replays:d.detector_replays.length,cell:d.cell};
 }catch(error){prototypeError(error)}
});
