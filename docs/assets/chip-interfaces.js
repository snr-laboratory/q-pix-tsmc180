'use strict';
/* Proposed pin and register maps; no electrical qualification is inferred. */
window.QPIX_CHIP_INTERFACES=(()=>{
 const $=id=>document.getElementById(id);
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const table=(id,rows)=>$(id).innerHTML=rows.map(row=>'<tr>'+row.map(c=>'<td>'+escape(c)+'</td>').join('')+'</tr>').join('');
 async function start(data,floorplan,pixels){
  const plans={study:data.padframe,...data.alternates},registers=data.configuration;
  let pads=plans.study;
  const receivers=new Map(floorplan.rectangles.filter(r=>r.role==='channel').map(r=>[r.channel,r]));
  const sensor=p=>receivers.get(Number(p.net.slice(4)));
  const spans=floorplan.route_um.slice().sort((a,b)=>a-b);
  $('input-geometry').textContent='Sensor tab to SUM · '+Math.min(...spans).toFixed(0)+'–'+
    Math.max(...spans).toFixed(0)+' µm, median '+((spans[31]+spans[32])/2).toFixed(0)+
    ' µm. The route starts at the protection terminal inside the pad. Select any sensor on the pin map to see its orientation and wire length.';
  $('pin-group').innerHTML='<option value="">All functions</option>'+Object.keys(pads.groups).map(g=>'<option>'+escape(g)+'</option>').join('');
  let selected=1;
  function select(number){
   selected=number;const p=pads.pads.find(row=>row.number===number);
   $('pin-selected').textContent=`Die pad ${p.number} · ${p.side}${p.slot} · ${p.net}\n`+
    `${p.group} · ${p.direction} · ${p.domain} · ${p.voltage}\n`+
    `Centre (x, y) = (${p.x_um}, ${p.y_um}) µm from die SW; ${p.mode}.\n${p.purpose}\nTrial masters · ${p.pad_class}.`;
   if(p.group==='sensor'){
    const cell=sensor(p),[x,y]=cell.sum_mm.map(v=>Math.round(1000*v));
    const span=Math.hypot(p.x_um-x,p.y_um-y);
    const site=pixels.find(q=>q.net===p.net);
    $('pin-selected').textContent+='\n'+cell.name+' · '+cell.orient+' · SUM at ('+x+', '+y+') µm · '+
     span.toFixed(0)+' µm from opening centre. Tab route '+cell.route_um.toFixed(1)+' µm.'+
     '\nRear view · row '+site.rear_row+' · column '+site.rear_column+' · ('+
     site.pixel_x_mm+', '+site.pixel_y_mm+') mm from tile centre · '+
     site.projected_distance_mm.toFixed(2)+' mm projected pad-to-pixel distance.';
   }
   rows();
  }
  function visible(){
   const side=$('pin-side').value,group=$('pin-group').value,search=$('pin-search').value.trim().toLowerCase();
   return pads.pads.filter(p=>(!side||p.side===side)&&(!group||p.group===group)&&(!search||`${p.number} ${p.net} ${p.purpose}`.toLowerCase().includes(search)));
  }
  function rows(){
   const filtered=visible();$('pin-result-count').textContent=filtered.length+' of '+pads.pads.length+' die pads';
   $('pin-rows').innerHTML=filtered.map(p=>'<tr'+(p.number===selected?' class="selected-pin"':'')+'>'+[
    `<button data-pin="${p.number}">${p.number}</button>`,escape(p.side+p.slot),escape(p.net),escape(p.group),
    escape(p.direction),escape(p.voltage),`${p.x_um}, ${p.y_um}`,escape(p.mode),escape(p.purpose)
   ].map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('');
  }
  $('pin-rows').addEventListener('click',event=>{const button=event.target.closest('[data-pin]');if(button)select(+button.dataset.pin)});
  for(const id of ['pin-side','pin-group'])$(id).addEventListener('change',rows);
  $('pin-search').addEventListener('input',rows);
  function traces(){return Object.entries(pads.groups).map(([group])=>{
   const members=pads.pads.filter(p=>p.group===group);
   return {type:'scatter',mode:'markers',name:group,x:members.map(p=>p.x_um/1000),y:members.map(p=>p.y_um/1000),
    customdata:members.map(p=>[p.number,p.net,p.side+p.slot,p.voltage,p.mode]),
    marker:{symbol:'square',size:7,color:pads.colors[group],line:{color:'white',width:.5}},
    hovertemplate:'Pad %{customdata[0]} · %{customdata[1]}<br>%{customdata[2]} · %{customdata[3]}<br>%{customdata[4]}<extra>'+escape(group)+'</extra>'};
  })}
  const shapes=[{type:'rect',x0:0,y0:0,x1:5,y1:5,line:{color:'#526674',width:2}},
   {type:'rect',x0:.21,y0:.21,x1:4.79,y1:4.79,line:{color:'#b9cbd3',dash:'dot',width:1}}];
  for(const r of floorplan.rectangles)
   shapes.push({type:'rect',x0:r.x,y0:r.y,x1:r.x+r.width,y1:r.y+r.height,line:{color:'#c5d7d7',width:1},
    fillcolor:r.role==='channel'?'#ddf1eb':'#f4f7f7',layer:'below'});
  for(const pad of pads.pads.filter(p=>p.group==='sensor')){
   const route=sensor(pad).path;
   for(let i=1;i<route.length;i++){
    const [a,b]=route[i-1],[c,d]=route[i];
    shapes.push({type:'line',x0:a/1000,y0:b/1000,x1:c/1000,y1:d/1000,line:{color:'#488f81',width:1},layer:'below'});
   }
  }
  async function showPlan(){
   const previous=pads.pads.find(p=>p.number===selected);
   pads=plans[$('pin-version').value];
   const keep=pads.pads.find(p=>p.net===previous.net&&p.group!=='power');
   const suffix={study:'',redistribute:'-moved',four_pairs:'-210'}[pads.variant];
   $('pin-vector').href='figures/tapeout-64-padframe'+suffix+'.svg';
   $('pin-csv').href='data/tapeout-64-padframe'+suffix+'.csv';
   $('pixel-csv').href='data/tile-8x8'+(pads.variant==='four_pairs'?'-210':'')+'.csv';
   table('pad-counts',Object.entries(pads.groups).map(([name,count])=>[name,count]));
   $('pad-numbering').textContent=pads.view+'. '+pads.numbering+'.';
   select(keep?.number||visible()[0]?.number||1);
   const text=$('pin-version').selectedOptions[0].text;
   await Plotly.react('padframe-plot',traces(),{title:{text,font:{size:15}},
   margin:{t:65,b:125,l:55,r:20},font:{family:'system-ui, sans-serif',size:10,color:'#172c3b'},
   xaxis:{title:{text:'x from SW (mm)'},range:[-.25,5.25],fixedrange:false,zeroline:false},
   yaxis:{title:{text:'y from SW (mm)'},range:[-.25,5.25],scaleanchor:'x',scaleratio:1,fixedrange:false,zeroline:false},
   shapes,legend:{orientation:'h',y:-.2,font:{size:10}},dragmode:'zoom',paper_bgcolor:'white',plot_bgcolor:'white'},
   {responsive:true,scrollZoom:true,displaylogo:false,doubleClick:'reset+autosize',toImageButtonOptions:{format:'svg',filename:'qpix-padframe'+suffix}});
   if(window.QPIX_INTERFACE_STATUS)window.QPIX_INTERFACE_STATUS.pads=pads.pads.length;
  }
  await showPlan();
  $('pin-version').addEventListener('change',()=>showPlan().catch(error=>{
   REPORT_STATUS.errors.push(String(error));
   $('runtime-error').hidden=false;
   $('runtime-error').textContent='Unable to switch pad plan. '+error;
  }));
  $('padframe-plot').on('plotly_click',event=>{const p=event.points[0];if(p.customdata)select(p.customdata[0])});
  REPORT_STATUS.plots.push('padframe-plot');
  const global=registers.registers.filter(r=>r.group!=='CHANNEL');
  table('register-rows',global.map(r=>[r.name,r.msb===r.lsb?r.lsb:r.msb+':'+r.lsb,r.width,r.reset_hex,r.purpose]));
  $('channel-register').innerHTML=Array.from({length:64},(_,i)=>`<option>${i}</option>`).join('');
  function channel(){
   const n=+$('channel-register').value,base=256+8*n;
   table('channel-register-rows',['RECORD_EN','FORCE','INHIBIT','INJECT_EN','PATTERN_EN','OBSERVE_EN','RESERVED','RESERVED'].map((name,i)=>[name,base+i,'0',i>5?'Write zero':'Commit only through the safe mode/configuration barrier']));
   $('channel-register-note').textContent=`Channel ${n}: image bits ${base+7}:${base}, image byte ${base/8}. Record disable leaves the local analogue feedback loop running; excluded channels are declared in mode/status metadata.`;
  }
  $('channel-register').addEventListener('change',channel);channel();
  table('dac-rows',registers.dacs.map(r=>[r.name,r.resolution_bits+' fine'+(r.range_bits?' + '+r.range_bits+' range':''),r.register,r.reference,r.target]));
  const io=data.io;
  $('io-catalog-count').textContent=`The reviewed six-metal/wire-bond index contains ${io.cells.toLocaleString('en-US')} (family, cell) entries: ${io.liberty_cells.toLocaleString('en-US')} Liberty cells, ${io.support_cells} additional physical support/dummy cells and ${io.bond_cells} bond-landing variants. Names and categories are indexed; full timing/model/geometry payloads remain in the installed PDK.`;
  table('io-family-rows',io.profile.families.map(f=>[f.name,f.expected_cells,(f.core_mv/1000)+' V',f.io_mv?(f.io_mv/1000)+' V':'—',f.decision]));
  table('io-binding-rows',io.profile.bindings.map(b=>[b.function,b.cell,b.setting]));
  $('configuration-size').textContent=`${registers.serial.payload_bits} payload bits; ${registers.frame_bits} serial clocks per full frame `+
   `(${(registers.minimum_frame_s*1000).toFixed(3)} ms at 1 MHz, ${(registers.minimum_frame_s*10000).toFixed(2)} ms at 100 kHz). `+
   `${registers.config_state_flops.toLocaleString('en-US')} flops for shift + shadow + active banks; about ${registers.config_area_subset_mm2.toFixed(2)} mm² of the existing controller allowance, before synthesis.`;
  window.QPIX_INTERFACE_STATUS={pads:pads.pads.length,register_bits:registers.serial.payload_bits,
   state_flops:registers.config_state_flops,frame_bits:registers.frame_bits};
 }
 return {start};
})();
