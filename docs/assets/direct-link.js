'use strict';
window.REPORT_STATUS={ready:false,math:false,plots:[],errors:[],versions:{}};
window.REPORT_LOAD_ALL=()=>Promise.resolve();
(()=>{
 const d=window.QPIX_DIRECT,det=d.detector,runs=det.records,live=d.continuous,budget=d.plan.budget;
 const $=id=>document.getElementById(id),num=id=>Number($(id).value);
 const fmt=(x,n=0)=>Number(x).toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n});
 const ratio=(n,total,digits=3)=>fmt(100*n/total,digits)+'%';
 const text=(id,s)=>{$(id).textContent=s;};
 const labels=['A · 8 July','B · 10 July','C · 11 July'];
 const teal='#12766e',blue='#3565a4',red='#bd4836',amber='#b87321',ink='#163b50',purple='#735794',colors=[blue,teal,amber];
 const opt={responsive:true,displaylogo:false,scrollZoom:true,doubleClick:'reset+autosize',
    toImageButtonOptions:{format:'svg',filename:'qpix-direct'}};
 const axis=(s,more={})=>({title:{text:s,standoff:10},gridcolor:'#e3ebed',zerolinecolor:'#adc1c8',automargin:true,...more});
 const line=(x,y,name,color,extra={})=>({type:'scatter',mode:'lines',x,y,name,line:{color,width:1.8},...extra});
 const bar=(x,y,name,color,extra={})=>({type:'bar',x,y,name,marker:{color},...extra});
 const ticks=(n,start=0,step=1)=>Array.from({length:n},(_,i)=>start+i*step);
 const narrow=()=>innerWidth<700;
 const sum=a=>a.reduce((s,x)=>s+x,0);
 const hist=a=>ticks(Math.max(...a.map(v=>v.length))).map(i=>sum(a.map(v=>v[i]||0)));
 const time=s=>new Date(s*1000).toISOString().replace('T',' ').slice(0,19);
 const plot=(id,tr,x,y,layout={})=>{
   if(!REPORT_STATUS.plots.includes(id)) REPORT_STATUS.plots.push(id);
   const common={margin:{t:34,b:68,l:70,r:24},font:{family:'system-ui, sans-serif',size:11,color:ink},
      paper_bgcolor:'#fff',plot_bgcolor:'#fff',dragmode:'zoom',hovermode:'closest',
      legend:{orientation:'h',y:1.02,yanchor:'bottom',x:0,font:{size:narrow()?9:11}},
      xaxis:axis(x),yaxis:axis(y)};
   return Plotly.react($(id),tr,{...common,...layout},opt);
 };
 function table(id,items,pick=()=>false){
   const body=$(id);
   body.replaceChildren();
   items.forEach((row,i)=>{
     const tr=document.createElement('tr');
     if(pick(row,i)) tr.className='selected-row';
     row.forEach(value=>{
       const td=document.createElement('td');
       if(value instanceof Node) td.append(value); else td.textContent=value;
       tr.append(td);
     });
     body.append(tr);
   });
 }
 function failure(error){
   REPORT_STATUS.errors.push(String(error));
   $('runtime-error').hidden=false;
   text('runtime-error','A plot or library failed to load. '+error);
   console.error(error);
 }
 function bind(ids,update){
   for(const id of ids) $(id).addEventListener('change',()=>Promise.resolve().then(update).catch(failure));
 }
 function local(item,drop=[]){
   const cut=item.adc!==undefined, missing=new Set(drop);
   const hits=item.hit_t.map(t=>t/10);
   const t=item.ticks.map(t=>t/10);
   const traces=[{type:'scatter',mode:'markers',name:cut?'ADC hits':'LArPix hits',x:hits,y:item.hit_ch,
     marker:{size:8,symbol:'circle-open',color:blue,line:{width:1.5}},customdata:cut?item.adc:item.hit_q,
     hovertemplate:'%{x:.1f} µs · AIN %{y}<br>%{customdata} '+(cut?'codes':'ke⁻')+'<extra>Recorded</extra>'},
     {type:'scatter',mode:'markers',name:'Q-Pix returns',x:t,y:item.channels,
      marker:{symbol:'line-ns',size:6,line:{width:1.4,color:teal},color:teal},
      hovertemplate:'%{x:.1f} µs · AIN %{y}<extra>Ideal return</extra>'}];
   if(cut){
     const ix=ticks(t.length).filter(i=>missing.has(Math.floor(item.ticks[i]/32)));
     if(ix.length)traces.push({type:'scatter',mode:'markers',name:'In GAP',x:ix.map(i=>t[i]),y:ix.map(i=>item.channels[i]),
       marker:{size:4,color:red},hovertemplate:'%{x:.1f} µs · AIN %{y}<extra>Rejected</extra>'});
   }
   traces.push(line(item.time_ns.map(n=>n/1000),item.queued,'FIFO demand',purple,
    {line:{color:purple,width:2,shape:'hv'},fill:'tozeroy',fillcolor:'#74559622',xaxis:'x2',yaxis:'y2',
     hovertemplate:'%{x:.3f} µs · %{y} slots<extra>Unbounded</extra>'}));
   const shapes=drop.map(n=>({type:'rect',x0:n*3.2,x1:(n+1)*3.2,y0:0,y1:1,xref:'x',yref:'paper',
      fillcolor:'#c43b2821',line:{width:0},layer:'below'}));
   shapes.push({type:'line',x0:0,x1:1,xref:'paper',yref:'y2',y0:128,y1:128,line:{color:red,width:1.3,dash:'dot'}});
   const ending=Math.max(...item.time_ns)/1000;
   const range=[Math.max(0,Math.min(...hits,...t)-8),ending+6];
   return plot(cut?'clip-view':'local-view',traces,'','',{
      margin:{t:70,b:56,l:58,r:20},xaxis:axis('',{matches:'x2',showticklabels:false,anchor:'y'}),
      xaxis2:axis(cut?'Time into clip (µs)':'Time from trigger (µs)',{anchor:'y2',range}),
      yaxis:axis('AIN number',{domain:[.41,1],range:[-2,65],tickmode:'linear',tick0:0,dtick:8}),
      yaxis2:axis('Records',{domain:[0,.305],anchor:'x2',range:[0,Math.max(147,item.peak*1.14)]}),
      annotations:[{text:'128',x:.995,y:128,xref:'paper',yref:'y2',xanchor:'right',yanchor:'bottom',
        showarrow:false,font:{size:10,color:red}}],shapes});
 }
 async function example(){
   const a=det.examples.find(r=>r.key===$('example').value);
   const coord=$('projection').value.split('');
   const names={z:'Beam z',x:'Drift x',y:'Vertical y'};
   const [x,y]=coord.map(c=>a.coords_mm['xyz'.indexOf(c)]);
   const index=ticks(x.length).filter(i=>a.selected[i]);
   const chosen={type:'scatter',mode:'markers',name:'Selected patch',x:index.map(i=>x[i]),y:index.map(i=>y[i]),
        marker:{color:'#a0382e',size:10,symbol:'circle-open',line:{width:1.5}},
        customdata:index.map(i=>a.q_ke[i]),hovertemplate:'Selected · %{customdata:.1f} ke⁻<extra></extra>'};
   const context={type:x.length>8000?'scattergl':'scatter',mode:'markers',name:'Detector',x,y,
     marker:{color:a.q_ke,size:x.length>3000?3.4:5.5,cmin:0,cmax:60,
       colorscale:[[0,'#325579'],[.24,'#118884'],[.60,'#cc971a'],[1,'#bb3b2f']],
       showscale:true,colorbar:{title:{text:'ke⁻'},thickness:11,len:.82}},
     customdata:a.q_ke,hovertemplate:'%{x} mm · %{y} mm<br>%{customdata:.1f} ke⁻<extra>Detector</extra>'};
   if(!window.WebGLRenderingContext || (context.type==='scattergl' && !document.createElement('canvas').getContext('webgl'))) context.type='scatter';
   text('event-summary',a.key+'  ·  '+time(a.unix)+' UTC  ·  '+fmt(a.detector_hits)+' detector hits, '+fmt(a.mapped)+' plotted  ·  '+
        fmt(a.hit_chips)+' active 64-pixel ASICs  ·  highlighted group '+a.io_group+', tile '+a.tile+', chip '+a.chip_id+'.');
   text('local-summary',a.key+'  ·  '+a.local_hits+' local hits on '+a.pixels+' pixels. '+fmt(a.charge_fc,2)+' fC of positive charge gives '+
       fmt(a.ticks.length)+' modeled returns in '+a.words+' records. Earlier all-slot estimate · peak '+a.peak+' of 128 slots. Last data bit at '+fmt(a.drain_ns/1000,2)+' µs.');
   await plot('detector-view',[context,chosen],names[coord[0]]+' (mm)',names[coord[1]]+' (mm)',{
     margin:{l:64,r:48,t:48,b:58},yaxis:axis(names[coord[1]]+' (mm)',{scaleanchor:'x',scaleratio:1,constrain:'domain'}),
     xaxis:axis(names[coord[0]]+' (mm)',{constrain:'domain'}),hovermode:'closest'});
   await local(a);
 }
 async function clip(){
   const exposure=live.rows.find(r=>r.id===$('clip').value),a=exposure.example,detail=exposure.detail;
   const w=d.rtl.rows.find(r=>r.label===a.key);
   text('clip-summary','File '+$('clip').value+' · group '+a.io_group+', tile '+a.tile+', chip '+a.chip_id+
      ' · starts '+fmt(a.first_tick/1e7,7)+' s from first PPS. '+fmt(a.hit_t.length)+' hits on '+a.pixels+
      ' pixels, '+detail.full+' at ADC full scale. Peak '+a.peak+' slots. At 40 MHz the 128-entry RTL loses '+fmt(w.lost_returns)+' of '+
      fmt(a.ticks.length)+' returns in '+w.loss.length+' blocks. The 256-entry model loses '+
      fmt(detail.clip.find(r=>r.mhz===40 && r.depth===256).lost)+'. The same readout group saw '+fmt(detail.raw)+
      ' hits on '+fmt(detail.asics)+' ASIC positions over this interval.');
   const lines=[40,50].map((speed,i)=>{
     const v=detail.clip.filter(r=>r.mhz===speed);
     return line(v.map(t=>t.depth),v.map(t=>100*(1-t.lost/a.ticks.length)),speed+' MHz',colors[i],{
       mode:'lines+markers',marker:{size:7},customdata:v.map(t=>t.lost),
       hovertemplate:'%{x} slots · %{y:.2f}% kept<br>%{customdata:,} lost<extra>'+speed+' MHz</extra>'});
   });
   await plot('clip-depth',lines,'','',{xaxis:axis('Shared FIFO records',{tickmode:'array',tickvals:lines[0].x,tickangle:narrow()?-60:0}),
    yaxis:axis('Returns retained (%)',{range:[0,105]})});
   await local(a,w.loss);
 }
 async function rates(){
   table('rates-table',runs.map((a,i)=>[labels[i],fmt(a.rates.raw_hits),fmt(a.rates.chip_hz.mean,3),
     ...[1,4,6].map(n=>fmt(a.rates.chip_hz.percentiles[n],3)),ratio(a.rates.fraction_120us,1,4)+(i===0?' *':'')]));
   const bins=det.upper_hz.map((v,i)=>(det.upper_hz[i-1]||0)+'–'+v);
   await plot('rates-hist',runs.map((r,i)=>bar(bins,r.rates.chip_bins,labels[i],colors[i])), 'Hits/s per ASIC','ASIC positions',
     {xaxis:axis('Hits/s per ASIC',{type:'category',tickangle:-44}),yaxis:axis('ASIC positions',{type:'log',range:[-.2,3.35]}),barmode:'group'});
   const counts=hist(runs.map(r=>r.beam.pixel_counts));
   await plot('occupancy-hist',[bar(ticks(counts.length-1,1),counts.slice(1),'Recorded windows',teal)],'Distinct pixels with hits','ASIC windows',
     {showlegend:false,xaxis:axis('Distinct pixels with hits',{range:[.4,64.5],dtick:8}),yaxis:axis('ASIC windows',{type:'log',range:[-.2,3.95]})});
 }
 async function service(){
   const speed=num('rate'),depth=num('depth'),q=num('quantum'),f=num('residue');
   const base=budget.scenarios[0];
   const at=m=>base.service.filter(v=>v.mhz===m).sort((a,b)=>a.depth-b.depth);
   const rows=at(speed),v=rows.find(r=>r.depth===depth);
   table('service-table',rows.map(r=>[fmt(r.depth),fmt(r.depth*9)+' B',fmt(r.affected),fmt(r.rejected),
      fmt(r.lost_records),fmt(r.lost_returns),ratio(r.lost_returns,base.returns,4)]),(_,i)=>rows[i].depth===depth);
   const subsets=runs.map(r=>r.simulation.sweep.filter(a=>a.cycles*10===speed && a.frac===f && a.q===q));
   const key=det.config.depth.indexOf(depth);
   const peak=subsets[0].map((_,i)=>Math.max(...subsets.map(a=>a[i].peak)));
   const affected=subsets[0].map((_,i)=>sum(subsets.map(a=>key<0?0:a[i].losses[key])));
   const max=Math.max(...peak);
   if(key<0 && max>depth)throw Error('Missing coverage for requested depth');
   text('service-summary',speed+' MHz · '+depth+' slots. Continuous nominal workload loses '+fmt(v.lost_returns)+' returns ('+
      ratio(v.lost_returns,base.returns,4)+'). Beam selection at '+q+' fC needs up to '+max+
      ' slots and affects up to '+fmt(Math.max(...affected))+' ASIC windows at a single tested alignment.');
   const curves=[40,50].map((m,i)=>line(at(m).map(r=>r.depth),at(m).map(r=>r.lost_returns/base.returns*100),
     m+' MHz',colors[i],{mode:'lines+markers',customdata:at(m).map(r=>r.lost_returns),marker:{size:7},
     hovertemplate:'%{x} records · %{y:.4f}%<br>%{customdata:,} lost returns<extra>'+m+' MHz</extra>'}));
   curves.push({type:'scatter',mode:'markers',name:'Selection',x:[depth],y:[100*v.lost_returns/base.returns],
     marker:{symbol:'circle-open',color:red,size:15,line:{width:2}},hoverinfo:'skip'});
   await plot('service-plot',curves,'Shared FIFO records','Lost returns (%)',{xaxis:axis('Shared FIFO records',
       {tickmode:'array',tickvals:rows.map(r=>r.depth),tickangle:narrow()?-60:0,range:[10,530]}),yaxis:axis('Lost returns (%)',{rangemode:'tozero'})});
   const offsets=subsets[0].map(a=>a.offset);
   const lines=subsets.map((a,i)=>line(offsets,a.map(v=>v.peak),labels[i],colors[i],{mode:'markers+lines',
      hovertemplate:'Offset %{x} · peak %{y} slots<extra>'+labels[i]+'</extra>'}));
   lines.push(line([0,31],[depth,depth],depth+' slots',red,{line:{color:red,width:1.6,dash:'dot'}}));
   await plot('phase-demand',lines,'Tick offset within 32-bit record','Peak demand (slots)',{
     margin:{l:62,r:15,t:55,b:55},xaxis:axis('Offset (100 ns ticks)',{dtick:4,range:[-1,32]}),yaxis:axis('Peak slots',{rangemode:'tozero'})});
 }
 async function aperture(){
   const a=d.rtl.launch.rows.find(r=>r.name===$('aperture-case').value);
   const t=ticks(a.history.length,a.at/10,.025);
   const u=a.history.map(x=>x===0?0:(x===2?-1:1));
   const edges=ticks(u.length).filter(i=>i>0 && i%4===0 && u[i]!==u[i-1]);
   const tr=[line(t,u,'Command',blue,{line:{color:blue,width:1.7,shape:'hv'}}),
       {type:'scatter',mode:'markers',x:edges.map(i=>t[i]),y:edges.map(i=>u[i]),name:'Launch change',marker:{color:red,size:6}},
       bar(ticks(a.multiplicity.length,a.at/10+.05,.1),a.multiplicity,'Active AINs',teal,{width:.085,xaxis:'x2',yaxis:'y2'})];
   const shapes=ticks(a.multiplicity.length,a.at/10,.1).map(x0=>({type:'rect',x0,x1:x0+.025,xref:'x',yref:'paper',
       y0:0,y1:1,fillcolor:'#e8ad4336',layer:'below',line:{width:0}}));
   text('aperture-summary',a.name+' · launch changes coincide with '+a.busy_changes[0]+' of '+fmt(a.active)+
      ' occupied ticks in this full clip ('+ratio(a.busy_changes[0],a.active,1)+'). '+fmt(a.coincident_returns[0])+
      ' of '+fmt(a.returns)+' individual returns occur on those ticks.');
   await plot('aperture-view',tr,'','',{shapes,margin:{t:56,b:56,l:63,r:14},
      xaxis:axis('',{matches:'x2',showticklabels:false,anchor:'y',showgrid:false}),
      xaxis2:axis('Time into record (µs)',{anchor:'y2',range:[t[0]-.025,t.at(-1)+.025]}),
      yaxis:axis('',{domain:[.44,1],tickvals:[-1,0,1],ticktext:['Low','Off','High'],range:[-1.4,1.4]}),
      yaxis2:axis('Channels',{domain:[0,.31],anchor:'x2',rangemode:'tozero'})});
 }
 const ms=x=>x*1000;
 function timegrid(v,n){
   return ticks(n,0,v.stop_ns/(n-1));
 }
 function figureAxis(titles){
   const h=1/titles.length;
   const layout={margin:{t:65,r:15,b:60,l:narrow()?56:75},hovermode:'x unified'};
   titles.forEach((title,i)=>{
     const key=i?i+1:'',last=i===titles.length-1;
     layout['xaxis'+key]=axis(last?'Time (ns)':'',{anchor:'y'+key,showticklabels:last,
        ...(last?{}:{matches:'x'+titles.length})});
     layout['yaxis'+key]=axis(title,{anchor:'x'+key,domain:[1-(i+1)*h,1-i*h-.045]});
   });
   return layout;
 }
 async function spy(){
   const k=num('spy-k'),threshold=num('spy-th'),rows=d.probes.rows.filter(r=>r.k===k);
   const q=d.probes.samples.find(r=>r.k===k && r.threshold_mv===threshold);
   const lag=q.fall_ns,x=ticks(rows[0].trace.length),tr=[];
   for(const [i,leg] of ['CLK','A','B'].entries()){
     const v=rows.find(r=>r.lane===leg),pos=i?i+1:'',dest={xaxis:'x'+pos,yaxis:'y'+pos};
     const color=[blue,teal,purple][i];
     tr.push(line(x,v.trace.map(ms),leg==='CLK'?'Clock':'Spy '+leg,color,dest));
     const sampled=lag.map(t=>ms(v.trace[Math.round(t)]));
     tr.push({type:'scatter',mode:'markers',showlegend:false,x:lag,
       y:i?sampled:lag.map(()=>threshold),name:i?'Sample '+leg:'Falling threshold',marker:{color:red,size:4},...dest});
   }
   const graph=figureAxis(['CLK (mV)','A (mV)','B (mV)']);
   graph.shapes=lag.map(x0=>({type:'line',x0,x1:x0,xref:'x',yref:'paper',y0:0,y1:1,
             layer:'below',line:{width:.6,color:'#becbd7'}}));
   text('spy-summary',k+' K · '+threshold+' mV · '+lag.length+' falling edges, '+q.errors+
        ' wrong bits. Worst signed voltage at the decision and ±10 ns checks is '+fmt(q.guard_mv,1)+
        ' mV. Timing relative to nominal after cable flight is +' +fmt(q.min_skew_ns,2)+' to +'+fmt(q.max_skew_ns,2)+' ns.');
   return plot('spy-scope',tr,'','',graph);
 }
 async function startup(){
   const k=num('rail-k'),mode=$('rail-mode').value;
   const v=d.sequence.tied.rows.find(a=>a.k===k && a.sequence===mode),q=v.trace;
   const t=ticks(q.core.length,0,v.stop_ns/1000/(q.core.length-1));
   const ax=figureAxis(['Rails (V)','Cold (mW)','Warm (mA)']);
   ax.xaxis3.title.text='Time (µs)';
   ax.annotations=[{text:'Bias interval',x:27.25,y:1.02,xref:'x',yref:'paper',showarrow:false,font:{size:10}}];
   if (mode==='hot-cable') ax.annotations=[];
   else ax.shapes=[{type:'rect',xref:'x',yref:'paper',x0:26,x1:28.5,y0:0,y1:1,
             fillcolor:'#fff1cc',opacity:.6,layer:'below',line:{width:0}}];
   text('rail-summary',k+' K · peak cold supply '+fmt(v.peak_ramp_w*1000,3)+' mW · turn-on '+fmt(v.turn_on_j*1e9,3)+
       ' nJ · warm current after shutdown '+(Math.abs(v.end_current_a)>.0001?fmt(-v.end_current_a*1e3,3)+' mA':fmt(-v.end_current_a*1e9,2)+' nA')+'.');
   return plot('rail-trace',[line(t,q.core,'Core',ink),line(t,q.io,'I/O',blue,{line:{color:blue,width:1.5,dash:'dash'}}),
      line(t,q.poc,'POC',purple),line(t,q.bias,'Warm bias',amber),
      line(t,q.cold_mw,'Supply draw',red,{xaxis:'x2',yaxis:'y2'}),
      line(t,q.port_ma.map(a=>-a),'Warm current',teal,{xaxis:'x3',yaxis:'y3'})],'','',ax);
 }
 async function frameTrace(){
   const k=num('temp'),hold=num('burst-hold'),q=d.burst.rows.find(r=>r.k===k && Number(r.quiet)===hold);
   const v=q.trace,t=timegrid(q,v.vd.length);
   const ph=q.samples.map(z=>fmt(100*z.phase)+'%').join(', ');
   text('wire-summary',k+' K · '+q.slots+' master periods for 274 transmitted bits, '+fmt(q.slots/40,3)+
        ' µs under drive. Correct at '+ph+'. Minimum eye '+fmt(q.min_eye_mv,1)+' mV. Inclusive mean per enabled time '+fmt(q.normalized_w*1000,3)+' mW.');
   const graph=figureAxis(['Drive (V)','Input (mV)']);
   graph.shapes=[-100,100].map(y0=>({type:'line',x0:0,x1:1,xref:'paper',yref:'y2',y0,y1:y0,line:{width:.9,dash:'dot',color:red}}));
   const colors2=['#d8e6f2','#daf0e9','#f8e8d6'];
   let pos=q.first_ns;
   graph.annotations=[];
   for(const [n,name,count] of [[0,'Wake',65],[1,'DATA',104],[2,'END',105]]){
     let size=0;
     for(let advanced=0;advanced<count;size++){
       if(!hold || ((Math.round((pos-q.first_ns)/25)+size+q.start_slot)%4)) advanced++;
     }
     const edge=pos+size*25;
     graph.shapes.push({type:'rect',x0:pos,x1:edge,xref:'x',yref:'y domain',y0:0,y1:1,
       fillcolor:colors2[n],layer:'below',opacity:.6,line:{width:0}});
     graph.annotations.push({x:(pos+edge)/2,y:1.03,xref:'x',yref:'paper',showarrow:false,text:name,font:{size:10}});
     pos=edge;
   }
   return plot('link-frame',[line(t,v.en,'Enable',amber),line(t,v.d,'Bit',ink),
     line(t,v.vd.map(ms),'Far ΔV',teal,{xaxis:'x2',yaxis:'y2'})],'','',graph);
 }
 async function electrical(){
   const k=num('temp'),r=d.receiver.reference.rows.find(v=>v.k===k && v.trace),x=r.trace;
   const t=timegrid(r,x.clock.length);
   text('rx-summary',k+' K · '+fmt(r.active.gross_w*1e6,2)+' µW from the ASIC supply · '+fmt(r.t_rise_ns,3)+
        ' ns rising and '+fmt(r.t_fall_ns,3)+' ns falling delay · duty '+ratio(r.duty,1,2)+'.');
   const ax=figureAxis(['MCLK (V)','Input (mV)']);
   await plot('rx-trace',[line(t,x.clock,'Restored clock',ink),
       line(t,x.tap.map(ms),'Tap ΔV',blue,{xaxis:'x2',yaxis:'y2'}),
       line(t,x.input.map(ms),'Pair ΔV',teal,{xaxis:'x2',yaxis:'y2'})],'','',ax);
   const choices=['cable','tap','balance'].map(key=>d.driver[key].rows.find(v=>v.k===k && v.trace));
   const names=['Direct 3 pF','330 Ω tap','Balanced'];
   const levels=[];
   for(const [i,v] of choices.entries()){
     const y=v.trace.diff.map(ms),time=timegrid(v,y.length);
     const c=[red,amber,teal][i],name=names[i];
     levels.push(line(time,y,name,c,{legendgroup:name}));
     const rel=time.map(a=>a-v.first_ns-v.bits.length*v.period_ns-v.delay_ns);
     levels.push(line(rel,y,name,c,{xaxis:'x2',yaxis:'y2',legendgroup:name,showlegend:false}));
   }
   const shapes=[0,25].map(z=>({type:'rect',x0:12.5,x1:80,xref:'x2',yref:'y2',y0:z-12,y1:z+12,
           layer:'below',fillcolor:'#64778526',line:{width:0}}));
   await plot('tx-trace',levels,'','',{shapes,margin:{l:58,r:22,t:65,b:59},
      xaxis:axis('Time (ns)',{anchor:'y'}),xaxis2:axis('Time after release + flight (ns)',{anchor:'y2',range:[6,70]}),
      yaxis:axis('Drive (mV)',{domain:[.64,1]}),yaxis2:axis('Idle (mV)',{domain:[0,.39],anchor:'x2',range:[-35,50]})});
   text('tx-summary',k+' K · 40 MHz · '+choices.map((v,i)=>names[i]+' settles in '+fmt(v.settle_ns,2)+' ns').join(' · ')+'.');
   await frameTrace();
 }
 async function comparison(){
   const rows=d.decoding.logic.rows.filter(v=>v.name==='C-371' && v.depth===256 && v.step===4);
   const x=ticks(rows[0].history.length,rows[0].at/10,.025);
   const tr=rows.map((v,i)=>line(x,v.history.map(n=>n===0?0:n===2?-1:1),v.quiet?'Protected':'All slots',colors[i],
      {xaxis:i?'x2':'x',yaxis:i?'y2':'y',line:{color:colors[i],shape:'hv',width:1.9}}));
   const axisY={tickvals:[-1,0,1],ticktext:['Low','Off','High'],range:[-1.3,1.3]};
   const shapes=ticks(28,rows[0].at/10,.1).map(x0=>({type:'rect',x0,x1:x0+.025,xref:'x',yref:'paper',
       y0:0,y1:1,fillcolor:'#e8ad4336',layer:'below',line:{width:0}}));
   return plot('hold-proof',tr,'','',{shapes,margin:{t:46,b:55,l:50,r:18},
      xaxis:axis('',{matches:'x2',anchor:'y',showticklabels:false,showgrid:false}),
      xaxis2:axis('Time into C-371 (µs)',{anchor:'y2',showgrid:false}),
      yaxis:axis('',{...axisY,domain:[.55,1]}),yaxis2:axis('',{...axisY,domain:[0,.45],anchor:'x2'})});
 }
 async function power(){
   const local=num('termination'),stress=num('stress'),k=num('power-temp'),extra=num('extra');
   const depth=num('power-depth'),quiet=num('power-hold'),pairs=num('spy-count'),fraction=num('spy-fraction')/100;
   const rows=budget.rows.filter(r=>r.k===k && Number(r.stress)===stress && r.depth===depth && Number(r.quiet)===quiet);
   const r=rows.find(v=>Number(v.local)===local),a=r.examples.find(v=>v.extra_hz===extra);
   const p=r.parts_w,v=a.increment_w,spies=r.spy_extra_w*pairs*fraction;
   const total=(a.total_w+spies)*1000;
   text('power-summary',fmt(total,3)+' mW cold-side estimate · '+fmt(total*1000/64,1)+' µW/channel · '+
      fmt(Math.abs(8-total),3)+' mW '+(total<8?'below':'above')+' 8 mW · DATA duty '+ratio(a.duty,1,4)+
      ' · spy pairs '+fmt((spies+p.spy)*1000,3)+' mW including standby.');
   const values=[
    ['64 analog channels',p.receiver+v.returns],['Phase source',p.phase_source],['Phase wiring',p.phase_wire],
    ['Shared references',p.references],['Clock receiver',p.clock_receiver],['Clock wiring',p.master_wire],
    ['Clock termination',p.termination],['Readout core',p.digital+v.encode],['Control + idle I/O',p.control+p.tests+p.unused_io],
    ['Data link',p.standby+v.tx+v.wire],['Spy pairs',p.spy+spies]];
   if(Math.abs(sum(values.map(e=>e[1]))-a.total_w-spies)>1e-11)throw Error('Power ledger mismatch');
   await plot('power-bars',[{type:'bar',orientation:'h',y:values.map(e=>e[0]),x:values.map(e=>e[1]*1e3),
     marker:{color:[teal,blue,blue,teal,blue,blue,amber,purple,purple,amber,red]},
     text:values.map(e=>fmt(e[1]*1e3,3)),textposition:'outside',cliponaxis:false,
     hovertemplate:'%{y} · %{x:.4f} mW<extra></extra>'}],'Power (mW)','',{
       showlegend:false,margin:{l:narrow()?114:144,r:42,t:20,b:54},yaxis:axis('',{autorange:'reversed',type:'category'}),
       xaxis:axis('Power (mW)',{range:[0,Math.max(...values.map(e=>e[1]*1000))*1.12]})});
   const x=r.examples.map(v=>String(v.extra_hz));
   const curves=rows.map((r,i)=>line(x,r.examples.map(e=>(e.total_w+spies)*1000),r.local?'Local termination':'Warm loop',colors[i],
      {mode:'lines+markers',marker:{size:8},hovertemplate:'%{x} extra · %{y:.3f} mW<extra></extra>'}));
   curves.push(line(x,x.map(()=>8),'8 mW',red,{line:{color:red,width:1.6,dash:'dot'}}));
   curves.push({type:'scatter',mode:'markers',showlegend:false,x:[String(extra)],y:[total],marker:{color:red,size:14,symbol:'circle-open',line:{width:2}}});
   await plot('power-curve',curves,'','Total (mW)',{margin:{l:57,r:20,t:65,b:66},
     xaxis:axis('Extra records/s/pixel (scenarios)',{type:'category',categoryorder:'array',categoryarray:x})});
 }
 async function pin(){
   const group=d.plan.pins;
   const selected=group.pads.find(p=>p.number===num('pin'));
   const series=Object.entries(group.colors).map(([name,color])=>{
     const a=group.pads.filter(p=>p.group===name);
     return {type:'scatter',mode:'markers',name,marker:{size:narrow()?5:8,color,symbol:'square'},
       x:a.map(p=>p.x_um/1000),y:a.map(p=>p.y_um/1000),customdata:a.map(p=>p.number),
       text:a.map(p=>p.net),hovertemplate:'%{customdata} · %{text}<br>%{x:.3f}, %{y:.3f} mm<extra></extra>'};
   });
   series.push({type:'scatter',mode:'markers',showlegend:false,x:[selected.x_um/1000],y:[selected.y_um/1000],
     marker:{size:17,symbol:'circle-open',color:red,line:{width:2}},customdata:[selected.number],hoverinfo:'skip'});
   const address=d.plan.pixels.find(p=>p.pad===selected.number);
   text('pin-purpose','Pad '+selected.number+' · '+selected.net+' · '+selected.side+selected.slot+' · '+selected.pad_class+' · '+
     selected.direction+' · '+selected.voltage+'. '+selected.purpose+(address?' Pixel row '+address.rear_row+', column '+address.rear_column+'.':''));
   await plot('pins',series,'','',{margin:{l:43,r:15,t:narrow()?76:58,b:51},
      xaxis:axis('Die x (mm)',{constrain:'domain',range:[-.15,5.15]}),
      yaxis:axis('Die y (mm)',{constrain:'domain',range:[-.15,5.15],scaleanchor:'x'}),
      uirevision:'pin',annotations:[{x:2.5,y:2.5,text:'<b>'+selected.number+' · '+selected.net+'</b><br>'+selected.group+' · '+selected.direction,
        showarrow:false,font:{size:narrow()?11:15,color:ink}}],
      shapes:[{type:'rect',x0:0,x1:5,y0:0,y1:5,line:{width:1,color:'#9fb6bd'},layer:'below'}]});
 }
 function details(){
   table('pad-floor',d.leakage.rows.filter(r=>!r.offset_mv).map(r=>[r.k,fmt(r.sum_v,6),
      r.gmin_s.toExponential(0),fmt(-r.numerical_a*1e15,3),fmt(-r.measured_a*1e15,3)]));
   for(const a of d.rtl.launch.rows)$('aperture-case').add(new Option(a.name,a.name));
   $('aperture-case').value='C-67';
   const base=budget.scenarios[0];
   table('guard-table',base.service.filter(v=>[128,256].includes(v.depth)).map(v=>{
     const loss=sum(live.rows.map(r=>r.held.find(t=>t.mhz===v.mhz && t.depth===v.depth).lost_returns));
     return [v.mhz+' MHz',v.depth,ratio(v.lost_returns,base.returns,4),ratio(loss,base.returns,4),fmt(loss)];
   }));
   table('episode-table',live.rows.flatMap(r=>r.detail.episodes.find(v=>v.depth===128).intervals.map(e=>
      [r.id,e.group,fmt(e.first_tick/1e7,7),fmt((e.stop_tick-e.first_tick)/10,1),e.chips,e.blocks])));
   const names={'room-hot8':'8 active · room replay','cold-hot8':'8 active · 77 K replay',
     'silent-heartbeat':'Silent + heartbeat','stuck-high':'All high','halt-and-recover':'Stall and recovery',
     isolated:'Two spy-only channels','one-observed':'One test, one live','continuous-B':'Continuous B clip','continuous-C':'Continuous C clip'};
   table('rtl-table',Object.entries(names).map(([id,name])=>{
     const a=d.rtl.rows.find(v=>v.label===id);
     return [name,...[a.input_ticks,a.words,a.sent_returns,a.lost_returns,a.rejected_blocks,a.gap_frames].map(x=>fmt(x))];
   }));
   table('tx-table',d.data.rows.map(r=>[r.k,r.mhz,fmt(r.rail,2),fmt(r.skew_ns,1),r.tight?'Tight step':r.nominal_r?'Nominal R':'Pad model',
     fmt(r.min_sample_mv,2),fmt(r.averaged_burst_w*1000,3)]));
   table('gm-table',d.clock.devices.rows.map(r=>[r.group,r.temperature_k,r.l_um,r.m,r.unit_ua,fmt(r.gm_id_per_v,2),fmt(r.gate_abs_v,3)]));
   const [small,big]=d.hardware.variants;
   table('clock-off',[298.15,77].map(k=>[k,...['running','stopped','source-off','cold-differential','disconnected'].map(mode=>{
      const v=d.unpowered.rows.find(t=>t.k===k && t.mode===mode);
      return Math.abs(v.average_a)<1e-8?'<0.00001':fmt(v.average_a*1e3,3);
   })]));
   table('rail-table',d.sequence.tied.rows.filter(r=>['together','soft'].includes(r.sequence)).map(v=>
      [v.k,fmt(v.ramp_ns*.001,1),fmt(v.peak_ramp_w*1000,3),fmt(v.turn_on_j*1e9,3),fmt(v.off_w*1e9,2),fmt(-v.end_current_a*1e9,2)]));
   table('tree-table',[...d.hardware.variants,...d.tree.variants].map((v,i)=>{
     const t=v.timing.after;
     return [v.depth+(i<2?' · base':' · '+fmt(v.effective_skew_ns*1000)+' ps'),t.buffers,fmt(t.typ_skew_ns*1000),fmt(t.skew_ns*1000),fmt(t.typ_slew_ns*1000),fmt(v.power.quiet10.core_mw,4),v.antenna];
   }));
   table('fifo-area',[small,big].map(v=>[v.depth,fmt(v.flops),v.gates,fmt(v.routed_mm2,3),
      fmt(v.setup_ns,3),fmt(v.hold_ns,3),fmt(v.max_skew_ns*1000),fmt(v.power.quiet10.core_mw,3)]));
   table('gates-table',Object.entries(big.power).map(([label,r])=>{
      const q=small.power[label];
      return [label,fmt(r.seconds*1e6,1),fmt(q.lost_returns),fmt(r.lost_returns),fmt(q.core_mw,4),fmt(r.core_mw,4),ratio(r.cycles_on,r.cycles,2)];
   }));
   table('rule-table',Object.entries(d.geometry.audit.checks.main.nonzero).map(([id,v])=>[id,fmt(v[0]),fmt(v[1])]));
   table('link-loss',[...det.examples,...live.rows.map(r=>r.example)].map(ex=>{
     const lost=(depth,quiet)=>fmt(d.decoding.logic.rows.find(r=>r.depth===depth && r.name===ex.key && r.step===4 && r.quiet===quiet).lost);
     return [ex.key,fmt(ex.ticks.length),lost(128,false),lost(128,true),lost(256,false),lost(256,true)];
   }));
   table('link-low',[298.15,77].map(k=>{
     const driver=(mode,bias)=>d.driver.modes.rows.find(r=>r.mode===mode && r.k===k && !!r.bias===bias).active.gross_w;
     const spy=leg=>d.probes.rows.find(r=>r.k===k && r.lane===leg).normalized_w;
     return [k,fmt(driver('off',true)*1e9,2),fmt(driver('sleep',true)*1e9,2),fmt(driver('static',false)*1e3,3),
          ...['A','B','CLK'].map(n=>fmt(spy(n)*1e3,3))];
   }));
   table('link-rx',d.receiver.reference.rows.filter(r=>r.model==='xrc').map(r=>{
     const src=d.receiver.reference.rows.find(t=>t.model==='schematic' && t.k===r.k && t.mhz===r.mhz && t.through===r.through);
     return [r.k,r.mhz,r.through?'Warm':'Cold',fmt(src.active.gross_w*1e6,2),fmt(r.active.gross_w*1e6,2),ratio(r.duty,1,2),
       fmt(r.t_rise_ns,3),fmt(r.t_fall_ns,3),fmt(r.termination_w*1e6,1)];
   }));
   table('link-cells',[d.cells.rx,d.cells.tx].map(c=>{
     const q=c.verified,lay=q.layout_identity;
     return [c.cell,q.bindings,lay.dummy_count,fmt(sum(Object.keys(lay.counts).filter(n=>n.startsWith('VIA')).map(n=>lay.counts[n]))),
       fmt(q.resistors)+' / '+fmt(q.caps),c.layer_count,'0 local',q.lvs.report.overall_result];
   }));
   table('link-settle',[['cable','Direct 3 pF'],['tap','330 Ω tap'],['balance','Balanced']].map(([key,label])=>{
     const t=d.driver[key].rows;
     return [label,t.filter(v=>v.passed).length+' / '+t.length,fmt(Math.min(...t.map(v=>v.min_eye_mv)),1),
       fmt(Math.max(...t.map(v=>v.settle_ns)),2),fmt(Math.min(...t.map(v=>v.min_idle_mv)),1)];
   }));
   table('files-table',runs.map(r=>{
     const links=document.createElement('span');
     for (const [name,url] of Object.entries(r.source.urls)){
       const link=document.createElement('a');
       link.href=url;link.textContent={raw:'Packets',beam:'Beam',meta:'Metadata'}[name];links.append(link,' ');
     }
     return [r.source.id,r.source.run,time(r.start_utc?Date.parse(r.start_utc)/1000:0),fmt(r.elapsed_s,3),r.detector.spills,links];
   }));
   table('sensitivity-table',budget.scenarios.map(r=>{
     const trial=r.service.find(v=>v.depth===128 && v.mhz===40);
     const label=r.impute_percentile===null?'Omit unknown':r.impute_percentile===50?'Median':r.impute_percentile+'th percentile';
     return [label,r.quantum_fc,fmt(r.words/budget.exposure,3),fmt(r.returns),r.peak,fmt(trial.lost_returns),ratio(trial.lost_returns,r.returns,4)];
   }));
   text('source-ids',JSON.stringify({detector_files:runs.map(v=>v.source),reader:runs[0].reader,analysis:det.files,
     calibration:live.calibration,continuous:live.source_sha256,verilator:d.rtl.verilator,rtl:d.rtl.inputs,
     seed:d.rtl.seed,adapter:d.rtl.adapter,formal:d.rtl.proofs,innovus:d.logic.innovus,calibre:d.logic.calibre,
     klayout:d.logic.block.klayout,netlist:d.logic.block.hashes,ngspice:47,clock:d.clock.sources,data:d.data.sources,
     sizing:d.clock.devices.profile,pad_control:d.leakage.sources,interconnect:d.routes.hashes,
     physical:d.geometry.plan.hashes,unpowered:d.unpowered.sources,sequencing:d.sequence.tied.sources,probes:d.probes.sources,burst:d.burst.sources,logic:d.decoding.logic.inputs,
     slow:d.decoding.serial.inputs,proofs:d.decoding.proofs,routes:d.paths.hashes,hardware:[...d.hardware.variants,...d.tree.variants].map(v=>({variant:v.key,netlist:v.hashes,tree:v.tree_source,cts:v.timing.before.hashes,saved:v.timing.after.hashes,review:v.timing.metrics_sha256,antenna:v.antenna_sha,warning_count:v.warnings})),
     components:[d.cells.rx,d.cells.tx].map(c=>({cell:c.cell,formal:c.target_gds,cdl:c.target_cdl,
       sources:c.source_sha256,extraction:c.verified.sha256,lvs:c.verified.lvs.job,pex:c.verified.pex.job})),
     earlierDie:d.physical.plan.hashes,antenna:d.logic.previous_failure},null,2));
 }
 async function start(){
   if(!window.Plotly || !window.MathJax?.startup?.promise) throw Error('CDN packages unavailable');
   details();
   for(const p of d.plan.pins.pads) $('pin').add(new Option(p.number+' · '+p.net+' · '+p.side+p.slot,p.number));
   $('pin').value='6';
   await Promise.all([window.QPIX_READOUT_FLOW({d,plot,axis,$,bind,text,table,failure}),rates(),example(),clip(),service(),electrical(),power(),pin(),aperture(),spy(),comparison(),startup()]);
   bind(['aperture-case'],aperture);
   bind(['example','projection'],example);
   bind(['clip'],clip);
   bind(['rate','depth','quantum','residue'],service);
   bind(['temp'],electrical);
   bind(['spy-k','spy-th'],spy);
   bind(['rail-k','rail-mode'],startup);
   bind(['burst-hold'],frameTrace);
   bind(['power-temp','stress','termination','extra','spy-count','spy-fraction','power-depth','power-hold'],power);
   bind(['pin'],pin);
   $('next-example').onclick=()=>{const el=$('example');el.selectedIndex=(el.selectedIndex+1)%el.length;example().catch(failure);};
   $('pins').on('plotly_click',e=>{$('pin').value=String(e.points[0].customdata);pin().catch(failure);});
   await MathJax.startup.promise;
   await MathJax.typesetPromise([$('report')]);
   REPORT_STATUS.math=true;
   REPORT_STATUS.versions={plotly:Plotly.version,mathjax:MathJax.version};
   text('runtime-status','Plotly '+Plotly.version+' · MathJax '+MathJax.version+' · '+REPORT_STATUS.plots.length+' interactive views');
   REPORT_STATUS.ready=true;
 }
 start().catch(failure);
})();
