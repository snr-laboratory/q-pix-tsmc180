'use strict';
// Display only the sampled history and the Verilator FIFO/pin trace. Changing
// controls selects another recorded run. The browser does not emulate the RTL.
window.QPIX_READOUT_FLOW=async function({d,plot,axis,$,bind,text,table,failure}){
 const fmt=n=>Number(n).toFixed(3);
 const us=cycle=>cycle/40;
 const when=t=>fmt(us(t))+' µs';
 const hex=(n,w)=>Number(n).toString(16).toUpperCase().padStart(w,'0');
 const colors=['#12766e','#3565a4','#b76c15','#94445a'];
 const range=n=>Array.from({length:n},(_,i)=>i);
 const bits=body=>range(32).filter(i=>body>>>i&1);
 const addr=c=>'AIN '+c;
 const word=x=>'0x'+hex(x,8);
 const selected=id=>Number($(id).value);
 const frame=([write,pop,start,finish,raw])=>{
    const n=(a,b)=>parseInt(raw.slice(a,b),16);
    return {write,pop,start,finish,raw:raw.toUpperCase(),kind:n(2,4)>>6,ain:n(2,4)&63,tag:n(4,12),value:n(12,20),
       seq:n(20,22),crc:n(22,26)};
 };
 let run,frames,maps,level;
 function timeLabels(n){return bits(n).join(', ');}
 function showWord(){
    const b=selected('flow-block'),channel=selected('flow-channel'),value=maps[b][channel]||0;
    const missing=run.blocks[b][1]===1;
    const data=frames.find(x=>x.kind===0 && x.tag===b && x.ain===channel);
    const g=frames.find(x=>x.kind===1 && x.tag<=b && x.value>=b);
    const stamp=i=>((32*b+i)/10).toFixed(1);
    const decoded=bits(value);
    const bitmap=$('flow-bitmap');
    bitmap.replaceChildren(...range(32).map(i=>{
      const cell=document.createElement('span');
      const one=value>>>i&1;
      cell.className=one?'set':'';
      cell.title='Tick '+i+' · '+stamp(i)+' µs'+(one?' · return':' · no return');
      const label=document.createElement('small');label.textContent=i;
      const bit=document.createElement('b');bit.textContent=one;
      cell.append(label,bit);
      return cell;
    }));
    text('flow-selected',addr(channel)+' · '+word(value)+' · '+decoded.length+' returned packets'+
       (decoded.length?' at '+decoded.map(stamp).join(', ')+' µs.':' in this block.'));
    const fields=$('flow-bytes');fields.replaceChildren();
    const chosen=data||g;
    if(!chosen){
       const next=frames.find(f=>f.tag>b || (f.tag===b && f.kind>=2));
       text('flow-meaning','No DATA entry. This row is all zero. '+(next?
        'After checking the stream through '+(next.kind===3?'END':'the next time tag')+' at '+when(next.finish)+
        ', the receiver can fill these 32 ticks with zeros.':''));
       text('flow-record','No frame for this input');
       return;
    }
    const kind=missing?'GAP':'DATA';
    text('flow-record',kind+' · frame '+chosen.seq+' · '+(chosen.start-chosen.pop>2?'wake and training':'one separator bit'));
    const groups=[['Sync',0,2],['Kind / AIN',2,4],[missing?'First invalid block':'Block',4,12],
       [missing?'Last invalid block':'Time bitmap',12,20],['Sequence',20,22],['CRC-16',22,26]];
    for(const [label,i,j] of groups){
       const span=document.createElement('span'),code=document.createElement('code');
       code.textContent=chosen.raw.slice(i,j);
       span.append(label,code);fields.append(span);
    }
    const timing='FIFO write '+when(chosen.write)+', read '+when(chosen.pop)+', first sync bit '+when(chosen.start)+
      ', last CRC bit '+when(chosen.finish)+'. ';
    text('flow-meaning',timing+(missing?
       'The red interval is unknown for all channels. Only the testbench knows which inputs fired. The FPGA receives the missing block range.' :
       'The FPGA gets the original ticks '+timeLabels(value)+' after decoding. The queue changed arrival time only.'));
 }
 async function block(){
    const b=selected('flow-block'),m=maps[b],ids=Object.keys(m).map(Number);
    const [used,rejected]=run.blocks[b],need=ids.length,space=run.depth-used;
    const returns=ids.reduce((s,c)=>s+bits(m[c]).length,0);
    const named=frames.filter(f=>f.kind===0&&f.tag===b);
    text('flow-admit','Block '+b+' · '+(b*3.2).toFixed(1)+' to '+((b+1)*3.2).toFixed(1)+' µs. '+
      returns+' returns across '+need+' channels. At review, '+used+' of '+run.depth+' entries are occupied. '+
      (rejected?'Reject all '+need+' records. Only '+space+' entries are free. Send one GAP.':
          need?'Admit '+need+' DATA records. Suppress '+(64-need)+' silent rows.':
               'All 64 rows are silent. No DATA is written.')+
      (b===63?' END is queued separately after the final scan.':''));
    const controls=$('flow-channel');
    controls.replaceChildren(...range(64).map(i=>new Option(addr(i)+' · '+(m[i]?bits(m[i]).length+' returns':'silent'),i)));
    controls.value=String(ids[0]??0);
    $('flow-prev').disabled=b===0;
    $('flow-next').disabled=b===maps.length-1;
    showWord();
    const visible=ids.length?ids:[0];
    table('flow-entries',visible.map(c=>{
       const button=document.createElement('button');button.type='button';
       button.textContent=addr(c);
       button.onclick=()=>{controls.value=String(c);showWord();$('flow-channel').focus();};
       const f=named.find(r=>r.ain===c);
       return [button,word(m[c]||0),timeLabels(m[c]||0)||'none',f?fmt(us(f.write)):rejected?'rejected':'skipped',
               f?fmt(us(f.pop)):'—',f?fmt(us(f.finish)):'—'];
    }));
    const t0=b*3.2;
    const mask='#c2d2db',dark='#173447';
    const rows=[{x:level.x,y:level.y,mode:'lines',type:'scatter',xaxis:'x',yaxis:'y',name:'FIFO occupancy',
       line:{color:colors[1],width:2,shape:'hv'},hovertemplate:'%{x:.3f} µs · %{y} stored<extra>FIFO</extra>'}];
    const special=frames.filter(f=>(f.kind===0&&f.tag===b)||(f.kind===1&&f.tag<=b&&f.value>=b)||(f.kind===3&&b===63));
    for(const [attr,title,symbol,color] of [['write','Write','circle',colors[0]],['pop','Read','diamond',colors[2]],['finish','Last CRC bit','square',colors[3]]]){
      rows.push({type:'scatter',mode:'markers',name:title,x:special.map(f=>us(f[attr])),
         y:special.map(f=>f.kind===1?'GAP':f.kind===3?'END':addr(f.ain)),xaxis:'x2',yaxis:'y2',
         marker:{color,size:attr==='write'?12:8,symbol:attr==='write'?'circle-open':symbol,line:{width:attr==='write'?2:0}},hovertemplate:'%{y} · %{x:.3f} µs<extra>'+title+'</extra>'});
    }
    const latencies=[];
    for(const f of special){
      const y=f.kind===1?'GAP':f.kind===3?'END':addr(f.ain);
      latencies.push({type:'line',xref:'x2',yref:'y2',x0:us(f.write),x1:us(f.finish),y0:y,y1:y,
          line:{color:mask,width:2},layer:'below'});
    }
    const last=Math.max(t0+4,...special.map(f=>us(f.finish))),pad=Math.max(1.2,(last-t0)*.035);
    const [left,right]=[Math.max(0,t0-pad),last+pad];
    const ranges=frames.length>35?[0,run.peak*1.13]:[0,Math.max(run.peak+1,5)];
    const plotLayout={
       height:Math.max(430,240+special.length*25),margin:{t:55,b:63,l:78,r:17},
       legend:{orientation:'h',x:0,y:1.045,font:{size:10}},
       xaxis:axis('',{range:[left,right],showticklabels:false,anchor:'y',matches:'x2'}),
       yaxis:axis('Entries',{domain:[.62,1],range:ranges,anchor:'x'}),
       xaxis2:axis('Time since first launch (µs)',{range:[left,right],anchor:'y2'}),
       yaxis2:axis('',{domain:[0,.52],anchor:'x2',type:'category',autorange:'reversed',showgrid:false,
                          showticklabels:!!special.length}),
       shapes:[{type:'rect',x0:t0,x1:t0+3.2,y0:0,y1:1,xref:'x',yref:'paper',
           fillcolor:rejected?colors[3]:colors[0],line:{width:0},opacity:.14,layer:'below'},...latencies],
       annotations:[{xref:'paper',yref:'paper',x:0,y:.57,xanchor:'left',showarrow:false,font:{color:dark,size:12},
          text:special.length?'Block '+b+' · output records':'Silent block · no word to transmit'}]};
    if(run.peak>=run.depth-1)plotLayout.shapes.push({type:'line',xref:'paper',x0:0,x1:1,y0:run.depth,y1:run.depth,
           line:{dash:'dot',width:1,color:colors[3]}});
    $('flow-timing').style.height=plotLayout.height+'px';
    await plot('flow-timing',rows,'','',plotLayout);
 }
 async function select(restart){
    const example=$('flow-example').value;
    run=d.flow.cases.find(x=>x.depth===selected('flow-depth')&&x.quiet===!!selected('flow-hold')&&x.example===example);
    frames=run.records.map(frame);
    const data=d.detector.examples.find(x=>x.key===example);
    maps=run.blocks.map(()=>({}));
    data.ticks.forEach((t,j)=>{
      const c=data.channels[j],m=maps[t>>5];
      m[c]=((m[c]||0)|1<<(t%32))>>>0;
    });
    const changes=new Map();
    for(const f of frames){
       changes.set(f.write,(changes.get(f.write)||0)+1);
       changes.set(f.pop,(changes.get(f.pop)||0)-1);
    }
    level={x:[0],y:[0]};
    for(const t of [...changes.keys()].sort((a,b)=>a-b)){
       level.x.push(us(t));level.y.push(level.y.at(-1)+changes.get(t));
    }
    level.x.push(us(frames.at(-1).finish)+2);level.y.push(0);
    const picker=$('flow-block'),b=restart?(example==='C-67'?52:26):selected('flow-block');
    picker.replaceChildren(...maps.map((m,b)=>new Option(b+' · '+(run.blocks[b][1]?'GAP':Object.keys(m).length+' active'),b)));
    picker.value=String(b);
    const n=frames.filter(f=>f.kind===0).length;
    text('flow-total',example+' · 2,048 ticks × 64 channels. '+run.returns+' modeled returns, '+n+' DATA, '+
       run.lost.length+' GAP and one END. '+run.rejected_returns+' returns lost. FIFO peak '+run.peak+' of '+run.depth+
       '. '+run.eligible_bits.toLocaleString('en-US')+' transmitted bits including training and separators.');
    await block();
 }
 bind(['flow-example'],()=>select(true));
 bind(['flow-depth','flow-hold'],()=>select(false));
 bind(['flow-block'],block);
 bind(['flow-channel'],showWord);
 for(const [id,delta] of [['flow-prev',-1],['flow-next',1]]){
    $(id).onclick=()=>{$('flow-block').selectedIndex+=delta;block().catch(failure);};
 }
 $('flow-loss').onclick=()=>{
    $('flow-example').value='B-204';$('flow-depth').value='128';$('flow-hold').value='1';select(true).catch(failure);
 };
 $('flow-home').onclick=()=>{
    $('flow-example').value='C-67';$('flow-depth').value='256';$('flow-hold').value='1';select(true).catch(failure);
 };
 await select(true);
};
