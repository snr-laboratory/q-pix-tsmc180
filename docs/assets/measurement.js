'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async()=>{
 const $=id=>document.getElementById(id);
 const source=window.QPIX_DIE;
 const d={installed:true,stimulus:source.stimulus,runs:[]};
 for(const [n,name] of [[167,'Factory'],[196,'Project']]){
   for(const k of [298,77]){
     const r=source['event'+n+'k'+k], a=r.response, v=r.trace;
     const scaled=(x,unit)=>x.map(y=>y*unit);
     // The acquired channel history is reconstructed from DATA alone.
     const ticks=r.serial.restored.flatMap((word,i)=>BigInt('0x'+word)&(1n<<57n)?[i]:[]);
     const event=ticks.filter(i=>i>=r.first&&i<r.first+1200);
     d.runs.push({name,raw:r,inputs:{temp_k:r.settings.k,charge_fc:r.calibration.reference},
       channels:[{ain:57,event,ticks}],event_origin:r.first,serial:r.serial,detector:a.metrics,
       rescaled:a.rescaled,wave:{CSA_OUT_1_min:v.csa_low_mv,CSA_OUT_1_max:v.csa_high_mv,CSA_OUT_1:v.csa_mv,
            truth:scaled(a.truth_fc,1e-15),integrated:scaled(a.decoded_fc,1e-15),
            truth_current:scaled(a.filtered_truth_na,1e-9),decoded:scaled(a.filtered_na,1e-9)}});
   }
 }
 const selected=() => d.runs[Number($('track-choice').value)];
 const f=(v,n=2)=>v.toFixed(n);
 const hex=v=>v.toString(16).toUpperCase().padStart(2,'0');
 const bytes=v=>[24,16,8,0].map(s=>(v>>>s)&255);
 const crc=payload=>{
   let word=65535;
   for(const n of payload) {
      word^=n<<8;
      for(let i=0;i<8;i++)word=((word<<1)^((word&32768)?0x1021:0))&65535;
   }
   return [word>>>8,word&255];
 };
 function watch(id,fn,event='change'){
   $(id).addEventListener(event,()=>Promise.resolve().then(fn).catch(fail));
 }
 function fail(error){
    REPORT_STATUS.errors.push(String(error));
    $('runtime-error').hidden=false;
    $('runtime-error').textContent=String(error);
 }
 await window.showFieldTrack(d);
 for(const {name,raw:r} of d.runs){
   const tr=$('track-balance').insertRow(), e=r.meters.event, v=r.trace.csa_mv;
   const stored=(v[e.stop-1]-v[e.start-1])/r.settings.op.mv_fc;
   const sum=stored+e.measured_fc;
   tr.insertCell().textContent=name+' · '+r.settings.k+' K';
   for(const value of [r.response.decoded_fc.at(-1),e.measured_fc,stored,sum,sum-e.input_fc])
     tr.insertCell().textContent=f(value,5);
 }
 async function overlay(){
   const key=$('tail-range').value,k=+$('tail-temp').value;
   const compare=d.runs.filter(r=>r.inputs.temp_k===k);
   const [t0,t1]=({tail:k===77?[96,106]:[95,103],early:[31,38],all:[0,120]})[key];
   const time=Array.from({length:1200},(_,i)=>.1*i+.085);
   const traces=[{x:d.stimulus.map(v=>v[0]*1e6),y:d.stimulus.map(v=>v[1]*1e9),
     name:'Injected',type:'scatter',mode:'lines',line:{color:'#434a50',width:1.6},
     hovertemplate:'%{x:.3f} µs · %{y:.4f} nA<extra>Detector</extra>'}];
   for(const [i,r] of compare.entries()){
     const color=i?'#245882':'#a21d30';
     const x=r.channels[0].event.map(t=>.1*(t-r.event_origin));
     traces.push({x:time,y:r.raw.trace.csa_mv.slice(60,1260),yaxis:'y2',type:'scatter',mode:'lines',
       legendgroup:r.name,name:r.name,line:{color,width:1.8,dash:i?'dot':'solid'},
       hovertemplate:'%{x:.3f} µs · %{y:.4f} mV<extra>'+r.name+'</extra>'});
     traces.push({x,y:x.map(()=>1-i),yaxis:'y3',type:'scatter',mode:'markers',marker:{color,size:8,symbol:'square'},
       legendgroup:r.name,showlegend:false,name:r.name,customdata:r.channels[0].event,
       hovertemplate:'Tick %{customdata} · %{x:.1f} µs<extra>'+r.name+'</extra>'});
   }
   const visible=traces[0].y.filter((_,i)=>traces[0].x[i]>=t0&&traces[0].x[i]<=t1);
   const peak=Math.max(...visible);
   const axis=(text,domain)=>({domain,automargin:true,gridcolor:'#e7e7e7',title:{text}});
   await Plotly.react('track-tail',traces,{height:520,dragmode:'zoom',hovermode:'closest',
      legend:{orientation:'h',yanchor:'bottom',y:1.03},margin:{l:75,r:18,t:innerWidth<550?98:55,b:61},
      font:{family:'Helvetica,Arial,sans-serif',size:12},plot_bgcolor:'white',paper_bgcolor:'white',
      xaxis:{title:{text:'Time from detector event (µs)'},range:[t0,t1],anchor:'y3'},
      yaxis:{...axis('Input (nA)',[.73,1]),range:[-.02*peak,1.1*peak]},
      yaxis2:axis('Δ CSA (mV)',[.255,.66]),
      yaxis3:{domain:[0,.17],range:[-.5,1.5],tickvals:[0,1],ticktext:['Project','Factory'],automargin:true}},
      {responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}});
 }
 watch('tail-range',overlay);
 watch('tail-temp',overlay);
 await overlay();
 function download(id,name,rows){
    const link=$(id);
    if(link.href.startsWith('blob:'))URL.revokeObjectURL(link.href);
    link.download=name+'.csv';
    link.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')+'\r\n'],
        {type:'text/csv;charset=utf-8'}));
 }
 function sampleFiles(){
    const r=selected(), raw=r.raw, v=raw.trace, start=r.event_origin;
    const prefix='AIN57-'+raw.settings.design+'-'+raw.settings.k+'K';
    const single=raw.calibration.reference;
    const gain=+$('track-gain').value?r.rescaled.quantum_fc:single;
    const ticks=[['epoch_tick','launch_us_relative_to_event','block','bit','interval','event57','step_fc',
        'independent_packet_fc','external_charge_fc_in_event_bin','sim_feedback_fc','sim_csa_at_85ns_mv']];
    for(let i=0;i<1280;i++){
       const t=i-start, inEvent=t>=0&&t<1200, active=Number(r.channels[0].ticks.includes(i));
       const dose=inEvent?raw.response.truth_fc[t+1]-raw.response.truth_fc[t]:'';
       ticks.push([i,f(t*.1,1),i>>5,i&31,t<0?'conditioning':inEvent?'detector':'tail',active,
          gain*active,single,dose,v.return_fc[i],v.csa_mv[i]]);
    }
    download('detector-ticks',prefix+(gain===single?'-independent':'-rescaled'),ticks);
    const frames=[['sequence','kind','channel','block','payload_hex','frame_hex','training',
       'delimiter_master_cycle','sync_master_cycle','last_crc_master_cycle']];
    r.serial.packets.forEach((p,i)=>frames.push([i,p.kind===0?'DATA':'END',p.kind===0?p.channel:'',
       p.tag,'0x'+p.bitmap.toString(16).padStart(8,'0'),'0x'+p.hex,+p.wake,p.start,p.data_start,p.last]));
    download('detector-frames',prefix+'-wire',frames);
 }
 function selectedBlock(){
    const wanted=+$('track-block').value;
    const r=selected(),seq=r.serial.packets.findIndex(p=>p.kind===0&&p.tag===wanted);
    const link=$('inspect-frame');
    link.hidden=seq<0;
    if(seq>=0){
       $('word-choice').value=seq;
       link.textContent='Decode block '+wanted+' in word '+seq+' ↓';
       word();
    }
 }
 const word=()=>{
    const seq=+$('word-choice').value,r=selected();
    const [kind,ch,tag,mask]=r.serial.decoded[seq];
    const record=[211,kind*64+ch,...bytes(tag),...bytes(mask),seq];
    const checksum=crc(record);
    const positions=Array.from({length:32},(_,i)=>i).filter(i=>mask>>>i&1);
    const frame=[...record,...checksum].map(n=>n.toString(2).padStart(8,'0')).join('');
    const sent=r.serial.packets[seq];
    if(sent.hex.toUpperCase()!==[...record,...checksum].map(hex).join('')||
       !r.serial.wire.includes(frame)||positions.length===0)throw Error('Missing transmitted record');
    const groups=[
      ['Sync',[211],'Start of word'],['Type and pixel',[record[1]],'DATA · AIN '+ch],
      ['Block',bytes(tag),'B = '+tag],['Mask',bytes(mask),positions.length+(positions.length===1?' return':' returns')],
      ['Sequence',[seq],'Word '+seq],['CRC-16',checksum,'Verified']
    ];
    $('word-summary').textContent=r.name+' die · '+r.inputs.temp_k+' K · block '+tag+
        ' spans ticks '+(32*tag)+'–'+(32*tag+31)+' ('+f((32*tag-r.event_origin)*.1,1)+' to '+
        f((32*tag+32-r.event_origin)*.1,1)+' µs). The decoded mask is 0x'+bytes(mask).map(hex).join('')+'.';
    $('word-fields').replaceChildren(...groups.map(([name,content,detail])=>{
       const el=document.createElement('div');
       for(const [tag,value]of [['b',name],['code',content.map(hex).join(' ')],['span',detail]]){
          const item=document.createElement(tag);item.textContent=value;el.appendChild(item);
       }
       return el;
    }));
    const buttons=Array.from({length:32},(_,i)=>{
       const bit=mask>>>i&1,b=document.createElement('button'),label=document.createElement('span');
       b.type='button';b.disabled=!bit;b.textContent=String(bit);label.textContent=i;b.prepend(label);
       b.setAttribute('aria-label','Bit '+i+', '+(bit?'return':'empty'));
       if(bit)b.setAttribute('aria-pressed','false');
       const choose=()=>{
         for(const n of buttons)if(!n.disabled)n.setAttribute('aria-pressed',String(n===b));
         const tick=32*tag+i;
         const q=positions.length*(+$('track-gain').value?r.rescaled.quantum_fc:r.inputs.charge_fc);
         const tell=t=>f(t*.025-r.event_origin*.1,3);
         $('word-time').textContent= 'The final launch in block '+tag+' is at '+f((32*tag+31-r.event_origin)*.1,1)+
          ' µs. Its first sync bit leaves at '+tell(sent.data_start)+' µs and the last CRC bit at '+
          tell(sent.last)+' µs relative to event start. '+(sent.wake?'A 64-bit training pattern precedes the word.':
          'The transmitter was already active.');
         $('word-answer').textContent='Bit '+i+' of block '+tag+' gives tick '+tick+
         ' at '+f((tick-r.event_origin)*.1,1)+' µs relative to event start. The whole word represents '+
         f(q,3)+' fC on AIN '+ch+'. The chip sends the most significant bit first. The earliest sample is the least significant mask bit.';
       };
       if(bit)b.addEventListener('click',choose);
       return b;
    });
    $('word-row').replaceChildren(...buttons);
    buttons[positions[0]].click();
 };
 function chooseRecords(){
    const r=selected(),opts=[];
    let target;
    for(const [i,[kind,ch,tag]]of r.serial.decoded.entries()){
      if(kind!==0||ch!==57)continue;
      const what=tag*32+31<r.event_origin?'  /  conditioning':'';
      opts.push(new Option('Block '+tag+'  /  AIN '+ch+'  /  word '+i+what,i));
      if(tag===12)target=i;
    }
    $('word-choice').replaceChildren(...opts);
    if(target!=null)$('word-choice').value=target;
    word();
 }
 async function range(view){
    await Plotly.relayout('track-analog',{'xaxis.range':view});
    $('track-analog').scrollIntoView({block:'center'});
 }
 function focus(wireOnly=false){
    const r=selected(),b=r.serial.decoded[+$('word-choice').value][2],t=(b*32-r.event_origin)*.1;
    $('track-view').value=wireOnly?'transmit':'together';
    $('track-block').value=b;
    $('track-block').dispatchEvent(new Event('change'));
    if(wireOnly||b*32+31<r.event_origin){
      $('track-wire').scrollIntoView({block:'center'});
      return;
    }
    return range([t-.2,t+3.4]);
 }
 async function current(){
    const fs=Number($('rate-fs').value),q=Number($('rate-packet').value),i=Number($('rate-current').value);
    if(!($('rate-packet').validity.valid&&$('rate-current').validity.valid&&i>0&&q>0)){
       $('rate-interpret').textContent='Enter a positive packet from 0.01 to 10 fC and a current from 0.000001 to 100 nA.';
       return;
    }
    const ceiling=q*fs;
    const utilization=i/ceiling;
    $('rate-interpret').textContent='One packet corresponds to about '+Math.round(q/1.602176634e-4).toLocaleString('en-US')+
       ' electrons. At '+fs+' MHz the maximum mean return is '+f(ceiling,3)+' nA. '+
       (utilization>1?'Even returning on every sample leaves a deficit of '+f(i-ceiling,3)+' fC per µs.':
        'This current requires '+f(100*utilization,2)+'% of the ticks, one return per '+f(q/i,3)+' µs on average.');
    const x=Array.from({length:151},(_,k)=>10**(-3+k/30));
    const color='#9f212e';
    const traces=[10,5].map(n=>({x,y:x.map(t=>Math.min(1,t/(n*q))*100),name:n+' MHz',type:'scatter',
       mode:'lines',line:{color:n===fs?color:'#486887',width:n===fs?2.3:1.7,dash:n===fs?'solid':'dot'},
       hovertemplate:'%{x:.4g} nA · %{y:.2f}%<extra>'+n+' MHz</extra>'}));
    traces.push({x:[i],y:[100*Math.min(1,utilization)],mode:'markers',type:'scatter',name:'Selected input',
       marker:{color:'#191b1f',size:10,symbol:'circle-open',line:{width:2}},
       hovertemplate:'%{x:.4g} nA · %{y:.2f}%<extra>Selected</extra>'});
    await Plotly.react('rate-tradeoff',traces,{height:355,margin:{l:74,t:50,r:22,b:64},
       font:{family:'Helvetica,Arial,sans-serif',size:13},legend:{orientation:'h',y:1.16},
       xaxis:{type:'log',range:[Math.min(-3,Math.log10(i)-.2),2.08],title:{text:'Mean detector current (nA)'},automargin:true},
       yaxis:{range:[-3,108],ticksuffix:'%',title:{text:'Ticks with a return'},automargin:true},
       shapes:[{type:'rect',xref:'x',yref:'paper',x0:ceiling,x1:100,y0:0,y1:1,line:{width:0},layer:'below',
          fillcolor:'rgba(163,33,47,.055)'}]},{responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{format:'svg'}});
 }
 function calibrated(){
   $('rate-packet').value=selected().inputs.charge_fc.toFixed(5);
   return current();
 }
 watch('word-zoom',()=>focus(false),'click');
 watch('word-burst',()=>focus(true),'click');
 watch('track-block',selectedBlock);
 watch('word-reset',()=>{
   $('track-block').value=-1;
   $('track-block').dispatchEvent(new Event('change'));
   return range([0,120]);
 },'click');
 watch('word-choice',word);
 watch('track-gain',()=>{word();sampleFiles()});
 watch('track-choice',async()=>{chooseRecords();selectedBlock();sampleFiles();await calibrated()});
 watch('rate-current',current,'input');watch('rate-packet',current,'input');watch('rate-fs',current);
 watch('rate-default',calibrated,'click');
 chooseRecords();selectedBlock();sampleFiles();await calibrated();
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(error=>{
 window.REPORT_STATUS.errors.push(String(error));
 const p=document.getElementById('runtime-error');p.hidden=false;p.textContent=String(error);
});
