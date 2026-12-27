'use strict';
/* Study calculations on the report's planning data. The charge curves are ideal. */
window.QPIX_TILE_STUDY=async function(data,plot,layout,rows,fmt,fail){
 const $=id=>document.getElementById(id);
 const c=data.config,t=c.tile,d=c.design,s=data.tile_study,p=c.power;
 const range=(pair,places=0)=>pair.map(v=>fmt(v,places)).join('–');
 const mw=w=>fmt(w*1000,2);
 const sched=c.trial;
 for(const [k,id] of [['trial_gds','trial-date'],['final_gds','final-date'],['tapeout','tape-date'],['estimated_ship','ship-date']]){
  const node=$(id);
  if(node.dateTime!==sched[k])throw new Error('Review trial schedule in the report and configuration.');
 }
 const distances=s.pixels.map(v=>v.projected_distance_mm);
 $('site-span').textContent=range([Math.min(...distances),Math.max(...distances)],2)+' mm';
 $('seeds').textContent=s.event_rails.map(v=>fmt(v.seed_a*1e9,1)+' nA').join(' and ');
 rows('arrival-windows',s.waveform.windows.map(v=>[
  fmt(v.width_s*1e6,1),fmt(v.start_s*1e6,3),fmt(v.charge_c*1e15,3),
  fmt(v.mean_a*1e9,3),fmt(v.charge_c*1e15/.5,2)
 ]));
 rows('tile-options',s.tilings.map(v=>[
  v.dies+' × '+v.channels_per_die,v.cols+' × '+v.rows,fmt(v.centre_reach_mm,1)+' mm',
  mw(v.reference_pre_tx_w),mw(v.target_pre_tx_w),mw(v.target_with_tx_w),
  fmt(v.target_with_tx_w*1e6/d.channels,1)
 ]));
 rows('tile-rails',s.event_rails.map(v=>[v.temperature_k+' K',fmt(v.avdd_w*1e6),
  fmt(v.dvdd_w*1e6),fmt(v.other_w*1e6),fmt(v.total_w*1e6),
  fmt(v.dvdd_share*100,1)+'%',fmt(v.dvdd_j_per_cycle*1e12,1)]));
 rows('replay-service',s.service.map(v=>[v.temperature_k+' K',v.lanes,range(v.records),
  range(v.service_us,1),range(v.peak_total),range(v.peak_pool),range(v.tail_us,1)]));
 const eventCharge=t.test_charge_fc;
 const mvPerFc=1e-12/d.feedback_f;
 const clockColors=['#177d79','#4169a3','#ad5f25'];
 const selectedRate=() => +$('burst-rate').value*1e6;
 const trial=() => s.charge_grid.filter(r=>r.rate_hz===selectedRate() &&
  r.width_ns===+$('burst-width').value && r.duration_ns===+$('burst-duration').value);
 async function drawBurst(){
  const phase=+$('burst-phase').value;
  const study=trial(), frequency=selectedRate(), duration=study[0].duration_ns;
  const width=study[0].width_ns, delay=phase*1e9/frequency/20;
  const reference=s.waveform.windows.find(v=>Math.round(v.width_s*1e9)===duration);
  const traces=study.map((r,i)=>{
   const trial=r.phases[phase];
   return {x:trial.time_ns,y:trial.excursion_mv,type:'scatter',mode:'lines+markers',
    line:{color:clockColors[i],width:2.2,simplify:false},marker:{size:4},name:fmt(r.packet_fc,1)+' fC',
    hovertemplate:'%{x:.1f} ns · %{y:.2f} mV<extra>'+fmt(r.packet_fc,1)+' fC</extra>'};
  });
  const maxTime=Math.max(...traces.map(tr=>tr.x.at(-1)));
  for(const tr of traces){if(tr.x.at(-1)<maxTime){
   tr.x=tr.x.concat([maxTime]);tr.y=tr.y.concat([tr.y.at(-1)]);
  }}
  const figure=layout('Ideal storage during a short deposit','Time from first arriving charge (ns)','Stored charge / Cf (mV)');
  figure.shapes=[{type:'rect',xref:'x',x0:0,x1:duration,yref:'paper',y0:0,y1:1,
   line:{width:0},fillcolor:'#e1ebf1',layer:'below'},
   ...[s.csa_comparison_v*1000,-s.csa_comparison_v*1000,t.threshold_margin_mv].map(value=>({
    type:'line',xref:'paper',x0:0,x1:1,y0:value,y1:value,line:{color:value===t.threshold_margin_mv?'#6c8493':'#b55e49',width:1,dash:'dot'}}))];
  figure.xaxis.range=[0,maxTime];figure.yaxis.range=[-55,68];
  figure.legend={orientation:'h',x:0,y:-.25};figure.margin.b=105;
  rows('burst-cases',study.map(r=>{
   const q=r.packet_fc,v=r.phases[phase],peak=r.phases.map(z=>z.peak_mv);
   return [fmt(q,1),fmt(1000*q/width,1),fmt(q*frequency/1e6,1),fmt(q*mvPerFc,1),
    fmt(4*q/width,2),v.in_pulse+' / '+v.returns,fmt(v.peak_mv,1)+' / '+fmt(v.minimum_mv,1),
    fmt(v.tail_ns,1),range([Math.min(...peak),Math.max(...peak)],1)];
  }));
  $('burst-note').textContent=fmt(eventCharge,1)+' fC in '+duration+' ns gives '+fmt(eventCharge*1000/duration,1)+
   ' nA during arrival. The next EVAL is '+fmt(delay,1)+' ns after onset. A return begins '+fmt(t.eval_to_return_ns,1)+
   ' ns after a qualifying decision. The input here is '+fmt(eventCharge*1e-15/reference.charge_c,2)+
   ' times the largest charge in the same window of the saved replay. The last column spans 20 offsets.';
  await plot('burst-plot',traces,figure);
  window.QPIX_BURST_VIEW={rate_hz:frequency,delay_ns:delay,width_ns:width,duration_ns:duration,phase};
 }
 for(let i=0;i<20;i++)$('burst-phase').append(new Option(i*5+'% of period',String(i)));
 $('burst-phase').value='10';
 for(const id of ['burst-rate','burst-width','burst-duration','burst-phase'])
  $(id).addEventListener('change',()=>drawBurst().catch(fail));

 async function drawHeat(){
  const driver=p.driver_current_a*p.io_supply_v+p.driver_overhead_w;
  const duty=+$('link-duty').value/100,drive=+$('tx-pairs').value;
  const fixed=+$('cold-extra').value/1000;
  const base=v=>v.target_pre_tx_w+v.dies*drive*t.tx_standby_w+fixed;
  const slope=v=>v.dies*drive*(driver-t.tx_standby_w);
  const results=s.tilings.map(v=>base(v)+slope(v)*duty);
  const cases=s.tilings.map(v=>v.dies+' × '+v.channels_per_die);
  const fig=layout('Cold electrical budget for 64 pixels','Share of time drivers are on (%)','Tile power proxy (mW)');
  fig.margin.b=112;fig.legend.y=-.28;
  const percent=Array.from({length:101},(_,i)=>i);
  const lines=s.tilings.map((v,i)=>({x:percent,y:percent.map(a=>
    (base(v)+slope(v)*a/100)*1e3),
    mode:'lines',name:cases[i],line:{color:clockColors[i],width:2.5}}));
  for(const [value,name,color] of [[t.review_target_w,'Review target','#9b4c3e'],[s.flux_reference_w,'Area reference','#5f6d7c']]){
   lines.push({x:[0,100],y:[value*1e3,value*1e3],mode:'lines',name,line:{color,dash:'dot',width:1.6}});
  }
  lines.push({x:cases.map(()=>duty*100),y:results.map(v=>v*1000),name:'Selected duty',
   mode:'markers',marker:{size:9,color:clockColors,line:{color:'#fff',width:1}},showlegend:false});
  $('link-duty-label').textContent=fmt(duty*100,0)+'%';
  rows('duty-results',s.tilings.map((v,i)=>{
   const headroom=t.review_target_w-base(v);
   return [cases[i],mw(results[i]),fmt(results[i]*1e6/d.channels,1),
    fmt(results[i]/s.area_m2,1),headroom<=0?'None':fmt(Math.min(1,headroom/slope(v))*100,1)+'%'];
  }));
  await plot('tile-heat-plot',lines,fig);
  window.QPIX_HEAT_VIEW={duty,drive,fixed_w:fixed,tile_w:results};
 }
 $('link-duty').value=t.tx_duty*100;
 for(const id of ['link-duty','tx-pairs','cold-extra'])$(id).addEventListener('input',()=>drawHeat().catch(fail));
 await Promise.all([drawBurst(),drawHeat()]);
};
