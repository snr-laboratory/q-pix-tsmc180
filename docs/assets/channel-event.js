'use strict';
window.QPIX_EVENT_VIEWER=(()=>{
 const colors=['#247986','#c87536','#6b5b92','#71828b'];
 const style={paper_bgcolor:'white',plot_bgcolor:'#f8fbfc',font:{family:'system-ui',color:'#203e4c'},hovermode:'x unified'};
 const options={responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}};
 let generation=0;
 const fmt=(v,n=4)=>Number(v).toFixed(n);
 function reportError(error){
  window.CHANNEL_ERRORS=window.CHANNEL_ERRORS||[];window.CHANNEL_ERRORS.push(String(error));
  document.getElementById('detector-view-note').textContent=String(error);
 }
 const load=asset=>window.QPIX_PLOTS.load(asset);
 function layout(rows,window,height=105){
  const result={...style,height:rows.length*height+100,showlegend:false,margin:{l:170,r:25,t:45,b:55},grid:{rows:rows.length,columns:1,pattern:'independent'},annotations:[]};
  rows.forEach((row,i)=>{
   const axis=i?String(i+1):'';
   result['xaxis'+axis]={matches:i?'x':undefined,range:window,showticklabels:i===rows.length-1,title:i===rows.length-1?{text:'Time (µs)'}:undefined};
   result['yaxis'+axis]={fixedrange:false,tickfont:{size:10}};
   result.annotations.push({xref:'paper',x:0,xanchor:'right',xshift:-43,yref:'y'+axis+' domain',y:.5,text:row.label.replace(' (','<br>('),showarrow:false,align:'right',font:{size:12}});
  });return result;
 }
 function rowsFor(overview){
  const s=overview.signals,offset=name=>s[name]?.value[0]||0;
  const rows=[{name:'INPUT_CURRENT_NA',label:'Detector (nA)'},{name:'INPUT_CHARGE_FC',label:'Input integral (fC)'},
   {name:'CSA_OUT',overlay:'VTH_QUIET',label:'CSA / threshold (mV)',scale:1000,offset:offset('CSA_OUT')},
   {name:'SUM',label:'SUM shift (mV)',scale:1000,offset:offset('SUM')},
   {name:'DUMMY',label:'DUMMY shift (mV)',scale:1000,offset:offset('DUMMY')},
   {name:'VCM_QUIET',label:'VCM shift (mV)',scale:1000,offset:offset('VCM_QUIET')},
   {name:'CMP_RAW',label:'Comparator RAW (V)'},{name:'CMP_BAL',label:'Comparator BAL (V)'},
   ...['CLK_IN','RUN','RESET','EVAL','CAPTURE','CMP_OUT','HELD','FORCE','INHIBIT','EVENT','PHASE','EN'].map(name=>({name,label:name+' (V)'})),
   {name:'AVDD',label:'Core AVDD shift (mV)',scale:1000,offset:offset('AVDD')},
   {name:'DVDD',label:'Core DVDD shift (mV)',scale:1000,offset:offset('DVDD')}];
  return rows.filter(row=>s[row.name]).map(row=>overview.logic?.[row.name]
   ? {...row,logic:true,label:row.name+' logic (0/1)'} : row);
 }
 function traces(scope,rows){
  const result=[];
  rows.forEach((row,i)=>{
   const axis=i?String(i+1):'',factor=row.scale??1,origin=row.offset??0;
   if(row.logic){
    const edge=scope.logic[row.name],events=[...edge.rising_us.map(t=>[t,1]),...edge.falling_us.map(t=>[t,0])].sort((a,b)=>a[0]-b[0]);
    result.push({x:[scope.window_us[0],...events.map(e=>e[0]),scope.window_us[1]],
     y:[Number(edge.initial_high),...events.map(e=>e[1]),events.length?events.at(-1)[1]:Number(edge.initial_high)],
     type:'scatter',mode:'lines',name:row.label,xaxis:'x'+axis,yaxis:'y'+axis,line:{color:colors[i%3],width:1.4,shape:'hv'}});
    return;
   }
   for(const [name,dashed] of [[row.name,false],[row.overlay,true]]){
    if(!name)continue;const trace=scope.signals[name];if(!trace)throw new Error('Missing detector trace '+name);
    result.push({x:trace.time_us,y:trace.value.map(v=>(v-origin)*factor),type:'scatter',mode:'lines',name:dashed?name:row.label,
     xaxis:'x'+axis,yaxis:'y'+axis,line:{color:dashed?colors[1]:colors[i%3],width:dashed?1.1:1.4,dash:dashed?'dot':'solid'}});
   }
  });return result;
 }
 function reconstruction(record,overview){
  const r=record.reconstruction,rows=[{label:'Current (nA)'},{label:'Acquisition charge (fC)'},{label:'Charge error (fC)'}];
  const time=r.current_times_s.map(v=>v*1e6),ends=r.boundaries_s.map(v=>v*1e6);
  const result=[];
  const add=(x,y,name,row,color,dash='solid',shape='linear')=>result.push({x,y,type:'scatter',mode:'lines',name,xaxis:'x'+(row||''),yaxis:'y'+(row||''),line:{color,width:1.5,dash,shape}});
  const input=overview.signals.INPUT_CURRENT_NA;
  add(input.time_us,input.value,'Native detector current',0,colors[3]);
  add(time,r.filtered_truth_current_a.map(v=>v*1e9),'Truth with the same causal filter',0,colors[0]);
  add(time,r.reconstructed_current_a.map(v=>v*1e9),'Count-only reconstructed current',0,colors[1]);
  add(ends,r.truth_charge_c.map(v=>v*1e15),'Input charge at clock boundaries',2,colors[0]);
  add(ends,r.count_only_charge_c.map(v=>v*1e15),'Count-only charge at clock boundaries',2,colors[1],'solid','hv');
  const error=r.bin_charge_error_c.map(v=>v*1e15),length=Math.round(r.metrics.short_window_s*r.metrics.frequency_hz),prefix=[0];
  error.forEach(v=>prefix.push(prefix[prefix.length-1]+v));
  const short=error.map((_,i)=>prefix[i+1]-prefix[Math.max(0,i+1-length)]);
  add(time,error,'Per-clock charge error',3,colors[3]);
  add(time,short,'Fixed-window charge error',3,colors[2]);
  const plot=layout(rows,record.scope.window_us,185);
  plot.margin.t=105;plot.height+=60;plot.showlegend=true;
  plot.legend={orientation:'h',y:1.025,yanchor:'bottom',x:0,xanchor:'left',font:{size:11}};
  return {data:result,layout:plot};
 }
 async function init(records){
  const myGeneration=++generation,select=document.getElementById('detector-case'),panel=document.getElementById('detector-results');
  select.replaceChildren();
  if(!records.length){
   panel.hidden=true;select.hidden=true;
   document.getElementById('detector-note').textContent='Full-event qualification is pending. Completed native results will appear here with frozen calibration and their actual pass/fail verdict.';
   window.CHANNEL_EVENT_STATUS={ready:true,pending:true,cases:0};return;
  }
  select.hidden=false;panel.hidden=false;
  records.forEach(r=>{const option=document.createElement('option');option.value=r.id;option.textContent=r.title;select.appendChild(option)});
  let version=0,timer=null;
  async function draw(){
   clearTimeout(timer);
   const token=++version,entry=records.find(r=>r.id===select.value),m=entry.record,metrics=m.reconstruction_metrics;
   const overview=await load(entry.scope.overview);
   if(token!==version||myGeneration!==generation)return;
   const rows=rowsFor(overview),full=entry.scope.window_us;
   const failed=Object.entries(m.checks).filter(([,value])=>!value).map(([key])=>key.replaceAll('_',' '));
   document.getElementById('detector-note').textContent=`${metrics.operations} event returns × ${fmt(metrics.quantum_c*1e15,6)} fC per return = ${fmt(metrics.count_only_charge_c*1e15,4)} fC. ${m.accepted_detector_replay?'All declared replay checks pass.':'Outside bounds for '+failed.join(', ')+'.'}`;
   const power=m.source_energy.whole_record_cycles||m.source_energy.whole_clock_record;
   if(m.noise_enabled&&m.actual_noise){
    const n=m.actual_noise,nearzero=m.noise_scale===1e-12;
    const verdict=nearzero
     ? (m.numerical_control_agreement_passed?'All four numerical controls pass.':'Numerical agreement is outside bounds.')
     : (!m.noise_pair_complete?'The matched noise pair is incomplete.':m.noise_pair_numerical_controls_passed
       ? 'The paired near-zero numerical control passes.':'The paired numerical control misses its bounds; noise interpretation remains provisional.');
    document.getElementById('detector-note').textContent+=' '+(nearzero?'Positive near-zero numerical control; this is not noise off.':'Native device/resistor noise, one seed.')+' '+verdict+
     ' Seed '+n.seed+'; actual coloured-noise corner '+fmt(n.native_reported.noisefmin/1e3,3)+' kHz and upper corner '+fmt(n.native_reported.noisefmax/1e6,3)+' MHz. No population-noise resolution is inferred.';
   }
   const values=[['Decoded input charge',`${fmt(metrics.source_acquisition_charge_c*1e15,6)} fC`],['Count-only charge',`${fmt(metrics.count_only_charge_c*1e15,6)} fC`],
    ['Integrated count error',`${fmt(metrics.integrated_count_error_c*1e15,6)} fC`],['Per-clock error RMS',`${fmt(metrics.clock_bin_error_rms_c*1e15,6)} fC`],
    [`${fmt(metrics.short_window_s*1e6,3)}-µs window error RMS`,`${fmt(metrics.short_window_charge_error_rms_c*1e15,6)} fC`],
    ['Filtered-current relative RMS',`${fmt(metrics.relative_filtered_current_error_rms*100,3)}%`],['Preserved causal filter delay',`${fmt(metrics.filter_group_delay_s*1e6,4)} µs`],
    ['Complete-cycle fixture power',`${fmt(power.total_fixture_power_w*1e6,3)} µW over ${power.complete_clock_cycles} cycles`]];
   if(power.actual_channel_count>1)values.push(['Fixture / actual channel count',`${fmt(power.total_per_actual_channel_power_w*1e6,3)} µW per receiver, including shared overhead / ${power.actual_channel_count}`]);
   // The single-channel fixture records its own count in the whole-cycle
   // window. MIM4 records a disjoint partition over all four receivers.
   const returns=power.replenishments??power.total_replenishments??
    Object.values(m.source_energy.windows).reduce((sum,p)=>sum+p.total_replenishments,0);
   const gross=power.whole_fixture_energy_per_replenishment_j??
    power.gross_fixture_energy_per_replenishment_j??(returns?power.total_fixture_energy_j/returns:null);
   if(gross!=null)values.push([
    'Gross fixture source energy / actual return',fmt(gross*1e12,4)+' pJ; idle/shared overhead retained']);
   if(m.conditioning)document.getElementById('detector-note').textContent+=` The event count starts at ${fmt(m.conditioning.event_origin_s*1e6,2)} µs and excludes the ${fmt(m.conditioning.charge_per_channel_c*1e15,1)} fC conditioning pulse shown on the raw trace.`;
   document.getElementById('detector-metrics').innerHTML=values.map(([name,value])=>`<tr><td>${name}</td><td>${value}</td></tr>`).join('');
   const powerPanel=document.getElementById('detector-power');
   if(powerPanel){
    const labels={clock_startup:'Clock startup',conditioning:'Previous charge',pre_event_settling:'Before event',event:'Event acquisition'};
    powerPanel.innerHTML=Object.entries(m.source_energy.windows).map(([name,p])=>`<tr><td>${labels[name]||name}</td><td>${p.complete_clock_cycles}</td><td>${fmt(p.upstream_rail_power_w.AVDD*1e6,3)}</td><td>${fmt(p.upstream_rail_power_w.DVDD*1e6,3)}</td><td>${fmt(p.total_fixture_power_w*1e6,3)}</td><td>${fmt(p.total_per_actual_channel_power_w*1e6,3)}</td><td>${p.total_replenishments}</td></tr>`).join('');
   }
   document.getElementById('detector-details').textContent=JSON.stringify({
    id:entry.id,conditions:m.operating_point,temperature_k:m.temperature_k,frequency_hz:m.frequency_hz,
    noise:m.actual_noise??false,checks:m.checks,calibration:m.frozen_constants,conditioning:m.conditioning,
    reconstruction:metrics,diagnostic_ledger:m.diagnostic_ledger,source_energy:m.source_energy,
    actual_threads:m.actual_threads,native_timing:m.native_timing,native_job_id:m.native_job_id,
    input_intent_sha256:m.input_intent_sha256,display:entry.scope.overview.file
   },null,2);
   const plots=['detector-reconstruction','detector-scope'];
   const reconstructed=reconstruction(entry.reconstruction?entry:{...entry,reconstruction:overview.reconstruction},overview);
   document.getElementById(plots[0]).style.height=reconstructed.layout.height+'px';
   await Plotly.react(plots[0],reconstructed.data,reconstructed.layout,options);
   if(token!==version||myGeneration!==generation)return;
   const rawLayout=layout(rows,full);
   document.getElementById(plots[1]).style.height=rawLayout.height+'px';
   await Plotly.react(plots[1],traces(overview,rows),rawLayout,options);
   if(token!==version||myGeneration!==generation)return;
   document.getElementById('detector-view-note').textContent='Interactive full-duration overview; zoom and pan use the retained display samples. Digital rows show exact half-supply crossing states (0/1); analogue rows retain time-bin extrema. Numerical metrics use the complete native analysis.';
   window.CHANNEL_EVENT_STATUS={ready:true,pending:false,cases:records.length,dataset:entry.id,view:'compact overview',window:full,rows:rows.length};
  }
  select.onchange=()=>draw().catch(reportError);await draw();
 }
 return {init};
})();
window.addEventListener('DOMContentLoaded',async()=>{try{
 const report=window.QPIX_PROTOTYPE||window.QPIX_CHANNEL||window.QPIX_MIM||{};
 const extra=report.noise_events_asset?await window.QPIX_PLOTS.load(report.noise_events_asset):{replays:[]};
 await window.QPIX_EVENT_VIEWER.init([...(report.detector_replays||[]),...extra.replays]);
}catch(error){
 window.CHANNEL_ERRORS=window.CHANNEL_ERRORS||[];window.CHANNEL_ERRORS.push(String(error));
 document.getElementById('detector-note').textContent=String(error);
}});
