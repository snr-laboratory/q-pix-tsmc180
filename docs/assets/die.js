'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async function(){
 const $=id=>document.getElementById(id);
 const data=window.QPIX_WELL;
 function row(id,values){
   const tr=$(id).insertRow();
   for(const v of values)tr.insertCell().textContent=v;
 }
 const colors=['#245e87','#aa3c32','#24736a','#845fa1','#815628','#384557'];
 const font={size:13,color:'#203344'};
 const axis=text=>({title:{text},gridcolor:'#e5e9ea',zerolinecolor:'#c1c9cf',automargin:true});
 const config={responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:"svg"}};
 const map=$('pads'), layout=$('variant'), selector=$('which');
 let pads;
 const legend={orientation:'h',y:1.02,yanchor:'bottom'};
 const draw=(id,traces,xt,yt,extra={})=>Plotly.newPlot(id,traces,
    {margin:{l:64,r:24,t:64,b:58},font,legend,colorway:colors,xaxis:axis(xt),yaxis:axis(yt),...extra},config);
 const category=r=>{
   if(r.signal==='AVDWELL_EXT')return 'Well bias';
   if(r.signal.endsWith('VDD'))return '+1.8 V';
   if(r.signal.endsWith('VSS'))return 'Return';
   return r.signal.startsWith('AIN_')?'Detector':'Signal';
 };
 const coords=(group)=>({x:group.map(r=>r.x_um),y:group.map(r=>r.y_um),customdata:group.map(r=>r.site),
    text:group.map(r=>r.site+' · '+r.signal),type:'scatter',mode:'markers',
    hovertemplate:'%{text}<br>(%{x}, %{y}) µm<extra></extra>'});
 function details(){
   const i=pads.findIndex(r=>r.site===+selector.value);
   const p=pads[i];
   const side=pads.filter(r=>r.side===p.side),j=side.indexOf(p);
   const neighbors=[side[j-1],side[j+1]].filter(Boolean).map(r=>{
     const gap=Math.hypot(p.x_um-r.x_um,p.y_um-r.y_um);
     return r.signal+' ('+Math.round(gap*10)/10+' µm)';
   });
   $('detail').textContent=p.side+' · '+p.site+' · '+p.signal+' · ('+p.x_um+', '+p.y_um+') µm. '+
      p.landing+' · '+p.cell+'. '+p.function+' Adjacent sites include '+neighbors.join(' and ')+'.';
   return Plotly.restyle(map,{x:[[p.x_um]],y:[[p.y_um]]},[4]);
 }
 async function change(){
   const before=pads?.find(p=>p.site===+selector.value);
   const selected=window.QPIX_DIE['mask'+layout.value];
   const url='figures/well-'+selected.design+'.png';
   $('mask-view').src=url;
   $('mask-view').alt='Metal-side view of the '+layout.value+'-bond '+selected.design+' die.';
   $('mask-link').href=url;
   $('mask-caption').textContent=(layout.value==='167'?'Factory':'Project')+' die · '+layout.value+' bonds.';
   $('mask-schematic').href='figures/well-'+layout.value+'.svg';
   $('mask-top').textContent=selected.oa.top;
   $('mask-csv').href='data/well-'+layout.value+'.csv';
   pads=data['pins'+layout.value];
   selector.replaceChildren(...pads.map(p=>new Option(p.site+' · '+p.signal,p.site)));
   const active=pads.find(p=>p.signal===before?.signal && before.direction!=='power')||
                pads.find(p=>p.signal==='AVDWELL_EXT');
   selector.value=String(active.site);
   const groups=['Detector','Signal','+1.8 V','Return','Well bias'];
   const traces=groups.map((name,i)=>({name,...coords(pads.filter(p=>category(p)===name)),
     marker:{color:colors[[0,2,1,5,3][i]],size:i===4?10:7,symbol:i===4?'diamond':'square'}}));
   traces.splice(4,0,{x:[active.x_um],y:[active.y_um],mode:'markers',hoverinfo:'skip',showlegend:false,
               marker:{size:17,symbol:'circle-open',color:'#ab392c',line:{width:2}}});
   const labels=[layout.value+' bonded sites',layout.value==='167'?'Factory ring':'Project ring',
                 'Metal side up','Southwest corner at (0, 0)'];
   const settings={font,margin:{l:56,r:14,t:74,b:58},legend,
        xaxis:{...axis('x (µm)'),range:[-200,5200],constrain:'domain'},
        yaxis:{...axis('y (µm)'),range:[-200,5200],scaleanchor:'x',scaleratio:1,constrain:'domain'},
        annotations:labels.map((text,i)=>({x:2500,y:3200-i*470,text,showarrow:false,font:{size:i===0?17:13}}))};
   await Plotly.react(map,traces,settings,config);
   await details();
 }
 await change();
 map.on('plotly_click',event=>{
   const site=event.points[0]?.customdata;
   if(site){selector.value=String(site);details().catch(fail);}
 });
 selector.onchange=()=>details().catch(fail);
 layout.onchange=()=>change().catch(fail);
 const designs=[167,196];
 const channels=Array.from({length:64},(_,i)=>i);
 const series=(x,y,name,i)=>({x,y,name,line:{width:2,color:colors[i]},mode:'lines'});
 async function loading(){
   const model=Number($('ac-k').value),side=$('ac-port').value,key=$('ac-f').value;
   await draw('loading-plot',designs.map((n,i)=>{
     const t=data['inputs'+n].ac.find(a=>a.k===model&&a.side===side);
     return {...series(channels,t[key],n+' bonds',i),mode:'lines+markers',marker:{size:5}};
   }),'Channel','Effective load (fF)');
 }
 for(const control of ['ac-k','ac-port','ac-f'])$(control).onchange=()=>loading().catch(fail);
 await loading();
 for(const n of designs){
   const rails=data['inputs'+n].rails.rails;
   for(const name of ['AVDD','AVSS','DVDD','DVSS']){
     const cases=rails[name].cases;
     const most=cases.readout?Object.entries(cases.readout.shares).sort((a,b)=>b[1]-a[1])[0]:null;
     row('supply-drop',[n,name,rails[name].bonds,cases.channels.max_drop_ohm.toFixed(3)+' mV',
       cases.local.max_drop_ohm.toFixed(3)+' mV',most?(100*most[1]).toFixed(1)+'% · site '+Number(most[0].slice(4)):'—']);
   }
   for(const q of data['mesh'+n].drive.cases.filter(t=>t.events.length)){
     const power=Object.values(q.power_uw).reduce((v,w)=>v+w,0);
     row('unit-result',[n,q.temperature_k+' K',q.settings.test.packet+' fC',q.events.length,
       q.charge_fc.reduce((v,w)=>v+w,0).toFixed(3)+' fC',q.margin_mv.toFixed(1)+' mV',power.toFixed(2)+' µW']);
   }
   const f=window.QPIX_DIE['mask'+n],r=f.rules;
   row('field-status',[f.design==='factory'?'Factory':'Project','1 reminder / '+r.combined.checks,
      '0 / '+r.plasma.checks,'0 / '+r.bond.checks,...['ports','nets','instances'].map(
           group=>f.lvs['matched_'+group].layout.toLocaleString('en-US'))]);
 }
 await draw('mesh-resistance',designs.map((n,i)=>({
      ...series(channels,data['mesh'+n].body_ohm.slice(0,64),n+' bonds',i),mode:'lines+markers',marker:{size:5}
   })),'Channel','Resistance to well pin (Ω)');
 async function feedback(){
   const t=data['mesh'+$('mesh-ring').value],k=Number($('mesh-k').value);
   const q=t.records.cases.find(e=>e.step_ps===2 && e.temperature_k===k);
   const c=t.curves.find(e=>e.k===k);
   const window={xaxis:{...axis('Time after launch (ns)'),range:[0,21]}};
   $('mesh-note').textContent='Total model load '+q.grid_pf.toFixed(2)+' pF. Clock pickup peaks at '+
      q.cases.quiet.peak_mv.toFixed(3)+' mV on channel '+q.cases.quiet.peak_channel+
      '. Four adjacent hits add up to '+q.cases.four.quiet_delta_mv.toFixed(3)+' mV elsewhere.';
   await draw('common-noise',['0 · far east','32 · far west','63 · near west'].map((name,i)=>
      series(c.ns,c.mv[i],name,i)),null,'Well voltage change (mV)',window);
   await draw('extra-pickup',['1 · one hit','4 · four hits','32 · four hits'].map((name,i)=>
      series(c.ns,c.mv[i+6],name,i)),null,'Additional change (mV)',{xaxis:{...axis('Time after launch (ns)'),range:[0,21]}});
 }
 $('mesh-ring').onchange=$('mesh-k').onchange=()=>feedback().catch(fail);
 await feedback();
 const sum=a=>a.reduce((x,y)=>x+y,0);
 const average=a=>sum(a)/a.length;
 const activeMean=r=>average(r.events.map(i=>r.charge_fc[i]));
 const marked=(x,y,name,c)=>({...series(x,y,name,c),mode:'lines+markers',marker:{size:8},line:{width:1.7,color:colors[c]}});
 for(const n of designs){
   for(const q of data['tied'+n].cases.filter(v=>v.events.length)){
     const ctrl=data['mesh'+n].drive.cases.find(v=>v.temperature_k===q.temperature_k&&v.test===q.test);
     const a=activeMean(ctrl), b=activeMean(q), pct=100*(b/a-1);
     row('tie-results',[n,q.temperature_k+' K',q.settings.test.packet+' fC',a.toFixed(4)+' fC',
       b.toFixed(4)+' fC',(pct>0?'+':'')+pct.toFixed(2)+'%',ctrl.events.length+' → '+q.events.length]);
   }
   for(const v of data['fast'+n].cases){
     const rails=key=>sum(Object.values(v.power[key].rails).map(s=>s.power_uw));
     const signal=sum(Object.values(v.power.send.drivers_uw));
     row('link-results',[n,v.cfg.k+' K',Math.max(...v.skew_ps.map(Math.abs)).toFixed(2)+' ps',
       v.pairs.DATA.center_mv.toFixed(1)+' mV',v.pairs.DATA.errors+' / 12',rails('after').toFixed(1)+' µW',
       (rails('send')/1000).toFixed(3)+' mW',signal.toFixed(2)+' µW']);
   }
   for(const v of data['slow'+n].cases){
     row('slow-results',[n,v.case.condition.temp_k+' K',sum(Object.values(v.inputs).map(q=>q.count)),
       Math.min(...Object.values(v.outputs).map(q=>q.stable_ns)).toFixed(1)+' ns',
       Math.max(...v.release_na.map(Math.abs)).toFixed(2)+' nA',v.pin_uw.toFixed(1)+' µW']);
   }
 }
 for(const n of designs){
   for(const z of data['bias'+n].cases){
     const p=z.live, a=p.settings.ref_na;
     row('bias-points',[n,z.calibration.temperature_k+' K',a.CSA.toFixed(1)+' nA',a.CMP+' nA',a.REPL+' nA',
          p.gate_mean_v.toFixed(4)+' V',activeMean(p).toFixed(4)+' fC',p.events.length,p.headroom_mv.toFixed(1)+' mV']);
   }
   for(const q of data['heat'+n].cases){
     row('tile-cost',[n,q.k+' K',q.packet_fc+' fC',(q.idle_uw/1000).toFixed(3)+' mW',q.return_pj.toFixed(3)+' pJ',
       (q.total_uw/1000).toFixed(3)+' mW',q.per_channel_uw.toFixed(2)+' µW']);
   }
 }
 async function passband(){
   const n=$('load-design').value, k=+$('load-temp').value;
   const sweeps=data['loads'+n].cases.filter(r=>r.k===k);
   const heavy=data['bias'+n].cases.find(r=>r.calibration.temperature_k===k && r.calibration.packet_fc===.5);
   const label=r=>r.layers?r.layers+'L · '+r.tag:r.ac.external_pf+' pF';
   $('load-points').replaceChildren();
   $('board-balance').replaceChildren();
   const lines=sweeps.map((r,j)=>{
      const a=r.ac;
      row('load-points',[label(r),r.channel,a.external_pf.toFixed(3)+' pF',a.mv_fc.toFixed(2)+' mV/fC',
              (a.bw_hz/1e6).toFixed(2)+' MHz',a.peak_db.toFixed(3)+' dB']);
      const trace=series(a.hz.map(v=>v/1e6),a.mv_per_fc,label(r),j);
      if(j>=4)trace.line.dash='dashdot';
      return trace;
   });
   const half=sweeps[0].ac.mv_fc/Math.SQRT2;
   await draw('load-gain',lines,null,'Charge gain (mV/fC)',{
        xaxis:{...axis('Frequency (MHz)'),type:'log',range:[-1,Math.log10(50)],
             tickvals:[.1,.2,.5,1,2,5,10,20,50],ticktext:['0.1','0.2','0.5','1','2','5','10','20','50']},
        shapes:[{type:'line',x0:.1,x1:50,y0:half,y1:half,line:{color:'#484e58',dash:'dash',width:1.2}}]});
   const source=[...sweeps.filter(r=>r.live),{live:heavy.live,ac:{external_pf:3.5}}];
   const step=source.map((r,j)=>{
     const a=r.live, v=a.csa_mv.map(q=>q-a.csa_mv[4]),left=.05*v.at(-1);
     const q=sum(a.charge_fc.slice(2));
     row('board-balance',[label(r),a.events.length,q.toFixed(4)+' fC',left.toFixed(4)+' fC',(q+left).toFixed(4)+' fC']);
     return marked(v.map((_,i)=>i),v,label(r),j);
   });
   await draw('board-steps',step,null,'Change in CSA output (mV)',{
      xaxis:{...axis('Tick'),dtick:1},shapes:[{type:'rect',x0:4.3,x1:6.3,y0:0,y1:1,yref:'paper',
       line:{width:0},fillcolor:'#f9e7d9',layer:'below'}]});
 }
 for(const key of ['load-design','load-temp'])$(key).onchange=()=>passband().catch(fail);
 await passband();
 const items={analog:'Analog inputs',capture:'Capture and switches',follower:'16 local returns',
  shared:'Shared bias',interfaces:'Clock input and I/O',masters:'Current sources',protection:'Protection',
  references:'Well and voltage sources',clock:'Phase generator and tree',control:'Controller',readout:'FIFO and readout',
  repeat:'Repeaters',allowance:'I/O and test reserve',activity:'Activity',termination:'Cold clock load'};
 async function tilePower(){
   const n=$('heat-ring').value,k=+$('heat-k').value,packet=+$('heat-packet').value;
   const q=data['heat'+n].cases.find(v=>v.k===k&&v.packet_fc===packet);
   const termination=+$('heat-termination').value*q.termination_uw;
   const all={...q.parts_uw,activity:sum(Object.values(q.activity_uw)),termination};
   const total=sum(Object.values(all));
   const ordered=Object.keys(all).filter(key=>all[key]>0).sort((a,b)=>all[a]-all[b]);
   $('tile-total').textContent=(total/1000).toFixed(3)+' mW · '+(total/64).toFixed(2)+
      ' µW per channel at '+(100*q.duty).toFixed(3)+'% transmit duty. Each additional 1% of time sending DATA costs '+
      (q.tx_increment_uw/100).toFixed(1)+' µW in the link alone.';
   await draw('tile-heat',[{x:ordered.map(a=>all[a]),y:ordered.map(a=>items[a]),type:'bar',orientation:'h',
     marker:{color:ordered.map(a=>a==='clock'?colors[1]:a==='analog'?colors[2]:a==='termination'?colors[3]:colors[0])},
     hovertemplate:'%{y} · %{x:.4f} µW<extra></extra>'}],'Power (µW)',null,{
       height:490,margin:{t:12,r:24,l:160,b:55},yaxis:{automargin:true,tickfont:{size:11}}});
 }
 for(const key of ['heat-k','heat-ring','heat-packet','heat-termination'])$(key).onchange=()=>tilePower().catch(fail);
 await tilePower();
 async function eventTest(){
   const n=$('event-ring').value,k=+$('event-k').value,t=+$('event-q').value;
   const pair=data['response'+n].tests.filter(r=>r.flat.temperature_k===k && r.flat.packet_fc===t);
   const hit=pair.find(r=>r.flat.channel===0), neighbor=pair.find(r=>r.flat.channel===4);
   const x=hit.flat.events;
   const [ref,one,four]=['flat','one','four'].map(key=>x.map(i=>hit[key].return_fc[i]));
   const scale=sum(ref)/sum(one);
   const residual=a=>a.map((v,i)=>1e3*(scale*v-ref[i]));
   const rms=a=>Math.sqrt(average(a.map(v=>v*v)));
   const maxDelta=Math.max(...four.map((v,i)=>1e3*Math.abs(v-one[i])));
   const peak=Math.max(...neighbor.flat.probe_mv.map((v,i)=>1e3*Math.abs(v-neighbor.four.probe_mv[i])));
   $('event-note').textContent=x.length+' returns. The isolated-pixel scale is '+scale.toFixed(5)+
    '. Three neighbors change a packet by at most '+maxDelta.toFixed(3)+' aC. The scaled cluster residual is '+
    rms(residual(four)).toFixed(3)+' aC RMS. Channel 4 gives '+neighbor.four.events.length+
    ' returns. Its largest sampled amplifier change from the fixed control is '+peak.toFixed(2)+' µV.';
   const ticks={xaxis:{...axis('Active tick'),dtick:1}};
   await draw('event-charge',[marked(x,ref,'Fixed 1.2 V',0),marked(x,one,'Channel 0 alone',1),
     marked(x,four,'Channels 0–3',2)],null,'Charge in channel 0 (fC)',ticks);
   await draw('event-residual',[marked(x,residual(one),'Isolated · calibration',1),
     marked(x,residual(four),'Cluster · same scale',2)],null,'Scaled difference (aC)',
     {xaxis:{...axis('Active tick'),dtick:1},yaxis:{...axis('Scaled difference (aC)'),rangemode:'tozero'}});
 }
 for(const key of ['event-k','event-ring','event-q'])$(key).onchange=()=>eventTest().catch(fail);
 await eventTest();
 async function linkTest(){
   const n=$('link-ring').value,k=+$('link-k').value;
   const a=data['fast'+n].cases.find(q=>q.cfg.k===k),t=a.wave.ns;
   const s=data['slow'+n].cases.find(q=>q.case.condition.temp_k===k).wave;
   const right=(v,key,c)=>({...series(t,v.map(y=>1000*y),key,c),yaxis:'y2'});
   const secondary=title=>({yaxis2:{...axis(title),side:'right',overlaying:'y',showgrid:false},
                      margin:{l:60,r:68,t:66,b:58},xaxis:axis('Time (ns)')});
   await draw('link-clock',[series(t,a.wave.clkC,'Controller',0),{...series(t,a.wave.clkR,'Readout',2),
             line:{dash:'dot',color:colors[2]}},right(a.wave.clk_diff,'MCLK at die',1)],
             null,'Clock (V)',secondary('MCLK differential (mV)'));
   const samples=a.pairs.DATA.samples_mv;
   const times=samples.map((v,i)=>a.cfg.first_ns+a.cfg.flight_ns+(i+.5)*a.cfg.period_ns);
   await draw('link-data',[series(t,a.wave.cmd,'Data in',0),series(t,a.wave.enable,'Enable',2),
           right(a.wave.DATA,'Far end',1),{x:times,y:samples,yaxis:'y2',mode:'markers',name:'Samples',
             marker:{color:colors[3],symbol:'diamond',size:7}}],
           null,'Commands (V)',secondary('DATA differential (mV)'));
   const labels=['ACK','SDO','LOAD','CS_N','SDI','SCLK'];
   const names=['CFG_ACK','CFG_SDO','CFG_LOAD','CFG_CS_N','CFG_SDI','boardCFG_SCLK'];
   await draw('link-slow',names.map((key,j)=>({
        ...series(s.ns.map(v=>v/1000),s[key].map(v=>j+v/2.6),labels[j],j),
        customdata:s[key],hovertemplate:labels[j]+' · %{x:.3f} µs · %{customdata:.3f} V<extra></extra>'
     })),'Time (µs)',null,{showlegend:false,margin:{l:62,r:16,t:20,b:58},
     yaxis:{...axis(null),tickvals:labels.map((_,j)=>j),ticktext:labels,range:[-.25,6]}});
 }
 for(const key of ['link-ring','link-k'])$(key).onchange=()=>linkTest().catch(fail);
 await linkTest();
 const stress=data.clamp.sensitivity.cases;
 const base=stress.filter(q=>q.wave);
 const curves=key=>base.map((r,i)=>({x:r.wave.us,y:r.wave[key],mode:'lines',
      name:r.pull_mv?'+'+r.pull_mv+' mV':'As modeled',line:{width:2,color:colors[i]}}));
 await draw('stall',[...curves('v'),{x:[0,350,425],y:[0,1.8,1.8],name:'Command',mode:'lines',
     line:{color:'#485471',dash:'dot',width:1.6}}],'Time (µs)','Bank supply (V)');
 await draw('inrush',curves('ma'),'Time (µs)','Group current (mA)');
 const controlled=data.clamp.controlled.cases;
 for(const r of controlled.filter(r=>r.profile==='linear'&&(r.limit_ma===25||r.limit_ma===50))){
   const tr=$('stress').insertRow();
   for(const s of [r.pull_mv+' mV',r.rc_percent+'%',r.limit_ma+' mA',r.peaks_ma.vams.toFixed(2)+' mA',
         r.end_v.toFixed(3)+' V'+(r.end_v<1.79?' · stalled':'')])tr.insertCell().textContent=s;
 }
 const models=data.power.cases, whole=$('both-table');
 const stressBoth=models.filter(r=>r.factory&&r.temperature_k===77&&r.corner==='FF'&&
      (r.well.pull_mv===0||(r.well.pull_mv===50&&r.well.rc_percent===120)));
 await draw('both',stressBoth.map((r,i)=>({x:r.wave.us,y:r.wave.d,mode:'lines',
   name:(i?'Stressed':'As modeled')+' · '+r.limit_ma+' mA',
   line:{color:colors[i],width:2,dash:i?'solid':'dash'}})),'Time (µs)','DVDD relative to DVSS (V)');
 for(const r of models.filter(r=>['TT','FF'].includes(r.corner))){
   const tr=whole.insertRow();
   for(const s of [r.factory?'167':'196',r.temperature_k+' K · '+r.corner,r.well.pull_mv+' mV',
      r.well.rc_percent+'%',r.limit_ma+' mA',r.peak_ma.d.toFixed(2)+' mA',
      (r.final_v.d-r.final_v.g).toFixed(3)+' V'+(r.pass_rail?'':' · stalled'),
      (r.total_uw/1000).toFixed(3)+' mW'])tr.insertCell().textContent=s;
 }
 $('well-proof').textContent=JSON.stringify({installed:designs.map(n=>{
    const q=window.QPIX_DIE['mask'+n];return {...q,oa:{...q.oa,pins:undefined},rc:window.QPIX_DIE['rc'+n]};
   }), measurementCircuits:[data.circuit167,data.circuit196],measurementFields:designs.map(n=>data["field"+n]),
   initialization:data.solver,
   testsByRing:designs.map(n=>({bonds:n,mesh:data['mesh'+n].data,replay:data['mesh'+n].replay,
      inputs:data['inputs'+n].measured,grid:data['inputs'+n].rails.extraction,
      receiver:data['response'+n],tie:data['tied'+n],fixed:data['mesh'+n].drive,
      heat:data['heat'+n],bias:data['bias'+n],acSweep:{...data['loads'+n],cases:data['loads'+n].cases.map(
           ({ac:{hz,mv_per_fc,...ac},...info})=>({...info,ac}))},
      links:['fast','slow'].map(name=>{
        const {cases,...meta}=data[name+n];return {...meta,cases:cases.map(({wave,...item})=>item)};
      })})),
   sharedRamp:{...data.power,cases:models.map(({wave,...q})=>q)},models:[...new Set(stress.map(q=>q.model))],
   sensitivity:data.clamp.sensitivity.recipe,control:data.clamp.controlled.recipe,
   tests:[...stress,...controlled].map(({wave,...q})=>q)},null,2);
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(fail);
function fail(e){
 REPORT_STATUS.errors.push(String(e));
 const p=document.getElementById('well-error');
 p.textContent='Display error. '+String(e);
 p.hidden=false;
}
