'use strict';
/* Analytic comparison only. The display state is not an architecture choice. */
window.REPORT_STATUS={ready:false,math:false,plots:[],errors:[],versions:{}};
window.REPORT_LOAD_ALL=()=>Promise.resolve();
(()=>{
 const data=window.QPIX_READOUT,c=data.config,m=c.model,$=id=>document.getElementById(id);
 const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const fmt=(v,n=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
 const colors=['#187e7c','#446bab','#b48035','#9260a5'];
 const config={responsive:true,scrollZoom:true,displaylogo:false,doubleClick:'reset+autosize',toImageButtonOptions:{format:'svg',filename:'qpix-readout-options'}};
 function estimate(o,load,alpha){
  const charging=load*m.asic_supply_v**2*o.clock_hz*(o.data_pins*alpha+o.forward_clock_pins);
  return {power:data.common_asic_allowance_w+m.output_internal_allowance_w+charging,charging,
   capacity:o.data_pins*o.clock_hz,pairs:o.output_pairs+o.input_clock_pairs};
 }
 function layout(title,x,y){return {title:{text:title,font:{size:16}},font:{family:'system-ui, sans-serif',size:11,color:'#172c3b'},
  margin:{t:70,b:115,l:65,r:25},paper_bgcolor:'white',plot_bgcolor:'white',dragmode:'zoom',
  xaxis:{title:{text:x},fixedrange:false,gridcolor:'#e8eef0'},yaxis:{title:{text:y},fixedrange:false,gridcolor:'#e8eef0'},
  legend:{orientation:'h',y:-.27,font:{size:10}}};}
 async function plot(id,traces,figure){
  const first=!$(id).data;await Plotly.react(id,traces,figure,config);
  if(first&&!REPORT_STATUS.plots.includes(id))REPORT_STATUS.plots.push(id);
 }
 function tables(){
  $('option-rows').innerHTML=c.options.map(o=>{const e=estimate(o,m.load_f,m.data_rises_per_cycle);return '<tr>'+[
   esc(o.name),`${o.data_pins} data GPIO × ${o.clock_hz/1e6} MHz<br>${fmt(e.capacity/1e6,0)} Mbit/s bus ceiling`,
   `${o.output_pairs} up + ${o.input_clock_pairs} master down`,esc(o.description)
  ].map(s=>'<td>'+s+'</td>').join('')+'</tr>'}).join('');
  $('part-cards').innerHTML=c.parts.map(p=>`<details class="part"><summary>${esc(p.name)} · ${esc(p.role)}</summary>`+
   `<div class="part-meta">${esc(p.status)} at review · ${p.temperature_min_c}…${p.temperature_max_c} °C · `+
   `<a href="${esc(p.product)}">Manufacturer page</a> · <a href="${esc(p.datasheet)}">Datasheet</a></div>`+
   `<p>${esc(p.interface)} ${esc(p.clock)}</p>`+
   `<p><strong>Power</strong> · ${esc(p.power)}</p><p>${esc(p.caveat)}</p></details>`).join('');
  $('review-date').textContent='Primary-source review: '+c.reviewed_on+'. Product lifecycle is a snapshot, not a stock or future-availability guarantee.';
  $('provenance').textContent=JSON.stringify({scope:data.scope,settings:c,source_hashes:data.provenance},null,2);
 }
 function lineTables(){
  const a=data.line_analysis;
  $('tap-screen').innerHTML=a.tap_screen.map(row=>'<tr><td>'+fmt(row.cap_pf,1)+'</td><td>'+
   fmt(row.time_constant_s*1e12,0)+'</td><td>'+fmt(100*row.reflection,2)+'</td></tr>').join('');
  $('sleep-example').textContent='At '+fmt(a.tx_duty*100,0)+'% enabled and '+fmt(a.tx_standby_w*1e6,0)+
   ' µW asleep, one pair averages '+fmt((a.tx_duty*a.driver_w+(1-a.tx_duty)*a.tx_standby_w)*1000,4)+
   ' mW before wake energy. These are assumed values. Count the whole on interval, including training and any idle gaps during a burst.';
 }
 async function shunts(){
  const a=data.line_analysis,l=c.line,v=+$('line-bias').value,d=+$('shunt-duty').value;
  function scale(row,ref){
   return {depth_mv:row.depth_v*1000*v/ref,on_mv:row.on_v*1000*v/ref,
    heat_uw:row.on_w*1e6*d*(v/ref)**2};
  }
  const points=a.shunts.map(row=>({r:row.shunt_ohm,through:scale(row.through,l.through_v),
                                end:scale(row.end,l.end_bias_v)}));
  $('shunt-table').innerHTML=points.map(row=>'<tr>'+[
   fmt(row.r,0),fmt(row.through.depth_mv),fmt(row.through.heat_uw),fmt(row.end.depth_mv),fmt(row.end.heat_uw)
  ].map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('');
  const selected=points.find(row=>row.r===450)||points.at(-1);
  $('shunt-example').textContent='With '+fmt(selected.r,0)+' Ω and '+fmt(v*1000,0)+' mV open, the through-loop gives '+
   fmt(selected.through.depth_mv)+' mV separation at '+fmt(selected.through.heat_uw)+' µW of cold shunt heat. '+
   'The single-pair endpoint gives '+fmt(selected.end.depth_mv)+' mV at '+fmt(selected.end.heat_uw)+' µW. '+
   'The load is connected for '+fmt(d*100,0)+'% of the whole observation.';
  const figure=layout('Data voltage versus cold load','Average cold shunt dissipation (µW)','Level separation (mV)');
  figure.xaxis.rangemode='tozero';figure.yaxis.rangemode='tozero';
  const traces=['through','end'].map((k,i)=>({
   name:i?'Single endpoint':'Through-loop',type:'scatter',mode:'lines+markers',
   x:points.map(p=>p[k].heat_uw),y:points.map(p=>p[k].depth_mv),
   customdata:points.map(p=>[p.r,p[k].on_mv]),
   line:{color:colors[i],width:1.7},marker:{size:10,symbol:i?'diamond':'circle'},
   hovertemplate:'%{customdata[0]} Ω · %{customdata[1]:.2f} mV on<br>%{y:.2f} mV separation<br>%{x:.2f} µW<extra>%{fullData.name}</extra>'
  }));
  await plot('shunt-plot',traces,figure);
  window.QPIX_LINE_VIEW={voltage_v:v,duty:d,points};
 }
 async function update(){
  const load=+$('load').value,alpha=+$('activity').value,gas=+$('gas-power').value/1000;
  if(!Number.isFinite(gas)||gas<0||gas>1)throw new Error('Gas power must be 0..1000 mW');
  const estimates=c.options.map(o=>estimate(o,load,alpha));
  $('power-cards').innerHTML=c.options.map((o,i)=>`<div class="score"><span>${esc(o.name)}</span>`+
   `<strong>${fmt(estimates[i].power*1e3,1)} mW</strong><small>ASIC allowance · ${fmt(estimates[i].capacity/1e6,0)} Mbit/s raw bus</small></div>`).join('');
  const caps=Array.from({length:60},(_,i)=>.5+i*.5);
  const p=layout('ASIC supply-draw estimate versus short-run GPIO load','Load per ASIC output GPIO (pF)','ASIC supply-draw allowance (mW)');
  const curves=c.options.map((o,i)=>({type:'scatter',mode:'lines',name:o.id+' · '+o.data_pins*o.clock_hz/1e6+' Mbit/s',
   x:caps,y:caps.map(cap=>estimate(o,cap*1e-12,alpha).power*1e3),line:{color:colors[i],width:2.5}}));
  curves.push({type:'scatter',mode:'lines',name:'On-chip LVDS reference',x:[.5,30],
   y:[data.baseline_asic_allowance_w*1e3,data.baseline_asic_allowance_w*1e3],line:{color:'#8a9399',dash:'dot'}});
  const trade=layout('Output capacity and ASIC supply power','Raw ASIC output-bus ceiling (Mbit/s)','ASIC allowance (mW)');
  const points=c.options.map((o,i)=>({type:'scatter',mode:'markers',name:o.id,
   x:[estimates[i].capacity/1e6],y:[estimates[i].power*1e3],
   marker:{color:colors[i],size:14,symbol:['circle','square','diamond','triangle-up'][i]},
   hovertemplate:esc(o.name)+'<br>%{x} Mbit/s ceiling<br>%{y:.3f} mW<br>'+estimates[i].pairs+' fast cable pairs; control extra<extra></extra>'}));
  const heat=layout('Heat reaching the liquid','Assumed gas-to-liquid heat fraction η (%)','Estimated heat load (mW)');
  const serial=estimates[c.options.findIndex(o=>o.id==='serial2')];
  const eta=m.illustrative_gas_to_liquid_fraction, limit=data.baseline_asic_allowance_w-serial.power;
  $('budget-comparison').textContent=`At the same 128 Mbit/s bus ceiling, two serial GPIOs and the forwarded clock give an estimated ${fmt(serial.power*1e3,2)} mW on the ASIC. Adding the illustrative ${fmt(gas*1e3,1)} mW board gives ${fmt((serial.power+gas)*1e3,2)} mW combined. If ${fmt(eta*100,0)}% of board heat reaches the liquid, the proxy is ${fmt((serial.power+gas*eta)*1e3,2)} mW there. The on-chip reference is ${fmt(data.baseline_asic_allowance_w*1e3,1)} mW.` +
   (limit>0?` Total supply draw would improve only below ${fmt(limit*1e3,2)} mW of extra electronics and losses.`:'');
  const fractions=Array.from({length:101},(_,i)=>i/100);
  const thermal=c.options.map((o,i)=>({type:'scatter',mode:'lines',name:o.id,x:fractions.map(f=>100*f),
   y:fractions.map(f=>(estimates[i].power+f*gas)*1e3),line:{color:colors[i],width:2.5}}));
  thermal.push({type:'scatter',mode:'lines',name:'On-chip LVDS reference',x:[0,100],
   y:[data.baseline_asic_allowance_w*1e3,data.baseline_asic_allowance_w*1e3],line:{color:'#8a9399',dash:'dot'}});
  await Promise.all([plot('asic-power',curves,p),plot('capacity-power',points,trade),plot('heat-location',thermal,heat)]);
  window.QPIX_READOUT_SCENARIO={architecture_choice:'unselected',fpga_location:c.fpga_location,load_f:load,alpha_rise:alpha,gas_power_w:gas,estimates};
 }
 function fail(error){REPORT_STATUS.errors.push(String(error));$('runtime-error').hidden=false;$('runtime-error').textContent='Cannot render comparison: '+error;}
 async function start(){
  $('gas-power').value=m.illustrative_gas_supply_w*1000;
  tables();lineTables();await Promise.all([update(),shunts()]);
  for(const id of ['line-bias','shunt-duty'])$(id).addEventListener('change',()=>shunts().catch(fail));
  await MathJax.startup.promise;await MathJax.typesetPromise();
  REPORT_STATUS.math=true;REPORT_STATUS.versions={plotly:Plotly.version,mathjax:MathJax.version};REPORT_STATUS.ready=true;
  for(const id of ['load','activity','gas-power'])$(id).addEventListener('change',()=>update().catch(fail));
 }
 start().catch(fail);
})();
