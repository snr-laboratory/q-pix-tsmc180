'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async()=>{
 const $=n=>document.getElementById(n);
 const {native:physical,repeat,fillrc,track,rcc,mapping}=window.QPIX_ISOLATION;
 const fmt=n=>n.toLocaleString('en-US');
 function row(table,values){
   const tr=$(table).insertRow();
   for(const v of values)tr.insertCell().textContent=v;
 }
 const checks={
    'epoch.safety':'Divider phase, sampling cadence, quiet slot, final sample and drain interlocks',
    'epoch.cover':'Example starts after SYNC and a late marker that raises the alert',
    'release.release':'Configuration remains stable during countdown and the reset release follows expiry',
    'release.witness':'Transfers with the minimum 1,024-cycle wait and with a longer wait',
    'link.hold':'Serializer state stays fixed on hold, dequeue is blocked and capacity arithmetic is correct',
    'link.spy':'Spy enables and strobe remain stable during a quiet slot',
    'link.cover':'A held, driven one and subsequent resumption of transmission'
 };
 for(const test of mapping.formal){
   const count=test.traces.length;
   row('sby-runs',[test.group+'.sby',test.task,checks[test.group+'.'+test.task],
      count?count+(count===1?' trace':' traces'):'Proved']);
 }
 const control=mapping.control;
 $('logic-replay').textContent='Verilator checked '+control.frame_count+' configuration frames, including '+
     control.frames_rejected+' intentional rejections, and '+fmt(control.master_edges_checked)+
     ' master clock edges across '+control.active_epochs.length+' acquisition and drain sequences.';
 $('logic-proofs').textContent=JSON.stringify({formal:mapping.formal,verilator:mapping.tool,
    controller:control,fifo_replay:mapping.flow,figure_input:mapping.reference},null,2);
 for(const {identity:m} of Object.values(mapping.rows)){
   row('mapped-logic',[m.top,fmt(m.registers),fmt(m.gates),fmt(m.instances),'Both identical']);
 }
 $('logic-identity').textContent=JSON.stringify(mapping.rows,null,2);
 const old=fillrc.routing,fresh=rcc.routing;
 const sum=(list,fn)=>Object.values(list).reduce((total,item)=>total+fn(item),0);
 for(const [name,get] of [
    ['Coupling capacitors',r=>r.couplings],
    ['Resistors on the four grids',r=>sum(r.supply,x=>x.resistors)],
    ['Supply connection points',r=>r.charge.terminals],
    ['Recognized MIM devices',r=>sum(r.charge.all_mim,n=>n)],
    ['Signal conductors compared',r=>r.selected]
 ]){
   const a=get(old),b=get(fresh);
   row('rc-counts',[name,fmt(a),fmt(b),(b>a?'+':'')+fmt(b-a)]);
 }
 const delta=rcc.delta;
 function small(v){return v===0?'0':v.toPrecision(3)}
 for(const data of [
    ['Input wiring','Pad, SUM and combined load · 64 inputs',small(delta.input_ff*1e3)+' aF'],
    ['Signal paths','14 readings per channel',small(delta.signal_ohm)+' Ω'],
    ['Replenisher','6 mutual capacitances per channel','0 aF'],
    ['Reference wiring','5 shared nets',small(delta.reference_ff*1e3)+' aF'],
    ['Supply grid','4 rails × 2 feeds × 64 receivers',small(delta.rail_ohm*1e9)+' nΩ'],
    ['Rail capacitance','Ground and mutual terms',small(delta.rail_pf*1e6)+' aF']
 ])row('rc-limits',data);
 $('rc-ratio').textContent=small(delta.rail_ppm)+' parts per million';
 const {pdb,fmt:format}=rcc.stages;
 $('rc-logs').textContent='Calibre xRC reported '+pdb.warnings+' warnings in extraction, '+
    format.warnings+' in formatting and zero errors in either stage. The formatter reported '+
    fmt(format.total)+' networks, including '+fmt(format.degenerate)+' degenerate nets and '+format.error+' error nets.';
 $('rc-detail').textContent=JSON.stringify({input:rcc.request,match:rcc.lvs,output:fresh.files,
    stages:rcc.stages,differences:delta,steering:rcc.survey.distribution,
    by_rail:{original:old.charge,repeat:fresh.charge}},null,2);
 const replay=repeat.comparison;
 for(const [name,check] of [['Assembly CDL',physical.lvs],['Project CDL + library',replay.lvs]]){
   row('run-compare',[name,check.overall_result,...['ports','nets','instances'].map(k=>fmt(check['matched_'+k].layout)),
     check.property_error_count]);
 }
 for(const [name,v] of Object.entries(repeat.source.sheets)){
   const c=v.counts;
   row('sheet-results',[name.toLowerCase()+'.sch',v.ports,c.instances,fmt(c.contacts),
        c.antenna?c.antenna+' diodes and '+c.arrays+' MIM arrays':'—']);
 }
 for(const r of track.runs){
   const n=r.native,mins=Math.round(n.elapsed_s/60);
   row('track-check',[r.inputs.temp_k===77?'77 K (fit)':'298.15 K',
      n.request.threads+' / '+n.actual_threads,Math.floor(mins/60)+' h '+mins%60+' min',
      fmt(r.points),r.detector.operations,r.serial.stats.lost]);
 }
 $('method-proof').textContent=JSON.stringify({cadence:physical.oa.translator,calibre:physical.lvs.calibre_version,
     qpix_gds:physical.qpix,combined_gds:physical.field.output_sha256,reference_gds:physical.oa.control,
     original_cdl:physical.cdl,local_cdl:repeat.source.cdl,rules:physical.rules,
     charge_extraction:fillrc.request.hashes,master_counts:physical.oa.libraries,
     project_views:physical.oa.cells,rerun_lvs:replay.lvs,rerun_bond:replay.bond},null,2);
 const cell=$('method-cell'),pin=$('method-pin'),viewer=$('pin-view');
 const dataset=window.QPIX_DIE;
 const proofs={}, extraction={};
 for(const n of [167,196]){
   const q=dataset['mask'+n], rc=dataset['rc'+n], src=q.source, a=q.oa;
   const delta=rc.comparison;
   const name=n===167?'Factory':'Project';
   row('die-compare',[name,q.lvs.overall_result,...['ports','nets','instances'].map(k=>fmt(q.lvs['matched_'+k].layout)),
       q.lvs.property_error_count,fmt(q.continuity.points)]);
   row('die-sheets',[src.top+'.sch',1+Object.keys(src.hierarchy.sheets).length,src.calls,fmt(src.connections),
       fmt(a.port_count),a.equal.xor_nm2+' nm²']);
   row('native-deltas',[name,fmt(delta.inputs.samples),small(delta.inputs.max_delta_c_ff),small(delta.inputs.max_delta_r_ohm),
       small(delta.well.max_delta_ohm),small(delta.supply.max_delta_ohm)]);
   proofs[name]={layout:a.top,translator:a.translator,geometry:a.equal,masters:a.cells,supplier_checks:a.suppliers,
       netlist:src,mask:q.qpix,lvs:q.lvs,combined:q.field.output_sha256,rules:q.rules};
   extraction[name]={proof:rc.proof,files:rc.pex.files,inputs:rc.pex.request,source:rc.source,logs:rc.logs,
       input:delta.inputs,grids:delta.supply,well:{...delta.well,wiring:Object.keys(delta.well.wiring)}};
 }
 $('native-results').textContent=JSON.stringify(proofs,null,2);
 $('native-logs').textContent=JSON.stringify(extraction,null,2);
 let oa;
 const directions={input:'Input',output:'Output',inputOutput:'Bidirectional'};
 const color={input:'#245783',output:'#ae2634',inputOutput:'#48604c'};
 const form={label:'pin-layer label on child metal',metal:'metal rectangle',pin:'pin-layer rectangle'};
 function chooseDie(){
   const pick=cell.value;
   oa=dataset['mask'+$('method-die').value].oa;
   const keys=Object.keys(oa.pins).filter(k=>Object.keys(oa.pins[k]).length);
   keys.sort((a,b)=>oa.cells[a].localeCompare(oa.cells[b]));
   cell.replaceChildren(...keys.map(k=>new Option(oa.cells[k],k)));
   cell.value=keys.includes(pick)?pick:'QPIX_FRAME_TRIAL';
   return show();
 }
 function status(){
   const ports=oa.pins[cell.value],name=pin.value,v=ports[name];
   $('pin-fact').textContent=oa.cells[cell.value]+' · '+name+' · '+directions[v[3]]+
     ' on M'+v[0]+' at ('+(v[1]/1000).toFixed(3)+', '+(v[2]/1000).toFixed(3)+') µm · '+
     form[v[4]]+'. '+Object.keys(ports).length+' terminals. Stream master '+cell.value+'.';
 }
 function selected(){
   const v=oa.pins[cell.value][pin.value];
   return {x:[v[1]/1000],y:[v[2]/1000],hoverinfo:'skip',name:pin.value,showlegend:false,
       type:'scatter',mode:'markers',marker:{color:'#17191b',symbol:'circle-open',size:18,line:{width:2}}};
 }
 async function show(){
   const ports=oa.pins[cell.value];
   const keys=Object.keys(ports).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
   pin.replaceChildren(...keys.map(n=>new Option(n,n)));
   if(ports.PAD_AIN_57)pin.value='PAD_AIN_57';
   if(ports.SUM)pin.value='SUM';
   status();
   const traces=[];
   for(const [role,name]of Object.entries(directions)){
     const items=keys.filter(n=>ports[n][3]===role);
     traces.push({name:name,type:'scatter',mode:'markers',customdata:items.map(k=>[k,ports[k][0]]),
       marker:{size:8,color:color[role]},x:items.map(k=>ports[k][1]/1000),y:items.map(k=>ports[k][2]/1000),
       hovertemplate:'%{customdata[0]} · M%{customdata[1]}<br>x %{x:.3f} µm · y %{y:.3f} µm<extra>'+name+'</extra>'});
   }
   traces.push(selected());
   const axis=title=>({title:{text:title+' (µm)'},gridcolor:'#e7e7e7',zeroline:false,automargin:true});
   await Plotly.react(viewer,traces,{paper_bgcolor:'#fff',plot_bgcolor:'#fff',height:550,dragmode:'zoom',
      font:{family:'Helvetica,Arial,sans-serif',size:13,color:'#232326'},hovermode:'closest',
      legend:{orientation:'h',x:.5,xanchor:'center',y:1.08},margin:{t:80,r:26,b:60,l:70},
      xaxis:{...axis('Local x'),constrain:'domain'},yaxis:{...axis('Local y'),scaleanchor:'x',scaleratio:1}},
     {responsive:true,scrollZoom:true,displaylogo:false,toImageButtonOptions:{format:'svg'}});
 }
 function select(){
   status();const p=selected();
   return Plotly.restyle(viewer,{x:[p.x],y:[p.y],name:[pin.value]},[3]);
 }
 await chooseDie();
 $('method-die').addEventListener('change',()=>chooseDie().catch(fail));
 function fail(e){REPORT_STATUS.errors.push(String(e));$('method-error').hidden=false;$('method-error').textContent=String(e)}
 pin.addEventListener('change',()=>select().catch(fail));
 cell.addEventListener('change',()=>show().catch(fail));
 viewer.on('plotly_click',e=>{
    const name=e.points[0]?.customdata?.[0];
    if(name&&Object.hasOwn(oa.pins[cell.value],name)){pin.value=name;select().catch(fail)}
 });
 REPORT_STATUS.ready=true;
})().catch(e=>{
  REPORT_STATUS.errors.push(String(e));
  document.getElementById('method-error').hidden=false;
  document.getElementById('method-error').textContent=String(e);
});
