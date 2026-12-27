'use strict';
window.REPORT_STATUS={ready:false,errors:[]};
(async()=>{
 const $=id=>document.getElementById(id);
 const d=window.QPIX_ISOLATION.track;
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
 const word=()=>{
    const seq=+$('word-choice').value,r=selected();
    const [kind,ch,tag,mask]=r.serial.decoded[seq];
    const record=[211,kind*64+ch,...bytes(tag),...bytes(mask),seq];
    const checksum=crc(record);
    const positions=Array.from({length:32},(_,i)=>i).filter(i=>mask>>>i&1);
    const frame=[...record,...checksum].map(n=>n.toString(2).padStart(8,'0')).join('');
    if(!r.serial.wire.includes(frame)||positions.length===0)throw Error('Missing transmitted record');
    const groups=[
      ['Sync',[211],'Start of word'],['Type and pixel',[record[1]],'DATA · AIN '+ch],
      ['Block',bytes(tag),'B = '+tag],['Mask',bytes(mask),positions.length+(positions.length===1?' return':' returns')],
      ['Sequence',[seq],'Word '+seq],['CRC-16',checksum,'Verified']
    ];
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
      if(kind!==0||ch!==57||tag<2)continue;
      opts.push(new Option('Block '+tag+'  /  AIN '+ch+'  /  word '+i,i));
      if(tag===12)target=i;
    }
    $('word-choice').replaceChildren(...opts);
    if(target!=null)$('word-choice').value=target;
    word();
 }
 async function range(view){
    const task=[Plotly.relayout('track-analog',{'xaxis.range':view})];
    await Promise.all(task);
    $('track-analog').scrollIntoView({block:'center'});
 }
 function focus(){
    const r=selected(),b=r.serial.decoded[+$('word-choice').value][2],t=(b*32-r.event_origin)*.1;
    $('track-block').value=b;
    $('track-block').dispatchEvent(new Event('change'));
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
 watch('word-zoom',focus,'click');
 watch('word-reset',()=>range([0,120]),'click');
 watch('word-choice',word);watch('track-gain',word);
 watch('track-choice',async()=>{chooseRecords();await calibrated()});
 watch('rate-current',current,'input');watch('rate-packet',current,'input');watch('rate-fs',current);
 watch('rate-default',calibrated,'click');
 chooseRecords();await calibrated();
 await MathJax.startup.promise;
 await MathJax.typesetPromise();
 REPORT_STATUS.ready=true;
})().catch(error=>{
 window.REPORT_STATUS.errors.push(String(error));
 const p=document.getElementById('runtime-error');p.hidden=false;p.textContent=String(error);
});
