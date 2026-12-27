'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async ()=>{
 const $=id=>document.getElementById(id);
 const d=window.QPIX_ISOLATION;
 $('readout-checks').textContent=JSON.stringify(d.readout,null,2);
 const a=d.input.rows.filter(x=>!x.bypass);
 const other=r=>d.input.rows.find(x=>x.bypass && r.mhz===x.mhz && r.through===x.through && r.k===x.k);
 const load=r=>r.through?'warm':'local';
 const name=r=>r.k+' K<br>'+r.mhz+' MHz<br>'+load(r);
 for(const r of a){
    const row=$('receiver-results').insertRow();
    for(const value of [r.k+' K',r.mhz+' MHz',load(r),r.bias_drop_mv.toFixed(2)+' mV',
                         r.gate_delay_ps.toFixed(1)+' ps',(r.active.gross_w*1e6).toFixed(2)+' µW',
                         (1e3*r.termination_w).toFixed(3)+' mW'])row.insertCell().textContent=value;
 }
 const traces=['rise','fall'].map((edge,i)=>{
   const k='t_'+edge+'_ns';
   return {x:a.map(name),y:a.map(r=>1000*(r[k]-other(r)[k])),type:'scatter',mode:'markers',
      name:i?'Falling edge':'Rising edge',marker:{color:i?'#ac5416':'#12766e',size:11,symbol:i?'x':'circle-open',line:{width:2}},
      hovertemplate:'%{x}<br>%{y:.2f} ps<extra>%{fullData.name}</extra>'};
 });
 await Plotly.newPlot('input-delay',traces,{paper_bgcolor:'white',plot_bgcolor:'#f4f8fa',
    legend:{orientation:'h',y:1.16},height:390,margin:{l:75,r:22,t:62,b:90},
    font:{family:'system-ui',size:11,color:'#203e4c'},xaxis:{automargin:true,tickangle:innerWidth<760?-65:0},
    yaxis:{title:{text:'Added delay (ps)'},automargin:true},dragmode:'zoom'},
    {responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}});
 await window.drawPhysical(d);
 await window.showFieldTrack(d.track);
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(e=>{REPORT_STATUS.errors.push(String(e));const p=document.getElementById('error');p.hidden=false;p.textContent=String(e);});
