'use strict';
// Standalone plots share the original proof-bound samples and axis coordinates.
window.drawPhysical = async function drawPhysical(d) {
 const $=id=>document.getElementById(id);
 const unit=(v,scale=1,decimals=2)=>(v*scale).toFixed(decimals);
 const cell=(id,items)=>{
   const row=$(id).insertRow();
   for(const v of items)row.insertCell().textContent=v;
 };
 const color={a:'#146f73',b:'#d07032',c:'#3757a4',d:'#784b89',muted:'#8a9ba1',dark:'#173740'};
 const config={responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}};
 const base={font:{family:'system-ui, sans-serif',size:12,color:'#173744'},
   paper_bgcolor:'#fff',plot_bgcolor:'#f6f9fa',dragmode:'zoom',hoverlabel:{align:'left'},
   margin:{l:74,r:24,t:58,b:62},legend:{orientation:'h',x:0,y:1.06,xanchor:'left',yanchor:'bottom'}};
 const axis=text=>({title:{text,standoff:10},automargin:true,zeroline:false,gridcolor:'#dee6e9'});
 const plot=(id,series,properties)=>{
   const layout={...base,...properties};
   // Place shared axis labels below the last panel.
   if(layout.xaxis && !layout.xaxis.anchor && !layout.xaxis2){
     const bottom=Object.entries(layout).find(([key,value])=>/^yaxis\d+$/.test(key)&&value.domain?.[0]===0);
     if(bottom)layout.xaxis={...layout.xaxis,anchor:bottom[0].replace('axis','')};
   }
   return Plotly.react(id,series,layout,config);
 };
 const watch=(id,render)=>$(id).addEventListener('change',()=>render().catch(handle));
 function handle(error){
   window.REPORT_STATUS.errors.push(String(error));$('error').hidden=false;$('error').textContent=String(error);
 }
 {
 for(const v of d.tile.passive.summary.filter(r=>r.extracted)){
    const row=idle=>d.tile.loop.entries.find(t=>t.mode==='extracted'&&t.idle===idle&&t.k===v.k);
    const active=row(false),power=t=>Object.values(t.rail_uw).reduce((sum,w)=>sum+w,0);
    cell('diag-table',[v.k+' K',active.edges.rx+'/20 edges · '+active.delay_ns.map(t=>unit(t)).join('–')+' ns',
      unit(power(active))+' µW',unit(power(row(true)),1,3)+' µW',unit(v.coupon_delta_ff.mim[0])+' fF',
      unit(v.coupon_delta_ff.mom[0])+' fF',unit(v.injection_ff.WIT_SUM[0],.1)+' fC']);
 }
 {
 const entry=d.entry, cases=[];
 for(const item of entry.trials)for(const result of item.runs){
   const r=result.inputs,e=result.startup;
   const name=r.temperature+' K · '+(r.kind==='ramp'?'1 nA':'No background');
   const ticks=new Set(result.ticks);
   let burst=0;
   while(ticks.has(burst))burst++;
   cell('entry-table',[name,burst,e.first_100_end===null?'No window':unit(e.first_100_end,.1,1),
     e.training,result.ticks.filter(t=>t>=1800&&t<1901).length,e.later.map(s=>s.length).join(' / '),e.ready?'Yes':'No']);
   $('entry-choice').add(new Option(name,cases.length));
   cases.push(result);
 }
 const startup=()=>{
   const r=cases[+$('entry-choice').value],s=r.sample_v,ticks=new Set(r.ticks);
   const zoom=+$('entry-zoom').value;
   const x=Array.from({length:r.inputs.cycles},(_,i)=>.1*i);
   const sum=x.map((v,i)=>r.ticks.filter(k=>k<=i&&k>i-10).length);
   const a=(name,y,yaxis,hue,options={})=>({x,y,name,yaxis,mode:'lines',type:'scatter',
     line:{width:1.9,color:hue},hovertemplate:'%{x:.3f} µs · %{y:.5f}<extra>'+name+'</extra>',...options});
   const p=[a('SUM',s.sum,'y',color.c),a('CSA output',s.csa_out,'y',color.a),
     a('EVENT',x.map((_,i)=>Number(ticks.has(i))),'y2',color.b,{line:{shape:'hv',color:color.b,width:1.5}}),
     a('Count',sum,'y3',color.d,{line:{shape:'hv',color:color.d,width:1.6}})];
   const shapes=[{type:'rect',layer:'below',x0:0,x1:180,yref:'paper',y0:0,y1:1,
     fillcolor:'#d0dfed',opacity:.32,line:{width:0}}].concat(r.inputs.pulse_ns.map(ns=>({type:'line',
     x0:(ns-r.inputs.start_ns)*.001,x1:(ns-r.inputs.start_ns)*.001,yref:'paper',y0:0,y1:1,
     line:{color:color.b,width:1,dash:'dot'}})));
   const range=[[-1,194],[178,193.6],[189.8,192.6]][zoom];
   const ordinate={...axis('Voltage (V)'),domain:[.50,1]};
   if(zoom && r.startup.ready)ordinate.range=[.85,.948];
   return plot('entry-scope',p,{height:565,shapes,xaxis:{...axis('Time from first launch (µs)'),range},
     yaxis:ordinate,yaxis2:{...axis('EVENT'),domain:[.285,.425],range:[-.12,1.12],dtick:1},
     yaxis3:{...axis('Ones / µs'),domain:[0,.21],rangemode:'tozero'}});
 };
 $('entry-proof').textContent=JSON.stringify({...entry,trials:entry.trials.map(v=>({...v,
   runs:v.runs.map(({sample_v,...record})=>record)}))},null,2);
 watch('entry-choice',startup);watch('entry-zoom',startup);
 await startup();
 }
 {
    const a=d.aligned,q=a.ports,p=a.separation.physical;
    const groups=Object.keys(p.layer_purposes);
    $('field-separation').textContent='Readback of the aligned field found '+p.streets+
      ' clear bands, '+unit(p.width_nm,.001,0)+' µm wide, on '+groups.length+
      ' layer and purpose combinations. The test includes metal, fill, contacts, vias, poly, wells, CTM and pad openings. '+
      'All four interiors and guards match the R180 placements. The provider checks covered '+
      a.separation.native.layout.toLocaleString('en-US')+' layout and '+
      a.separation.native.schematic.toLocaleString('en-US')+' schematic inventory entries.';
    for(const [i,r] of a.link.tests.entries()){
      const k=r.cfg.key;
      cell('aligned-link',[r.cfg.k+' K',q.delays_ns[k].map(v=>unit(v,1,3)).join('–'),
        r.clocks.clkC.edges+' / '+r.clocks.clkR.edges,unit(Math.max(...r.skew_ps),1,3),
        unit(r.pairs.DATA.center_mv),unit(a.link.power.runs[i].rail_uw)]);
    }
    for(const r of q.release.rows){
       const key=r.corner,view=q.corner[key],slow=a.config.sta.cases.find(c=>c.key===key).worst_ns,
             paths=q.broad.filter(c=>c.corner===key);
       cell('aligned-corners',[view.process+' · '+view.vdd+' V · '+Math.round(view.temp_k-273.15)+' °C',
          unit(r.original_ns,1,4),unit(r.margin_ns,1,4),
          unit(Math.min(...paths.filter(t=>t.signal!=='EPOCH_N').map(t=>t.early.margin_ns)),1000,1),
          unit(Math.min(...paths.map(t=>t.late.margin_ns)),1,3),
          unit(slow.setup,1,3)+' / '+unit(slow.hold,1,3)]);
    }
    const pair=Object.values(a.bonds.rails).flatMap(x=>Object.values(x.pairs));
    $('aligned-note').textContent='The early sweep includes an unreachable release path. '+
       'Enforcing the proven 1,024-cycle holdoff gives at least '+
       unit(Math.min(...q.release.rows.map(x=>x.margin_ns)),1000,1)+
       ' ps release margin. DRAINED still crosses 70% more than once over '+
       unit(q.recross[0].cross[0].span_ps,1,1)+' ps at the −40 °C slow corner. '+
       'All 89 power bonds were included. The largest discrepancy between the independent rail solver and ten Calibre resistance pairs was '+
       unit(Math.max(...pair.map(v=>Math.abs(v.computed_ohm-v.native_ohm))),1e6,3)+' µΩ.';
    $('aligned-proof').textContent=JSON.stringify(a,null,2);
 }
 const prot=d.protection;
 const extracted=prot.screen.cases.filter(c=>c.metrics.mode==='pex');
 for(const t of extracted){
    const r=t.metrics,edge=r.gate_half_ns;
    cell('clamp-rows',[r.temperature+' K',r.rise_ns===2?'2 ns':'15 µs',unit(r.max_gate_v,1,3)+' V',
      r.peak_ma>.1?unit(r.peak_ma,1,1)+' mA':unit(r.peak_ma,1e3,2)+' µA',
      edge.length?unit(edge[1]-edge[0],1,1)+' ns':'0 ns',unit(r.idle_na,1,2)+' nA']);
 }
 const formatDelay=m=>m.delay_ns?m.delay_ns.map(v=>unit(v)).join('–')+' ns':'No transition';
 for(const set of prot.slow)for(const t of set.rows){
    const q=t.signals.q,s=t.signals.sdo;
    cell('pad-rows',[t.technology==='z'?'TPZ':'TPH',t.k+' K',t.hz/1e3+' kHz',q.count+'/8',
        formatDelay(q),s.count+'/8',formatDelay(s)]);
 }
 const clampPlot=()=>{
    const rise=Number($('clamp-slew').value),fast=rise===2;
    const rows=extracted.filter(t=>t.metrics.rise_ns===rise);
    const traces=rows.flatMap((t,i)=>['rail','gate','trigger'].map((name,j)=>({
        x:t.view.ns.map(x=>fast?x:x/1000),y:t.view[name],name:['Rail','Shunt gate','RC node'][j]+' · '+t.metrics.temperature+' K',
        type:'scatter',mode:'lines',line:{dash:i?'dash':'solid',width:2,color:[color.a,color.b,color.c][j]},
        hovertemplate:'%{x:.4g} '+(fast?'ns':'µs')+' · %{y:.3f} V<extra>%{fullData.name}</extra>'})));
    return plot('clamp-test',traces,{xaxis:axis(fast?'Time (ns)':'Time (µs)'),yaxis:axis('Voltage (V)'),
      margin:{l:70,r:20,b:66,t:92},legend:{orientation:'h',y:1.04,yanchor:'bottom'}});
 };
 watch('clamp-slew',clampPlot);
 await clampPlot();
 const pin=prot.link;
 const mode=v=>v.corner+' · '+v.rail+' V';
 for(const v of pin.slow.filter(x=>x.mode==='pex')){
   const b=v.pins;
   cell('shift-rows',[v.temperature+' K',mode(v),v.load_pf+' pF',
     unit(Math.max(...b.restored.delay_ns))+' ns',unit(Math.max(...b.pad.delay_ns))+' ns',
     unit(b.pad.high_v/v.rail,1,3),unit(Math.max(...v.release_na.map(Math.abs)))+' nA']);
 }
 for(const [i,x]of pin.link.entries()){
   const v=x.data;
   $('pin-case').add(new Option([v.mode==='pex'?'Extracted':'Schematic',v.temperature+' K',mode(v),v.clock_mhz+' MHz'].join(' · '),i));
   if(v.mode==='pex')cell('pin-rows',[v.temperature+' K',mode(v),v.clock_mhz+' MHz',
       unit(v.min_center_mv)+' mV',v.windows_ns.map(w=>w.map(t=>unit(t)).join('–')+' ns').join(', '),
       unit(v.power_uw,.001,3)+' mW',unit(v.idle_uw,1e3,2)+' nW']);
 }
 const pinPlot=()=>{
   const {wave:w,data:q}=pin.link[Number($('pin-case').value)];
   const period=1000/q.clock_mhz;
   const trace=(name,y,yaxis,color)=>({name,x:w.ns,y,yaxis,type:'scatter',mode:'lines',line:{width:1.7,color}});
   return plot('pin-line',[trace('P − N',w.mv,'y',color.a),trace('Pair feed',w.ma,'y2',color.b)],{
     yaxis:{...axis('Warm input (mV)'),domain:[.43,1]},yaxis2:{...axis('Feed (mA)'),domain:[0,.30]},
     xaxis:axis('Time (ns)'),hovermode:'x unified',
     shapes:[...[-100,100].map(y=>({type:'line',x0:0,x1:1,xref:'paper',y0:y,y1:y,line:{dash:'dot',width:1,color:color.c}})),
       ...pin.pattern.map((b,i)=>{const x=15+(5.5+i)*period;
         return {type:'line',x0:x,x1:x,yref:'paper',y0:.43,y1:1,line:{width:.8,color:'#b3c3c8'},layer:'below'};})]});
 };
 watch('pin-case',pinPlot);
 await pinPlot();
 $('protection-proof').textContent=JSON.stringify({...prot,link:{...pin,link:pin.link.map(t=>t.data)},screen:{...prot.screen,cases:prot.screen.cases.map(t=>t.metrics)}},null,2);
 {
 const versions=d.parasitics.versions,labels={base:'Original',analog:'Reinforced',filled:'With fill'};
 const pin=i=>'AIN_'+String(i).padStart(2,'0');
 const chan=Array.from({length:64},(_,i)=>i);
 const chartWires=()=>{
    const view=$('wire-metric').value;
    const [keys,caption]={
       bias:[['VCM','VTH','CSA_VPB','DAC_VPB','CMP_NBIAS'],'Resistance from the shared bias or reference contact to each device. Long paths matter when a kick at one terminal disturbs the others.'],
       single:[['AVDD','AVSS'],'Resistance from a single analog device contact to the distributed supply feeds. Each point represents a different load case.'],
       equal:[['AVDD','AVSS','DVDD','DVSS'],'Voltage per ampere of total current, distributed equally across the channel taps with local clamp connections held fixed.'],
       pad:[['pad','sum','joint'],'Capacitance with other conductors quiet. The joint input removes the two mutual contributions.'],
       input:[['PAD','SUM','steer','feedback'],'The PAD curve ends at the series resistor. The other curves start at its internal end and include the contact to the specified gate or plate. The intentional series resistance is separate.'],
       timing:[['EVAL','CAPTURE','PHASE','DUMMY'],'From the last local driver to a selected load in each channel. The propagation time also depends on driver strength and on distributed capacitance.']
    }[view];
    $('wire-explain').textContent=caption;
    const series=[];
    for(const [version,v] of Object.entries(versions)){
       for(const [i,n] of keys.entries()){
          const value=k=>view==='pad'?v.loads[k][n+'_ff']:view==='single'||view==='equal'?
             v.supply[n].examples.local_shunts[view==='single'?'single_ohm':'loads'][k]:v.ohm[n][k];
          const name=Object.keys(versions).length>1?n+' · '+labels[version]:n;
          series.push({name,type:'scatter',mode:'lines+markers',x:chan,y:chan.map(j=>value(pin(j))),
             marker:{size:5},line:{color:Object.values(color)[i],dash:({base:'dot',analog:'dash',filled:'solid'})[version]},
             hovertemplate:'AIN %{x} · %{y:.3f} '+(view==='pad'?'fF':'Ω')+'<extra>'+name+'</extra>'});
       }
    }
    return plot('pex-wires',series,{xaxis:{...axis('Channel number'),dtick:4},
       height:innerWidth<730?670:525,legend:{...base.legend,font:{size:10},itemwidth:33},margin:{...base.margin,t:112},
       yaxis:axis(view==='pad'?'Wire capacitance (fF)':'Effective resistance (Ω)'),
       shapes:[{type:'line',xref:'x',x0:31.5,x1:31.5,yref:'paper',y0:0,y1:1,line:{color:color.muted,dash:'dot'}}]});
 };
 watch('wire-metric',chartWires);
 await chartWires();
 const brief={};
 for(const [key,v]of Object.entries(versions)){
    const {loads,ohm,supply,...records}=v;
    for(const [rails,device]of Object.entries(v.charge.between_rails)){
        const name=rails.split('_')[0];
        cell('pair-load',[labels[key],rails.replace('_',' – '),unit(v.charge.pair_pf[rails]),device.two??0,
            device.three??0,unit(device.nominal_pf),unit(v.charge.ground_pf[name])]);
    }
    brief[key]={...records,summary:{}};
    for(const [rail,model] of Object.entries(supply)){
       const a=model.examples.one_label,b=model.examples.local_shunts;
       cell('pex-rails',[labels[key],rail,model.resistors.toLocaleString('en-US'),unit(a.range_ohm[3],1,3),b.anchors,
          unit(b.range_ohm[1],1,3),unit(b.range_ohm[3],1,3)]);
       brief[key].summary[rail]={nodes:model.nodes,resistors:model.resistors,max_kcl:Math.max(a.max_kcl,b.max_kcl),
          power_error:Math.max(a.max_power_error,b.max_power_error),storage_ohm:b.storage_ohm};
    }
 }
 for(const name of Object.keys(versions.base.ref_ff)){
    const masks=[versions.base,versions.analog,versions.filled];
    cell('ref-load',[name,...masks.map(a=>unit(Math.max(...Object.values(a.ohm[name])))),
        ...masks.map(a=>unit(a.ref_ff[name],.001,3))]);
 }
 const packageModel=d.parasitics.bonded;
 for(const [rail,r] of Object.entries(packageModel.rails)){
    for(const [key,v] of Object.entries(r.scenarios.ideal.loads)){
       const title={channels:'64 taps',local:'W6 alone',R:'Readout plates',C:'Control plates',clock:'Pulse generator'}[key];
       cell('bond-transfer',[rail,title,r.pads.length,unit(v.mean_ohm,1,4),unit(r.scenarios.bonded.loads[key].mean_ohm,1,4)]);
    }
 }
 $('pex-record').textContent=JSON.stringify({brief,packageModel,load:d.parasitics.admittance},null,2);
 }
 {
 const {network,timing}=d.delivery;
 for(const item of timing){
    const h=item.timing,p=item.power;
    cell('pulse-table',[item.inputs.temp_k+' K',h.phase_ns.map(x=>unit(x,1,4)).join('–'),
       unit(h.minimum_guard_ns,1,3),unit(h.max_skew_ps),unit(h.worst_edge_ns,1,3),
       unit(h.common_delay_ns,1,3),unit(h.center_residual_ns,1,3),unit(p.supply_uw),unit(p.boundary_uw),unit(p.included_uw,1/64)]);
 }
 const deliveryPlots=async()=>{
    const item=timing[Number($('tree-choice').value)];
    const {wave,timing:q}=item;
    const hues=[color.dark,color.d,color.b,color.c,color.a,'#9e4056'];
    const stages=['LAUNCH','REF_IN','ROOT_EVAL','BANKW_EVAL','W7_EVAL'];
    const controls=['AIN_63_EVAL','AIN_63_CAPTURE','AIN_63_PHASE'];
    const names=['Launch','Generator input','Common','West','Local','EVAL','CAPTURE','PHASE'];
    const taps=stages.concat(controls).map((v,i)=>({x:wave.ns.map(t=>t-item.inputs.launch_ns-300),y:wave[v],name:names[i],
       type:'scatter',mode:'lines',yaxis:i<5?'y':'y2',
       line:{color:hues[i<5?i:[4,1,2][i-5]],width:1.85,dash:i<5?'dot':'solid'},
       hovertemplate:'%{x:.4f} ns · %{y:.3f} V<extra>'+names[i]+'</extra>'}));
    const legend={...base.legend,font:{size:11}};
    await plot('tree-edges',taps,{xaxis:{...axis('Time after launch (ns)'),range:[-1.2,21]},
       yaxis:{...axis('Stages (V)'),range:[-.17,2.02],domain:[.57,1]},
       yaxis2:{...axis('AIN 63 (V)'),range:[-.17,2.02],domain:[0,.43]},height:555,
       margin:{...base.margin,t:105},legend});
    const channels=q.mean_edges_ns.map((a,j)=>j);
    const traces=['EVAL ↑','CAPTURE ↑','CAPTURE ↓','EVAL ↓','PHASE ↑','PHASE ↓'].map((name,i)=>{
       const center=q.mean_edges_ns.reduce((S,v)=>S+v[i],0)/64;
       return {x:channels,y:q.mean_edges_ns.map(v=>1000*(v[i]-center)),customdata:q.mean_edges_ns.map(v=>v[i]),
          name,type:'scatter',mode:'lines+markers',marker:{size:5,color:hues[i]},line:{color:hues[i],width:1.5},
          hovertemplate:'AIN %{x} · %{y:.1f} ps<br>Arrival %{customdata:.4f} ns<extra>'+name+'</extra>'};
    });
    await plot('tree-spread',traces,{xaxis:{...axis('Channel number'),dtick:4},yaxis:axis('Relative arrival (ps)'),
        height:390,margin:{...base.margin,t:90},legend});
 };
 watch('tree-choice',deliveryPlots);
 await deliveryPlots();
 $('tree-proof').textContent=JSON.stringify({network,timing:timing.map(({wave,...r})=>r)},null,2);
 }
 {
 const study=d.receiver;
 for(const r of study.tests){
   const q=r.inputs,edge=r.channels[1],idle=!q.active.length;
   const quiet=Math.max(...r.channels.filter(n=>!n.active).map(n=>n.displacement.CSA_OUT.worst_mv));
   const extra=r.channels.filter(c=>!c.active&&c.ticks.length).map(c=>c.name.slice(-2)+' @ '+c.ticks.join(','));
   cell('pad-to-core-table',[q.temp_k+' K',q.threshold_mv,idle?'Quiet':q.step_ps===100?'Tight':'Pulse',unit(q.currents_a.REPL,1e9,1),
    edge.ticks.join(', ')||'—',extra.join(' · ')||'None',unit(edge.displacement.CSA_OUT.worst_mv),unit(quiet),
    unit(r.peak_delta_mv),unit(r.power.included_uw)]);
 }
 const padsToCore=()=>{
   const mode=Number($('field-mode').value);
   const temp=$('field-temp');
   temp.disabled=mode>=2;
   if(temp.disabled)temp.value='0';
   const r=study.tests[2*mode+Number(temp.value)];
   const q=r.inputs,w=r.wave,at=q.delay_ns,edge=r.channels[1],arrival=r.timing.arrival;
   const extra=r.channels.filter(c=>!c.active&&c.ticks.length).map(c=>c.name+' at tick '+c.ticks.join(', '));
   $('arrival-text').textContent='AIN_57 · '+edge.ticks.length+' returns. '+
       (extra.length?'Additional returns on '+extra.join(' and ')+'. ':'No other channel fired. ')+
       'Peak swing '+unit(edge.displacement.CSA_OUT.worst_mv)+' mV. '+
       (arrival?'Readout transitions fell '+arrival.after_clock_ns.map(v=>unit(v)).join('–')+
       ' ns after MCLK in the estimated 1.683–21.691 ns window.':'No readout edge in the quiet control.');
   const trace=(name,x,y,axisIndex,hue,group,nameLegend=true)=>({
     x,y,name,legendgroup:group,showlegend:nameLegend,yaxis:axisIndex===1?'y':'y'+axisIndex,type:'scatter',
     mode:'lines',line:{color:hue,width:1.65},hovertemplate:'%{x:.3f} ns · %{y:.4g}<extra>'+name+'</extra>'});
   const signal=(n,scale)=>w[n].map(v=>(v-w[n][0])*scale);
   const lines=[trace('Pad current',[0,at,at+1,at+200,at+201,q.stop_ns],(q.active.length?[0,0,16,16,0,0]:[0,0,0,0,0,0]),1,color.b,'drive'),
        trace('CSA 57',w.ns,signal('CSA_OUT_1',1e3),2,color.a,'csa')];
   for(const [j,h]of [[0,color.b],[2,color.c],[3,color.d]]){
      lines.push(trace('Quiet '+(56+j),w.ns,signal('CSA_OUT_'+j,1e3),3,h,'q'+j));
   }
   for(const [n,h]of [['SUM',color.c],['PAD',color.a],['DUMMY',color.b],['VTH',color.d],['VCM',color.dark]]){
      lines.push(trace(n,w.ns,signal(n+'_1',1e3),4,h,n));
   }
   lines.push(trace('DVSS − AVSS',w.ns,w.DVSS.map((v,i)=>1e3*(v-w.AVSS[i])),4,'#a03b44','ground'));
   const labels=['EVAL','CAPTURE','PHASE','EN 57','EVENT 57','Readout 57','EVENT 58','EVENT 59'];
   ['EVAL_1','CAPTURE_1','PHASE_1','EN_1','EVENT_1','RX1_0','EVENT_2','EVENT_3'].forEach((n,i)=>{
      lines.push(trace(labels[i],w.ns,w[n].map(v=>v+2.5*(labels.length-1-i)),5,
         [color.a,color.c,color.b,color.d,color.dark,color.a,color.c,color.d][i],n,false));
   });
   return plot('pad-to-core',lines,{height:995,xaxis:axis('Time (ns)'),legend:{...base.legend,font:{size:10}},
       margin:{l:84,r:19,b:65,t:118},yaxis:{...axis('Pad (nA)'),domain:[.91,1],range:[-1.5,19]},
       yaxis2:{...axis('CSA (mV)'),domain:[.71,.88]},yaxis3:{...axis('Quiet (mV)'),domain:[.55,.68]},
       yaxis4:{...axis('Node (mV)'),domain:[.38,.52]},yaxis5:{domain:[0,.345],tickmode:'array',
         tickvals:labels.map((_,i)=>.9+2.5*(labels.length-1-i)),ticktext:labels,range:[-.35,19.8],automargin:true,
         gridcolor:'#dee6e9'},hovermode:'closest'});
 };
 watch('field-mode',padsToCore);
 watch('field-temp',padsToCore);
 await padsToCore();
 $('receiver-proof').textContent=JSON.stringify({network:study.network,tests:study.tests.map(({wave,...v})=>v)},null,2);
 }
 {
 const c=d.continuous;
 const cables=d.cables;
 const lineLabel=c=>(c.k===77?'77 K':c.corner+' · '+Math.round(c.k-273.15)+' °C · '+c.rail+' V')+' · '+(c.through?'Warm load':'Local load')+' · '+
      (c.spies?'All pairs':c.pattern==='event'?'Event':'DATA');
 for(const [j,row]of cables.tests.entries()){
   const r=row.cfg,inputs=row.clocks.clkR,energy=row.power;
   const rail=o=>o.rails.a.power_uw+o.rails.d.power_uw;
   $('line-mode').add(new Option(lineLabel(r),String(j)));
   cell('line-numbers',[lineLabel(r),inputs.edges+' / '+row.expected_edges,
       unit(Math.max(...row.skew_ps.map(Math.abs)),1,3),inputs.duty.map(v=>unit(v,100)).join('–'),
       unit(Math.min(...Object.values(row.pairs).filter(v=>v.bits).map(q=>q.center_mv))),
       unit(rail(energy.after)),unit(rail(energy.send),.001,4),unit(energy.send.term_uw,.001,4)]);
 }
 const packetView=()=>{
   const r=cables.packets[+$('wire-temp').value].burst,s=r.provenance.case,w=r.wave;
   const t=r.kept.map((v,i)=>s.first_ns+s.flight_ns+(i+.5)*s.period_ns).filter((_,i)=>r.kept[i]);
   const m=r.samples_mv.filter((_,i)=>r.kept[i]);
   const seg=(name,key,yaxis,multiplier,c)=>({type:'scatter',name,x:w.ns,y:w[key].map(v=>v*multiplier),yaxis,
     mode:'lines',line:{color:c,width:1.4},hovertemplate:'%{x:.3f} ns · %{y:.3f}<extra>'+name+'</extra>'});
   const lines=[seg('Bit','cmd','y',1,color.c),seg('TX_ON','en','y',1,color.d),
     seg('At far end','data','y2',1000,color.a),
     {x:t,y:m,yaxis:'y2',type:'scatter',mode:'markers',name:'Accepted slots',marker:{color:color.b,size:4},
      hovertemplate:'%{x:.2f} ns · %{y:.2f} mV<extra>Sample</extra>'},seg('Drive current','amps','y3',1000,color.b)];
   return plot('wire-scope',lines,{height:620,xaxis:axis('Time (ns)'),margin:{...base.margin,t:130},
      yaxis:{...axis('Control (V)'),domain:[.75,1]},yaxis2:{...axis('Far end (mV)'),domain:[.35,.7]},
      yaxis3:{...axis('Supply (mA)'),domain:[0,.30]},
      shapes:[[65,168],[170,273]].map(([i,j])=>({type:'rect',layer:'below',yref:'paper',
          x0:t[i]-12.5,x1:t[j]+12.5,y0:0,y1:1,fillcolor:color.c,opacity:.08,line:{width:0}}))});
 };
 watch('wire-temp',packetView);
 await packetView();
 const atLine=async()=>{
   const row=cables.tests[+$('line-mode').value],w=row.wave;
   const line=(n,name,yaxis,c,m=1)=>({x:w.ns,y:w[n].map(v=>v*m),name,mode:'lines',yaxis,type:'scatter',
      line:{color:c,width:1.4},hovertemplate:'%{x:.3f} ns · %{y:.4f}<extra>'+name+'</extra>'});
   const keys=['DATA','SPY_A','SPY_B','SPY_CLK'],hues=[color.c,color.b,color.a,color.d];
   const traces=[line('clk_diff','MCLK ±','y',color.a,1000),line('S_MCLK_RX','Receiver','y2',color.a),
     line('clkC','Controller','y2',color.c),line('clkR','Readout','y2',color.b),
     line('cmd','DATA bit','y3',color.c),line('enable','Enable','y3',color.d),
     ...keys.map((k,i)=>line(k,k,'y4',hues[i],1000)),line('i_d','Digital draw','y5',color.dark,1000)];
   await plot('line-scope',traces,{height:800,xaxis:axis('Time (ns)'),margin:{...base.margin,t:155},
     yaxis:{...axis('Tap (mV)'),domain:[.85,1]},yaxis2:{...axis('Clock (V)'),domain:[.65,.81]},
     yaxis3:{...axis('Logic (V)'),domain:[.45,.61]},yaxis4:{...axis('Far (mV)'),domain:[.2,.41]},
     yaxis5:{...axis('Draw (mA)'),domain:[0,.16]}});
   const eye=[];
   keys.forEach((k,i)=>{
     const s=row.pairs[k];
     if(!s.bits)return;
     eye.push({type:'scatter',x:s.eye_mv.map((v,j)=>j*.05),y:s.eye_mv,mode:'lines',name:k,
      line:{color:hues[i],width:2},hovertemplate:'%{x:.2f} ns · %{y:.2f} mV<extra>'+k+'</extra>'});
   });
   await plot('line-eye',eye,{xaxis:axis('Phase after cable delay (ns)'),yaxis:axis('Worst signed level (mV)'),
     shapes:[{type:'line',x0:0,x1:25,y0:100,y1:100,line:{dash:'dot',color:color.dark}},
       {type:'line',x0:12.5,x1:12.5,yref:'paper',y0:0,y1:1,line:{color:color.muted,dash:'dash'}}]});
 };
 watch('line-mode',atLine);
 await atLine();
 $('cable-record').textContent=JSON.stringify({...cables,packets:cables.packets.map(({short,burst:{wave,...burst}})=>({short,burst})),tests:cables.tests.map(({wave,...r})=>r)},null,2);
 const budget=d.tuning.power;
 const heatNames={analog:'Analog pixels',capture:'Latches and control',follower:'Local returns',reference:'Bias and references',
     clock:'Phase generator and tree',control:'Controller',readout:'FIFO and encoder',repeat:'Digital repeaters',
     interfaces:'MCLK and parked outputs',clamps:'Power clamps',allowance:'Other I/O and test reserve',
     activity:'Increment from activity',termination:'Cold termination'};
 const heat=()=>{
    const v=budget.cost[+$('heat-temp').value],w=$('heat-state').value;
    const dc=d.inputstudy.rows[+$('heat-temp').value].estimate;
    const activity={normal:v.normal_uw-v.idle_uw,offset:v.normal_uw-v.idle_uw+dc.extra_uw,idle:0,
        send:v.transmit_increment_uw,spy:v.all_increment_uw}[w];
    const parts={...v.power_uw,activity,termination:$('heat-end').value==='1'?v.termination_uw:0};
    const total=Object.values(parts).reduce((a,b)=>a+b,0);
    $('heat-summary').textContent=unit(total,.001,3)+' mW for 64 channels · '+unit(total/64,1,1)+' µW per channel · '+
       unit(Math.abs(total-8000),.001)+' mW '+(total<=8000?'below':'above')+' the average-power objective.';
    const items=Object.entries(parts).sort((a,b)=>a[1]-b[1]);
    return plot('field-heat',[{x:items.map(v=>v[1]),y:items.map(v=>heatNames[v[0]]),type:'bar',orientation:'h',
      marker:{color:items.map(([k,v])=>k==='clock'?color.b:k==='termination'?color.d:k==='activity'?color.c:color.a)},
      hovertemplate:'%{y} · %{x:.3f} µW<extra></extra>'}],
      {height:535,margin:{...base.margin,t:16},xaxis:{...axis('Total power (µW)'),rangemode:'tozero'},
       yaxis:{automargin:true,tickfont:{size:11}}});
 };
 for(const key of ['heat-temp','heat-state','heat-end'])watch(key,heat);
 await heat();
 const charges=[];
 budget.cost.forEach((a,i)=>{
   const v=a.power_uw,s=budget.meters[i?'qcb':'qwb'].channels[1].meter.cycles_fc;
   cell('power-table',[a.k+' K',...[v.analog,v.capture,v.follower,v.reference,v.clock,a.digital_uw,
        a.idle_uw,a.normal_uw].map(y=>unit(y,1,1))]);
   const fc=a.plate_packets_fc;
   cell('meter-table',[a.k+' K',fc.length,[Math.min(...fc),Math.max(...fc)].map(v=>unit(v,1,4)).join('–'),
     unit(a.charge_fc,1,4),unit(a.electrons,1,0),unit(a.leak_time_s)+' s',unit(a.return_pj,1,3)]);
   const t=s.map((v,j)=>j);
   charges.push({x:t,y:s,mode:'markers',name:a.k+' K · per tick',type:'scatter',
     marker:{color:i?color.b:color.a,size:9,symbol:i?'diamond-open':'circle'},
     hovertemplate:'Tick %{x} · %{y:.5f} fC<extra>%{fullData.name}</extra>'});
   charges.push({x:[-1,...t],y:[0,...s.map((v,j)=>s.slice(0,j+1).reduce((w,t)=>w+t,0))],
     yaxis:'y2',line:{shape:'hv',color:i?color.b:color.a},mode:'lines',name:a.k+' K · total',
     hovertemplate:'Through tick %{x} · %{y:.4f} fC<extra>%{fullData.name}</extra>'});
 });
 await plot('packet-meter',charges,{height:540,margin:{...base.margin,t:123},xaxis:{...axis('Sample tick'),dtick:1},
    yaxis:{...axis('Packet (fC)'),domain:[.55,1]},yaxis2:{...axis('Total (fC)'),domain:[0,.46]},
    shapes:[{type:'line',xref:'paper',x0:0,x1:1,yref:'y2',y0:3.2,y1:3.2,line:{dash:'dot',color:color.dark}}]});
 $('thermal-record').textContent=JSON.stringify({...budget,meters:Object.fromEntries(
   Object.entries(budget.meters).map(([k,{wave,...data}])=>[k,data]))},null,2);
 const gainSeries=[],offCurves=[];
 d.inputstudy.rows.forEach((r,i)=>{
    const v=r.ac.results.decision,a=r.ac,n=r.dc,rate=r.estimate,c=i?color.b:color.a;
    const [idle,after]=r.live;
    const returned=after.packets_fc.reduce((x,y)=>x+y,0)/after.packets_fc.length;
    cell('off-running',[r.k+' K',...[idle.held_fa,idle.average_fa,after.average_fa].map(q=>unit(-q,1,5)),
       unit(r.cost.charge_fc,1,5),unit(returned,1,5),unit(returned/r.cost.charge_fc-1,100,3)]);
    cell('series-table',[r.k+' K',unit(a.resistor_ohm),unit(v.plateau_mv_fc),unit(v.hz_3db,1e-6),
      unit(v.rms_uv),unit(v.enc_fc,1,4),unit(v.electrons,1,1)]);
    cell('off-table',[r.k+' K',...[n.n_bulk_fa,n.p_bulk_fa,n.branch_fa,n.signal_fa,r.total_fa].map(t=>unit(-t,1,3)),
      unit(rate.seconds,1e3,1)+' ms',unit(rate.tile_hz,1,0)+' /s',unit(rate.duty,100,3)+'%',unit(rate.extra_uw)+' µW']);
    const x=a.frequency.map(f=>f/1e6);
    const curve=(y,yaxis,label,dash)=>({type:'scatter',x,y,yaxis,mode:'lines',name:r.k+' K · '+label,
      line:{color:c,width:2,dash},hovertemplate:'%{x:.3f} MHz · %{y:.3f}<extra>%{fullData.name}</extra>'});
    gainSeries.push(curve(v.gain_mv_fc,'y','mV/fC','solid'),
                    curve(v.response_v_v.map(q=>q*a.thermal_nv_rt_hz),'y2','nV/√Hz','dash'));
    const sweep=r.off.cases.filter(s=>s.gmin_s===1e-20&&!s.delta_dummy_mv).sort((u,v)=>u.delta_sum_mv-v.delta_sum_mv);
    for(const key of ['sig','tied']){
      offCurves.push({type:'scatter',x:sweep.map(s=>s.delta_sum_mv),y:sweep.map(s=>-s.fa[key]),
        name:r.k+' K · '+(key==='tied'?'NMOS replica':'Switch net'),mode:'lines+markers',
        line:{color:c,dash:key==='tied'?'dot':'solid'},marker:{symbol:i?'diamond-open':'circle',size:7},
        hovertemplate:'SUM shift %{x} mV · %{y:.4f} fA<extra>%{fullData.name}</extra>'});
    }
 });
 await plot('off-bias',offCurves,{height:405,xaxis:axis('SUM offset from operating point (mV)'),
   yaxis:axis('Current entering SUM (fA)'),margin:{...base.margin,t:112}});
 await plot('series-gain',gainSeries,{height:525,xaxis:{...axis('Frequency (MHz)'),type:'log'},
   yaxis:{...axis('Gain (mV/fC)'),domain:[.56,1]},yaxis2:{...axis('Noise (nV/√Hz)'),domain:[0,.44]},
   margin:{...base.margin,t:105}});
 $('off-record').textContent=JSON.stringify(d.inputstudy,null,2);
 const lineFit=d.linefit;
 const normalRows=lineFit.rows.filter(x=>!x.h.load_ohm);
 const cableName=r=>r.h.thermal===77?'77 K':r.h.original.case.corner+' · '+
      Math.round(r.h.thermal-273.15)+' °C · '+r.h.rail+' V';
 const resistance=r=>r.h.resistor_ohm+' Ω';
 const keys=[...new Set(normalRows.map(r=>r.h.original.case.key))];
 const member=(k,p,s)=>normalRows.find(v=>v.h.original.case.key===k&&v.h.profile.name===p&&v.h.resistor_ohm===s);
 for(const k of keys){
    const control=member(k,'reference',47);
    $('loss-case').add(new Option(cableName(control),k));
    const z=member(k,'high',47);
    cell('loss-values',[cableName(control),...['reference','mild','high'].map(n=>unit(member(k,n,47).center_mv)),
        unit(member(k,'high',22).center_mv),unit(member(k,'high',0).center_mv),unit(z.supply_uw,.001,3)]);
 }
 $('loss-case').value='wc';
 const warmOptions=lineFit.rows.filter(r=>r.name.startsWith('wc-high-')&&r.h.resistor_ohm>0);
 for(const r of warmOptions){
    cell('warm-values',[resistance(r),(r.h.load_ohm||50)+' Ω',unit(r.h.idle_target_mv||25,1,0),
          unit(r.center_mv),unit(r.eye_mv[350]),unit(r.eye_mv[400]),unit(r.idle_mv[0]),
          unit(r.supply_uw,.001,3),unit(r.peak_ma)]);
 }
 const lossPlot=async()=>{
    const k=$('loss-case').value,p=$('cable-loss').value;
    const rows=[47,22,0].map(v=>member(k,p,v)),z=rows[0];
    const series=rows.map((r,i)=>({x:r.eye_mv.map((v,j)=>j*.05),y:r.eye_mv,
        type:'scatter',mode:'lines',name:resistance(r)+' at ASIC',line:{color:[color.a,color.b,color.c][i],width:2},
        hovertemplate:'%{x:.2f} ns · %{y:.3f} mV<extra>%{fullData.name}</extra>'}));
    if(p==='high'){
      const option=lineFit.rows.find(r=>r.name===k+'-high-22-62-16');
      if(option)series.push({...series[1],y:option.eye_mv,name:'22 Ω · 62 Ω warm / 16 mV',
          line:{color:color.d,dash:'dash',width:2}});
    }
    $('loss-note').textContent='Matched-line loss at 20 MHz is '+unit(Math.max(0,z.h.analysis[3].loss_db),1,3)+
       ' dB. With 47 Ω series, minimum center '+unit(z.center_mv)+' mV and '+unit(z.supply_uw,.001,3)+' mW at the driver.';
    await plot('loss-eye',series,{height:428,margin:{...base.margin,t:94},xaxis:axis('Phase after flight (ns)'),
       yaxis:axis('Weakest signed bit (mV)'),shapes:[
         {type:'line',x0:0,x1:25,y0:100,y1:100,line:{color:color.dark,dash:'dot'}},
         {type:'line',x0:12.5,x1:12.5,yref:'paper',y0:0,y1:1,line:{color:color.muted,dash:'dash'}}]});
 };
 for(const n of ['loss-case','cable-loss'])watch(n,lossPlot);
 await lossPlot();
 const shapePlot=()=>{
    const rows=['reference','mild','high'].map(n=>member($('loss-view').value,n,47));
    const lines=rows.map((r,i)=>({x:r.wave.ns,y:r.wave.level.map(v=>v*1000),type:'scatter',mode:'lines',
       name:['Lossless','Mild','High'][i],line:{color:[color.a,color.c,color.b][i],width:1.45},
       hovertemplate:'%{x:.2f} ns · %{y:.3f} mV<extra>%{fullData.name}</extra>'}));
    return plot('loss-level',lines,{height:413,xaxis:{...axis('Time (ns)'),range:[150,550]},
       yaxis:axis('Voltage at receiver (mV)')});
 };
 watch('loss-view',shapePlot);
 await shapePlot();
 $('loss-proof').textContent=JSON.stringify({...lineFit,rows:lineFit.rows.map(({wave,eye_mv,...r})=>r)},null,2);
 const steering=d.steer;
 const fields=steering.survey.channels;
 await plot('steer-cap',[
     {name:'Enable',x:fields.map(v=>v.ain),y:fields.map(v=>v.cap_ff.en_steer*1000),mode:'lines+markers',
       type:'scatter',marker:{color:color.a,size:5},hovertemplate:'AIN %{x} · %{y:.2f} aF<extra>EN</extra>'},
     {name:'Inverted enable',x:fields.map(v=>v.ain),y:fields.map(v=>v.cap_ff.bar_steer*1000),mode:'lines+markers',
       type:'scatter',marker:{color:color.b,size:5},hovertemplate:'AIN %{x} · %{y:.2f} aF<extra>ENB</extra>'},
     {name:'Difference',x:fields.map(v=>v.ain),y:fields.map(v=>v.delta_ff*1000),yaxis:'y2',
       type:'bar',marker:{color:fields.map(v=>v.ain>=56&&v.ain<=59?color.b:color.c)},
       hovertemplate:'AIN %{x} · %{y:.2f} aF<extra>ENB − EN</extra>'}],
     {xaxis:{...axis('Input number'),dtick:4},yaxis:{...axis('Mutual C (aF)'),domain:[.53,1]},
      yaxis2:{...axis('Difference (aF)'),domain:[0,.45]},height:507,
      shapes:[{type:'line',xref:'x',yref:'paper',y0:0,y1:1,x0:31.5,x1:31.5,line:{dash:'dot',color:color.dark}}]});
 for(const row of steering.runs)for(const r of row.channels){
    const mean=n=>r.pulses.reduce((a,b)=>a+b[n],0)/r.pulses.length;
    cell('steer-table',[row.inputs.temp_k+' K',r.channel,unit(fields[r.channel].delta_ff,1e3,1),
        unit(mean('en_ns'),1,4),unit(mean('inverted_ns'),1,4),unit(mean('current_na'),1,2),
        r.pulses.length,unit(r.mean_fc,1,5),unit(r.sd_fc,1000,3)]);
 }
 const steeringTests=i=>[steering.runs[i],...steering.trials.slice(2*i,2*i+2)];
 const changes=['As extracted','Same load to AVSS','Balanced through EN'];
 for(const i of [0,1]){
    for(const [j,row] of steeringTests(i).entries()){
       cell('balance-table',[row.inputs.temp_k+' K',changes[j],...row.channels.map(c=>unit(c.mean_fc,1,4)),
         unit(row.spread_percent,1,2)+'%',row.channels.reduce((n,c)=>n+c.ticks.length,0)]);
    }
 }
 const viewSteering=()=>{
    const a=steeringTests(+$('steer-temp').value)[+$('steer-choice').value],w=a.wave;
    const stack=[];
    for(const i of [0,3]){
       for(const [n,yaxis,desc,dash] of [['command_','y','EN','solid'],['bar_','y','ENB','dash'],
           ['switch_','y2','Steering','solid'],['delivered_','y3','Current','solid']]){
          const label=(i+56)+' · '+desc;
          stack.push({name:label,x:w.ns,y:w[n+i],yaxis,type:'scatter',mode:'lines',
             line:{width:1.65,color:i?color.b:color.a,dash},
             hovertemplate:'%{x:.4f} ns · %{y:.4f}<extra>'+label+'</extra>'});
       }
    }
    return plot('steer-detail',stack,{height:684,margin:{...base.margin,t:122},
       xaxis:{...axis('Time after start (ns)'),range:[430,442]},yaxis:{...axis('Logic (V)'),domain:[.755,1]},
       yaxis2:{...axis('Node (V)'),domain:[.42,.71]},yaxis3:{...axis('Flow (nA)'),domain:[0,.37]}});
 };
 watch('steer-temp',viewSteering);
 watch('steer-choice',viewSteering);
 await viewSteering();
 $('steer-proof').textContent=JSON.stringify({...steering,runs:steering.runs.map(({wave,...a})=>a),
     trials:steering.trials.map(({wave,...a})=>a)},null,2);
 const fill=d.registration,registration=fill.registration;
 const fieldSelect=$('fill-ain');
 for(const channel of fields)fieldSelect.add(new Option((channel.ain<32?'East':'West')+' · AIN '+channel.ain,channel.ain));
 fieldSelect.value='59';
 const localFill=()=>{
   const pin=+fieldSelect.value;
   const origin=fill.assignment[pin],tiles=fill.motifs[origin];
   const alike=fill.assignment.filter(t=>t===origin).length;
   const trace=[],geometry=[],notes=[];
   const two=fieldSelect.clientWidth && $('fill-compare').clientWidth>=730;
   const fillAxes={},units='Local x (µm)';
   const labels={EN:'Enable',ENB:'Inverted enable',STEER:'Common node'};
   const palette={EN:color.a,ENB:color.b,STEER:color.d};
   for(const k of [0,1]){
      const xa=k?'x2':'x',ya=k?'y2':'y';
      const xd=two?[.54*k,.46+.54*k]:[.1,.96],yd=two?[0,1]:[.55*(1-k),.45+.55*(1-k)];
      fillAxes[k?'xaxis2':'xaxis']={...axis(units),range:[5.75,18.65],domain:xd,anchor:ya,
          constrain:'domain',dtick:2};
      fillAxes[k?'yaxis2':'yaxis']={...axis('Local y (µm)'),range:[21.8,37.6],domain:yd,scaleanchor:xa,anchor:xa,
          constrain:'domain',dtick:2};
      notes.push({xref:xa+' domain',yref:ya+' domain',x:.5,y:1,yanchor:'bottom',yshift:5,
         text:k?'Aligned M6 · all inputs':'Reference M6 · AIN '+pin,font:{size:14,color:color.dark},showarrow:false});
      const active=k?fill.motifs[fill.assignment[56]]:tiles;
      for(const [x,y]of active)geometry.push({xref:xa,yref:ya,type:'rect',x0:x/1000,x1:x/1000+4.5,
         y0:y/1000,y1:y/1000+4.5,fillcolor:'rgba(111,136,154,.32)',line:{color:'#647f96',width:1.1},layer:'below'});
      for(const key of ['EN','ENB','STEER']){
         const wires=fill.local.tracks[key],x=[],y=[],layers=[];
         for(const [l,polygons]of Object.entries(wires)){
            for(const path of polygons){
               for(const xy of [...path,path[0]]){
                  x.push(xy[0]/1000);y.push(xy[1]/1000);layers.push(l);
               }
               x.push(null);y.push(null);layers.push('');
            }
         }
         trace.push({name:labels[key],x,y,xaxis:xa,yaxis:ya,legendgroup:key,showlegend:k===0,
           customdata:layers,mode:'lines',type:'scatter',fill:'toself',fillcolor:palette[key]+'66',
           line:{color:palette[key],width:1},hovertemplate:'M%{customdata} · %{x:.3f}, %{y:.3f} µm<extra>'+key+'</extra>'});
      }
   }
   $('fill-observed').textContent='AIN '+pin+' · '+unit(fields[pin].delta_ff,1000,2)+' aF on the reference. '+
      alike+' of 64 inputs have this local M6 pattern. Gray squares represent floating dummy metal.';
   return plot('fill-compare',trace,{...fillAxes,shapes:geometry,annotations:notes,height:two?545:925,
       margin:{l:66,r:27,t:102,b:58},legend:{...base.legend,y:1.095}});
 };
 watch('fill-ain',localFill);
 await localFill();
 $('registration-proof').textContent=JSON.stringify({...fill,local:fill.local.device},null,2);
 for(const [caption,a]of [['Reference',d.wired],['Matched M6',d.fillcheck]]){
    cell('fill-identity',[caption,a.manual.top_squares_nm.QP_INSERT_METAL['4500'].toLocaleString('en-US'),
      unit(a.drawn.M6,100,3)+'%',a.lvs.matched_nets.layout.toLocaleString('en-US'),
      a.lvs.matched_instances.layout.toLocaleString('en-US'),
      ['combined','bond','plasma'].map(k=>a.rules[k].raw).join(' / '),a.field.output_sha256.slice(0,16)]);
 }
 $('fill-check-proof').textContent=JSON.stringify(d.fillcheck,null,2);
 const matched=d.fillrc;
 const pinsM6=fields.map(c=>c.ain);
 const loadedM6=matched.routing.loads;
 const baseM6=d.parasitics.versions.filled.loads;
 const shiftM6=pinsM6.map(i=>{
    const name='AIN_'+String(i).padStart(2,'0');
    return loadedM6[name].joint_ff-baseM6[name].joint_ff;
 });
 await plot('aligned-field',[
   ...[fields,matched.survey.channels].map((series,i)=>({x:pinsM6,y:series.map(x=>1000*x.delta_ff),
      name:i?'Matched M6':'Reference',type:'scatter',mode:'lines+markers',
      line:{width:1.4,color:i?color.a:color.b},marker:{size:5},
      hovertemplate:'AIN %{x} · %{y:.5f} aF<extra>%{fullData.name}</extra>'})),
   {x:pinsM6,y:shiftM6,type:'bar',name:'Sensor load change',yaxis:'y2',
    marker:{color:color.c},hovertemplate:'AIN %{x} · %{y:+.4f} fF<extra>Δ input C</extra>'}],
   {height:535,xaxis:{...axis('Input number'),dtick:4},
    yaxis:{...axis('Imbalance (aF)'),domain:[.46,1]},yaxis2:{...axis('Load Δ (fF)'),domain:[0,.36]}});
 $('aligned-rc-proof').textContent=JSON.stringify(matched,null,2);
 const ranges=[];
 for(let i=0;i<2;i++){
    const label=i?'77 K':'298.15 K';
    for(const [j,record] of [d.steer.runs[i],d.matching.packets[i]].entries()){
       const caption=j?'Matched M6':'Reference',v=record.channels.map(r=>r.mean_fc);
       const mean=v.reduce((a,b)=>a+b,0)/v.length;
       cell('registered-table',[label,caption,...v.map(t=>unit(t,1,4)),unit(record.spread_percent,1,3)+'%',
         record.channels.map(c=>c.ticks.length).join(' / ')]);
       ranges.push({name:label+' · '+caption,x:record.channels.map(c=>c.channel),y:v.map(t=>100*(t/mean-1)),
          customdata:v,type:'scatter',mode:'lines+markers',line:{color:i?'#245882':'#a21d30',width:j?2:1.4,dash:j?'solid':'dot'},
          marker:{symbol:j?'circle':'diamond-open',size:8},
          hovertemplate:'AIN %{x} · %{customdata:.5f} fC<extra>%{fullData.name}</extra>'});
    }
 }
 await plot('matched-range',ranges,{height:385,margin:{...base.margin,t:100},
     xaxis:{...axis('Input'),dtick:1},yaxis:{...axis('Deviation from mean (%)'),zeroline:true}});
 $('matched-record').textContent=JSON.stringify(d.matching,null,2);
 const random=d.random;
 for(const [idx,r]of random.comparisons.entries()){
    const where=random.controls[idx].inputs.temp_k+' K';
    r.active.rows.forEach((a,j)=>{
       const zero=r.numerical.rows[j];
       const d1=a.differences.flatMap((s,i)=>i>=11&&s===1?[i]:[]);
       const d2=a.differences.flatMap((s,i)=>i>=11&&s===-1?[i]:[]);
       cell('noise-table',[where,a.ain,unit(zero.signals.CSA_OUT.peak_v,1e6,2),
         unit(a.signals.CSA_OUT.rms_v,1e3,2),d1.join(', ')||'—',d2.join(', ')||'—',a.late_delta]);
    });
 }
 const seeNoise=()=>{
    const idx=+$('noise-temperature').value,j=+$('noise-pin').value;
    const r=random.comparisons[idx],channel=r.active.rows[j];
    const cases=[d.response.runs[idx],...random.runs.slice(2*idx,2*idx+2)];
    const traces=[];
    const styles=[[color.dark,'dot','Off'],[color.a,'solid','Near zero'],[color.b,'solid','Native noise']];
    const t=Array.from({length:30},(_,i)=>i*100+20);
    for(const [k,q] of cases.entries()){
       const [c,dash,name]=styles[k],w=q.wave;
       traces.push({name,x:w.ns,y:w['CSA_OUT_'+j].map(v=>1000*v),type:'scatter',mode:'lines',
        line:{width:k===0?3:1.55,color:c,dash},hovertemplate:'%{x:.3f} ns · %{y:.2f} mV<extra>'+name+'</extra>'});
       const hits=q.channels[j].ticks;
       traces.push({name,x:hits.map(v=>t[v]),y:hits.map(()=>k),customdata:hits,showlegend:false,
         type:'scatter',mode:'markers',marker:{size:10,symbol:'square',color:c},yaxis:'y2',
         hovertemplate:'Tick %{customdata} · %{x:.0f} ns<extra>'+name+'</extra>'});
    }
    traces.push({name:'Change',x:t,y:channel.differences,customdata:t.map((v,i)=>i),type:'bar',yaxis:'y3',
       marker:{color:channel.differences.map(v=>v>0?color.b:color.c)},width:55,showlegend:false,
       hovertemplate:'Tick %{customdata} · %{y:+d}<extra>Native − near zero</extra>'});
    const late=cases.map(v=>v.channels[j].ticks.filter(i=>i>=11).length);
    $('noise-note').textContent='AIN '+channel.ain+' · '+late.join(' / ')+' later returns (off / near zero / native). '+
       channel.late_changed+' changed bins and '+channel.late_delta+' net change after conditioning.';
    return plot('noise-comparison',traces,{height:580,margin:{...base.margin,l:100},
        xaxis:{...axis('Time from launch (ns)'),range:[0,3020]},yaxis:{...axis('CSA (mV)'),domain:[.56,1]},
        yaxis2:{domain:[.235,.46],tickmode:'array',tickvals:[0,1,2],ticktext:styles.map(t=>t[2]),range:[-.5,2.5]},
        yaxis3:{...axis('Δ bit'),domain:[0,.16],range:[-1.3,1.3],dtick:1},
        shapes:[{type:'rect',layer:'below',fillcolor:'#a7b3bc',opacity:.17,x0:0,x1:1120,yref:'paper',y0:0,y1:1,line:{width:0}},
         {type:'line',xref:'x',yref:'paper',x0:1120,x1:1120,y0:0,y1:1,line:{dash:'dot',width:1.2,color:color.dark}}]});
 };
 for(const key of ['noise-temperature','noise-pin'])watch(key,seeNoise);
 await seeNoise();
 $('noise-proof').textContent=JSON.stringify({...random,runs:random.runs.map(({wave,...x})=>x)},null,2);
 for(const a of d.replaytest.tests){
    const q=a.control;
    cell('event-controls',[a.inputs.temp_k+' K',a.channels.reduce((n,v)=>n+v.ticks.length,0),
       unit(Math.max(...Object.values(q.edge_ps)),1,3),unit(Math.max(...q.errors_uv.map(v=>v[0])),1,2),
       unit(Math.max(...q.errors_uv.map(v=>v[1])),1,2),unit(q.supply_fraction,100,5),
       unit(q.source_error_a,1e18,4)]);
 }
 $('event-setup-proof').textContent=JSON.stringify(d.replaytest,null,2);
 const draws=d.spread;
 const profiles=[],offsets=[];
 draws.pairs.forEach((r,i)=>{
    const ch=r.channels.filter(v=>v.ain!==57),seed=r.controls.seed;
    const group=draws.runs.find(v=>v.case===r.hit);
    const s=group.channels;
    const high=key=>Math.max(...ch.map(x=>x[key]));
    cell('spread-values',[seed,r.channels.map(a=>a.pre_counts.length).join(' · '),
      s[1].windows.slice(1).map(v=>v.ticks.length).join(' + '),unit(high('peak_mv'),1,3),unit(high('same_phase_peak_mv'),1,3),
      ch.flatMap(v=>v.added).length+' / '+ch.flatMap(v=>v.missing).length,
      unit(Math.max(...s.map(v=>v.displacement.CSA_OUT.worst_mv))),
      unit(Math.max(...s.flatMap(c=>[-c.minimum_dummy_mv,c.maximum_dummy_mv])))]);
    const hue=[color.a,color.b,color.c][i];
    offsets.push({x:r.channels.map(a=>a.input_offset_mv),name:'Seed '+seed,marker:{color:hue},
       type:'histogram',xbins:{start:-4,end:1,size:.5},hovertemplate:'%{x} mV · %{y} inputs<extra>%{fullData.name}</extra>'});
    ch.forEach((v,j)=>{
       profiles.push({x:v.eval_delta_mv.map((u,t)=>t+11),y:v.eval_delta_mv,name:seed+' / '+v.ain,
         mode:'lines+markers',type:'scatter',line:{width:1.3,dash:['solid','dash','dot'][j],color:hue},
         marker:{size:5,symbol:['circle','diamond','x'][j]},hovertemplate:'Tick %{x} · %{y:.4f} mV<extra>%{fullData.name}</extra>'});
    });
 });
 await plot('spread-offset',offsets,{height:350,barmode:'stack',bargap:.07,xaxis:{...axis('Initial SUM − 900 mV (mV)'),dtick:.5},
   yaxis:{...axis('Inputs (n = 12)'),dtick:1}});
 await plot('spread-pickup',profiles,{height:471,margin:{...base.margin,t:112},xaxis:{...axis('Sample tick'),dtick:1},
    yaxis:{...axis('Increment at EVAL (mV)'),zeroline:true},
    shapes:[14,23].map(t=>({type:'rect',layer:'below',x0:t-2.25,x1:t-.25,y0:0,y1:1,yref:'paper',
      fillcolor:color.a,opacity:.09,line:{width:0}}))});
 $('spread-proof').textContent=JSON.stringify(draws,null,2);
 const phaseTest=d.response;
 const phaseView=()=>{
    const row=phaseTest.runs[+$('phase-temp').value],w=row.wave;
    const phases=[],lines=[],emphasis=[color.a,color.b,color.c,color.d];
    const plotLine=(name,y,axis,k,style)=>({name,y,yaxis:axis,x:w.ns.map(t=>t*.001),line:{width:1.55,color:emphasis[k],dash:style},
        mode:'lines',type:'scatter',hovertemplate:'%{x:.4f} µs · %{y:.4f}<extra>'+name+'</extra>'});
    const marks=[];
    row.channels.forEach((c,j)=>{
       const win=c.charge.windows;
       const steps=win.flatMap(v=>[0,1,200,201].map(a=>.001*(v.arrival_ns+a)));
       const input=[0,...win.flatMap(()=>[0,16,16,0]),0];
       const n=56+j;
       const y=w['CSA_OUT_'+j].map(v=>(v-c.displacement.CSA_OUT.initial)*1000);
       lines.push({...plotLine('Input '+n,input,'y',j),x:[0,...steps,3.02]},plotLine('CSA '+n,y,'y2',j));
       const step=Array.from({length:31},(_,i)=>i*.1+.02);
       lines.push({name:n+' total',x:step,y:step.map((t,i)=>c.ticks.filter(a=>a<=i).length),
           type:'scatter',mode:'lines',yaxis:'y4',line:{shape:'hv',width:1.65,color:emphasis[j]},
           hovertemplate:'%{x:.3f} µs · %{y} returns<extra>'+n+'</extra>'});
       marks.push({name:'Tick '+n,x:c.ticks.map(i=>(20+i*100)*.001),y:c.ticks.map(()=>n),yaxis:'y3',
           type:'scatter',mode:'markers',marker:{color:emphasis[j],size:9},
           hovertemplate:'%{x:.3f} µs<extra>AIN '+n+'</extra>'});
       for(const v of win.slice(1))phases.push({...v,channel:n});
    });
    phases.sort((a,b)=>a.phase_ns-b.phase_ns);
    const xs=phases.map(v=>v.phase_ns);
    const err=phases.map(z=>z.digital_error_fc);
    const rms=Math.sqrt(err.reduce((v,y)=>v+y*y,0)/err.length);
    $('phase-count').textContent='Eight later pulses · '+phases.reduce((u,z)=>u+z.ticks.length,0)+
      ' returns · '+unit(rms,1,3)+' fC RMS difference per 3.2 fC window from counts alone.';
    const xaxis=axis('Time after start (µs)');
    return Promise.all([plot('phase-scope',[...lines,...marks],{height:810,margin:{...base.margin,t:175},
      xaxis,shapes:[{type:'rect',layer:'below',x0:0,x1:1.12,y0:0,y1:1,yref:'paper',fillcolor:color.c,opacity:.07,line:{width:0}}],
      yaxis:{...axis('Input (nA)'),domain:[.84,1]},yaxis2:{...axis('ΔCSA (mV)'),domain:[.5,.8]},
      yaxis3:{...axis('AIN'),domain:[.26,.45],dtick:1,range:[55.5,59.5]},
      yaxis4:{...axis('Count'),domain:[0,.22]}}),
      plot('phase-accuracy',[
        {name:'Count only',x:xs,y:err,type:'bar',marker:{color:color.a},
         hovertemplate:'%{x} ns · %{y:.4f} fC<extra>Count only</extra>'},
        {name:'Including charge left on Cf',x:xs,y:phases.map(v=>v.analog_error_fc),type:'scatter',mode:'markers',
          marker:{color:color.b,size:8},hovertemplate:'%{x} ns · %{y:.4f} fC<extra>With residual</extra>'},
        {name:'First positive tick',x:xs,y:phases.map(v=>v.latency_ns),yaxis:'y2',type:'scatter',mode:'markers',
          marker:{color:color.c,size:9},text:phases.map(v=>'AIN '+v.channel),
          hovertemplate:'%{text} · phase %{x} ns · delay %{y} ns<extra>Tick</extra>'}],
        {height:505,xaxis:{...axis('Arrival after launch (ns)'),dtick:12.5},margin:{...base.margin,t:106},
         yaxis:{...axis('Error (fC)'),domain:[.43,1],zeroline:true},yaxis2:{...axis('Delay (ns)'),domain:[0,.35],rangemode:'tozero'}})
      ]);
 };
 for(const row of phaseTest.runs)for(const c of row.channels){
    const s=c.charge,parts=s.windows;
    cell('phase-table',[row.inputs.temp_k+' K',c.name,unit(s.packet_fc,1,4),
       parts.map(v=>v.ticks.length).join(' · '),parts.slice(1).map(v=>unit(v.phase_ns,1,1)).join(' / '),
       parts.slice(1).map(v=>unit(v.digital_error_fc,1,3)).join(' / '),
       parts.slice(1).map(v=>unit(v.analog_error_fc,1,3)).join(' / '),unit(c.displacement.CSA_OUT.worst_mv)]);
 }
 watch('phase-temp',phaseView);
 await phaseView();
 $('phase-proof').textContent=JSON.stringify({...phaseTest,runs:phaseTest.runs.map(({wave,...r})=>r)},null,2);
 const shift=d.shift;
 const cmosLabel=r=>r.case.key==='cold'?'77 K':r.case.condition.process+' · '+
      Math.round(r.case.condition.temp_k-273.15)+' °C · '+r.case.condition.vdd+' V';
 for(const [i,row]of shift.runs.entries()){
   const s=row.case,c=s.condition,limit=c.liberty_max_ns;
   if(row.wave){
      const name=cmosLabel(row)+' · '+unit(1e6/s.period_ns,1,0)+' kHz · '+s.load_pf+' pF · '+
            (s.phased?'spaced':'simultaneous')+' · '+(s.input_ramp_ns||5)+' ns';
      $('shift-select').add(new Option(name,String(i)));
   }
   if(!s.input_ramp_ns)continue;
   const sta=shift.sta.cases.find(v=>v.key===s.key);
   const slack=sta?sta.worst_ns:{};
   cell('shift-qualified',[cmosLabel(row),unit(2*row.slew_ns,1,4),limit?unit(limit,1,3):'—',
      unit(row.outputs.CFG_SDO.stable_ns,1,1),...['setup','hold'].map(k=>sta?unit(slack[k],1,3):'—'),unit(row.pin_uw,1,1)]);
 }
 const serialTrace=()=>{
    const r=shift.runs[+$('shift-select').value],w=r.wave,eligible=r.checks.library;
    $('shift-note').textContent='Logic samples '+(r.checks.inputs&&r.checks.outputs?'correct':'differ')+
       ' · Slowest edge '+unit(2*r.slew_ns,1,4)+' ns · '+
       (eligible===null?'No 77 K library':(eligible?'Inside':'Outside')+' library limit')+
       ' · '+(r.checks.release?'Pull settled':'Pull still charging')+
       ' · SDO stable '+unit(r.outputs.CFG_SDO.stable_ns,1,1)+' ns before sample.';
    const traces=[],layout={height:840,margin:{...base.margin,t:126},
       xaxis:axis('Time (µs)'),hovermode:'closest'};
    const labels=['SCLK','CS_N','SDI','LOAD','SDO','ACK','Pull'];
    const series=(name,key,i,c,dash)=>({x:w.ns.map(t=>t*.001),y:w[key],name,yaxis:i?'y'+(i+1):'y',
       type:'scatter',mode:'lines',line:{color:c,dash,width:1.5},
       hovertemplate:'%{x:.4f} µs · %{y:.4f}<extra>'+name+'</extra>'});
    labels.forEach((n,i)=>{
        const hi=1-i/7;
        layout[i?'yaxis'+(i+1):'yaxis']={...axis(n+(i===6?' (µA)':' (V)')),domain:[i===6?0:hi-.119,hi]};
        const name=i===6?'pull_ua':'CFG_'+n;
        traces.push(series(n,name,i,i<4?color.a:i===6?color.d:color.b,'solid'));
    });
    traces.push(series('SDO enable · low','cmdOEN',4,color.dark,'dot'),series('SCLK pad','boardCFG_SCLK',0,color.c,'dash'),
       series('SDI pad','boardCFG_SDI',2,color.c,'dash'));
    const s=r.case;
    traces.push({x:r.outputs.CFG_SDO.levels.map((v,i)=>(s.first_ns+(i+.5)*s.period_ns)*.001),y:r.outputs.CFG_SDO.levels,
       mode:'markers',name:'SDO samples',type:'scatter',yaxis:'y5',marker:{color:color.c,size:7}});
    return plot('shift-scope',traces,layout);
 };
 watch('shift-select',serialTrace);
 await serialTrace();
 $('shift-proof').textContent=JSON.stringify({...shift,runs:shift.runs.map(({wave,...r})=>r)},null,2);
 const cl=d.closure,dl=d.rails,current=d.joined;
 const projected=[...current.runs,...dl.runs];
 const allSupplies=[...projected,...cl.runs],deltas=[...dl.delta,...cl.delta];
 const grouping=a=>a.inputs.supply.peers?'60 peers':a.supply.distribution?'4 live':'Early model';
 const stimulusNames=['Final · warm supplies','Final · cold supplies','Control · warm 57','Control · cold 57',
     'Control · warm conditioned','Control · cold conditioned','Control · warm supplies'];
 [...current.serial.cases,...cl.serial.cases].forEach((test,i)=>{
    const masks=test.decoded.filter(r=>!r[0]).map(r=>r[1]+' / '+r[3].toString(16).toUpperCase().padStart(8,'0'));
    cell('physical-frames',[stimulusNames[i],test.ticks,test.stats.sent,test.stats.words,test.stats.lost,masks.join(' · ')]);
 });
 for(const a of cl.release.rows){
   const point=cl.corner[a.corner];
   cell('timer-paths',[point.process+' · '+unit(point.temp_k-273.15,1,0)+' °C · '+point.vdd+' V',
     ...[a.original_ns,a.earliest_ns.A2,a.required_ns,a.metal_ns,a.margin_ns,a.wire_free_ns].map(t=>unit(t,1,3))]);
 }
 for(const a of cl.margin.samples){
    const m=a.values.EPOCH_N;
    cell('release-rows',[a.corner==='lt'?'−40 °C':'0 °C',a.solo?'Reset only':'Bus · '+(a.scaling+1)+'× mutual',
       unit(m.load_pf,1000),unit(m.launch_ns,1,4),unit(m.delay_ns,1,4),unit(a.skew_ns,1e3),unit(m.required_ns,1,4),
       unit(m.margin_ns,1e3,1)]);
 }
 const lab=a=>(current.runs.includes(a)?'Final':'Control')+' · '+a.inputs.temp_k+' K · '+grouping(a)+' · '+({'split':'Separate returns','quiet-core':'Core load off',
       'bridge':'20 pF bridge','tie':'50 mΩ bridge','board':'10 nF on board'}[a.inputs.supply.fixture]||a.inputs.supply.fixture)
       +(a.inputs.active.length?'':' · No injection');
 for(const [i,a]of allSupplies.entries()){
    const s=a.supply,ch=a.channels;
    $('return-choice').add(new Option(lab(a),String(i)));
    const v=ch.map(c=>c.displacement.CSA_OUT.worst_mv);
    cell('joined-values',[lab(a),ch.map(c=>c.ticks.length).join(' · '),s.ground_range_mv.map(x=>unit(x)).join(' to '),
       unit(s.dd_v.clock_[0],1,4),a.inputs.active.length?unit(Math.max(v[0],v[2],v[3]))+' / '+unit(v[1]):unit(Math.max(...v))+' / —',
       unit(Math.max(...ch.flatMap(c=>[-c.minimum_dummy_mv,c.maximum_dummy_mv]))),
       unit(a.power.upstream_uw,.001,4),unit(s.fixture_delta_pj,1,4)]);
 }
 for(const a of projected){
    const idle=a.channels.filter(x=>!x.active),z=a.supply.distribution;
    const aperture=idle.flatMap(v=>v.aperture_mv.input.slice(2));
    const minGap=-Math.max(...aperture),peak=Math.max(...idle.map(v=>v.displacement.CSA_OUT.worst_mv));
    const loss=Object.values(z).reduce((v,row)=>v+row.dissipated_uw,0);
    const src=z.DVDD.ports;
    const active=k=>src[k+'_DVDD'].upstream_uw;
    const tree=['launch','clock','root','east','west','fans','fan'].map(active).reduce((a,b)=>a+b,0);
    const joined=[...current.serial.cases,...dl.serial.cases].find(r=>r.name===a.case);
    const high=name=>unit(Math.max(...Object.values(a.quiet).map(v=>v[name])),1,3);
    cell('eval-range',[lab(a),...['settled_csa_mv','peak_mv','evaluation_mv','preamp_mv','dummy_local_mv','dummy_reference_mv'].map(high)]);
    cell('rail-meters',[lab(a),unit(peak),unit(minGap),unit(active('clock'),1,1),unit(tree,1,1),unit(loss),
       unit(a.timing.worst_edge_error_ns),joined?unit(Math.min(...joined.contacts.map(v=>v.margin_v)),1,3):'—']);
 }
 const summary=q=>({...q,runs:q.runs.map(({wave,...r})=>r),delta:q.delta.map(({wave,...r})=>r)});
 $('rail-record').textContent=JSON.stringify({final:summary(current),control:summary(dl)},null,2);
 const routeOhm=(k,from,to)=>{
   const p=cl.contacts.ports[k],z=p.ohm,i=p.ports.indexOf(from),j=p.ports.indexOf(to);
   return z[i][i]+z[j][j]-2*z[i][j];
 };
 for(const [n,net,u,v] of [['W6 analog to bypass','A','local','plate'],['W6 digital to bypass','D','local','plate'],
       ['Generator to first fanout','D','clock','root'],['Generator to controller grid','D','clock','C'],
       ['Receiver group to fanout','D','local','fan']]){
    const a=routeOhm(net+'VDD',u,v),b=routeOhm(net+'VSS',u,v);
    cell('supply-taps',[n,unit(a,1,3),unit(b,1,3),unit(a+b,1,3)]);
 }
 for(const [i,row] of deltas.entries()){
    const a=allSupplies.find(v=>v.receipt===row.on);
    $('delta-choice').add(new Option(lab(a),String(i)));
 }
 for(const a of deltas)for(const [i,ch]of a.channels.entries()){
   if(i===1)continue;
   const c=ch.coupling;
   cell('paired-data',[a.temp_k+' K · '+grouping(allSupplies.find(v=>v.receipt===a.on)),ch.name,unit(Math.abs(c.CSA_OUT.peak_mv),1,3),unit(c.CSA_OUT.rms_mv,1,3),
        unit(ch.aperture.input.peak_mv,1,3),unit(Math.abs(c.SUM.peak_mv),1000,1),ch.hit_ticks.length-ch.idle_ticks.length]);
 }
 const paired=async()=>{
   const a=deltas[+$('delta-choice').value],w=a.wave,traces=[];
   const events=allSupplies.find(q=>q.receipt===a.on);
   for(const [i,ch] of a.channels.entries()){
     const yaxis=i===1?'y':'y2',name=ch.name,hue=[color.a,color.b,color.c,color.d][i];
     traces.push({x:w.ns,y:w['CSA_OUT_'+i],mode:'lines',type:'scatter',line:{color:hue,width:1.5},yaxis,name,
       hovertemplate:'%{x:.2f} ns · %{y:.4f} mV<extra>'+name+'</extra>'});
     if(i===2)traces.push({x:events.aperture_ns.slice(2),y:ch.aperture.input.delta_mv.slice(2),yaxis,
        name:'58 at EVAL',mode:'markers',marker:{color:color.dark,size:7}});
   }
   traces.push({x:w.ns,y:w.DUMMY_2,mode:'lines',name:'DUMMY 58',yaxis:'y3',line:{color:color.a,width:1.4}},
       {x:w.ns,y:w.SUM_2,mode:'lines',name:'SUM 58',yaxis:'y3',line:{color:color.d,width:1.4}});
   return plot('paired-pickup',traces,{height:620,margin:{...base.margin,t:125},xaxis:axis('Time (ns)'),
       yaxis:{...axis('Hit (mV)'),domain:[.7,1]},yaxis2:{...axis('Quiet (mV)'),domain:[.35,.65]},
       yaxis3:{...axis('Nodes (mV)'),domain:[0,.3]}});
 };
 watch('delta-choice',paired);
 await paired();
 const sharedPlot=()=>{
    const a=allSupplies[+$('return-choice').value],w=a.wave;
    const diff=(u,v)=>w[u].map((p,i)=>1000*(p-w[v][i]));
    const aperture=a.falling_ns,slot=$('return-window');
    slot.disabled=!aperture;
    if(!aperture)slot.value='full';
    const tick=({peak:4,blank:2})[slot.value];
    const clockStart=20+(tick??0)*100;
    const range=tick===undefined?{}:{range:[clockStart-5,clockStart+50]};
    const shapes=[{type:'line',xref:'paper',x0:0,x1:1,yref:'y3',y0:0,y1:0,
       line:{dash:'dot',color:'#50565b',width:1}}];
    let note='Control layout. Inspect the comparator input at the marked sampling instants.';
    if(aperture){
      for(const [i,x0] of a.aperture_ns.entries())shapes.push({type:'rect',xref:'x',x0,x1:aperture[i],
        yref:'paper',y0:.22,y1:.52,layer:'below',fillcolor:'#ebb3b6',opacity:.44,line:{width:0}});
      note='Shading marks EVAL for AIN 58. The dotted line is its decision threshold.';
      if(tick!==undefined){
        const rise=a.aperture_ns[tick],end=aperture[tick];
        const gap=diff('CSA_OUT_2','VTH_2');
        const ids=w.ns.map((time,i)=>({time,level:gap[i]})).filter(v=>v.time>=clockStart&&v.time<clockStart+50);
        const peak=ids.reduce((a,b)=>b.level>a.level?b:a);
        note='Tick '+tick+' · AIN 58 evaluates from '+rise.toFixed(2)+' to '+end.toFixed(2)+' ns. The largest value in the first 50 ns after launch is '+
          (peak.level>0?'+':'')+peak.level.toFixed(2)+' mV relative to threshold at '+peak.time.toFixed(2)+
          ' ns. AIN 58 records '+Number(a.channels[2].ticks.includes(tick))+'.';
      }
    }
    $('return-window-note').textContent=note;
    const line=(name,axis,y,c)=>({name,x:w.ns,y,type:'scatter',mode:'lines',yaxis:axis,line:{color:c,width:1.4},
           hovertemplate:'%{x:.3f} ns · %{y:.3f}<extra>'+name+'</extra>'});
    const series=[line('DVSS − AVSS','y',diff('DVSS','AVSS'),color.d),
       line('Generator supply','y2',diff('clock_DVDD','clock_DVSS'),color.b),
       line('Local supply','y2',diff('DVDD','DVSS'),color.c),
       line('57 − VTH','y3',diff('CSA_OUT_1','VTH_1'),color.b),
       line('58 − VTH','y3',diff('CSA_OUT_2','VTH_2'),color.a),
       {x:a.aperture_ns,y:a.channels[2].aperture_mv.input,name:'58 at EVAL',yaxis:'y3',mode:'markers',
        marker:{color:color.dark,size:6},hovertemplate:'%{x:.3f} ns · %{y:.3f} mV<extra>58 at EVAL</extra>'},
       line(aperture?'EVAL 58':'EVAL 57','y4',w.EVAL_2||w.EVAL_1,color.c),line('EN 57','y4',w.EN_1,color.b)];
    return plot('return-scope',series,{height:740,margin:{...base.margin,t:120},shapes,
       xaxis:{...axis('Time since simulation start (ns)'),...range},yaxis:{...axis('Ground (mV)'),domain:[.79,1]},
       yaxis2:{...axis('Digital (mV)'),domain:[.56,.75]},yaxis3:{...axis('Input (mV)'),domain:[.22,.52]},
       yaxis4:{...axis('Logic (V)'),domain:[0,.18]},hovermode:'closest'});
 };
 watch('return-choice',sharedPlot);
 watch('return-window',sharedPlot);
 await sharedPlot();

 for(const r of c.contact.cases.filter(q=>q.gmin_s===1e-20)){
    const s=r.pex,v=s.leak_fa;
    cell('sensor-table',[r.k+' K',unit(s.series_ohm),unit(s.noise_nv_rt_hz,1,3),unit(r.bias_v,1,6),
       ...[v.pri,v.sec,v.both].map(x=>r.k===77?'Unresolved':unit(-x,1,5))]);
 }
 for(const r of c.trim){
    const t=r.timing;
    cell('retimed-table',[r.inputs.temp_k+' K',r.inputs.trim.join(' / '),unit(t.worst_edge_ns,1,3),
       unit(t.common_delay_ns,1,3),unit(t.center_residual_ns,1e3,1),t.phase_ns.map(y=>unit(y,1,4)).join('–'),
       unit(r.power.included_uw,.001,4)]);
 }
 for(const label of ['EPOCH_N','LAST','SAMPLE','TX_HOLD','DRAINED']){
   const list=cl.broad.filter(t=>t.signal===label);
   cell('connection-table',[label,...['early','late'].map(k=>unit(Math.min(...list.map(n=>n[k].margin_ns)),1,3)),
     unit(Math.max(...list.map(n=>n.slew_ns)),1,3),unit(c.control.wire_ff[label],1,1)]);
 }
 const cases=c.cases.filter(v=>v.inputs.cycles===30&&v.wave);
 for(const r of cases){
    const quiet=r.channels.flatMap(s=>s.windows.slice(1).filter(w=>!w.charge_fc).map(w=>w.peak_mv));
    const y=r.wave.CSA_OUT_1;
    const desc=Array.from($('start-mode').options).find(el=>+el.value===cases.indexOf(r)).text;
    cell('startup-counts',[desc,...[0,1,2].map(i=>r.channels.map(c=>c.windows[i].ticks.length).join(' · ')),
     unit(Math.max(...quiet)),unit(Math.max(...y)-Math.min(...y),1e3)]);
 }
 const plotStart=()=>{
   const r=cases[+$('start-mode').value],w=r.wave;
   const hue=[color.c,color.a,color.d,color.b];
   const traces=r.channels.map((q,i)=>{
     const a=w['CSA_OUT_'+i];
     return {type:'scatter',mode:'lines',x:w.ns,y:a.map(v=>1000*(v-a[0])),name:q.name,line:{color:hue[i],width:1.6},
       hovertemplate:'%{x:.2f} ns · %{y:.3f} mV<extra>'+q.name+'</extra>'};
   });
   for(const [i,ch]of r.channels.entries()){
      traces.push({type:'scatter',mode:'markers',x:ch.ticks.map(j=>45+100*j),y:ch.ticks.map(()=>56+i),
        name:ch.name+' return',yaxis:'y2',showlegend:false,customdata:ch.ticks,
        marker:{color:hue[i],symbol:'diamond',size:10},hovertemplate:'Tick %{customdata} · %{x} ns<extra>'+ch.name+'</extra>'});
   }
   const shapes=r.inputs.arrivals_ns[1].map(t=>({type:'rect',xref:'x',x0:t,x1:t+201,yref:'paper',y0:0,y1:1,
        fillcolor:'#d9e7fb',line:{width:0},layer:'below',opacity:.56}));
   return plot('start-scope',traces,{shapes,height:560,xaxis:axis('Time since start (ns)'),
            yaxis:{...axis('CSA change (mV)'),domain:[.35,1]},yaxis2:{...axis('Channel'),domain:[0,.25],
            tickvals:[56,57,58,59],range:[55.5,59.5]},margin:{...base.margin,t:82}});
 };
 watch('start-mode',plotStart);
 await plotStart();
 $('continuous-proof').textContent=JSON.stringify({...c,cases:c.cases.map(({wave,...r})=>r),closure:{...cl,runs:cl.runs.map(({wave,...r})=>r),delta:cl.delta.map(({wave,...r})=>r)}},null,2);
 }
 const wired=d.wired;
 const native=d.native;
 $('native-masks').textContent=JSON.stringify({qpix_gds:native.qpix,combined_gds:native.field.output_sha256,
     cdl:native.cdl,layout:native.oa.equal,translator:native.oa.translator,libraries:native.oa.libraries,
     terminals:native.oa.port_count,calibre:native.rules,source:native.lvs,physical:native.continuity,
     corners:native.stress,bindings:native.source_views,interfaces:native.oa.pins},null,2);
 const matched=k=>native.lvs['matched_'+k].layout.toLocaleString('en-US');
 const m=native.continuity;
 $('chip-count').textContent='Strict Q-Pix LVS matched '+matched('ports')+' distinct terminals, '+matched('nets')+
    ' nets and '+matched('instances')+' transformed devices. A metal-only trace matched all '+m.points.toLocaleString('en-US')+
    ' probes across '+m.network_count+' nets. Separate electrical domains have independent source checks.';
 const checks=native.rules;
 $('chip-checks').textContent='The shared field passes all '+checks.bond.checks+' wire-bond and '+
    checks.plasma.checks+' plasma antenna checks. Of '+checks.combined.checks+
    ' main checks, only the manual-review reminder remains. The TRIAL exception is described below.';
 const keys=Object.keys(d.fillcheck.drawn).filter(k=>k!=='CTM'),names=keys.map(n=>n==='poly'?'Poly':n==='active'?'Active':n);
 const target=keys.map(k=>k==='active'?25:k==='poly'?14:30);
 await plot('field-density',[{type:'bar',name:'Drawn area',x:names,y:keys.map(k=>100*d.fillcheck.drawn[k]),
    marker:{color:keys.map((k,i)=>d.fillcheck.drawn[k]*100<target[i]?color.b:color.a)},hovertemplate:'%{x} · %{y:.2f}%<extra>Coverage</extra>'},
    {type:'scatter',mode:'markers',x:names,y:target,marker:{symbol:'line-ew',size:30,line:{color:color.c,width:3}},
     name:'Global minimum',hovertemplate:'%{x} · %{y:.0f}%<extra>Minimum</extra>'}],{yaxis:axis('Full-chip area (%)')});
 for(const [name,title]of Object.entries({'imager-original':'Imager','imager-sdi':'Imager','qpix-original':'Earlier slim I/O','qpix-sdi':'Earlier slim I/O'})){
    const a=wired.comparison.cases[name].summary;
    const tally=r=>(a.nonzero[r]?.[0]??0).toLocaleString('en-US');
    cell('marker-table',[title,name.endsWith('sdi')?'Added':'As supplied',tally('ESD.18g_1.8V'),tally('ESD.26g'),tally('ESD.WARN.4'),a.unique.toLocaleString('en-US')]);
 }
 const zones=wired.storage.zones,inventory=wired.inventory;
 const sum=arr=>arr.reduce((a,b)=>a+b,0);
 for(const [key,label] of [['R','Readout'],['C','Control']]){
   const zone=zones[key],stock=inventory.census[key];
   const use=k=>inventory.cases.find(s=>s.temperature===k);
   const pf=k=>sum(Object.entries(zone.replaced).map(([n,count])=>count*use(k).decaps[n].ff[49]))/1000;
   cell('storage-table',[label,sum(Object.values(stock.fill)).toLocaleString('en-US'),
       sum(Object.values(zone.replaced)).toLocaleString('en-US'),unit(pf(298.15),1,1),unit(pf(77),1,1),
       zone.plate_count,unit(zone.nominal_pf,1,1),zone.vias.DVDD+' / '+zone.vias.DVSS,
       zone.stripes.DVDD+' / '+zone.stripes.DVSS]);
 }
 const plotTaps=()=>{
   const key=$('choose-bank').value,zone=zones[key],bounds=d.tile.placement.find(row=>row[0]===key)[2].map(v=>v*.001);
   const traces=['DVSS','DVDD'].map((n,i)=>{
       const taps=zone.taps.filter(t=>t[0]===n);
       return {type:'scatter',mode:'markers',name:n+' · '+taps.length,x:taps.map(t=>t[1]*.001),y:taps.map(t=>t[2]*.001),
          marker:{color:i?color.b:color.c,size:6,symbol:i?'diamond':'circle'},
          hovertemplate:'%{x:.2f}, %{y:.2f} µm<extra>'+n+'</extra>'};
   });
   return plot('store-map',traces,{xaxis:{...axis('Die x (µm)'),range:[bounds[0],bounds[2]]},
       yaxis:{...axis('Die y (µm)'),range:[bounds[1],bounds[3]]}});
 };
 watch('choose-bank',plotTaps);
 await plotTaps();
 const storePlot=()=>{
   const [k,f]=$('pilot-case').value.split('/').map(Number);
   const data=wired.pilot.cases.filter(t=>t.mhz===f&&t.k===k);
   const traces=data.map((t,i)=>({name:t.kind==='with_mim'?'Added 20 µm MIM':'Plain repeater',
      x:t.wave.ns,y:t.wave.rail.map(v=>(v-1.8)*1000),type:'scatter',mode:'lines',
      line:{color:i?color.b:color.c,width:1.6},hovertemplate:'%{x:.3f} ns · %{y:.3f} mV<extra>%{fullData.name}</extra>'}));
   $('pilot-out').textContent=data.map(t=>(t.kind==='with_mim'?'With MIM':'Reference')+' · '+unit(t.span_mv)+' mV peak to peak, '+
     unit(t.rail_uw)+' µW, '+unit(Math.max(...t.lanes.map(l=>l.max_ns)),1,4)+' ns maximum path delay.').join(' ');
   return plot('store-pilot',traces,{xaxis:{...axis('Time (ns)'),range:[1.8*1000/f,6.8*1000/f]},
      yaxis:{...axis('Local rail − 1.8 V (mV)'),range:[-165,20]},hovermode:'x unified'});
 };
 watch('pilot-case',storePlot);
 await storePlot();
 const {pilot,inventory:cells,...rest}=wired;
 $('field-proof').textContent=JSON.stringify({...rest,storage:{...rest.storage,
   zones:Object.fromEntries(Object.entries(zones).map(([k,{taps,...v}])=>[k,v]))},
   pilot:{...pilot,cases:pilot.cases.map(({wave,...row})=>row)},cell_sweep:{lpe:cells.lpe,recipe:cells.recipe,
   cases:cells.cases.map(r=>({card:r.card,temperature:r.temperature,high:r.high,follow:r.follow,
       recovered:r.evidence.filter(q=>q.recovered).length}))}},null,2);
 const wires=d.tile.routes;
 $('route-census').textContent='The signal study places '+d.tile.placement.length+' blocks. Its '+wires.length+' routed branches span '+unit(wires.reduce((n,q)=>n+q[1],0),1e-6,1)+' mm in total, excluding the straight masks, trim, shield and clock lines. The longest individual branch spans '+unit(Math.max(...wires.map(q=>q[1])),1e-6)+' mm.';
 const local=d.returns;
 const rowFor=(k,pex,added,mode)=>local.tests[mode==='loop'?'gain':mode].rows.find(
   r=>r.k===k&&r.pex===pex&&r.added===added&&r.mode===mode);
 const pulse=(k,a)=>rowFor(k,true,a,'pulse');
 const fixed=(v,n=2)=>v.toFixed(n);
 const beforeAfter=k=>fixed(pulse(k,false).peak_mv)+' to '+fixed(pulse(k,true).peak_mv)+' mV';
 $('return-lead').textContent='Ten extra MIM units split between the two branches reduce peak error from '+
   beforeAfter(77)+' at 77 K and from '+beforeAfter(298.15)+' at room temperature. The 2 mV limit is a design screen.';
 for(const k of [298.15,77])for(const p of [false,true])for(const a of [false,true]){
   const r=rowFor(k,p,a,'pulse'), g=rowFor(k,p,a,'loop'), s=rowFor(k,p,a,'ramp');
   cell('return-table',[k+' K',p?'Extracted':'Schematic',a?'5 + 5':'0',fixed(r.peak_mv,3)+' mV'+(r.passed?'':' · over'),
     fixed(g.phase_margin_deg,1)+'°',fixed(s.settle_us)+' µs',fixed(r.rail_uw,3)+' µW',fixed(r.reference_uw,3)+' µW']);
 }
 $('return-cost').textContent='The local rail supplies '+fixed(pulse(77,true).rail_uw)+' µW per follower at 77 K, or '+
    fixed(16*pulse(77,true).rail_uw,1)+' µW for sixteen at the same load. At room temperature those values are '+
    fixed(pulse(298.15,true).rail_uw)+' and '+fixed(16*pulse(298.15,true).rail_uw,1)+
    ' µW. Supply work includes the feed resistance and 100 pF test bypass. The separate mirror fixture represents a shared overhead. The table excludes the front ends and the external current replay from the follower rail.';
 $('return-proof').textContent=JSON.stringify({design:local.design,checks:local.proof,extraction:local.extraction,
   tests:Object.fromEntries(Object.entries(local.tests).map(([key,a])=>[key,{...a,rows:a.rows.map(({curve,...r})=>r)}]))},null,2);
 async function compareReturn(){
   const [temp,which]=$('return-case').value.split('-');
   const lookup=(mode,added)=>rowFor(+temp,which==='R',added,mode).curve;
   const series=(c,key,name,col,props={})=>({x:c.axis,y:c[key],name,mode:'lines',line:{color:col,width:1.6},...props});
   const compare=(mode,key,props={})=>[series(lookup(mode,false),key,'Local only',color.b,props),
                                      series(lookup(mode,true),key,'With branch MIM',color.a,props)];
   const dual=(x,y1,y2,log=false)=>({height:465,hovermode:'x',
      xaxis:{...axis(''),type:log?'log':'linear',matches:'x2',showticklabels:false,anchor:'y'},
      xaxis2:{...axis(x),type:log?'log':'linear',anchor:'y2'},
      yaxis:{...axis(y1),domain:[.61,1]},yaxis2:{...axis(y2),domain:[0,.51],anchor:'x2'}});
   const low={xaxis:'x2',yaxis:'y2'};
   await plot('return-trace',[series(lookup('pulse',true),'drive','One input',color.c),
      ...compare('pulse','far',low)],dual('Time (ns)','Current (µA)','Error (mV)'));
   await plot('return-gain',[...compare('loop','db'),...compare('loop','phase',{...low,showlegend:false})],
      dual('Frequency (Hz)','Loop gain (dB)','Phase (°)',true));
   await plot('return-ramp',compare('ramp','out'),{height:465,xaxis:axis('Time (µs)'),yaxis:axis('Load voltage (V)')});
 }
 watch('return-case',compareReturn);
 await compareReturn();
 }
 {
 const info=d.section;
 const run=info.cases.slice(2);
 const maxQuiet=r=>Math.max(...r.channels.slice(1).map(c=>c.csa_peak_mv));
 $('section-headline').textContent='The longer 3.2 fC injection tests produced '+run.map(r=>r.channels[0].ticks.length).join(' and ')+
   ' returns at room temperature and 77 K. The three quiet channels recorded no returns. Their largest excursion was '+
   unit(Math.max(...run.map(maxQuiet)),1,3)+' mV. Local Calibre checks match 30 ports and 170 reduced nets, with zero antenna findings.';
 for(const r of info.cases){
   const extended=r.inputs.timing==='extracted';
   cell('section-summary',[(extended?'Revised':'Earlier')+' · '+r.inputs.temperature+' K',
      r.power.right_ns+' ns',r.channels[0].ticks.length,unit(maxQuiet(r),1,3)+' mV',unit(r.widths_ns[0],1,3)+' ns',
      unit(r.edge_error_ns,1000,1)+' ps',unit(r.skew_ps,1,2)+' ps',unit(r.power.gross_uw,1,2)+' µW']);
 }
 const warm=run[0];
 $('section-limits').textContent='The 4 ns width target allows ±150 ps. Both revised points pass. The last room-temperature edge arrives '+
   unit(warm.edge_error_ns-.5,1000,1)+' ps beyond the 500 ps absolute timing allowance. The largest startup DUMMY displacement was '+
   unit(Math.max(...run.flatMap(r=>r.channels.map(c=>c.dummy_startup_mv))),1,2)+' mV during reset release. After the two settling cycles the maximum was '+
   unit(Math.max(...run.flatMap(r=>r.channels.map(c=>c.dummy_peak_mv))),1,2)+' mV. Revisit trims and startup with the global wiring.';
 $('section-receipt').textContent=JSON.stringify({...info,cases:info.cases.map(({wave,...v})=>v)},null,2);
 async function showSection(){
   const r=run.find(x=>x.inputs.temperature===Number($('section-model').value)), w=r.wave;
   const layout={height:850,margin:{l:78,r:23,t:94,b:67},hovermode:'x',legend:{orientation:'h',y:1.055},
       shapes:[{type:'rect',xref:'x',yref:'paper',x0:250,x1:451,y0:0,y1:1,line:{width:0},fillcolor:'#e4d3a8',opacity:.26,layer:'below'}]};
   const rows=['Active CSA (mV)','Quiet CSAs (mV)','Return error (mV)','EVAL (V)','CAPTURE (V)','PHASE (V)','EVENT (V)','EN (V)'];
   rows.forEach((label,i)=>{
     const suffix=i?String(i+1):'', hi=1-i/rows.length;
     layout['xaxis'+suffix]={...(i===7?axis('Time (ns)'):{}),anchor:'y'+suffix,showticklabels:i===7,
       ...(i?{matches:'x'}:{range:[0,r.power.right_ns]})};
     layout['yaxis'+suffix]={...axis(label),domain:[hi-.096,hi],anchor:'x'+suffix,
       title:{text:label,font:{size:11}},nticks:3,...(i>=3?{range:[-.15,1.98]}:{})};
   });
   const traces=[];
   function trace(row,key,i,offset=0,scale=1,legend=false){
     const suffix=row?String(row+1):'', values=w[key+'_'+i];
     traces.push({x:w.ns,y:values.map(y=>(y-offset)*scale),xaxis:'x'+suffix,yaxis:'y'+suffix,
       mode:'lines',name:legend?'Input '+i:key+' '+i,showlegend:legend,legendgroup:'r'+i,
       line:{color:[color.a,color.b,color.c,color.d][i],width:i===0?1.6:1.1,dash:i===3?'dot':'solid'}});
   }
   for(let i=0;i<4;i++)trace(i?1:0,'CSA_OUT',i,w['CSA_OUT_'+i][0],1000,true);
   for(let i=0;i<4;i++)trace(2,'DUMMY',i,.9,1000);
   ['EVAL','CAPTURE','PHASE','EVENT','EN'].forEach((key,i)=>{
      trace(i+3,key,0);
      if(i<3)trace(i+3,key,3);
   });
   await plot('section-scope',traces,layout);
 }
 watch('section-model',showSection);
 await showSection();
 }
 {
 const s=d.services, b=s.bypass, ctrl=s.control, p=s.pads;
 const curve=b.rows.filter(r=>r.drive==='VDD');
 await plot('bypass-ac',curve.map(r=>({x:r.freq_hz.map(x=>x*1e-6),y:r.pair_pf,
    name:r.temperature+' K '+(r.model==='pex'?'extracted':'schematic'),mode:'lines',
    line:{color:r.temperature===77?color.c:color.b,dash:r.model==='source'?'dash':'solid'}})),
    {height:420,margin:{l:65,r:14,t:85,b:65},xaxis:axis('Frequency (MHz)'),yaxis:axis('Rail capacitance (pF)')});
 $('bypass-description').textContent=curve.filter(r=>r.model==='pex').map(r=>{
   const source=curve.find(z=>z.model==='source'&&z.temperature===r.temperature);
   return 'At '+r.temperature+' K, the extracted pair has '+unit(r.pair_pf[0],1,3)+' pF at 1 MHz, '+
     unit(r.pair_pf[0]-source.pair_pf[0],1,3)+' pF above the intrinsic value. The positive rail couples '+
     unit(r.substrate_pf[0],1,3)+' pF to substrate.';
 }).join(' ');
 const rtl=ctrl.logic.rtl, burst=rtl.active_epochs.at(-1);
 $('control-status').textContent='The '+ctrl.source.sequential.toLocaleString('en-US')+' controller registers and '+
   ctrl.source.icg+' clock gates share an isolated region. Verilator checked '+rtl.master_edges_checked.toLocaleString('en-US')+
   ' master edges, '+rtl.frame_count+' configuration transactions and '+rtl.active_epochs.length+' acquisition intervals. '+
   'With 256 consecutive all-high inputs the receiver delivered '+burst.sent.toLocaleString('en-US')+' counts and reported '+
   burst.lost.toLocaleString('en-US')+' lost in blocks '+burst.missing.join(', ')+'. Formal checks covered the epoch sequencer, divider and slot schedule.';
 const modes=ctrl.power.cases;
 await plot('control-heat',[{x:modes.map(r=>r.total_uw),y:['Clocks off','Waiting','Quiet · 10 MHz','All slots · 10 MHz','Quiet · 5 MHz','Spies on','Shift · 1 MHz','Shift · 100 kHz'],
   type:'bar',orientation:'h',marker:{color:color.a},hovertemplate:'%{x:.2f} µW<extra></extra>'}],
   {height:405,margin:{l:132,r:20,t:20,b:60},xaxis:axis('Controller power (µW)'),yaxis:{automargin:true,autorange:'reversed'}});
 for(const {name,checks}of ctrl.timing.corners)cell('control-timing',[name,...['Setup','Hold','Recovery','Removal'].map(k=>unit(checks[k].minimum_ns,1,3))]);
 $('control-exceptions').textContent='At the typical corner '+ctrl.timing.corners[0].checks.Hold.reasons['False Path']+
   ' asynchronous hold checks are excluded. The six views use commercial timing libraries. The assembled timing study adds interconnect between the blocks. A 77 K digital timing library remains unavailable.';
 $('pad-device').textContent='The '+p.protection+' protected analog inputs use secondary diodes. At 1 MHz their incremental input capacitance over the pad cell is '+
   p.secondary.delta.map(q=>unit(q.extra_ff)+' fF at '+q.k+' K').join(' and ')+'. The extracted series resistance is '+
   p.secondary.selected.map(q=>unit(q.series_ohm,1,1)+' Ω').join(' and ')+', respectively. The MOS clamp comparison added about '+
   unit(s.mos.delta[0].delta_leak_fa,1e-3,1)+' pA at room temperature. That leakage alone could dominate a quiet input.';
 $('pad-summary').textContent='The pad-only comparison covers '+p.slots+' bond positions and '+p.geometry.probes.toLocaleString('en-US')+
   ' physical probes. Strict LVS matched '+p.lvs.matched_ports.layout+' ports and '+p.lvs.matched_instances.layout.toLocaleString('en-US')+
   ' reduced components. The wire-bond and antenna decks passed. This coupon uses temporary supply straps.';
 const rules=Object.entries(p.location).filter(([k])=>/^(ESD|LUP)/.test(k));
 $('pad-limit').textContent='In this earlier coupon, with all '+p.markers['58/0']+' clamp regions explicitly identified, '+
   rules.reduce((sum,[k,q])=>sum+q.raw,0).toLocaleString('en-US')+' protection and latch-up markers were inside the original I/O and clamp bodies. No Q-Pix waiver was applied.';
 for(const [name,row] of rules)cell('pad-rules',[name,row.raw.toLocaleString('en-US'),Object.keys(row.by_cell).join(', ')]);
 $('services-proof').textContent=JSON.stringify({blocks:s.blocks,control:ctrl.logic,timing:ctrl.timing,power:ctrl.power,
   event:s.limits.event,padframe:p.physical,location:p.location,erc:p.erc,lvs:p.lvs,bypass:b.model},null,2);
 }
 const hardware=d.assembly, pcb=hardware.dust;
 $('field-id').textContent='Earlier placement · Provider '+pcb.revision.slice(0,12)+' · GDS SHA-256 '+
   hardware.geometry.geometry.slice(0,16)+'… · Full digests in the verification details.';
 const roleColors={dust:'#be753d',channel:'#27837f',bias:'#b65e79',phase:'#6f559d',
        readout:'#38688b',return:'#368a8c',event:'#729eb5',digital:'#476789',
        standalone:'#893f65',witness:'#87608a',interface:'#3174a0'};
 const shortName=n=>n.replace('DUST_MM2_','').replace('_PX',' PX').replace('Burst readout','256-entry FIFO');
 const tag=n=>shortName(n).replace('GSSG PX','RF input').replace('ANT PX','Antenna').replace('TRIAL','Electrode').replace('RAD','Radiation');
 const layoutAnnotations=(block,col,caption)=>({x:(block.bounds[0]+block.bounds[2])/2,y:(block.bounds[1]+block.bounds[3])/2,
     text:caption,showarrow:false,font:{size:innerWidth<540?9:11,color:col}});
 const frame=(x0,x1,y0,y1,top=15)=>({
     height:Math.min(610,Math.max(312,$('die-map').clientWidth+18)),
     xaxis:{...axis('x (µm)'),range:[x0,x1],constrain:'domain',nticks:6},
     yaxis:{...axis('y (µm)'),range:[y0,y1],scaleanchor:'x',scaleratio:1,constrain:'domain',nticks:6},
     showlegend:false,margin:{l:59,r:14,b:53,t:top},hovermode:'closest'});
 const outline=block=>{
   const [x,u,y,v]=block.bounds,fill=roleColors[block.role]||color.muted;
   return {x:[x,y,y,x,x],y:[u,u,v,v,u],mode:'lines',fill:'toself',
     line:{width:block.master?1:.9,color:fill,dash:block.master?'solid':'dot'},
     fillcolor:fill+(block.master?'d9':'13'),name:block.name,hoveron:'fills',
     text:block.name+'<br>'+(block.master||'Reserved area'),
     hovertemplate:block.name+'<br>'+(block.master||'Reserved area')+'<br>'+unit(y-x,1,1)+' × '+unit(v-u,1,1)+' µm<extra></extra>'};
 };
 const map=hardware.blocks.map(b=>outline(b));
 const labels=hardware.blocks.filter(b=>['dust','readout'].includes(b.role)).map(b=>layoutAnnotations(b,'white',tag(b.name)));
 map.push({x:hardware.pads.map(p=>p[3]),y:hardware.pads.map(p=>p[4]),mode:'markers',
           marker:{symbol:'square',size:4,color:'#3d586a'},customdata:hardware.pads,
           hovertemplate:'Bond %{customdata[0]} · %{customdata[2]}<br>%{x} × %{y} µm<extra></extra>'});
 await plot('die-map',map,{...frame(-80,5080,-80,5080),annotations:labels});
 for(const code of ['GSSG_PX','RAD','TRIAL','ANT_PX']){
   const p=pcb.parts.find(x=>x.cell==='DUST_MM2_'+code);
   const checks=hardware.checks.results[p.cell], place=p.site;
   const contacts=hardware.terminals.rows.find(q=>q.cell===p.cell);
   cell('islands',[(place[1]?'North':'South')+(place[0]?'east':'west'),p.cell,p.function,p.openings.length,
                    contacts.return_taps.toLocaleString('en-US'),checks.counts.Ports+' / '+checks.counts.Nets,checks.lvs]);
 }
 const {space}=hardware;
 const rf=space.rf;
 const north=hardware.pads.filter(q=>q[1]==='N');
 const local=north.filter(q=>q[3]>=1340&&q[3]<=1980);
 for(const [x,y,name] of rf){
    const near=north.reduce((a,b)=>Math.abs(a[3]-x)<Math.abs(b[3]-x)?a:b);
    cell('rf-order',[name,unit(x,1,0),unit(y,1,1),near[0]+' · '+near[2]]);
 }
 const openings=(x,y,w,h,name,fill)=>({
    x:[x-w,x+w,x+w,x-w,x-w],y:[y-h,y-h,y+h,y+h,y-h],mode:'lines',line:{color:fill,width:1},
    fill:'toself',fillcolor:fill,hoveron:'fills',name,text:name+' · '+x+', '+y+' µm',
    hovertemplate:name+'<br>'+x+', '+y+' µm<extra></extra>'});
 const leads=rf.map(([x,y])=>({x:[x,x],y:[y,5000],mode:'lines',line:{color:'#cfa37b',width:1.2,dash:'dot'},
      hoverinfo:'skip'}));
 const witnesses=hardware.blocks.filter(b=>b.master&&b.bounds[3]>4200&&b.bounds[0]<1980&&b.bounds[2]>1340);
 const rfPlot=[...witnesses.map(b=>outline(b)),...leads,
      ...local.map(([n,side,name,x,y])=>openings(x,y,26.5,47.62,n+' · '+name,'#395b70')),
      ...rf.map(([x,y,n])=>openings(x,y,40,21.5,n,'#ba602b'))];
 const desc=(x,y,text,fg,angle=0)=>({x,y,text,showarrow:false,font:{size:11,color:fg},textangle:angle});
 const narrow=innerWidth<600;
 const view=frame(1345,1971,3990,5080);
 delete view.yaxis.scaleanchor;
 delete view.yaxis.scaleratio;
 view.height=485;
 view.shapes=[{type:'line',x0:1345,x1:1971,y0:5000,y1:5000,line:{color:color.dark,dash:'dash',width:1.4}},
              {type:'line',x0:1345,x1:1971,y0:4159.5,y1:4159.5,line:{color:color.b,width:1}}];
 view.annotations=[...rf.map(([x,y,n])=>desc(x,y-59,'<b>'+n+'</b>',color.dark)),
    ...local.map(p=>desc(p[3],5030,p[0],color.dark)),
    desc(1616,4418,'Test channel',color.dark),
    desc(1658,4779,narrow?'North · Q-Pix':'North · Q-Pix pad openings',color.dark),
    desc(1908,4514,'880.5 µm',color.a,-90)];
 await plot('rf-access',rfPlot,view);
 const data=space.area_mm2;
 const usage=[['qpix','Q-Pix cells',color.a],['smart_dust','Smart Dust','#ba602b'],
     ['perimeter','Perimeter','#456273'],['reserved','Reservations',color.c],
     ['streets','Cut streets','#d59a41'],['bank_space','Bank space','#749c9d'],
     ['extra_wires','Extra wires','#697095'],['unassigned','Unassigned','#8a989f']];
 const areas=usage.map(([key])=>data[key]);
 await plot('field-area',[{type:'bar',orientation:'h',x:areas,y:usage.map(x=>x[1]),
     marker:{color:usage.map(x=>x[2])},text:areas.map(v=>unit(v,1,3)),textposition:'outside',
     cliponaxis:false,hovertemplate:'%{y}<br>%{x:.4f} mm² · %{customdata:.1f}%<extra></extra>',
     customdata:areas.map(v=>100*v/25)}],
     {height:370,margin:{l:107,r:30,t:14,b:54},xaxis:{...axis('Projected area (mm²)'),range:[0,10]},
      yaxis:{automargin:true,autorange:'reversed'},showlegend:false});
 for(const side of [5000,4900,4800,4500]){
   const maxBonds=[...'NESW'].map(s=>{
      const row=space.pad_rows[s];
      const gaps=row.pitch_um.flatMap(([width,n])=>Array(n).fill(width));
      let room=side-row.first_offset_um-row.last_offset_um, n=1;
      for(const gap of gaps){if(room<gap)break;room-=gap;n++;}
      return n;
   });
   cell('size-options',[unit(side,.001,1)+' mm',unit(25-side*side/1e6,1,2)+' mm²',maxBonds.join(' / '),
      hardware.pads.length-maxBonds.reduce((a,b)=>a+b,0)]);
 }
 $('space-note').textContent='The unassigned area is '+unit(data.unassigned)+' mm², or '+
     unit(data.unassigned,4,1)+'% of the field. Placed Q-Pix and Smart Dust blocks occupy '+
     unit(hardware.physical_mm2,1,3)+' mm² together. The '+unit(data.reserved,1,3)+
     ' mm² of reservations includes control logic, EVENT routing, local returns, optional trims and test access.';
 const ports=hardware.ports.blocks;
 const examples=Object.keys(ports).filter(n=>['standalone','witness'].includes(ports[n].role));
 for(const [label,names,todo] of [
   ['West and east banks',['W bank','E bank'],'Only 32 SUM pins and four supply terminals per bank were routed. Remaining paths included bias, DUMMY, phases, controls and EVENT.'],
   ['Clock receiver',['Clock receiver'],'The connection from restored MCLK to the clock selector and divider was open.'],
   ['Pulse generator',['Phase'],'Supply and guard, CLK_IN, RUN, RESET, six 10-bit trim words and three phase outputs.'],
   ['Reference source',['Reference'],'External masters, rails and distribution to local loads.'],
   ['256-entry readout',['Burst readout'],'Only BIT_OUT and TX_ON reached the predriver. Missing paths included EVENT, clocks, control, status, spy outputs, supplies and guard.'],
   ['Main DATA predriver',['DATA'],'The predriver had only local routes.'],
   ['Three spy predrivers',['SPY_A','SPY_B','SPY_CLK'],'The data, strobe and enable paths were open.'],
   ['Eleven test copies',examples,'Power, bypass, isolation, stimulus and observation.']]){
    const sum=k=>names.reduce((total,n)=>total+ports[n][k],0);
    cell('port-audit',[label,sum('top')+' / '+sum('pins'),todo]);
 }
 const cuts=hardware.cuts.lines;
 for(const r of cuts){
   const hint=r.axis+' = '+r.center_um;
   $('cut-step').add(new Option(r.order+' · '+hint+' µm',r.order));
   cell('cut-rows',[r.order,r.axis,r.center_um,r.from_um+' – '+r.to_um]);
 }
 async function displayCut(){
   const chosen=Number($('cut-step').value);
   const shapes=hardware.blocks.filter(b=>b.role==='dust').map(b=>outline(b));
   const positions=pcb.parts.flatMap(p=>p.openings.map(q=>[...q.field_um,shortName(p.cell)+' · '+q.name]));
   shapes.push({x:positions.map(v=>v[0]),y:positions.map(v=>v[1]),text:positions.map(v=>v[2]),mode:'markers',
      marker:{size:5,symbol:'square',color:'#fff2c9'},hovertemplate:'%{text}<br>%{x:.2f}, %{y:.2f} µm<extra></extra>'});
   for(const r of cuts){
     const light=chosen && chosen!==r.order;
     const fixed=[r.center_um,r.center_um],span=[r.from_um,r.to_um];
     shapes.push({x:r.axis==='X'?fixed:span,y:r.axis==='Y'?fixed:span,mode:'lines',
       line:{width:light?1:chosen?3:1.6,dash:light?'dot':'dash',color:light?'#afbec3':color.a},
       hovertemplate:'Cut '+r.order+' · '+r.axis+' = '+r.center_um+' µm<extra></extra>'});
   }
   $('cut-readout').textContent=chosen ? (chosen<3?'Full-width cut across both sacrificial Q-Pix banks.':
      chosen<5?'Trim the released strip.':'Separate the columns and rows on the released piece.') :
      'Yellow marks show the 25 probe openings. Zoom to inspect a street or a terminal.';
   await plot('cut-view',shapes,{...frame(-50,5050,2460,4510),
       height:Math.max(246,.50*$('cut-view').clientWidth+75),annotations:labels.filter(a=>a.y>2800)});
 }
 const dimensions=['kerf-width','kerf-shift','kerf-damage'].map($);
 function estimateClearance(){
   const target=$('kerf-result');
   target.classList.remove('limit');
   if(dimensions.some(el=>el.value==='')){
     target.textContent='Enter all three values to estimate margins.';
     return;
   }
   const [width,shift,damage]=dimensions.map(el=>el.valueAsNumber);
   const [dx,dy]=hardware.cuts.nominal_pitch_um;
   if(!dimensions.every(el=>Number.isFinite(el.valueAsNumber)&&el.valueAsNumber>=0)||
        width<=0||width+2*shift>=Math.min(dx,dy)||!Number.isFinite(width+shift+damage)){
       target.textContent='Use a positive kerf and nonnegative allowances. The cuts must leave a piece on both axes.';
       target.classList.add('limit');
       return;
   }
   const loss=width/2+shift+damage;
   const guard=Math.min(...cuts.map(q=>q.edge_to_guard_um))-loss;
   const street=hardware.cuts.street_um/2-loss;
   const side=Math.min(...cuts.filter(q=>q.spans_qpix).map(q=>q.pad_opening_gap_um))-loss;
   const summary=guard<=0?'Loss reaches the Smart Dust guard.':street<=0?'Loss reaches the die envelope.':'Loss stays within the clear street at the tags.';
   if(street<=0)target.classList.add('limit');
   target.textContent=summary+' Guard margin '+unit(guard)+' µm. Street margin '+unit(street)+
       ' µm. Nominal piece '+unit(dx-width)+' × '+unit(dy-width)+' µm, each dimension ±'+unit(shift*2)+
       ' µm. Opening margin on the discarded Q-Pix edge '+unit(side)+' µm.'+
       (side<=0?' Inspect possible pad-metal contact during the first two cuts.':'');
 }
 for(const el of dimensions)el.addEventListener('input',estimateClearance);
 $('kerf-clear').onclick=()=>{dimensions.forEach(el=>el.value='');estimateClearance();};
 watch('cut-step',displayCut);
 await displayCut();
 const totals=hardware.die, layers=Object.keys(totals.density);
 const {gates,supply_warnings:supplies}=hardware.rules.locations;
 const counts=totals.main.nonzero;
 const items=[
   [['PO.R.4'],'Floating gates',gates.qpix_link64+' markers in the FIFO core, '+gates.CLK_PHASE_DNW_V2+
    ' in the phase generator, '+gates.outside+' in pad bodies before control and data routing.'],
   [['ESD.24g','ESD.25g','ESDIMP.S.2'],'ESD geometry','The stored examples lay inside the PDDW0204SCDG cell.'],
   [['ESD.WARN.4'],'Power pad recognition',supplies.AVDD+' AVDD and '+supplies.DVDD+' DVDD openings on the earlier pad arrangement.'],
   [['LUP.3.3g_3.3V','LUP.5.3g_3.3V'],'Latch-up','The earlier library and voltage settings required a separate geometry check.'],
   [['PO.R.3','PO.R.5','OD.R.1','OD.R.3','M1.R.1','M2.R.1','M3.R.1','M4.R.1','M5.R.1','UTM40K.R.1'],
      'Density and fill','This placement still lacked the supply mesh, bypass arrays and residual fill.'],
   [['DRM.R.1'],'Manual review','The main deck also requests manual review.']
 ];
 for(const [keys,title,action] of items){
   cell('main-findings',[title,keys.reduce((sum,key)=>sum+counts[key][0],0).toLocaleString('en-US'),action]);
 }
 const coverage=(name,table,fill)=>({type:'bar',name,x:layers,y:layers.map(n=>table[n]),marker:{color:fill},
    hovertemplate:'%{x} · %{y:.2f}%<extra>%{fullData.name}</extra>'});
 await plot('coverage',[coverage('Same ring without tags',hardware.control.views.qpix.density,color.muted),
    coverage('Shared field',totals.density,color.a)],{height:345,barmode:'group',yaxis:axis('Drawn metal (%)'),
    xaxis:axis('Metal layer')});
 $('assembly-audit').textContent=JSON.stringify({...hardware,blocks:undefined,pads:undefined},null,2);

 const chart=function(rows,xrange,count,margin=54){
   const layout={margin:{t:margin,b:55,l:71,r:16},showlegend:count>1,hovermode:'x unified',
    height:rows.length*105+105,xaxis:{...axis('Time (ns)'),range:xrange,anchor:'y'+rows.length},
    legend:{orientation:'h',y:1.022,yanchor:'bottom',x:0,font:{size:11},tracegroupgap:0},
    annotations:[],shapes:[]};
   rows.forEach(([title,unit,span],i)=>{
     const tail=i?String(i+1):'',y1=1-i/rows.length,y0=y1-.77/rows.length;
     const item={domain:[y0,y1],fixedrange:false,nticks:4,zeroline:false,
       gridcolor:'#dee6ea',title:{text:unit,standoff:5},automargin:true};
     if(span)item.range=span;
     layout['yaxis'+tail]=item;
     layout.annotations.push({x:0,y:y1,xref:'paper',yref:'paper',text:'<b>'+title+'</b>',
       xanchor:'left',yanchor:'bottom',showarrow:false,font:{size:11,color:color.dark}});
   });
   return layout;
 };
 const line=(x,y,i,stroke,title,group)=>({x,y,name:title,mode:'lines',type:'scatter',
    line:{color:stroke,width:1.55,simplify:false},yaxis:i?'y'+(i+1):'y',showlegend:!!group&&i===0,
    legendgroup:group,hovertemplate:'%{y:.4f}<extra>'+title+'</extra>'});
 const fe=d.channel,clock=d.clock;
 const kindName={schematic:'Schematic',initial:'Original bias · PEX',trimmed:'Formal cell · PEX',plates:'Shared field · PEX',
                 training:'Commanded · PEX',baseline:'First grid · PEX',reinforced:'Reinforced · PEX'};
 const tempRow=k=>k===77?'77 K':'298.15 K';
 for(const r of fe.rows){
   if(r.kind==='training'){
     const p=fe.reference.rows.find(s=>s.k===r.k);
     cell('trim-rows',[tempRow(r.k),r.bias_offset_mv+' mV',unit(p.target_v,1,6)+' V',
        unit(r.single_return_fc,1,3)+' fC',unit(r.return_step_proxy_fc,1,3)+' fC',
        unit(p.suggested_seed_a,1e9,1)+' nA']);
   }else{
     cell('channel-rows',[tempRow(r.k),kindName[r.kind],r.calibration_count+' / '+r.deposit_count,
       unit(r.return_step_proxy_fc,1,3),unit(r.peak_excursion_mv),unit(r.outside_50mv_ns,1,1),
       unit(r.quiet_w.rail_w,1e6)+' / '+unit(r.burst_w.rail_w,1e6),unit(r.record_w.positive_source_w,1e6)]);
   }
 }
 const withoutScope=data=>JSON.stringify(data,(k,v)=>k==='scope'?undefined:v,2);
 $('fe-audit').textContent=withoutScope(fe);
 $('timing-audit').textContent=withoutScope({...clock,resistance:clock.resistance.stages});
 const feRows=[['CSA output − 0.9 V','mV'],['SUM − 0.9 V','mV'],['Calibration input','V',[.78,.93]],
    ...['EVAL','CAPTURE','Comparator output','HELD','EVENT','PHASE','EN'].map(n=>[n,'V',[-.18,2.02]])];
 async function channel(){
    const k=Number($('fe-k').value),kind=$('fe-kind').value;
    const r=fe.rows.find(q=>q.k===k&&q.kind===kind);
    const s=r.scope;
    const series=['CSA_OUT','SUM','INJ_CAL','EVAL','CAPTURE','CMP_OUT','HELD','EVENT','PHASE','EN']
       .map((key,i)=>line(s.time_ns,i<2?s[key].map(v=>1000*(v-.9)):s[key],i,
                      [color.a,color.c,color.d,color.c,color.c,color.d,color.a,color.a,color.b,color.b][i],key));
    const layout=chart(feRows,[0,2620],1,38);
    layout.yaxis.range=[Math.min(-52,Math.min(...series[0].y)-3),Math.max(55,Math.max(...series[0].y)+3)];
    layout.shapes=[{type:'line',xref:'paper',yref:'y',x0:0,x1:1,y0:5,y1:5,line:{color:color.b,dash:'dot',width:1}}];
    if(!r.forced_training)layout.shapes.push({type:'rect',x0:1250,x1:1451,y0:0,y1:1,
      xref:'x',yref:'paper',fillcolor:'#e89c3d',opacity:.15,line:{width:0},layer:'below'});
    $('fe-caption').textContent='EN ticks (from zero)   '+r.pulse_ticks.join(', ')+
          '   ·   Quiet CSA swing '+unit(r.quiet_pp_mv)+' mV p–p   ·   Peak excursion '+unit(r.peak_excursion_mv)+' mV';
    await plot('fe-scope',series,layout);
 }
 watch('fe-k',channel); watch('fe-kind',channel);
 $('fe-detail').onclick=()=>{
   const trace=$('fe-scope').data[0];
   const local=trace.y.filter((v,i)=>trace.x[i]>=1417&&trace.x[i]<=1446);
   return Plotly.relayout('fe-scope',{'xaxis.range':[1417,1446],
       'yaxis.range':[Math.min(...local)-1,Math.max(...local)+1]});
 };
 $('fe-all').onclick=channel;
 await channel();
 const rails=clock.resistance;
 const stages=['First grid','Upper metal','Upper + local','Revised plates'];
 rails.stages.forEach((a,i)=>cell('rail-rows',[stages[i],...a.ohm.slice(1).map(v=>unit(v)+' Ω')]));
 const pairs=rails.rows.slice().sort((a,b)=>a[3]-b[3]);
 const compare=stages.map((name,i)=>({type:'scatter',mode:'markers',name,
    marker:{color:[color.muted,color.b,color.a,color.d][i],size:5,opacity:.73},
    x:pairs.map((v,j)=>j+1),y:pairs.map(v=>v[i+3]),customdata:pairs,
    hovertemplate:'%{customdata[2]} · (%{customdata[0]:.2f}, %{customdata[1]:.2f}) µm<br>%{y:.3f} Ω<extra>'+name+'</extra>'}));
 await plot('rail-compare',compare,{height:373,xaxis:axis('Physical finger, sorted by original resistance'),
    yaxis:axis('Resistance to VSS (Ω)')});
 for(const r of clock.rows){
    const t=r.timing.mean_edge_delays_s;
    const err=Math.max(...r.timing.cycles.flatMap(c=>c.edge_delays_s.map((v,i)=>Math.abs(v-r.target_s[i]))));
    cell('clock-rows',[tempRow(r.temperature_k),kindName[r.kind],unit(t[5]-t[4],1e9,3),unit(err,1e9,3),
      unit(r.power.upstream_w,1e6),unit(r.power.total_w,1e6),unit(r.power.joule_per_clock,1e12),
      r.strict_timing_passed?'Pass':'Outside']);
 }
 async function timing(){
    const k=Number($('timing-k').value);
    const subset=clock.rows.filter(q=>q.temperature_k===k);
    const names=['CLK_IN','EVAL','CAPTURE','PHASE','VDD','V_SUPPLY:p'];
    const rows=[['Clock at generator input','V'],['EVAL','V'],['CAPTURE','V'],['PHASE','V'],
       ['Rail drop from 1.8 V','mV'],['Current drawn upstream','µA']];
    const layout=chart(rows,$('timing-zoom').value==='edges'?[-1,18]:[-6,100],4,innerWidth<540?120:80);
    layout.xaxis.title.text='Time since CLK_IN rising edge (ns)';
    const series=subset.flatMap((r,j)=>names.map((name,i)=>{
       const a=r.scope[name].map(v=>i===4?1000*(1.8-v):i===5?-1e6*v:v);
       return line(r.scope.ns,a,i,[color.muted,color.b,color.a,color.d][j],kindName[r.kind],r.kind);
    }));
    $('timing-caption').textContent='Trim words A to F   '+subset[0].wave.trim_words.join(' · ')+
      '   |   Incoming period 6 of 8   |   '+(k===77?'200 ns supply ramp':'Prepowered DC start');
    await plot('timing-scope',series,layout);
 }
 watch('timing-k',timing);watch('timing-zoom',timing);
 await timing();

 const {driver,bias}=d.support;
 for(const row of bias.rows.filter(r=>r.mode==='loop')){
    const transfer=bias.rows.find(r=>r.mode==='transfer'&&r.label===row.label&&r.temperature_k===row.temperature_k);
    cell('bias-results',[tempRow(row.temperature_k),row.fanout,row.local_extra,
       unit(row.prior.phase_margin_deg)+'°',unit(row.phase_margin_deg)+'°',unit(row.crossover_hz,1e-6,3),
       unit(transfer.peak_db,1,3),unit(transfer.dc_mv,1,3)]);
 }
 const ratios=d.support.diagnostic.rows.flatMap(q=>Object.values(q.ratio));
 const minMargin=Math.min(...bias.rows.filter(r=>r.mode==='loop').map(r=>r.phase_margin_deg));
 $('bias-note').textContent='The lowest phase margin was '+unit(minMargin)+'°. With four equivalent loads and ten extra units, reducing the solver conductance from 10⁻¹⁴ S to 10⁻¹⁶ S reduced the calculated input currents by factors of '+
    unit(Math.min(...ratios),1,1)+' to '+unit(Math.max(...ratios),1,1)+'. The solver dominates this result. Actual junction leakage remains unknown.';
 for(const row of driver.rows.filter(r=>r.enabled)){
    const off=driver.rows.find(r=>!r.enabled&&r.k===row.k);
    cell('driver-results',[tempRow(row.k),unit(row.prior.eye_mv)+' / '+unit(row.min_eye_mv),
       unit(row.skew_ns,1e3,1),unit(row.settle_ns),unit(row.active.gross_w,1e3,3),unit(off.active.gross_w,1e9)]);
 }
 $('support-audit').textContent=withoutScope(d.support);
 async function driverPlot(){
    const r=driver.rows.find(q=>q.k===Number($('tx-k').value)&&q.mode===$('tx-mode').value);
    const s=r.scope,on=r.enabled;
    const labels=[['DATA','V',[-.1,1.9]],['EN','V',[-.1,1.9]],['Differential voltage at receiver','mV',on?null:[20,30]],
                  ['Cold supply draw',on?'mW':'µW']];
    const layout=chart(labels,[0,r.stop_ns],1,30);
    layout.shapes=[{type:'rect',x0:r.active.start_ns,x1:r.active.end_ns,y0:0,y1:1,
       xref:'x',yref:'paper',fillcolor:color.a,opacity:.055,line:{width:0},layer:'below'}];
    const series=['input_v','en_v','far_mv','feed_mw'].map((name,i)=>
      line(s.ns,i===3&&!on?s[name].map(q=>q*1000):s[name],i,[color.a,color.c,color.d,color.b][i],labels[i][0]));
    await plot('tx-scope',series,layout);
 }
 watch('tx-mode',driverPlot);watch('tx-k',driverPlot);
 await driverPlot();
};
