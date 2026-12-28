'use strict';
window.FOUNDRY_STATUS=window.REPORT_STATUS={ready:false,errors:[]};
(async function(){
 const $=id=>document.getElementById(id);
 const {physical,benches,rails}=QPIX_FACTORY;
 const colors=['#176865','#ae422d','#24669b','#826434','#69598a','#44546a'];
 const config={responsive:true,displaylogo:false,scrollZoom:false};
 const axis=text=>({title:{text},gridcolor:'#e5e9ea',zerolinecolor:'#c1c9cf',automargin:true});
 const draw=(id,curves,x,y,override={})=>Plotly.newPlot(id,curves,{
   margin:{l:70,r:20,t:60,b:58},font:{size:13,color:'#203344'},legend:{orientation:'h',y:1.02,yanchor:'bottom'},
   colorway:colors,xaxis:axis(x),yaxis:axis(y),hovermode:'closest',...override},config);
 const row=(id,fields)=>{
   const item=$(id).insertRow();
   for(const field of fields)item.insertCell().textContent=field;
 };
 const pins=physical.pins;
 const {precedent,standalone}=QPIX_FACTORY;
 for(const name of Object.keys(precedent.pairs.qpix)){
   row('paired-bonds',[name,name.endsWith('AC')?'PAD50LA':'PAD60L',
      precedent.pairs.imager[name],precedent.pairs.qpix[name]]);
 }
 for(const [i,t]of precedent.cells[0].data.entries()){
   const cold=precedent.cells[1].data[i];
   row('cell-inputs',[t.cell,t.pairs,t.ff.toFixed(1)+' fF',cold.ff.toFixed(1)+' fF',
       t.into_fa.toFixed(5).replace('-','−')+' fA']);
 }
 $('library-proof').textContent=JSON.stringify({
   qpix:physical.mask,field:physical.field,combined:physical.drc,standalone,comparison:precedent,
   warnings:physical.geometry.erc.flags,sectorReview:physical.sector.erc.flags,
   matched:physical.lvs,layout:physical.geometry.masters,source:physical.sheet
 },null,2);
 const wired=new Set();
 const hookup=(name,signals,condition)=>{
   const numbers=[];
   for(const key of signals.split(' ')){
     const terminals=pins.filter(p=>p.signal===key);
     if(!terminals.length||wired.has(key))throw Error('Check pin assignment for '+key);
     wired.add(key);
     numbers.push(...terminals.map(p=>p.number));
   }
   row('first-power',[name,numbers.join(', '),condition]);
 };
 hookup('AVDD','AVDD','Analog supply at 1.8 V.');
 hookup('AVSS','AVSS','Analog, substrate and protection return.');
 hookup('DVDD','DVDD','Digital and post-driver feeds together at 1.8 V.');
 hookup('DVSS','DVSS','Isolated logic return.');
 hookup('Clock bias','I_CLK_EXT','Leave off during ramp. Source 5 µA into this pin afterwards.');
 hookup('MCLK P/N','MCLK_P MCLK_N','Keep the driver off during ramp. Apply a static negative differential before clocking.');
 hookup('Bench MCLK and select','MCLK CLK_SEL','Both low for differential operation.');
 hookup('RESET_N, RUN_EN, SYNC_IN','RESET_N RUN_EN SYNC_IN','All low.');
 hookup('SCLK, SDI, SDO, CS_N, LOAD, ACK','CFG_SCLK CFG_SDI CFG_SDO CFG_CS_N CFG_LOAD CFG_ACK',
          'Hold CS_N high from the local supply. SCLK, SDI and LOAD low. Listen on SDO and ACK.');
 hookup('ALERT_N','ALERT_N','Open drain. Pull up to the local 1.8 V rail.');
 for(const key of ['DATA','SPY_A','SPY_B','SPY_CLK']){
    hookup(key+' P/N',key+'_P '+key+'_N','Driver disabled. Fit 47 Ω per leg. Connect receiver bias only after power-up.');
 }
 hookup('VCM, VTH','VCM_EXT VTH_EXT','Start at 900 and 905 mV after power-up.');
 hookup('I_CSA, I_CMP, I_REPL','I_CSA_EXT I_CMP_EXT I_REPL_EXT','Sink the calibrated bias currents after setting VCM and VTH.');
 hookup('Test select and three pulse inputs','HW_TEST_EN EXT_EVAL EXT_CAPTURE EXT_PHASE','All low.');
 hookup('INJ_CAL','INJ_CAL','Hold low in detector mode.');
 hookup('Lab references, REPL, witness, comparator, raw amplifier and capacitor inputs',
        'VREF_L VREF_H REPL_SUM REPL_DUMMY WIT_SUM CMP_P CMP_N RAW_P RAW_N CAP_A CAP_B',
        'Park at 0.900 V after power. Disconnect the parking source before a test.');
 hookup('Monitors and witness outputs','MON_REF WIT_EVENT WIT_EN MON_NEAR MON_FAR WIT_CSA CMP_MON RAW_OUT',
        'Observe with high impedance. Never force these outputs.');
 const electrodes=pins.filter(p=>p.signal.startsWith('AIN_'));
 if(electrodes.length!==64||pins.some(p=>!wired.has(p.signal)&&!electrodes.includes(p)))throw Error('Unassigned pin');
 row('first-power',['64 AIN electrodes','See the pin selector','Begin with injection disconnected. Avoid a DC clamp on SUM.']);
 const kinds=['Detector','Control and links','References and tests','AVDD / AVSS','DVDD / DVSS'];
 const groups=p=>p.direction==='power'?(p.signal[0]==='A'?3:4):
      p.signal.startsWith('AIN_')?0:p.side==='S'&&p.signal!=='I_CLK_EXT'?1:2;
 const map=kinds.map((name,j)=>{
   const list=pins.filter(p=>groups(p)===j);
   return {name,type:'scatter',mode:'markers',marker:{size:9,symbol:j<3?'circle':'square',color:colors[j]},
     x:list.map(p=>p.x_um),y:list.map(p=>p.y_um),customdata:list.map(p=>[p.number,p.signal,p.cell,p.landing]),
     hovertemplate:'%{customdata[0]} · %{customdata[1]}<br>%{x}, %{y} µm<br>%{customdata[2]} · %{customdata[3]}<extra></extra>'};
 });
 map.push({mode:'markers',x:[],y:[],showlegend:false,marker:{size:18,color:'#132a3c',symbol:'circle-open',line:{width:2}},
           hoverinfo:'skip'});
 const limit=[-170,5170];
 await draw('pin-plot',map,'x (µm)','y (µm)',{margin:{l:55,r:18,t:80,b:44},
   xaxis:{...axis('x (µm)'),range:limit,constrain:'domain',dtick:1000},
   yaxis:{...axis('y (µm)'),range:limit,scaleanchor:'x',constrain:'domain',dtick:1000},
   shapes:[{type:'rect',x0:0,x1:5000,y0:0,y1:5000,line:{color:'#849298',width:1},layer:'below'}],
   annotations:['32 sensors','32 sensors','Power and tests','Slow control and links'].map((text,i)=>({
     text,x:[560,4440,2500,2500][i],y:[2500,2500,4440,560][i],textangle:i<2?-90:0,showarrow:false,font:{color:'#536771'}}))});
 const menu=$('select-pin');
 for(const p of pins)menu.add(new Option(p.number+' · '+p.signal,p.number));
 async function select(n){
   const p=pins[n-1];
   menu.value=String(n);
   $('pin-detail').textContent=p.side+' · '+p.signal+' · '+p.cell+' with '+p.landing+' · ('+p.x_um+', '+p.y_um+
      ') µm. '+(p.prior?'Bond '+p.prior+' on the 205-bond trial. ':'')+p.purpose;
   await Plotly.restyle('pin-plot',{x:[[p.x_um]],y:[[p.y_um]]},[map.length-1]);
 }
 menu.addEventListener('change',()=>select(Number(menu.value)).catch(fail));
 $('pin-plot').on('plotly_click',event=>{
   const hit=event.points[0].customdata;
   if(hit)select(hit[0]).catch(fail);
 });
 await select(136);
 const names={AVSS:'VSS to AVSS',TACVDD_E:'Analog east',TACVDD_W:'Analog west',TDCVDD_S:'Digital south',TDCVDD_N:'Digital north'};
 const resistance=Object.entries(names).map(([key,name])=>{
   const {paths,bonds,worst}=rails.nets[key];
   row('rail-table',[name,paths.length,bonds,worst.pad+' · '+worst.signal,worst.supply,worst.ohm.toFixed(3)+' Ω']);
   return {name,mode:'markers',x:paths.map(p=>p.pad),y:paths.map(p=>p.ohm),customdata:paths.map(p=>[p.signal,p.supply]),
     hovertemplate:'%{x} · %{customdata[0]} → bond %{customdata[1]}<br>%{y:.4f} Ω<extra>%{fullData.name}</extra>'};
 });
 await draw('paths-plot',resistance,'Signal bond number','Resistance (Ω)');
 const inputs=QPIX_FACTORY.inputs;
 function span(v){
   return Math.min(...v).toFixed(2)+'–'+Math.max(...v).toFixed(2)+' Ω';
 }
 for(const run of inputs){
   const warm=run.dc.find(x=>x.k===298.15 && x.gmin_s===1e-20).source;
   row('wire-table',[run.bonds+' bonds',...['landing','feedback','gate'].map(n=>span(run.paths.map(p=>p[n]))),
       (-warm.leak_fa.both).toFixed(4)+' fA']);
 }
 async function loads(){
   const k=Number($('load-k').value),side=$('load-side').value,f=Number($('load-mhz').value);
   $('load-table').replaceChildren();
   const data=inputs.map(run=>{
     const r=run.cases.find(c=>c.side===side && c.k===k);
     const y=r.ff.map(x=>x[f-1]);
     const peak=Math.max(...y);
     row('load-table',[run.bonds,...[Math.min(...y),y.reduce((a,b)=>a+b,0)/64,peak].map(t=>t.toFixed(1)+' fF'),
          'AIN '+y.indexOf(peak),(2.5+peak/1000).toFixed(3)+' pF']);
     return {x:y.map((_,i)=>i),y,mode:'markers+lines',name:run.bonds+' bonds',marker:{size:6},line:{width:1.45},
       customdata:run.paths.map(p=>[p.lead,p.metal]),
       hovertemplate:'AIN %{x} · %{y:.2f} fF<br>Wire alone %{customdata[1]:.2f} fF<br>Route %{customdata[0]:.2f} µm<extra>%{fullData.name}</extra>'};
   });
   await draw('sensor-plot',data,'Channel number','Effective capacitance (fF)',{
    xaxis:{...axis('Channel number'),dtick:8},hovermode:'x unified'});
 }
 for(const key of ['load-k','load-side','load-mhz'])$(key).addEventListener('change',()=>loads().catch(fail));
 await loads();
 const transfer=[];
 for(const [i,test]of benches.receiver.dc.slice(0,2).entries()){
   const data=test.sweep_v;
   for(const key of ['50','out'])transfer.push({x:data.pad,y:data[key],name:test.temp_k+' K · '+(key==='50'?'pass node':'logic'),
     mode:'lines',line:{color:colors[i],width:2.4,dash:key==='out'?'solid':'dot'},
     hovertemplate:'%{x:.3f} V in · %{y:.3f} V<extra>%{fullData.name}</extra>'});
 }
 await draw('transfer-plot',transfer,'Pin voltage (V)','Node voltage (V)');
 const group=benches.transfer.find(t=>t.factory);
 for(const x of group.slow){
   const {restored,pad}=x.pins;
   row('logic-table',[x.temperature+' K '+x.corner,x.rail+' V',pad.high_v.toFixed(3)+' V',
       Math.max(...pad.delay_ns).toFixed(2)+' ns',restored.count+' / '+pad.count,x.active_uw.toFixed(1)+' µW']);
 }
 for(const x of group.line)row('line-table',[x.temperature+' K '+x.corner,x.clock_mhz+' MHz',x.series_ohm+' Ω',
    x.min_center_mv.toFixed(1)+' mV',(x.power_uw/1000).toFixed(3)+' mW',(1000*x.idle_uw).toPrecision(3)+' nW']);
 const rising=[];
 for(const [i,t]of benches.startup.filter(t=>t.wave && t.corner==='FF').entries()){
   for(const k of ['v','ma']){
     const voltage=k==='v';
     rising.push({x:t.wave.us,y:t.wave[k],name:t.rise_us+' µs · '+(voltage?'rail':'current'),yaxis:voltage?'y':'y2',
        mode:'lines',line:{color:colors[i],dash:voltage?'solid':'dot',width:2.2},
        hovertemplate:'%{x:.2f} µs · %{y:.3f} '+(voltage?'V':'mA')+'<extra>%{fullData.name}</extra>'});
   }
 }
 await draw('ramp-plot',rising,'Elapsed time (µs)','Supply voltage (V)',{
   yaxis2:{...axis('Source current (mA)'),showgrid:false,overlaying:'y',side:'right'},margin:{l:60,r:70,t:65,b:55}});
 const supply=QPIX_FACTORY.power.cases;
 const base=supply.filter(x=>x.cap_factor===1 && x.limit_ma===25 && !x.expanded && !x.half);
 const starts=base.filter(x=>x.wave).sort((a,b)=>a.rise_us-b.rise_us);
 await draw('full-ramp',starts.map(x=>({x:x.wave.us,y:x.wave.d,name:x.rise_us+' µs',mode:'lines',
    customdata:x.wave.ma,line:{width:2.3,dash:x.pass_rail?'solid':'dash'},
    hovertemplate:'%{x:.2f} µs · %{y:.4f} V · %{customdata:.3f} mA<extra>%{fullData.name}</extra>'})),
    'Elapsed time (µs)','DVDD − DVSS (V)');
 for(const k of [298.15,77])for(const x of base.filter(x=>x.temperature_k===k && x.rise_us===350 && x.corner==='TT'))
   row('power-account',[x.factory?'168 bonds':'205 bonds',k+' K',x.peak_ma.d.toFixed(3)+' mA',
      (x.energy_nj/1000).toFixed(4)+' µJ',(x.total_uw/1000).toFixed(4)+' mW',x.protection_uw.toFixed(4)+' µW']);
 const {grid,slow}=QPIX_FACTORY;
 function drop(x,domain,pattern){
   const a=x.rails[domain+'VDD'].cases[pattern],b=x.rails[domain+'VSS'].cases[pattern];
   return a.at_channels.map((v,i)=>v+b.at_channels[i]);
 }
 async function mesh(){
   const domain=$('grid-domain').value,pattern=$('grid-case').value;
   await draw('grid-plot',grid.map(g=>({name:g.bonds+' bonds',mode:'lines+markers',marker:{size:6},line:{width:1.5},
     y:drop(g,domain,pattern),x:Array.from({length:64},(_,i)=>i),
     hovertemplate:'AIN %{x} · %{y:.4f} mV/mA<extra>%{fullData.name}</extra>'})),
     'Channel number','Supply and return drop (mV/mA)');
 }
 for(const key of ['grid-domain','grid-case'])$(key).addEventListener('change',()=>mesh().catch(fail));
 await mesh();
 for(const [domain,label]of [['A','Analog'],['D','Digital']])for(const [pattern,scope] of
     [['channels','all pixels'],['local','four active pixels']]){
   const a=grid[1].rails[domain+'VDD'].cases[pattern];
   row('grid-table',[label+' · '+scope,...grid.map(g=>Math.max(...drop(g,domain,pattern)).toFixed(3)+' mV/mA'),
         (100*Math.max(...Object.values(a.shares))).toFixed(1)+'%']);
 }
 async function stack(id,signals,unit,height){
   const count=signals.length,space=.022;
   const plot={height,margin:{l:135,r:18,t:14,b:55},showlegend:false,hovermode:'x',
     xaxis:{...axis(unit),anchor:'y'+count,showticklabels:true,showspikes:true,spikemode:'across',spikesnap:'cursor'}};
   const tracks=signals.map(([name,curves,range],i)=>{
     const n=i?i+1:'';
     const title={text:name,font:{size:11}};
     const hi=1-i/count;
     plot['yaxis'+n]={...axis(''),title:undefined,domain:[hi-1/count+space,hi],range,
       tickfont:{size:10},nticks:3,automargin:true};
     plot.annotations=(plot.annotations||[]).concat([{...title,showarrow:false,xref:'paper',yref:'paper',
         x:0,xanchor:'right',xshift:-42,y:hi-.5/count,yanchor:'middle'}]);
     return curves.map(([x,y,color,dash,label])=>({x,y,mode:'lines',yaxis:'y'+n,line:{color,width:1.85,dash},
         name:label||name,hovertemplate:'%{x:.4f} · %{y:.5g}<extra>%{fullData.name}</extra>'}));
   });
   await Plotly.react(id,tracks.flat(),plot,config);
 }
 async function shift(){
   const w=slow[Number($('cfg-ring').value)].cases[Number($('cfg-model').value)].wave;
   const x=w.ns.map(t=>t/1000);
   const names=['CFG_SCLK','CFG_CS_N','CFG_SDI','CFG_LOAD','cmdOEN','CFG_SDO','CFG_ACK'];
   const signals=names.map((n,i)=>[i===4?'OEN':n,[[x,w[n],i>4?colors[1]:colors[0],'solid']],[-.2,2]]);
   await stack('shift-plot',signals,'Time (µs)  ·  all voltages in V',680);
 }
 for(const key of ['cfg-ring','cfg-model'])$(key).addEventListener('change',()=>shift().catch(fail));
 await shift();
 for(const m of slow)for(const r of m.cases)
   row('config-table',[m.bonds+' bonds',r.case.condition.temp_k+' K',r.inputs.CFG_SCLK.delay_ns[1].toFixed(2)+' ns',
       ...['CFG_SDO','CFG_ACK'].map(k=>r.outputs[k].stable_ns.toFixed(1)+' ns'),r.pin_uw.toFixed(1)+' µW']);
 const fast=QPIX_FACTORY.fast;
 async function link(){
   const v=fast.find(r=>r.bonds===Number($('link-ring').value) && r.mhz===Number($('link-mhz').value));
   const result=v.cases[Number($('link-model').value)],w=result.wave;
   const tracks=[['MCLK (mV)','clk_diff',1000],['Receiver (V)','S_MCLK_RX',1],['Control (V)','clkC',1],
      ['FIFO (V)','clkR',1],['Enable (V)','enable',1],['Bit (V)','cmd',1],['DATA (mV)','DATA',1000],['DVDD (mA)','i_d',1000]];
   await stack('link-plot',tracks.map(([name,key,f],i)=>[name,[[w.ns,w[key].map(y=>y*f),i>3?colors[1]:colors[0],'solid']],
       f===1?[-.2,2]:undefined]),'Time (ns)',745);
 }
 for(const key of ['link-ring','link-mhz','link-model'])$(key).addEventListener('change',()=>link().catch(fail));
 await link();
 for(const x of fast)for(const r of x.cases){
   const edges=Object.entries(r.clocks).filter(([k,v])=>k.startsWith('gate')).map(([k,v])=>v.duty).flat();
   const avg=k=>Object.values(r.power[k].rails).reduce((s,v)=>s+v.power_uw,0);
   row('fast-table',[x.bonds,r.cfg.k+' K',x.mhz+' MHz',r.expected_edges,(100*Math.max(...edges)).toFixed(2)+'%',
        r.pairs.DATA.center_mv.toFixed(1)+' mV',avg('after').toFixed(1)+' µW',(avg('send')/1000).toFixed(3)+' mW']);
 }
 for(const group of QPIX_FACTORY.auxiliary)for(const c of group.cases){
   const active=Object.values(c.pairs).filter(p=>p.bits);
   const p=c.power.send;
   row('debug-links',[group.mhz+' MHz · '+(group.through?'warm':'local')+' load',c.cfg.k+' K',active.length,
       Math.min(...active.map(w=>w.center_mv)).toFixed(1)+' mV',
       ((p.rails.a.power_uw+p.rails.d.power_uw)/1000).toFixed(3)+' mW',(p.term_uw/1000).toFixed(3)+' mW']);
 }
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(fail);
function fail(e){
 REPORT_STATUS.errors.push(String(e));
 const output=document.getElementById('error');
 output.hidden=false;
 output.textContent=String(e);
}
