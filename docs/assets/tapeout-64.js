'use strict';
/* Analytic planning curves. No simulation-derived quantity is recomputed. */
window.REPORT_STATUS={ready:false,math:false,plots:[],errors:[],versions:{}};
window.REPORT_LOAD_ALL=()=>Promise.resolve();
(()=>{
 const data=window.QPIX_TAPEOUT,c=data.config,d=c.design,a=c.area,p=c.power;
 const $=id=>document.getElementById(id),fmt=(v,n=2)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n});
 const colors=['#197b7c','#4269a5','#bc8134','#8568a5'];
 const config={responsive:true,scrollZoom:true,displaylogo:false,doubleClick:'reset+autosize',toImageButtonOptions:{format:'svg',filename:'qpix-tapeout-plan'}};
 const layout=(title,x,y)=>({title:{text:title,font:{size:16}},font:{family:'system-ui, sans-serif',color:'#172c3b',size:11},
  margin:{t:72,b:90,l:68,r:25},paper_bgcolor:'#fff',plot_bgcolor:'#fff',dragmode:'zoom',
  xaxis:{title:{text:x},gridcolor:'#e9eef0',fixedrange:false},yaxis:{title:{text:y},gridcolor:'#e9eef0',fixedrange:false},
  legend:{orientation:'h',y:-.24,x:0,font:{size:10}},hovermode:'closest'});
 function comm(fs){return [5e6,10e6,20e6].includes(fs)?40e6:fs===50e6?50e6:d.communication_hz}
 function estimate(fs,lanes,depth,voltage,pool=d.shared_pool_words,active=4){
  const bits=(d.channels*depth+pool)*d.stored_word_bits,bitArea=a.flip_flop_um2*(1+a.array_overhead_fraction)/a.standard_cell_utilization/1e6;
  const link=lanes*comm(fs),dense=d.channels*fs/d.word_samples*d.wire_packet_bits;
  const nonempty=Math.min(1,link/dense),limit=nonempty<1?-Math.expm1(Math.log1p(-nonempty)/d.word_samples):1;
  return {bits,kib:bits/8192,fifo:bits*bitArea,sipo:2*d.channels*d.word_samples*bitArea,
   receivers:d.channels*a.channel_width_mm*a.channel_height_mm,
   generators:a.clock_width_mm*a.clock_height_mm+a.bias_dac_width_mm*a.bias_dac_height_mm,
   distribution:a.distribution_mm2,raw:d.channels*fs,link,dense,
   localHistory:depth*d.word_samples/fs,history:(depth+Math.floor(pool/active))*d.word_samples/fs,occupancy:limit,returns:limit*fs,
   q:d.return_capacity_a/fs,step:d.return_capacity_a/fs/d.feedback_f,
   lvds:(lanes+p.forwarded_clock_pairs)*(voltage*p.driver_current_a+p.driver_overhead_w)};
 }
 const extras=p.digital_core_w+p.clock_receiver_tree_w+p.test_standby_w;
 function proposedPower(fs,e){
  const receivers=d.channels*(p.channel_static_w+fs*p.channel_cycle_j);
  const generators=fs*p.phase_generator_cycle_j+p.shared_bias_generator_w+p.bias_dac_w;
  const distribution=p.distribution_static_w+fs*p.distribution_cycle_j;
  return {receivers,generators,distribution,total:receivers+generators+distribution+extras+e.lvds};
 }
 function cards(e,fs,active){
  const budget=proposedPower(fs,e);
  $('budget-cards').innerHTML=[
   ['Uncompressed capture',fmt(e.raw/1e9,3)+' Gbit/s','64 channels × sampling rate'],
   ['Track-cluster history',fmt(e.history*1e6,1)+' µs',active+' active channels; empty pool; no drain'],
   ['FIFO data estimate',fmt(e.kib,Number.isInteger(e.kib)?0:1)+' KiB',fmt(e.fifo)+' mm² placed; pointer/control allowance separate'],
   ['ASIC with on-chip LVDS',fmt(budget.total*1e3,1)+' mW',fmt(budget.total/d.channels*1e6,0)+' µW/main channel; allowances only']
  ].map(v=>`<div class="score"><span>${v[0]}</span><strong>${v[1]}</strong><small>${v[2]}</small></div>`).join('');
 }
 function rows(target,values){$(target).innerHTML=values.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')}
 function tables(){
  rows('packing-table',data.event_packing.map(row=>{
   const e=packing(row,0);
   return [row.temperature_k===77?'77 K · exploratory':'298.15 K · factory',
    row.returns.reduce((sum,v)=>sum+v,0),e.counts.join(' / '),fmt(e.wire,0),e.pool,fmt(e.time,1)+' µs'];
  }));
  rows('mode-budget',[5e6,8e6,10e6,16e6,20e6,32e6,50e6,64e6].map(fs=>{
   const e=estimate(fs,d.lanes,d.fifo_words_per_channel,p.io_supply_v);
   return [fmt(fs/1e6,0)+' MHz',fmt(e.q*1e15,5)+' fC',fmt(e.q/1.602176634e-19,0),fmt(e.step*1e3,3)+' mV',fmt(e.history*1e6,1)+' µs',
    [5e6,10e6,20e6,50e6].includes(fs)?'Prototype point. Recheck the new timing, loading and readout.':fs===64e6?'Full timing/noise investigation; present 16-ns schedule does not fit':'New loaded timing, calibration and noise checks'];
  }));
  const e=estimate(d.sampling_hz,d.lanes,d.fifo_words_per_channel,p.io_supply_v);
  rows('area-budget',[
   ['64 reused receiver macros',fmt(e.receivers),'64 × 160 × 124 µm; shared generation stays outside receivers'],
   ['One main pulse generator + bias/DAC bank',fmt(e.generators),'424 × 544 µm existing clock plus 550 × 650 µm new bias/DAC reservation; electrical/layout qualification remains ahead'],
   ['Distribution / local return reservoirs',fmt(e.distribution),'New allowance; buffers/decoupling are not duplicate generators'],
   ['4 words/channel + 256 shared words',fmt(e.fifo),'32,768 data flops +20% array allowance; ÷65% placement utilization'],
   ['Capture SIPOs + pending-word staging',fmt(e.sipo),'4,096 flops with the same coarse overhead/utilization model'],
   ['Registers / arbitration / packet logic',fmt(a.controller_mm2),'Includes about '+data.interfaces.configuration.config_area_subset_mm2.toFixed(2)+' mm² for the 3 × 1,024-bit configuration banks; not counted again'],
   ['PHY / reference root',fmt(a.phy_reference_mm2),'New estimate; I/O/seal ring separately covered by edge allowance'],
   ['Independent test structures',fmt(a.test_structures_mm2),'One independent receiver plus analog, timing, passive and digital access'],
   ['Additional core routing / power reserve',fmt(a.route_reserve_mm2),'Budget only; not permission for loose analogue module placement'],
   ['Total internal budget',fmt(e.receivers+e.generators+e.distribution+e.fifo+e.sipo+a.controller_mm2+a.phy_reference_mm2+a.test_structures_mm2+a.route_reserve_mm2),'Compared with '+fmt(((a.die_side_mm-2*a.edge_allowance_mm)**2))+' mm² inside the edge allowance'],
   ['Whole die',fmt(a.die_side_mm**2),fmt(a.die_side_mm,1)+' × '+fmt(a.die_side_mm,1)+' mm · January allocation unconfirmed']
  ]);
  rows('anchor-table',[5e6,10e6,20e6,50e6].map(fs=>{
   const pair=data.measured_modes.filter(r=>r.frequency_hz===fs).sort((x,y)=>y.temperature_k-x.temperature_k);
   return [fmt(fs/1e6,0)+' MHz',fmt(pair[0].tile_power_w*1e6),fmt(pair[1].tile_power_w*1e6),'Bounded calibrated feedback fixture; actual four receivers'];
  }).concat([['10 MHz full event',...data.full_event_anchors.sort((x,y)=>y.temperature_k-x.temperature_k).map(r=>fmt(r.tile_power_w*1e6)),'120-µs detector replay, full clock record; four receivers']]));
  $('plan-provenance').textContent=JSON.stringify({method:data.method,memory_basis:data.memory_basis,settings:c,source_hashes:data.provenance},null,2);
 }
 async function plot(id,traces,figure){
  const first=!$(id).data;
  await Plotly.react(id,traces,figure,config);
  if(first&&!REPORT_STATUS.plots.includes(id))REPORT_STATUS.plots.push(id);
 }
 // The replay study stays at 10 MHz. The planning controls below sweep separate,
 // hypothetical workloads and must never resample the measured return times.
 function packing(row,offset){
  const width=d.word_samples,n=Math.ceil((row.samples+offset)/width);
  const channels=row.words.map(words=>{
   const shifted=Array(n).fill(0);
   words.forEach((word,block)=>{
    const target=block*width+offset;
    for(let bit=0;bit<width;bit++){
     if(!((word>>>bit)&1))continue;
     const tick=target+bit;
     shifted[Math.floor(tick/width)]=(shifted[Math.floor(tick/width)] | (1<<(tick%width)))>>>0;
    }
   });
   return shifted;
  });
  const counts=channels.map(words=>words.filter(Boolean).length);
  const records=counts.reduce((sum,v)=>sum+v,0);
  if(records!==row.records_by_offset[offset])throw new Error('Bitmap count differs from the verified replay.');
  const pool=counts.reduce((sum,v)=>sum+Math.max(0,v-d.fifo_words_per_channel),0);
  const wire=records*d.wire_packet_bits;
  return {channels,counts,records,pool,wire,time:wire/(comm(row.frequency_hz)*d.lanes)*1e6};
 }
 async function drawPacking(){
  const offset=+$('packing-offset').value;
  const row=data.event_packing[+$('packing-model').value];
  const e=packing(row,offset), width=d.word_samples, sampleUs=1e6/row.frequency_hz;
  const timeline=e.channels[0].map((_,i)=>(i*width-offset+width/2)*sampleUs);
  const popcount=x=>x.toString(2).split('1').length-1;
  const weights=e.channels.map(words=>words.map(popcount));
  const info=e.channels.map(words=>words.map((word,i)=>{
   const start=i*width-offset;
   return [Math.max(0,start),Math.min(row.samples-1,start+width-1),
          '0x'+word.toString(16).padStart(8,'0').toUpperCase(),word?'One DATA record':'Omitted'];
  }));
  const figure=layout('Recorded returns per 32-sample word','Time from event start (µs)','');
  figure.margin={t:58,b:70,l:70,r:60};
  figure.yaxis={autorange:'reversed',showgrid:false,zeroline:false,tickmode:'array',tickvals:[0,1,2,3],ticktext:['CH 0','CH 1','CH 2','CH 3']};
  figure.xaxis.showgrid=false;figure.xaxis.zeroline=false;
  figure.xaxis.range=[-offset*sampleUs,(e.channels[0].length*width-offset)*sampleUs];
  const traces=[{type:'heatmap',z:weights,x:timeline,y:[0,1,2,3],customdata:info,
   zmin:0,zmax:Math.max(...weights.flat()),xgap:1,ygap:2,
   colorscale:[[0,'#ffffff'],[.015,'#c3e7e1'],[.5,'#2e9592'],[1,'#10364c']],
   colorbar:{thickness:12,len:.96,tickfont:{size:10}},
   hovertemplate:'CH %{y} · samples %{customdata[0]}–%{customdata[1]}<br>%{z} returns · %{customdata[2]}<br>%{customdata[3]}<extra></extra>'}];
  const lo=Math.min(...row.records_by_offset),hi=Math.max(...row.records_by_offset);
  $('packing-note').textContent=row.temperature_k+' K at offset '+offset+' · '+e.records+
   ' DATA records, '+fmt(e.wire,0)+' bits, '+fmt(e.time,1)+' µs of ideal service on two 40 Mbit/s lanes. '+
   'With no drain, '+e.pool+' of '+d.shared_pool_words+' shared entries are needed after the local quotas. '+
   'Across all 32 offsets the same decisions take '+lo+'–'+hi+' records. The four bit histories decode exactly at every offset.';
  await plot('packing-plot',traces,figure);
  window.QPIX_EVENT_PACKING={offset,temperature_k:row.temperature_k,records:e.records,shared:e.pool,service_us:e.time};
 }
 async function update(){
  const fs=+$('sample-rate').value,lanes=+$('data-lanes').value,depth=+$('fifo-depth').value,voltage=+$('io-voltage').value;
  const active=+$('active-channels').value,pool=+$('shared-pool').value;
  const e=estimate(fs,lanes,depth,voltage,pool,active);cards(e,fs,active);
  const clockNote=[5e6,10e6,20e6,50e6].includes(fs)?`This evidence comparison uses a ${comm(fs)/1e6}-MHz incoming clock, so the link clock also becomes ${comm(fs)/1e6} MHz.`:
   `One ${comm(fs)/1e6}-MHz input, ${comm(fs)/fs===1?'bypass':`÷${comm(fs)/fs}`} sampling; this is a proposed mode.`;
  const demand=e.fifo+e.sipo+a.controller_mm2;
  let note=`${clockNote} ${active}-channel cluster: ${fmt(e.history*1e6,0)} µs dense history from empty, before output drain; every channel retains ${fmt(e.localHistory*1e6,0)} µs locally even if the pool is busy. `;
  if(fs===64e6)note+='The current pulse schedule does not fit 64-MHz sampling. ';
  const totalArea=e.receivers+e.generators+e.distribution+e.fifo+e.sipo+a.controller_mm2+a.phy_reference_mm2+a.test_structures_mm2+a.route_reserve_mm2;
  if(demand>5.46||totalArea>((a.die_side_mm-2*a.edge_allowance_mm)**2))note+='Selected storage exceeds the hypothetical packet reservation. Reduce memory or revise placement. ';
  else if(demand>.97*5.46)note+='Selected storage nearly fills the separate packet comparison reservation; synthesis/routing must establish fit. ';
  else if(totalArea>.97*((a.die_side_mm-2*a.edge_allowance_mm)**2))note+='Selected storage leaves almost no area beyond the allocated routing reserve. ';
  if(e.history<d.burst_s)note+='This cluster does not have a no-drain 120-µs dense guarantee; test its actual track waveform and output service. ';
  $('scenario-note').textContent=note;
  const occupancy=Array.from({length:151},(_,i)=>10**(-6+i*6/150));
  const rates=occupancy.map(v=>d.channels*fs/d.word_samples*(-Math.expm1(d.word_samples*Math.log1p(-v)))*d.wire_packet_bits/1e6);
  const traces=[{x:occupancy.map(v=>v*100),y:rates,type:'scatter',mode:'lines',name:'32-sample zero-skipping demand',line:{color:colors[0],width:3},hovertemplate:'Occupancy %{x:.4g}%<br>%{y:.4g} Mbit/s<extra>Independent-bit illustration</extra>'}];
  for(const [i,l] of [1,2,4].entries())traces.push({x:[.0001,100],y:[l*comm(fs)/1e6,l*comm(fs)/1e6],mode:'lines',name:`${l} data lane${l>1?'s':''}`,line:{color:colors[i+1]||'#ad5366',dash:l===lanes?'solid':'dot',width:l===lanes?3:1.5}});
  const bw=layout('Wire throughput versus replenishment-bit occupancy','Independent per-sample occupancy (%)','Wire demand / capacity (Mbit/s)');bw.xaxis.type='log';bw.yaxis.type='log';
  const buffer=layout('Track-cluster history versus sampling rate','Sampling rate (MHz)','Empty pool, no output drain (µs)');
  const ratesM=[5,8,10,16,20,32,50,64];buffer.shapes=[{type:'line',xref:'paper',x0:0,x1:1,y0:d.burst_s*1e6,y1:d.burst_s*1e6,line:{dash:'dot',color:'#ad5366'}}];
  const bufferTraces=[1,2,4,8,16,64].map((kk,i)=>({x:ratesM,y:ratesM.map(rate=>(depth+Math.floor(pool/kk))*d.word_samples/rate),mode:'lines+markers',name:`${kk} active channels${kk===64?' · overload':''}`,line:{color:[...colors,'#986038','#ad5366'][i],width:kk===active?4:2}}));
  const area=layout('Local quotas + shared pool versus the 5-mm area budget','Reserved local words per channel','Placed / reserved area (mm²)');area.barmode='stack';
  const depths=[2,4,8,16],estimates=depths.map(dd=>estimate(fs,lanes,dd,voltage,pool,active));
  const areaTraces=[['Receivers + shared generation / distribution',estimates.map(v=>v.receivers+v.generators+v.distribution),colors[0]],['FIFO arrays',estimates.map(v=>v.fifo),colors[1]],
   ['Other digital / PHY',estimates.map(v=>v.sipo+a.controller_mm2+a.phy_reference_mm2),colors[2]],['Tests / routing reserve',depths.map(()=>a.test_structures_mm2+a.route_reserve_mm2),colors[3]]]
   .map(([name,y,color])=>({type:'bar',name,x:depths.map(String),y,marker:{color}}));
  area.shapes=[{type:'line',xref:'paper',x0:0,x1:1,y0:((a.die_side_mm-2*a.edge_allowance_mm)**2),y1:((a.die_side_mm-2*a.edge_allowance_mm)**2),line:{color:'#ad5366',dash:'dot'}}];
  area.annotations=[{xref:'paper',x:1,y:((a.die_side_mm-2*a.edge_allowance_mm)**2),text:'Core inside edge allowance',showarrow:false,yshift:12,xanchor:'right',font:{size:10,color:'#ad5366'}}];
  const power=layout('Estimated ASIC draw with on-chip LVDS','Data lanes + one forwarded clock pair','Power (mW)');power.barmode='stack';power.margin.b=140;
  const scenarios=[1,2,4].map(l=>({l,e:estimate(fs,l,depth,voltage,pool,active)}));
  const labels=scenarios.map(s=>`${s.l} data lane${s.l>1?'s':''}`);
  const powerTraces=[
   ['Receiver allowances',scenarios.map(s=>proposedPower(fs,s.e).receivers*1e3),colors[0]],
   ['Shared generation + local distribution',scenarios.map(s=>{const b=proposedPower(fs,s.e);return (b.generators+b.distribution)*1e3}),colors[3]],
   ['New backend / clock input / standby',scenarios.map(()=>extras*1e3),colors[1]],
   ['LVDS data + forwarded clock',scenarios.map(s=>s.e.lvds*1e3),colors[2]]
  ].map(([name,y,color])=>({type:'bar',name,x:labels,y,marker:{color}}));
  const budget=proposedPower(fs,e);
  $('power-summary').textContent=`Selected shared-generation allowance: ${fmt(budget.total*1e3,1)} mW, or ${fmt(budget.total/d.channels*1e6,0)} µW per main channel. `+
   `These values are analytical examples for the large packet option. See the guarded link study for the measured sector costs.`;
  await Promise.all([plot('bandwidth-plot',traces,bw),plot('buffer-plot',bufferTraces,buffer),plot('area-plot',areaTraces,area),plot('power-plot',powerTraces,power)]);
  window.QPIX_PLAN_SCENARIO={sampling_hz:fs,communication_hz:comm(fs),lanes,depth,pool,active,voltage,estimate:e,power_w:budget.total};
 }
 async function start(){
  tables();
  for(let i=0;i<d.word_samples;i++)$('packing-offset').append(new Option(String(i),String(i)));
  await drawPacking();await update();
  await QPIX_CHIP_INTERFACES.start(data.interfaces,data.floorplan,data.tile_study.pixels);
  await QPIX_INPUT_LOAD(data,plot,layout,rows,fmt,fail);
  await QPIX_TILE_STUDY(data,plot,layout,rows,fmt,fail);
  await QPIX_CHIP_STUDY(data,plot,layout,rows,fmt,fail);
  for(const id of ['packing-model','packing-offset'])$(id).addEventListener('change',()=>drawPacking().catch(fail));
  await MathJax.startup.promise;await MathJax.typesetPromise();
  REPORT_STATUS.math=true;REPORT_STATUS.versions={plotly:Plotly.version,mathjax:MathJax.version};REPORT_STATUS.ready=true;
  for(const id of ['sample-rate','data-lanes','fifo-depth','shared-pool','active-channels','io-voltage'])$(id).addEventListener('change',()=>update().catch(fail));
 }
 function fail(error){REPORT_STATUS.errors.push(String(error));$('runtime-error').hidden=false;$('runtime-error').textContent='Cannot render the interactive plan: '+error}
 start().catch(fail);
})();
