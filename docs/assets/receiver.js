'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async()=>{
 const $=id=>document.getElementById(id),d=window.QPIX_ISOLATION;
 const trim=d.tuning.clock;
 const die=()=>$('rx-die').value;
 const cases=i=>QPIX_DIE['pulse'+die()+'k'+(i?'77':'298')].cases;
 function populate(){
   $('rx-step-table').replaceChildren();
   for(const r of [0,1].flatMap(i=>cases(i))){
     const q=r.calibration.mean_fc;
     const mask=r.ticks.reduce((v,k)=>v+(1<<k),0).toString(16).padStart(5,'0').toUpperCase();
     const tr=$('rx-step-table').insertRow();
     for(const x of [r.k+' K',r.pin_na.toFixed(1),q.toFixed(3),
          Math.round(q/1.602176634e-4).toLocaleString('en-US'),r.ticks.length,r.peak_mv.toFixed(2),
          (q*10).toFixed(2),mask])tr.insertCell().textContent=x;
   }
 }
 const opts={responsive:true,scrollZoom:true,displaylogo:false,toImageButtonOptions:{format:'svg'}};
 const style={margin:{l:92,r:25,t:60,b:62},dragmode:'zoom',legend:{orientation:'h',y:1.05},
    font:{family:'Helvetica,Arial,sans-serif',size:13,color:'#232226'},plot_bgcolor:'#fff'};
 const red='#a21d30',blue='#245882',gray='#535963',gold='#96631b';
 function axes(text,domain){
   return {title:{text,standoff:10},domain,automargin:true,gridcolor:'#e8e8e8',zeroline:false};
 }
 function line(x,y,name,color,axis='y',options={}){
   return {x,y,name,type:'scatter',mode:'lines',yaxis:axis,line:{color,width:1.8},
       hovertemplate:'%{x:.3f} ns · %{y:.3f}<extra>'+name+'</extra>',...options};
 }
 async function signals(){
   const i=+$('rx-model').value;
   const r=cases(i)[+$('rx-current').value],s=r.wave;
   const zoom=[[0,1720],[500,1395],[618,650]][+$('rx-window').value];
   const ticks=Array.from({length:17},(_,i)=>45+100*i);
   const wave=[
    line(s.ns,s.input_na,'Detector current',gray),
    line(s.ns,s.csa_out,'CSA',blue,'y2'),
    line(s.ns,s.vth_quiet,'Threshold',red,'y2',{line:{color:red,width:1.4,dash:'dot'}})];
   const all=['EVAL','CMP_OUT','CAPTURE','HELD','EVENT','PHASE','EN'];
   const names=['eval','cmp_out','capture','held','event','phase','enable'];
   all.forEach((k,i)=>{
      const y=s[names[i]];
      wave.push(line(s.ns,y.map(n=>6-i+.63*n/1.8),k,[blue,gray,blue,gray,red,gold,red][i],'y3',{
         showlegend:false,customdata:y,hovertemplate:k+' · %{x:.4f} ns · %{customdata:.3f} V<extra></extra>'}));
   });
   wave.push(line(ticks,ticks.map((t,j)=>2+.63*Number(r.ticks.includes(j))),'Sample','#1b1e20','y3',
      {mode:'markers',marker:{size:7,color:'#1b1e20'},customdata:ticks.map((t,j)=>j),
       hovertemplate:'Tick %{customdata} · %{x:.0f} ns<extra>EVENT</extra>'}));
   const shapes=ticks.map((t,j)=>({type:'rect',x0:t-25,x1:t,y0:0,y1:1,yref:'paper',layer:'below',
      fillcolor:r.ticks.includes(j)?'rgba(170,31,49,.09)':'rgba(45,64,80,.04)',line:{width:0}}));
   $('rx-readout').textContent=die()+' bonds · AIN 57, site '+r.site+' · '+r.k+' K · '+
      r.input_pf.toFixed(3)+' pF external · '+r.pin_na.toFixed(1)+' nA reference · '+
      r.calibration.mean_fc.toFixed(4)+' fC per active tick. Returns on ticks '+r.ticks.join(', ')+
      '. The shaded intervals are the first 25 ns of each sample.';
   await Plotly.react('rx-window-plot',wave,{...style,shapes,height:735,
     margin:{l:92,r:18,t:innerWidth<580?110:62,b:62},
     xaxis:{...axes('Time (ns)',[0,1]),range:zoom,anchor:'y3'},yaxis:{...axes('Input (nA)',[.895,1]),range:[-1,18]},
     yaxis2:axes('Output (mV)',[.635,.84]),yaxis3:{domain:[0,.575],range:[-.12,6.85],tickmode:'array',
        tickvals:all.map((_,i)=>6.31-i),ticktext:all,showgrid:false,zeroline:false}},opts);
 }
 async function compareSteps(){
   const data=cases(+$('rx-model').value).flatMap((r,j)=>{
     const s=r.wave,acc=[0];
     for(const packet of r.return_fc)acc.push(acc.at(-1)+packet);
     const label=r.pin_na.toFixed(1)+' nA · '+r.calibration.mean_fc.toFixed(3)+' fC';
     const color=j?red:blue;
     return [line(s.ns,s.csa_out.map(y=>y-r.level_mv),label,color,'y',{legendgroup:label}),
       line(acc.map((_,k)=>20+100*k),acc,label,color,'y2',
          {showlegend:false,legendgroup:label,line:{shape:'hv',color,width:2}})];
   });
   const ref=(n,yref,color)=>({type:'line',x0:0,x1:1720,y0:n,y1:n,yref,line:{width:1,dash:'dot',color}});
   await Plotly.react('rx-step-plot',data,{...style,height:500,
       margin:{l:83,r:18,b:55,t:innerWidth<540?95:60},xaxis:{...axes('Time (ns)',[0,1]),anchor:'y2'},
       yaxis:axes('CSA change (mV)',[.50,1]),yaxis2:axes('Charge (fC)',[0,.405]),
       shapes:[ref(50,'y',gray),ref(3.2,'y2',gray),
          {type:'rect',xref:'x',x0:535,x1:736,yref:'paper',y0:0,y1:1,layer:'below',
           line:{width:0},fillcolor:'rgba(50,67,83,.08)'}]},opts);
 }
 const names=['Evaluate','Open latch','Close latch','Precharge','Enable return','End return'];
 const abc=['EVAL','CAPTURE','PHASE'];
 const traces=[];
 for(let k=0;k<2;k++){
   const data=trim[k],edges=data.timing.mean_edges_ns[57];
   for(const [j,[a,b]]of [[0,3],[1,2],[4,5]].entries()){
     const y=2-j,clr=k?blue:red;
     traces.push(line([0,edges[a],edges[a],edges[b],edges[b],25],[y,y,y+.59,y+.59,y,y],
       k?'77 K':'298.15 K',clr,'y',{showlegend:j===0,legendgroup:String(k),
       line:{color:clr,width:k?2:2.5,dash:k?'dash':'solid'},name:(k?'77 K':'298.15 K')}));
   }
 }
 await Plotly.react('rx-edges',traces,{...style,height:330,xaxis:{...axes('Time from launch (ns)',[0,1]),range:[-.2,25.3]},
     yaxis:{range:[-.14,2.78],tickmode:'array',tickvals:[2.295,1.295,.295],ticktext:abc,showgrid:false,zeroline:false},
     shapes:[{type:'line',x0:25,x1:25,y0:0,y1:1,yref:'paper',line:{color:gray,dash:'dot'}}]},opts);
 for(const [k,name] of names.entries()){
   const tr=$('rx-times').insertRow();
   for(const text of ['ABCDEF'[k],name,trim[0].timing.target_ns[k].toFixed(2),
           ...trim.map(r=>r.timing.mean_edges_ns[57][k].toFixed(3)),trim.map(r=>r.inputs.trim[k]).join(' / ')])
     tr.insertCell().textContent=text;
 }
 async function heat(){
   const setting=+$('rx-current').value?1:.5;
   const q=QPIX_WELL['heat'+die()].cases.filter(r=>r.packet_fc===setting);
   const groups=[['Analog pixels','analog'],['Capture','capture'],['Pulses','clock'],
      ['Control & FIFO','control','readout','repeat'],['I/O','interfaces'],['Bias & returns','follower','shared','masters','references'],
      ['Clamps & reserve','protection','allowance'],['Activity','activity'],['Tile load (optional)','termination']];
   const bars=q.map((p,i)=>({
     type:'bar',orientation:'h',name:p.k+' K',marker:{color:i?blue:red},
     x:groups.map(([, ...keys])=>keys.reduce((total,k)=>total+(k==='termination'?p.termination_uw:
          k==='activity'?Object.values(p.activity_uw).reduce((a,b)=>a+b,0):p.parts_uw[k]),0)*.001),
     y:groups.map(g=>g[0]),hovertemplate:'%{y} · %{x:.4f} mW<extra>%{fullData.name}</extra>'
   }));
   await Plotly.react('rx-power',bars,{...style,height:465,xaxis:{title:{text:'Power per chip (mW)'},rangemode:'tozero'},
      yaxis:{automargin:true,autorange:'reversed'},barmode:'group',margin:{l:131,t:55,b:59,r:22}},opts);
 }
 function error(e){$('circuit-error').hidden=false;$('circuit-error').textContent=String(e);REPORT_STATUS.errors.push(String(e))}
 async function change(){populate();await Promise.all([signals(),compareSteps(),heat()])}
 for(const k of ['rx-die','rx-model','rx-current'])$(k).addEventListener('change',()=>change().catch(error));
 $('rx-window').addEventListener('change',()=>signals().catch(error));
 await change();await MathJax.startup.promise;await MathJax.typesetPromise();REPORT_STATUS.ready=true;
})().catch(e=>{
 const p=document.getElementById('circuit-error');p.hidden=false;p.textContent=String(e);
 REPORT_STATUS.errors.push(String(e));
});
