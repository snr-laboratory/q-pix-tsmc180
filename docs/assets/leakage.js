'use strict';
window.LEAKAGE_STATUS=window.REPORT_STATUS={ready:false,errors:[]};
function failed(err){
 const box=document.getElementById('leak-error');
 box.hidden=false;
 box.textContent='Unable to display the measurements. '+String(err);
 LEAKAGE_STATUS.errors.push(String(err));
}
(async function(){
 const data=window.QPIX_LEAKAGE;
 const {budget,bias,switching,geometry,receiver,thermal,distributed,clocked}=data;
 const $=id=>document.getElementById(id);
 const temps=[298.15,77];
 const modes=['present','bias','poly_well'];
 const labels={present:'Existing · 900 mV',bias:'Existing · 680 mV',poly_well:'Passive · 900 mV',poly:'Passive · AVDD well',direct:'Direct · control'};
 const colors=['#225b85','#a33637','#147365','#96561b','#644b91','#57782d','#504548'];
 labels.trim='Fine trim';
 const keyColor={trim:colors[4],present:colors[0],bias:colors[1],poly_well:colors[2],direct:colors[3]};
 const fmt=(n,places=3)=>Number(n).toFixed(places).replace(/^-/,'−');
 const fixed=(n,places=3)=>(n>0?'+':'')+fmt(n,places);
 const kelvin=k=>k+' K';
 const kel=(n)=>Number($(n).value);
 const seq=n=>Array.from({length:n},(_,j)=>j);
 const sum=v=>v.reduce((a,b)=>a+b,0);
 const mean=v=>sum(v)/v.length;
 const add=(id,source)=>{
   const r=$(id).insertRow();
   for(const text of source)r.insertCell().textContent=text;
 };
 const series=(x,y,name,c,more={})=>({type:'scatter',mode:'lines',x,y,name,
    line:{width:1.8,color:c},hovertemplate:'%{x:.5g} · %{y:.6g}<extra>%{fullData.name}</extra>',...more});
 const axis=(title,opts={})=>({title:{text:title},gridcolor:'#e1e4e8',automargin:true,
   zerolinecolor:'#adb6bc',ticks:'outside',...opts});
 const draw=async(id,curves,x,y,extra={})=>{
   const bottom=extra.yaxis3?'y3':extra.yaxis2?'y2':'y';
   const layout={margin:{t:40,l:71,b:52,r:24},font:{size:13,color:'#203344'},
     colorway:colors,hovermode:'closest',legend:{orientation:'h',x:0,y:1.02,yanchor:'bottom'},
     xaxis:axis(x),yaxis:axis(y),...extra};
   layout.xaxis.anchor=bottom;
   await Plotly.react($(id),curves,layout,{responsive:true,displaylogo:false,scrollZoom:false});
 };
 const on=(nodes,update)=>nodes.forEach(id=>$(id).addEventListener('change',()=>update().catch(failed)));
 const tiles=(a,b)=>({yaxis:axis(a,{domain:[.56,1]}),yaxis2:axis(b,{domain:[0,.44]})});
 const nominal=row=>row.corner==='TT'&&row.card==='regular'&&row.gmin_s===1e-20&&
    row.well_v===(row.kind==='well'?.5:0)&&row.nw_v===(row.kind==='poly_well'?1.2:null)&&
    !(row.sum_mv||row.dummy_mv||row.gate_mv||row.supply_mv)&&(row.kind!=='present'||'adjust_mv'in row);
 const held=(k,mode)=>mode==='bias'?
    bias.samples.held.find(r=>r.k===k&&r.cm_mv===680&&r.card==='regular'&&r.corner==='TT'&&!r.supply_mv):
    budget.rows.find(r=>r.k===k&&r.kind===mode&&r.packet===.5&&nominal(r));
 const run=(k,mode,what='hit')=>receiver.cases[Math.trunc(k)+'-'+mode+'-'+what];
 const live=(k,variant,study)=>(variant==='trim'?data.refclock:clocked).cases.find(r=>r.k===k&&r.variant===variant&&r.study===study);
 const pack=(k,kind,packet,stage)=>switching.cases.filter(r=>r.stage===stage&&r.test.kind===kind&&
      r.test.k===k&&r.test.packet===packet);
 const summary=mode=>temps.map(k=>held(k,mode).into_fa);
 for(const mode of modes){
   const currents=summary(mode);
   const interval=v=>Math.abs(v)>1?fmt(500/Math.abs(v),2)+' ms':fmt(.5/Math.abs(v),2)+' s';
   add('summary-table',[labels[mode],...currents.map(v=>fixed(v)+' fA'),...currents.map(interval),
      currents[0]>0?'Cancels charge':'Causes counts']);
 }
 const fineDC=data.trim.study.map(r=>r.anchor.into_fa);
 add('summary-table',['Existing · fine trim',...fineDC.map(v=>fixed(v,4)+' fA'),
   ...fineDC.map(v=>fmt(.5/v,1)+' s'),'Cancels charge']);
 for(const r of budget.traffic){
    add('traffic-table',[kelvin(r.k),r.packet+' fC',fmt(r.tile_hz/64,2),fmt(r.tile_hz,0),
      fmt(r.duty*100,2)+'%',fmt(r.extra_uw,1)+' µW']);
 }
 const gapChoices=[];
 for(const k of temps)for(const variant of modes){
    gapChoices.push([kelvin(k)+' · '+labels[variant],held(k,variant).into_fa]);
 }
 for(const a of data.trim.study)gapChoices.push([kelvin(a.k)+' · '+a.setpoint.mv+' mV',a.anchor.into_fa]);
 gapChoices.push(['Zero offset',0],['−0.1 fA',-.1],['+0.1 fA',.1],['Custom',null]);
 gapChoices.forEach(([txt],i)=>$('gap-model').add(new Option(txt,String(i))));
 $('gap-model').value='5';
 async function gap(){
   const current=kel('gap-current'),b=kel('gap-background'),end=kel('gap-time'),
         packet=kel('gap-packet'),start=kel('gap-threshold'),event=kel('gap-event');
   const box=$('gap-result');
   if(['gap-current','gap-background','gap-time','gap-threshold','gap-event'].some(id=>!$(id).value||!$(id).checkValidity())||start>packet){
      box.textContent='Use a finite input in range. The initial distance must be positive and at most one packet.';
      return;
   }
   const rate=b-current;
   const counts=t=>Math.max(0,1+Math.floor((rate*t-start)/packet+1e-12));
   const remaining=t=>start-rate*t+packet*counts(t);
   const n=counts(end),debt=Math.max(0,-rate*end),threshold=remaining(end);
   const total=event+rate*2e-7;
   const first=threshold/total*200;
   let verdict;
   if(debt>1)verdict='Outside the 20 mV excursion used here. Measure recovery before predicting detection.';
   else if(total<threshold)verdict='This deposit does not reach threshold.';
   else verdict='Ideal first crossing '+fmt(first,1)+' ns after the deposit begins. Clock quantization and settling follow.';
   box.textContent=fmt(n,0)+(n===1?' return':' returns')+' in the gap. '+(debt>1?'':fmt(threshold,4)+' fC remaining to threshold. ')+verdict;
   const points=end>0?seq(401).map(i=>i*end/400):[0];
   const curves=[series(points,points.map(t=>rate*t),'Net incoming charge',colors[0]),
                 series(points,points.map(t=>packet*counts(t)),'Cumulative returns',colors[2])];
   let xp=[],yp=[];
   if(n<=400){
     xp=[0];yp=[start];
     for(let i=0;i<n;i++){
       const t=(start+i*packet)/rate;
       xp.push(t,t);
       yp.push(0,packet);
     }
     xp.push(end);yp.push(threshold);
     curves[1].x=xp;
     curves[1].y=xp.map((x,i)=>Math.floor(i/2)*packet);
     curves[1].y[curves[1].y.length-1]=n*packet;
   }else{
     xp=points;yp=points.map(remaining);
   }
   const top=rate<0?Math.min(end,1/-rate):end;
   if(debt>1){xp=[0,top];yp=[start,1+start];}
   curves.push(series(xp,yp,n>400?'Remaining · sampled':'Remaining to threshold',colors[1],
     {yaxis:'y2',mode:n>400||!end?'markers':'lines',marker:{size:4}}));
   await draw('gap-plot',curves,'Time in gap (s)','Charge (fC)',{...tiles('Charge (fC)','Remaining (fC)'),
     shapes:debt>1?[{type:'rect',xref:'x',x0:top,x1:end,yref:'y2 domain',y0:0,y1:1,
      fillcolor:'rgba(158,78,52,.12)',line:{width:0}}]:[]});
 }
 function choose(){
   const n=gapChoices[Number($('gap-model').value)][1];
   if(n!==null)$('gap-current').value=n.toFixed(6);
 }
 $('gap-model').addEventListener('change',choose);
 $('gap-current').addEventListener('input',()=>{$('gap-model').value=String(gapChoices.length-1);});
 on(['gap-model','gap-current','gap-background','gap-time','gap-threshold','gap-event','gap-packet'],gap);
 choose();await gap();

 for(const k of temps)for(const mode of ['present','poly_well']){
   const trial=which=>run(k,mode,which);
   const span=trial('hit').pulses[0]+' → '+trial('gap').pulses[0];
   add('lost-table',[kelvin(k),labels[mode],...['weak','hidden','hit','half_gap','gap'].map(v=>trial(v).pulses.length),span]);
   const a=trial('hit'),q=trial('quiet');
   add('heat-table',[kelvin(k),labels[mode],fmt(q.sum_positive_uw,2)+' µW',fmt(a.sum_positive_uw,2)+' µW',
     fmt((a.sum_positive_uw-q.sum_positive_uw)*(a.inputs.cycles-2)*a.inputs.period/1000/a.pulses.length)+' pJ',
     fmt(a.transition_mv)+' mV',fmt(a.sum_excursion_mv)+' mV']);
 }
 async function scope(){
   const k=kel('loop-temp'),which=$('loop-case').value;
   const choices=which==='repeat'?[which]:[which,which==='hit'?'gap':'hidden'];
   const rows=choices.map(tag=>run(k,'poly_well',tag));
   const lines=[];
   for(const [i,row]of rows.entries()){
     const name=i?'After +'+row.inputs.deficit_fc+' fC':'Conditioned';
     const x=row.wave.ns;
     const opts={legendgroup:name,showlegend:false};
     lines.push(series(x,row.wave.csa_out.map(t=>t*1e3),name,colors[i],{legendgroup:name}),
       series(x,row.wave.fc,name,colors[i],{...opts,yaxis:'y2'}),
       series(x,row.wave.enable.map(v=>v/1.8+(i?0:1.4)),name,colors[i],{...opts,yaxis:'y3'}));
   }
   const end=rows[0].inputs.stop;
   const shade=rows[0].inputs.arrivals.map(t=>({type:'rect',x0:t,x1:t+200,y0:0,y1:1,xref:'x',yref:'paper',
      layer:'below',line:{width:0},fillcolor:'rgba(50,102,141,.09)'}));
   lines.push(series([0,end],[905,905],'Threshold',colors[4],{line:{dash:'dot',width:1.3,color:colors[4]}}));
   await draw('gap-scope',lines,'Time (ns)','Output (mV)',{hovermode:'x unified',
      yaxis:axis('CSA (mV)',{domain:[.62,1]}),yaxis2:axis('Return (fC)',{domain:[.28,.53]}),
      yaxis3:axis('Enable',{domain:[0,.2],tickvals:[0,1.4],ticktext:['Deficit','Clear'],range:[-.1,2.6]}),shapes:shade});
 }
 on(['loop-temp','loop-case'],scope);await scope();

 const explanations=['Four NMOS junctions dominate','Little change in edge length','Smaller, with larger switching transients',
   'Smaller current, still electron-like','Large excursion on switching','Adds PMOS junctions','+0.50 V body, sign can reverse',
   'Steering PMOS remain reverse-biased at AVDD','Separate 1.20 V steering well'];
 Object.entries(budget.settings.isolators).forEach(([key,name],i)=>
   add('controls-table',[name,...summary(key).map(v=>fixed(v,4)),explanations[i]]));
 for(const k of temps)for(const mode of ['present','poly_well']){
   const samples=budget.rows.filter(r=>r.k===k&&r.kind===mode&&r.packet===.5&&
         nominal({...r,gmin_s:1e-20,card:'regular'}));
   const row=budget.settings.gmin_s.map(g=>samples.find(r=>r.gmin_s===g&&r.card==='regular').into_fa);
   add('gmin-table',[kelvin(k),labels[mode],...row.map(v=>fixed(v,5)),fixed(samples.find(r=>r.card==='both_off').into_fa,5)]);
 }
 async function ledger(){
   const k=kel('ledger-k');
   const groups=['NMOS bodies','Steering body','Cancellation','Off channel','All gates','Protection','Total'];
   const curves=modes.map((tag,j)=>{
     const sample=held(k,tag),p=sample.ledger_fa;
     const values=[p.isolation,p.pmos,p.cancel,p.off_channel,p.iso_gate+p.control_gates+p.input_gate,p.protection,sample.into_fa];
     return {name:labels[tag],x:groups,y:values,type:'bar',marker:{color:keyColor[tag]},
     hovertemplate:'%{x} · %{y:+.5f} fA<extra>%{fullData.name}</extra>'};
   });
   await draw('ledger-plot',curves,'Contribution','Into SUM (fA)',{barmode:'group',hovermode:'x unified'});
 }
 on(['ledger-k'],ledger);await ledger();

 async function biasSweep(){
   const k=kel('bias-k'),mode=$('bias-axis').value;
   const set=bias.samples.held.filter(q=>q.k===k&&q.cm_mv>=620&&q.cm_mv<=740);
   let lines=[];
   const curve=(selected,label,i)=>{
     const a=selected.sort((a,b)=>a.cm_mv-b.cm_mv);
     return series(a.map(r=>r.cm_mv),a.map(r=>r.into_fa),label,colors[i],{mode:'lines+markers',marker:{size:3.5}});
   };
   if(mode==='corner'){
     lines=budget.settings.corners.map((name,i)=>curve(set.filter(q=>q.card==='regular'&&q.corner===name&&!q.supply_mv),name,i));
   }else if(mode==='supply'){
     lines=[-18,0,18].map((v,i)=>curve(set.filter(q=>q.card==='regular'&&q.corner==='TT'&&q.supply_mv===v),
       fmt(1.8+v*.001,3)+' V',i));
   }else{
     lines=['regular','n_half','n_twice','p_half','p_twice','both_off'].map((m,i)=>
       curve(set.filter(q=>q.card===m&&q.corner==='TT'&&!q.supply_mv),
        ['Original','N × ½','N × 2','P × ½','P × 2','N and P off'][i],i));
   }
   await draw('cm-plot',lines,'Common mode (mV)','Into SUM (fA)',{shapes:[
     {type:'line',xref:'x',yref:'paper',x0:680,x1:680,y0:0,y1:1,line:{color:'#675653',dash:'dash',width:1.2}}]});
 }
 on(['bias-axis','bias-k'],biasSweep);await biasSweep();
 for(const k of temps){
    const trial=label=>bias.runs.find(v=>v.k===k&&v.label===label);
    const x=trial('confirm').result.inputs.ref_na;
    add('bias-table',[kelvin(k),fmt(x.CSA,2)+' nA',fmt(x.CMP,1)+' nA',
      fmt(trial('hi').current_na,2)+' → '+fmt(x.REPL,2)+' nA',
      fmt(trial('hi').mean_fc,4)+' → '+fmt(trial('confirm').mean_fc,4)+' fC',
      ...['hit','weak','quiet'].map(q=>trial(q).pulses.length)]);
 }
 for(const r of data.trim.study){
   const chan=r.native,cm=r.setpoint.mv;
   const returned=chan.pulses.map(i=>chan.charge_fc[i]);
   add('trim-table',[kelvin(r.k),fmt(cm,1)+' / '+fmt(cm+5,1),fixed(r.anchor.into_fa*1000,1)+' aA',
     fixed(r.conduction.early_fa*1000,2)+' / '+fixed(r.conduction.after_fa*1000,2)+' aA',
     returned.length,fmt(mean(returned),4)+' fC',fmt(.5/r.conduction.after_fa,1)+' s']);
 }
 async function fine(){
    const lines=[],voltage=$('fine-mode').value==='supply';
    for(const [j,r]of data.trim.study.entries()){
       const cm=r.setpoint.mv;
       for(const follow of (voltage?[true,false]:[false])){
          const a=r.measurements.filter(x=>voltage?(x.supply_mv===0?x.cm_mv===cm:
             (x.cm_mv!==cm)===follow):x.supply_mv===0).sort((a,b)=>voltage?a.supply_mv-b.supply_mv:a.cm_mv-b.cm_mv);
          const x=a.map(q=>voltage?q.supply_mv:Math.round((q.cm_mv-cm)*1000));
          lines.push(series(x,a.map(q=>q.into_fa*1000),kelvin(r.k)+(voltage?follow?' · tracking':' · fixed':''),
             colors[j],{mode:'lines+markers',line:{color:colors[j],width:1.8,dash:!voltage||follow?'solid':'dot'},
             marker:{size:7,symbol:j?'circle-open':'diamond'}}));
       }
    }
    await draw('fine-plot',lines,voltage?'Supply shift (mV)':'Reference shift (µV)','Into SUM (aA)',{
       hovermode:'x unified',shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:20,y1:20,line:{color:colors[2],width:1,dash:'dash'}}]});
 }
 on(['fine-mode'],fine);await fine();
 const variantNames={trim:'Existing · 681.9 mV',shifted:'Existing · 681.5 mV',passive:'Passive · 1.20 V well'};
 const variation=[...data.spread.rows,...data.shifted.rows];
 const distribution=n=>variation.filter(r=>r.seed&&r.variant===n).map(r=>r.into_fa*1000);
 for(const name of Object.keys(variantNames)){
    const vals=distribution(name),avg=mean(vals);
    const residual=sum(vals.map(x=>(x-avg)**2))/(vals.length-1);
    const zero=variation.find(t=>!t.seed&&t.variant===name);
    add('mismatch-table',[variantNames[name],...[
        zero.into_fa*1000,Math.min(...vals),avg,Math.max(...vals),Math.sqrt(residual)
      ].map(v=>fmt(v,2)),vals.filter(t=>t<0).length+' / '+vals.length,fmt(500/Math.max(...vals),2)+' s']);
 }
 async function mismatch(){
    const selected=$('mismatch-view').value;
    const detail=selected==='passive';
    const xbins=detail?{start:210.5,end:215.5,size:.5}:{start:-60,end:320,size:20};
    const hist=Object.keys(variantNames).filter(key=>selected==='both'||key===selected).map(key=>({
        x:distribution(key),type:'histogram',name:variantNames[key],xbins,autobinx:false,
        opacity:.72,marker:{color:{trim:colors[0],shifted:colors[1],passive:colors[2]}[key]},hovertemplate:'%{x} aA · %{y} draws<extra>%{fullData.name}</extra>'}));
    await draw('mismatch-plot',hist,'Into SUM (aA)','Draws per bin',{barmode:'overlay',bargap:.08,
       yaxis:axis('Draws per bin',{dtick:1}),xaxis:axis('Into SUM (aA)',{range:[xbins.start,xbins.end]})});
 }
 on(['mismatch-view'],mismatch);await mismatch();
 const records=data.deposit.trials;
 const tickText=r=>r.pulses.length?r.pulses.join(', '):'—';
 for(const edge of ['lo','hi'])for(const wait of [0,1]){
   const off=data.deposit.inputs[edge].into_fa;
   add('deposit-table',[fixed(off*1000,1)+' aA',fmt(off*wait,4)+' fC',
     ...['w','last','pair','h'].map(s=>tickText(records[edge+s+wait]))]);
 }
 async function replayDeposits(){
   const edge=$('deposit-pixel').value,shape=$('deposit-sequence').value;
   const runs=[0,1].map(i=>records[edge+shape+i]);
   const h=runs[0].inputs;
   const ts=seq(h.cycles).map(j=>(h.gate+h.period*j+85)/1000);
   const lines=[],notes=[];
   const names=['No deficit','One-second deficit'];
   const gain=data.refnoise.study.find(p=>p.test.k===298.15&&p.test.kind==='trim').plateau_mv_fc;
   $('balance-table').replaceChildren();
   for(const [j,r]of runs.entries()){
     const incoming=h.charge_fc*h.arrivals.length;
     const delivered=sum(r.charge_fc);
     const carried=(r.sample_mv.csa_out.at(-1)-r.seed.sum_v*1000)/gain;
     const deficit=r.inputs.deficit_fc;
     add('balance-table',[names[j],fmt(incoming,3),r.pulses.length,fmt(delivered,4),fixed(carried,4),
       fmt(deficit,4),fmt(delivered+carried+deficit,4)]);
     lines.push(series(ts,r.sample_mv.csa_out,names[j],colors[j],
       {mode:'lines+markers',legendgroup:names[j],marker:{size:5},
        hovertemplate:'%{x:.3f} µs · %{y:.3f} mV<extra>%{fullData.name}</extra>'}));
     const dots=r.timing_ns.map(x=>x[0]/1000);
     lines.push(series(dots,dots.map(()=>j),names[j],colors[j],
       {mode:'markers',yaxis:'y2',showlegend:false,legendgroup:names[j],customdata:r.pulses,
        marker:{symbol:j?'circle':'circle-open',size:12,color:colors[j]},
        hovertemplate:'Tick %{customdata} · %{x:.4f} µs<extra>%{fullData.name}</extra>'}));
     notes.push(names[j]+' gave '+r.pulses.length+(r.pulses.length===1?' return.':' returns.'));
   }
   const shapes=h.arrivals.map(at=>({type:'rect',xref:'x',yref:'paper',x0:at/1000,x1:(at+200)/1000,
       y0:0,y1:1,layer:'below',fillcolor:'rgba(90,140,117,.14)',line:{width:0}}));
   await draw('deposit-plot',lines,'Time (µs)','CSA output (mV)',{
     shapes,xaxis:axis('Time (µs)',{range:[0,h.stop/1000]}),yaxis:axis('CSA output (mV)',{domain:[.34,1]}),
     yaxis2:axis('',{domain:[0,.25],range:[-.5,1.5],tickvals:[0,1],ticktext:names})});
   $('deposit-note').textContent=notes.join(' ')+' The second run began with a deficit of '+fmt(runs[1].inputs.deficit_fc,4)+' fC.';
 }
 on(['deposit-sequence','deposit-pixel'],replayDeposits);await replayDeposits();
 async function rails(){
    if(!$('rail-load').value||!$('rail-load').checkValidity())return;
    const value=kel('rail-load');
    const lines=data.rails.rows.filter(v=>v.pattern===$('rail-pattern').value).map((t,i)=>
      series(seq(64),t.aa_per_ma.map(a=>t.offset_aa+a*value),kelvin(t.k),colors[i],
        {mode:'lines+markers',marker:{size:5}}));
    await draw('rail-effect',lines,'Detector input number','Projected current into SUM (aA)',
      {hovermode:'x unified',yaxis:axis('Into SUM (aA)',{rangemode:'tozero'})});
 }
 on(['rail-pattern','rail-load'],rails);await rails();
 const moves=['level','up','down','restore'];
 const steps=['No step','+1 mV','−1 mV','−1 mV, then 3 fC'];
 for(const k of [298,77]){
   for(const tag of moves){
     const q=data.moves.cases[k+'-'+tag];
     add('move-table',[k===298?'298.15 K':'77 K',fixed(q.inputs.step_mv,0)+' mV',
         (q.inputs.known_fc||0)+' fC',fmt(q.early_mv,2)+' mV',
         q.event.filter(x=>x<16).length,q.event.filter(x=>x>=16).length]);
   }
 }
 async function motion(){
   const lines=[];
   for(const [j,tag]of moves.entries()){
     const r=data.moves.cases[kel('move-k')+'-'+tag],w=r.wave;
     lines.push(series(w.ns,w.csa_out.map(u=>1000*u),steps[j],colors[j],{legendgroup:tag}),
       {type:'scatter',mode:'markers',marker:{color:colors[j],size:8},showlegend:false,
        x:r.event.map(i=>r.inputs.gate+i*r.inputs.period),y:r.event.map(()=>3-j),
        name:steps[j],legendgroup:tag,hovertemplate:'Launch at %{x} ns<extra>%{fullData.name}</extra>',yaxis:'y2'});
   }
   const bands=[[220,420],[1635,1835]].map(([a,b])=>({xref:'x',yref:'paper',y0:0,y1:1,x0:a,x1:b,
          type:'rect',fillcolor:'rgba(50,102,141,.10)',layer:'below',line:{width:0}}));
   await draw('move-plot',lines,'Time (ns)','Voltage (mV)',{yaxis:axis('CSA (mV)',{domain:[.42,1]}),
      yaxis2:axis('',{range:[-.5,3.5],domain:[0,.33],tickvals:[3,2,1,0],ticktext:steps}),shapes:bands});
 }
 on(['move-k'],motion);await motion();
 for(const a of Object.values(geometry)){
   const p=a.evidence;
   add('modules-table',[p.cell,sum(Object.values(p.drawing.devices)),a.units.nch+a.units.pch,p.drawing.ports,
      p.lvs[0].result,a.statistics.r.toLocaleString('en-US'),a.statistics.mutual.toLocaleString('en-US'),
      p.main.executed+' / '+p.antenna.executed+' / 7']);
 }
 async function steer(){
   const k=kel('well-k');
   const x=budget.rows.filter(r=>r.k===k&&r.kind==='poly_well'&&r.packet===.5&&nominal({...r,nw_v:1.2})).sort((a,b)=>a.nw_v-b.nw_v);
   const points=pack(k,'poly_well',.5,'steering');
   const curve=series(x.map(r=>r.nw_v),x.map(r=>r.into_fa),'Into SUM',colors[0],{mode:'lines+markers'});
   const second=series(points.map(r=>r.test.nw_v),points.map(r=>r.p_margin_v*1e3),'Minimum margin',colors[1],
      {mode:'lines+markers',yaxis:'y2'});
   await draw('well-plot',[curve,second],'Steering well voltage (V)','Current (fA)',{
       ...tiles('Into SUM (fA)','Margin (mV)'),xaxis:axis('Steering well voltage (V)',{range:[1.04,1.36]})});
 }
 on(['well-k'],steer);await steer();
 async function switches(){
    const k=kel('switch-k'),field=$('switch-kind').value;
    const records=['present','poly_well','direct'].map(name=>pack(k,name,.5,name==='direct'?'screen':'rate').find(q=>q.hz_mhz===10));
    const w=records[0].wave;
    const lines=[series(w.ns,w.en,'EN',colors[5]),series(w.ns,w.enb,'EN complement',colors[4])];
    for(const q of records){
       lines.push(series(q.wave.ns,q.wave[field],labels[q.test.kind],keyColor[q.test.kind],{yaxis:'y2'}));
    }
    await draw('switch-plot',lines,'Time (ns)','Drive (V)',{
      yaxis:axis('Drive (V)',{domain:[.72,1]}),
      yaxis2:axis($('switch-kind').selectedOptions[0].text,{domain:[0,.61]})});
 }
 on(['switch-kind','switch-k'],switches);await switches();
 for(const k of temps)for(const mode of ['present','poly_well'])for(const packet of [.5,1]){
    const a=pack(k,mode,packet,'rate');
    add('rate-table',[kelvin(k),labels[mode],packet+' fC',...a.map(r=>fmt(r.mean_fc,5)),
       fmt(pack(k,mode,packet,'step')[0].mean_fc,5)]);
 }
 const pixel=temps.map((k,i)=>{
    const a=pack(k,'present',.5,'bank').sort((a,b)=>a.channel-b.channel);
    return series(a.map(q=>q.channel),a.map(q=>q.mean_fc),kelvin(k),colors[i],{mode:'lines+markers',marker:{size:5}});
 });
 await draw('spread-plot',pixel,'Detector input number','Charge per return (fC)');
 for(const q of distributed.trials){
   const k=q.inputs.test.k,t=live(k,q.label,'conductive');
   add('distributed-table',[kelvin(k),labels[q.label],fixed(t.early_fa,5),fixed(t.after_fa,5),
     q.pulses[0]+'–'+q.pulses.at(-1),fmt(mean(q.pulses.map(i=>q.charge_fc[i])),5),
     fmt(q.worst_mv,3)+' mV',fmt(q.positive_uw,2)+' µW']);
 }
 $('run-proof').textContent=JSON.stringify(distributed.trials.map(a=>({
   channel:a.label,k:a.inputs.test.k,definition:a.inputs,command:a.proof.request,threads:a.proof.actual_threads,
   runtime_s:a.proof.elapsed_s,points:a.points,warnings:a.proof.warnings,dc_seed:a.seed,
   restored_states:a.states,model:a.proof.model,executable:a.proof.executable,
   extraction:a.design,delivered_fc:a.charge_fc,supply_uw:a.rail_uw,
   input_manifest:a.proof.input_manifest,output_manifest:a.proof.output_manifest
 })),null,2);
 for(const x of thermal.study){
    const n=x.curves;
    add('noise-table',[kelvin(x.test.k),labels[x.test.kind],fmt(x.plateau_mv_fc,2)+' mV/fC',fmt(x.hz_3db/1e6,2)+' MHz',
       fmt(n.pad.electrons,2)+' e⁻',n.strips?fmt(n.strips.electrons,2)+' e⁻':'—',fmt(n.all.electrons,1)+' e⁻']);
 }
 for(const x of data.refnoise.study){
   const n=x.curves;
   add('ref-noise-table',[kelvin(x.test.k),fmt(x.test.cm_mv,1)+' mV',
      fmt(x.plateau_mv_fc,2)+' mV/fC',fmt(x.hz_3db/1e6,2)+' MHz',
      ...['pad','reference','all'].map(key=>fmt(n[key].enc_fc,4)+' fC')]);
 }
 async function noise(){
   const k=kel('thermal-k'),lines=[];
   for(const x of thermal.study.filter(s=>s.test.k===k)){
     const color=keyColor[x.test.kind];
     const trace=(key,name,dash)=>series(x.hz.map(f=>f/1e6),x.curves[key].nv_hz.map(y=>y>0?y:null),name,color,
       {line:{dash,width:2,color}});
     lines.push(trace('all',labels[x.test.kind],'solid'));
     if(x.test.kind==='poly_well')lines.push(trace('pad','Pad resistor','dash'),trace('strips','Passive strips','dot'));
   }
   for(const r of data.refnoise.study.filter(s=>s.test.k===k&&s.test.kind==='trim')){
     for(const [key,title,dash]of [['all','Fine setting with references','solid'],['reference','Reference resistors','dot']]){
       lines.push(series(r.hz.map(f=>f/1e6),r.curves[key].nv_hz.map(v=>v>0?v:null),title,colors[1],
         {line:{dash,width:1.7,color:colors[1]}}));
     }
   }
   await draw('noise-plot',lines,'Frequency (MHz)','Noise (nV/√Hz)',{
    xaxis:axis('Frequency (MHz)',{type:'log'}),yaxis:axis('Noise (nV/√Hz)',{type:'log'})});
 }
 on(['thermal-k'],noise);await noise();
 async function meter(){
   const k=kel('native-k');
   const curves=[],summaries=[];
   const group=[...modes,'trim'];
   for(const [j,key]of group.entries()){
     const full=live(k,key,'noise'),paired=live(k,key,'zero');
     for(const [i,row]of [paired,full].entries()){
       const name=labels[key]+(i?' · native':' · near zero');
       curves.push({type:'scatter',mode:'markers',x:row.pulses,y:row.pulses.map(()=>j*2+i),name,
          marker:{symbol:i?'circle':'circle-open',size:11,color:keyColor[key]},
          hovertemplate:'Tick %{x}<extra>%{fullData.name}</extra>',showlegend:false});
     }
     summaries.push(labels[key]+' gave '+paired.pulses.length+' returns in the control and '+full.pulses.length+' with noise.');
   }
   await draw('meter-gate',curves,'Tick number','',{
      margin:{l:189,r:24,b:58,t:25},xaxis:axis('Tick number',{range:[-.5,16.5],dtick:1}),
      yaxis:axis('',{tickvals:seq(8),ticktext:group.flatMap(n=>['Control','Noise'].map(t=>labels[n]+' · '+t)),range:[-.6,7.6]})});
   $('noise-summary').textContent=summaries.join(' ')+' A change of one return alters the charge left on the feedback capacitor. It cannot by itself establish a dark rate.';
 }
 on(['native-k'],meter);await meter();
 const starts=[data.extend,data.fixed,data.startup,data.late,data.guard].flatMap(q=>q.examples);
 for(const [j,r]of starts.entries()){
   const h=r.inputs,existing=h.startup==='fixed',k=h.test.k;
   const channel=existing?'Existing · '+h.cm_mv+' mV':'Passive';
   const hold=existing?'—':h.startup==='guard'?'20 µs':'2 µs';
   const interval=h.conditioning*h.period/1000+' µs';
   $('start-case').add(new Option(kelvin(k)+' · '+channel+' · '+h.test.packet+' fC · '+(existing?interval+' conditioning':hold+' well hold'),String(j)));
   add('start-table',[kelvin(k),channel,h.test.packet+' fC',interval,hold,r.first_clear===null?'None':r.first_clear+' ticks',
     fixed(r.common_margin_v*1e3,1)+' mV',r.last100+' returns',
     r.first_clear===null?'Continuous ones':r.trained.later.map(x=>x.length).join(' / ')]);
 }
 async function startup(){
   const item=starts[kel('start-case')];
   const t=item.ns.map(n=>n/1000);
   const a=item.inputs;
   const windowKey=$('start-interval').value;
   const clear=$('start-interval').querySelector('option[value="clear"]');
   clear.disabled=item.first_clear===null;
   if(clear.disabled && windowKey==='clear')$('start-interval').value='all';
   const at=t[item.first_clear];
   const lo=windowKey==='last'?t.at(-1)-14:windowKey==='clear'&&!clear.disabled?at-5:0;
   const hi=windowKey==='clear'&&!clear.disabled?at+5:t.at(-1);
   const begin=t.findIndex(v=>v>=lo);
   const end=t.findLastIndex(v=>v<=hi)+1;
   const time=t.slice(begin,end);
   const traces=['sig','csa_out','dummy'].map((v,i)=>series(time,item.sample_mv[v].slice(begin,end),
        ['SUM','CSA output','Dummy'][i],colors[i]));
   const pulses=new Set(item.pulses);
   let count=item.pulses.filter(i=>i<begin).length;
   traces.push(series(time,time.map((_,i)=>count+=Number(pulses.has(i+begin))),'Returns',colors[4],
       {yaxis:'y2',line:{color:colors[4],shape:'hv',width:2}}));
   await draw('start-plot',traces,'Time after power application (µs)','Voltage (mV)',{
     yaxis:axis('Voltage (mV)',{domain:[.4,1]}),yaxis2:axis('Count',{domain:[0,.3]}),
     shapes:a.arrivals.filter(n=>n>=lo*1000&&n<=hi*1000).map(n=>({type:'line',x0:n/1000,x1:n/1000,y0:0,y1:1,xref:'x',yref:'paper',
       line:{color:'#b53d47',width:1.2,dash:'dot'}}))});
   const mature=item.trained;
   const info=(item.first_clear===null?'Still saturated at the end of the run. Neither deposit can be resolved. ':
       'First quiet tick at '+fmt((a.gate+item.first_clear*a.period)/1000,2)+' µs. '+
       mature.later.map(group=>group.length).join(' and ')+' returns in the two later windows. ')+
     'SUM finished at '+fmt(1000*mature.sum_v,2)+' mV. DUMMY finished at '+fmt(1000*mature.last_dummy_v,2)+' mV. '+
     (a.startup==='fixed'?'Here the PMOS well follows AVDD.':'An independent supply drives this PMOS well.');
   $('start-interpretation').textContent=info+' '+(mature.last_negative_ns===null?
     'The trace shows no forward excursion beyond the 1 mV numerical guard.':
     'The last sample with a diffusion more than 1 mV above the well was at '+fmt(mature.last_negative_ns/1000,3)+' µs.');
 }
 $('start-case').value='0';
 on(['start-case','start-interval'],startup);await startup();
 $('source-proof').textContent=JSON.stringify({
    current_convention:'positive conventional current into SUM',field:budget.mask,temperatures:temps,
    geometry,settings:budget.settings,dc_closure_fa:budget.max_residual_fa,simulator:budget.engine,
    study_config:budget.config,dc_model_sha256:budget.card,junction_variations:budget.variants,
    step_study:data.moves.setup,variation:[data.spread,data.shifted],deposits:data.deposit.sources,
    reference_noise:data.refnoise.study.map(x=>({inputs:x.test,proof:x.proof})),
    native_noise:data.refclock.cases.map(x=>({id:x.simulation,proof:x.proof})),grid:data.rails.source,bias_settings:bias.settings,fine_target:data.trim.settings,fine_records:data.trim.study.map(v=>({k:v.k,setting:v.setpoint,proof:v.conduction.proof})),control_circuit:bias.network,calibration:switching.training.points,
    physical_load:receiver.info,clocked:clocked.cases.map(q=>({k:q.k,mode:q.variant,study:q.study,
        observation:q.simulation,threads:q.proof.actual_threads,elapsed_s:q.proof.elapsed_s,
        model:q.proof.model,noise:q.noise,warnings:q.proof.warnings})),
    startup:starts.map(q=>({settings:q.inputs,observations:q.trained,run:q.proof})),
    scripts:{dc:budget.recipe,pulse:switching.recipe,loop:receiver.recipe,transient:clocked.recipe,
             calibration:bias.recipe,noise:thermal.recipe,rc:distributed.script}
 },null,2);
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(failed);
