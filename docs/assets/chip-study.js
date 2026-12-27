'use strict';
window.QPIX_CHIP_STUDY=async function(data,plot,layout,rows,fmt,fail){
 const src=window.QPIX_STUDY,$=id=>document.getElementById(id);
 const colors=['#0b7979','#3a65a1','#b8692d','#78548e','#ab4e5a','#49733b'];
 const money=w=>fmt(w*1e3,3);
 const model=k=>k===77?'77 K':'298 K';
 const find=(table,test)=>{const r=table.filter(test);if(r.length!==1)throw new Error('Check study record selection');return r[0]};
 const ctl=(id,fn)=>$(id).addEventListener('change',()=>fn().catch(fail));
 const points=(x,y,name,c=0)=>({x,y,name,type:'scatter',mode:'lines+markers',
   line:{color:colors[c],width:2.25,simplify:false},marker:{size:7}});
 const logic=src.logic,traffic=data.tile_study.cost;
 const names={guard:'50 MHz · hold one slot',low:'40 MHz · parity + heartbeat',raw:'40 MHz · tick + parity',
              sparse:'40 MHz · skip empty shifts',packet:'40 MHz · packet FIFO'};
 const keys=['guard','low','raw','sparse','packet'];
 const stimuli={silence:'Quiet, heartbeat only',room:'298 K replay',cold:'77 K replay',
   walking:'Walking one','room-staggered':'298 K × 16, delayed','cold-staggered':'77 K × 16, delayed',
   full:'All bits high',random:'Independent random words'};
 rows('trial-patterns',traffic.patterns.map(r=>[stimuli[r.name],fmt(r.ticks,0),fmt(r.rises,0),
    fmt(r.rises_per_s/1e6,2),...[10,20,30].map(pf=>money(r.pad_and_load_w[pf]))]));
 rows('trial-edges',traffic.patterns.map(p=>{
   const r=find(logic.tile.rows,t=>t.label===p.name+'-10');
   return [stimuli[p.name],fmt(r.ticks,0),r.changed_slots[1],r.changed_slots[4],r.changed_slots[0],
       Math.min(...r.changed_slots.slice(1))+'–'+Math.max(...r.changed_slots.slice(1)),
       Math.max(...r.peak_switches)];
 }));
 const windows=traffic.four_pairs.phase_comparison;
 rows('trial-bridge',windows.filter(r=>r.key==='guard'&&r.cell==='PRDW0408SCDG').map(r=>{
   const span=key=>find(windows,q=>q.cell===r.cell&&q.ds===r.ds&&q.pf===r.pf&&q.key===key).span;
   return [r.pf,r.ds,fmt(r.span),fmt(span('slow_guard')),fmt(span('low'))];
 }));
 const perKey=name=>find(logic.blocks,b=>b.key===name);
 const measurement=(k,key,stress,active,pf)=>find(traffic.rows,r=>
    r.temperature_k===k&&r.key===key&&r.stress===stress&&r.active===active&&r.pf===pf);
 rows('trial-handoff',logic.boundary.rows.map(v=>{
   const r=find(src.witness.rows,q=>q.job_id===v.job);
   return [model(r.temperature),r.aggressor_ff,fmt(v.latest_logic_transition_ns,3),
    fmt(v.early_offset_ns,3),fmt(v.setup_surplus_ns,3),fmt(v.latest_en_end_ns,3),
    fmt(20-v.latest_en_end_ns,3)];
 }));
 rows('trial-logic',keys.map(key=>{
  const b=perKey(key);
  return [names[key],b.flops,b.gates,fmt(b.area_um2/1e6,4),fmt(b.routed_mm2,4),
   fmt(b.setup_ns,3),fmt(b.hold_ns*1e3,0),fmt(b.max_skew_ns*1e3,0),b.lvs];
 }));
 rows('trial-activity',keys.map(key=>{
  const p=perKey(key).power;
  return [names[key],fmt(p.quiet10.core_mw,3),fmt(p.quiet5.core_mw,3),fmt(p.replay10.core_mw,3),
    fmt(p.quiet10.rises,0),fmt(p.replay10.rises,0),fmt(p.replay10.annotated,0)];
 }));
 rows('trial-packing',['room','cold'].map(base=>{
   const one=find(logic.rtl.results,r=>r.name===base);
   const delayed=find(logic.rtl.results,r=>r.name===base+'-wake');
   const shifted=logic.rtl.results.filter(r=>r.name.startsWith(base+'-s')).map(v=>v.peak);
   const overload=find(logic.rtl.results,r=>r.name===base+'-two-groups');
   const raw=find(logic.tile.rows,r=>r.label===base+'-10');
   return [base==='room'?'298 K':'77 K',one.records,one.peak,Math.min(...shifted)+'–'+Math.max(...shifted),
     delayed.peak,overload.lost_from+' ('+fmt(overload.lost_from*.1,1)+' µs)',raw.rises];
 }));
 const c=src.tree;
 rows('trial-tree',c.trim.rows.map(r=>[model(r.kelvin),fmt(r.hz*1e-6,0),r.stress?'heavy':'nominal',
  fmt(r.source_adjustment_ns*1e3,0),fmt(r.min_width_ns,3)+'–'+fmt(r.max_width_ns,3),
  fmt(r.skew_ns*1e3,1),fmt(r.guard_ns,3),money(r.upstream_w)]));
 rows('trial-stability',src.return.ramp.rows.map(r=>{
   const same=q=>q.label===r.label&&q.temperature_k===r.temperature_k;
   const loop=find(src.return.loop.rows,q=>same(q)&&q.mode==='loop');
   const closed=find(src.return.loop.rows,q=>same(q)&&q.mode==='transfer');
   const pulse=find(src.return.replay.rows,same);
   return [model(r.temperature_k),r.fanout,r.local_extra,fmt(pulse.max_error_mv),
     fmt(loop.phase_margin_deg,1),fmt(loop.crossover_hz/1e3,0),fmt(closed.peak_db,3),
     r.settled_us===null?'Open':fmt(r.settled_us),fmt(r.max_v,3)];
 }));
 rows('trial-io',traffic.phase_windows.filter(r=>r.ds===1&&r.cell==='PRDW0408SCDG').map(r=>{
   const cell=src.io.find(m=>m.temp_c===r.temp_c);
   const driver=find(cell.outputs,p=>p.ds===1&&p.cell===r.cell&&p.load_pf===r.load_pf);
   return [r.view.toUpperCase()+' · '+r.temp_c+' °C',fmt(cell.supply_v,2),r.load_pf,fmt(driver.max_delay_ns),
    fmt(driver.max_slew_ns),fmt(r.start_ns),fmt(r.stop_ns),fmt(r.span_ns)];
 }));
 rows('trial-witness',src.witness.rows.map(r=>[model(r.temperature),r.aggressor_ff,
  r.calibration_count+' / '+r.deposit_count,fmt(r.first_after_deposit_ns,1),
  fmt(r.peak_excursion_mv,2),fmt(r.quiet_delta_peak_mv,3),fmt(r.quiet_eval_delta_mv,3),
  r.changed_ticks.length]));
 rows('trial-csa',src.csa.rows.filter(r=>r.name.endsWith('pex')&&!r.light&&r.out_ff===100&&
    ((r.trim_ff===0&&[1.4,2,2.5,3,3.5,6].includes(r.detector_pf))||
    ({1.4:30,2:20,2.5:10}[r.detector_pf]===r.trim_ff))).sort((a,b)=>
    a.detector_pf-b.detector_pf||a.trim_ff-b.trim_ff||b.name.localeCompare(a.name)).map(r=>[
    r.name.startsWith('room')?'298 K':'77 K',r.detector_pf,r.trim_ff,fmt(r.bw_hz/1e6),
    fmt(r.pm_deg,1),fmt(r.peak_db),fmt(r.model_enc_fc,3),
    r.stability_screen?(r.meets_bw_goal?'Both':'Margin only'):'Margin miss']));
 const check=data.floorplan.checks;
 const supply=src.physical.rails;
 rows('trial-rails',supply.rows.map((entry,i)=>{
   const south=net=>find(entry.worst,r=>r.side==='S'&&r.rail===net);
   const vss=south('VSS');
   return [['208 · GDS','208 · move supplies','210 · move injection'][i],
      entry.power+' / '+entry.ground,fmt(south('VDDPST').ohm),fmt(south('VSSPST').ohm),
      fmt(vss.ohm),fmt(vss.m4_only_ohm),fmt(entry.injection_span_um/1000,3)];
 }));
 rows('trial-switching',supply.simultaneous.filter(r=>r.side==='S').map(r=>[
    r.wire_nh,r.load_pf,r.vddio,r.vssio,...[3,4].map(n=>Math.max(r.vddio,r.vssio)>n?'Short':'Covered')]));
 rows('trial-rules',Object.entries(check.main.nonzero).map(([k,v])=>{
  const what=check.main.marker_bounds[k];
  const note=what?Object.entries(what).map(([cell,count])=>(cell==='boundary_or_external'?'Outside pad body':cell)+' × '+count).join(', '):
   k==='DRM.R.1'?'Manual review':k==='AMT.S.1.1'?'Top metal adjacency and fill':'Density and fill';
  return [k,fmt(v[0],0),fmt(v[1],0),note];
 }));
 const costs={receiver:'64 receiver rails',references:'Reference and local return allowance',
    phase_source:'Phase generator',phase_wire:'Phase wiring and buffers',input_pad:'Clock input cell',
    master_wire:'Master and digital controls',transport_core:'Four routed sectors',
    event_paths:'EVENT paths',output_paths:'GPIO predrivers',pad_switch:'Pad internal',
    external_load:'External charging',control:'Control allowance',unused_io:'Other I/O allowance',tests:'Diagnostics off'};
 async function heat(){
   const k=+$('trial-temp').value,stress=$('trial-cap').value==='heavy',active=$('trial-traffic').value==='replay',pf=+$('trial-pf').value;
   const items=keys.map(key=>measurement(k,key,stress,active,pf));
   const groups=[
    ['Receivers',['receiver']],['Bias',['references']],['Phase source',['phase_source']],
    ['Phase tree',['phase_wire']],['Digital clock',['input_pad','master_wire']],['Readout',['transport_core','event_paths']],
    ['GPIO + load',['output_paths','pad_switch','external_load']],['Other',['control','unused_io','tests']]];
   const palette=['#126e73','#4eada1','#60478c','#9687bd','#4473b3','#8ab7d9','#cd883a','#d7c7ab'];
   const labels=['50 · hold','40 · parity','40 · tick','Skip shifts','Packet'];
   const traces=groups.map(([group,fields],i)=>({type:'bar',name:group,x:labels,marker:{color:palette[i]},
     y:items.map(row=>fields.reduce((v,n)=>v+row.parts[n]*1000,0)),hovertemplate:'%{y:.3f} mW<extra>'+group+'</extra>'}));
   const fig=layout('One 64-pixel tile · '+model(k)+' analog model','','Electrical power (mW)');
   fig.barmode='stack';fig.hovermode='x unified';fig.margin={t:65,l:56,r:13,b:142};
   fig.legend.y=-.27;fig.xaxis.tickangle=-18;fig.xaxis.type='category';
   fig.shapes=[{type:'line',xref:'paper',x0:0,x1:1,y0:8,y1:8,line:{color:'#9c3b36',width:2,dash:'dash'}}];
   fig.yaxis.range=[0,Math.max(11,...items.map(v=>v.total_w*1100))];
   fig.annotations=[{xref:'paper',x:.02,y:8,text:'8 mW review line',xanchor:'left',yshift:12,
     bgcolor:'white',font:{color:'#9c3b36',size:11},showarrow:false}];
   rows('trial-heat',items.map((r,i)=>[names[keys[i]],money(r.total_w),fmt(r.per_pixel_uw,1),
    money(r.headroom_w),fmt(r.positive_transitions_per_s/1e6,2)]));
   rows('trial-parts',Object.entries(costs).map(([key,name])=>[name,...items.map(v=>fmt(v.parts[key]*1e6,2))]));
   $('study-headroom').textContent='Guarded candidate · '+money(items[0].total_w)+' mW · '+
     fmt(items[0].per_pixel_uw,1)+' µW per pixel · '+money(Math.abs(items[0].headroom_w))+' mW '+
     (items[0].headroom_w>=0?'below':'over')+' the provisional tile objective.';
   await plot('study-cost',traces,fig);
   window.QPIX_TRIAL_HEAT={k,stress,active,pf,items};
 }
 async function aperture(){
   const name=$('scope-temp').value;
   const s=src.traces[name],t=src.traces.time_ns;
   const labels=['CSA (mV)','Δ pickup (mV)','EVAL','CAPTURE','HELD','EVENT','PHASE','EN'];
   const cuts=[1,.696,.515,.431,.347,.263,.179,.095,.011];
   const built=layout('Receiver at the far end · '+(name==='room'?'298 K':'77 K'),'Time (ns)','');
   built.margin={t:53,l:89,r:12,b:65};built.showlegend=false;built.hovermode='x unified';
   const axis=(i)=>({domain:[cuts[i+1]+.013,cuts[i]],fixedrange:false,zeroline:false,
       gridcolor:'#e7edef',range:i===0?[880,955]:i===1?[-2.6,2.6]:[-.15,1.99],showticklabels:i<2,
       tickfont:{size:10},nticks:i===0?5:3});
   built.annotations=[];
   const trace=[];
   for(let i=0;i<labels.length;i++){
     const suffix=i?String(i+1):'';
     built['yaxis'+suffix]=axis(i);
     built.annotations.push({xref:'paper',yref:'paper',x:0,y:(cuts[i]+cuts[i+1])/2,
        text:labels[i],showarrow:false,xanchor:'right',xshift:i<2?-31:-5,
        textangle:i<2?-90:0,font:{size:10,color:'#203744'}});
     const data=i===0?s.CSA_OUT:i===1?s.delta_mv:s[labels[i]].map(v=>v/1000);
     trace.push({name:labels[i],type:'scatter',x:t,y:data,yaxis:'y'+suffix,mode:'lines',
       line:{width:i<2?1.5:1.35,color:colors[[0,4,1,3,0,2,1,4][i]],simplify:false},
       hovertemplate:labels[i]+' %{y:.3f}<extra></extra>'});
   }
   built.xaxis.anchor='y8';built.xaxis.range=$('scope-window').value==='first'?[1315,1345]:
      $('scope-window').value==='inject'?[444,738]:[0,2620];
   built.shapes=[{type:'rect',xref:'x',yref:'paper',x0:1250,x1:1451,y0:0,y1:1,layer:'below',
    fillcolor:'rgba(212,158,62,.10)',line:{width:0}},{type:'line',xref:'x',yref:'y',x0:0,x1:2620,y0:905,y1:905,
    line:{width:1.1,dash:'dot',color:'#8c4b2a'}}];
   await plot('study-scope',trace,built);
 }
 async function csa(){
   const load=+$('csa-load').value, k=$('csa-stat').value;
   const stats={pm_deg:['Loop phase margin (°)',1,65],bw_hz:['Bandwidth (MHz)',1e-6,10],
    model_enc_fc:['Model ENC (fC)',1,0],peak_db:['Peaking (dB)',1,1]};
   const [text,scale,limit]=stats[k];
   const curves=[];
   for(const [temp,title,idx] of [['room','298 K',0],['cold','77 K',1]]){
     for(const [option,name,dash] of [['base','PEX','solid'],['sch','Schematic','dot'],['trim','Trim trial','dash']]){
       const rows=src.csa.rows.filter(r=>r.out_ff===load&&r.name===temp+(option==='sch'?'-schematic':'-pex')&&
         !r.light&&(option==='trim'?r.trim_ff===({1.4:30,2:20,2.5:10}[r.detector_pf]):r.trim_ff===0))
           .sort((a,b)=>a.detector_pf-b.detector_pf);
       const obj=points(rows.map(r=>r.detector_pf),rows.map(r=>r[k]*scale),title+' '+name,idx);
       obj.line.dash=dash;
       obj.marker.symbol=option==='trim'?'diamond':option==='sch'?'circle-open':'circle';
       obj.customdata=rows.map(r=>r.trim_ff);
       obj.hovertemplate='%{x} pF · %{y:.3f}<br>Added %{customdata} fF<extra>'+obj.name+'</extra>';
       curves.push(obj);
     }
   }
   const fig=layout('External loading · '+load+' fF at output','Sensor and connection (pF)',text);
   fig.xaxis.range=[1.25,6.15];fig.margin.b=132;fig.legend.y=-.27;
   if(limit)fig.shapes=[{type:'line',xref:'paper',x0:0,x1:1,y0:limit,y1:limit,line:{dash:'dot',color:'#9d502a'}}];
   await plot('study-csa',curves,fig);
 }
 async function returns(){
   const curves=[];
   for(const [k,idx] of [[298.15,0],[77,1]]){
     for(const [extra,mark,dash]of [[0,'circle','solid'],[10,'square','dash'],[20,'diamond','dot']]){
       const rows=src.return.replay.rows.filter(r=>r.temperature_k===k&&r.local_extra===extra);
       const line=points(rows.map(r=>r.fanout),rows.map(r=>r.max_error_mv),model(k)+' · +'+extra,idx);
       line.marker.symbol=mark;line.line.dash=dash;line.hovertemplate='%{x} returns · %{y:.3f} mV<extra>'+line.name+' units</extra>';
       curves.push(line);
     }
   }
   const fig=layout('Extracted return follower · added MIM units','Simultaneous channels','Peak |DUMMY − 0.9 V| (mV)');
   fig.margin.b=125;fig.legend.y=-.25;fig.xaxis.tickvals=[1,4,8,16];
   fig.shapes=[{type:'line',xref:'paper',x0:0,x1:1,y0:2,y1:2,line:{dash:'dot',color:'#9d502a'}}];
   await plot('study-return',curves,fig);
 }
 for(const id of ['trial-temp','trial-traffic','trial-pf','trial-cap'])ctl(id,heat);
 for(const id of ['scope-temp','scope-window'])ctl(id,aperture);
 for(const id of ['csa-load','csa-stat'])ctl(id,csa);
 const provenance=Object.fromEntries(Object.entries(src).filter(([k])=>k!=='traces').map(([k,v])=>
     [k,k==='physical'?{stream:v.plan.hashes,frame:v.frame.source_sha256,checks:v.audit,rails:v.rails,
          alternatives:Object.fromEntries(Object.entries(v.variants).map(([name,alt])=>
            [name,{stream:alt.hashes,frame:alt.frame.source_sha256,checks:alt.audit}]))}:
         k==='logic'?{formal:v.formal,blocks:v.blocks,inputs:v.rtl.sha256,
           tile:v.tile.inputs,boundary:v.boundary}:k==='csa'?v.receipts:
         k==='tree'?{sources:v.original.sources,models:v.original.models,clock:v.source}:
         k==='transport'?{base:v.hashes,four_pairs:v.four_pairs.hashes}:
         k==='return'?v.replay.runs:k==='witness'?v.origin:v.map(row=>row.source)]));
 $('study-records').textContent=JSON.stringify(provenance,null,2);
 await Promise.all([heat(),aperture(),csa(),returns()]);
};
