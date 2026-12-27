'use strict';
/* The PCB assumptions are independent of the recorded 3 pF simulation data. */
window.QPIX_INPUT_LOAD=async function(data,plot,layout,rows,fmt,fail){
 const $=id=>document.getElementById(id);
 const s=data.tile_study.input_load, cfg=s.settings, board=cfg.board, target=cfg.design_check_pf;
 const reference=data.config.design.detector_f*1e12;
 const base=s.cases.filter(c=>c.medium==='lar' && !c.compressed);
 const cls=caseRow=>caseRow.name+' · '+fmt(caseRow.gap_mm)+' mm';
 const bySize=values=>values.slice().sort((a,b)=>a-b);
 const med=values=>{const a=bySize(values);return (a[31]+a[32])/2};
 const number=id=>Number($(id).value);
 const visible=cases=>cases.map(c=>[cls(c),fmt(c.trace_pf_mm*1000,1),fmt(c.base.pcb_median_pf),
     fmt(c.base.pcb_maximum_pf),fmt(c.base.minimum_pf),fmt(c.base.median_pf),fmt(c.base.maximum_pf),
     c.base.above_3pf+' / '+c.base.above_check]);
 rows('load-baseline',visible(s.cases.filter(c=>c.medium==='lar')));
 rows('load-stress',base.map(c=>[c.name,fmt(c.base.maximum_pf),fmt(c.tight.maximum_pf),
     fmt(c.base.maximum_pf+s.via_pf),fmt(c.detour.maximum_pf),c.detour.above_check]));
 const selector=$('load-channel');
 const inputs=['load-stack','load-medium','load-clearance','load-count','load-length','load-extra'];
 for(let n=0;n<64;n++)selector.append(new Option('AIN_'+String(n).padStart(2,'0'),String(n)));
 selector.value='19';
 let selected;
 function inspect(){
  const p=selected.find(row=>row.channel===number('load-channel'));
  $('load-place').textContent='Rear view · row '+p.row+' · column '+p.column+' · die pad '+p.pad;
  rows('load-parts',[
    ['Via and exposed collector',fmt(p.via,3)],
    ['Trace · '+fmt(p.length,1)+' mm',fmt(p.trace,3)],
    ['PCB finger',fmt(p.finger,3)],
    ['PCB subtotal',fmt(p.board,3)],
    ['Bond wire · '+fmt(p.wire_mm,1)+' mm',fmt(p.wire,3)],
    ['Die landing',fmt(p.landing,3)],
    ['Protection cell',fmt(p.esd,3)],
    ['Die route to SUM',fmt(p.die_route_pf,3)],
    ['External to channel',fmt(p.total,3)]
  ]);
  const delta=target-p.total;
  $('load-room').textContent=fmt(Math.abs(delta))+' pF '+(delta>=0?'below':'above')+' the '+fmt(target,1)+' pF design check.';
 }
 async function draw(){
  const [layers,space]=$('load-stack').value.split('/');
  const c=s.cases.find(a=>a.layers===Number(layers) && a.compressed===(space==='close') &&
     a.medium===$('load-medium').value);
  const gap=number('load-clearance'), count=number('load-count'), factor=number('load-length'),
   extra=number('load-extra'),via=s.via_pf*board.plane_clearance_mm/gap*count;
  const perMm=c.trace_pf_mm*(1+extra);
  selected=s.geometry.map(g=>{
   const length=g.distance_45_mm*factor+board.escape_mm,trace=length*perMm;
   const pcb=via+trace+c.finger_pf,wire=g.wire_mm*c.wire_pf_mm;
   const fixed=pcb-trace+wire+c.landing_pf+c.protection_pf+g.die_route_pf;
   return {...g,length,trace,via,finger:c.finger_pf,board:pcb,wire,landing:c.landing_pf,
    esd:c.protection_pf,total:fixed+trace,limit:(target-fixed)/perMm};
  });
  const values=selected.map(p=>p.total);
  const max=Math.max(...values),median=med(values);
  const above=values.filter(v=>v>target).length,aboveRef=values.filter(v=>v>reference).length;
  const limit=Math.min(...selected.map(p=>p.limit));
  $('load-note').textContent='Median '+fmt(median)+' pF · peak '+fmt(max)+' pF · '+aboveRef+' above '+
    fmt(reference,0)+' pF · '+above+' above '+fmt(target,1)+' pF. '+
    (limit<=0?'At least one input exceeds the design check even without a trace.':
     'With the largest fixed contribution, about '+fmt(limit,1)+' mm of trace fits the '+fmt(target,1)+' pF check.');
  inspect();
  const matrix=fn=>Array.from({length:8},(_,r)=>selected.slice(8*r,8*(r+1)).map(fn));
  const trace={type:'heatmap',xgap:2,ygap:2,z:matrix(p=>p.total),zmin:1,zmax:4.5,
   colorscale:[[0,'#edf7f4'],[.45,'#87c9c7'],[2/3.5,'#58afaf'],[2.0001/3.5,'#ffe6a2'],
    [2.5/3.5,'#f3bd72'],[2.5001/3.5,'#ed987f'],[1,'#c86150']],
   customdata:matrix(p=>[p.channel,p.pad,p.board,p.length]),
   hovertemplate:'AIN %{customdata[0]} · pad %{customdata[1]}<br>Row %{y} · column %{x}'+
    '<br>Trace %{customdata[3]:.1f} mm · PCB %{customdata[2]:.2f} pF<br>External %{z:.2f} pF<extra></extra>',
   texttemplate:'%{z:.2f}',textfont:{color:'#0d2c39',size:11},
   colorbar:{thickness:11,len:.86,title:{text:'pF'},tickvals:[1,2,3,3.5,4.5]}};
  const fig=layout('External load · rear view','Column','Row');
  fig.margin={l:49,r:12,t:54,b:55};fig.xaxis.dtick=1;fig.yaxis.dtick=1;
  fig.xaxis.zeroline=false;fig.yaxis.zeroline=false;
  fig.xaxis.constrain='domain';fig.yaxis.constrain='domain';fig.yaxis.scaleanchor='x';
  await plot('load-map',[trace],fig);
  window.QPIX_INPUT_VIEW={layers:c.layers,medium:c.medium,gap_mm:c.gap_mm,count,extra,factor,
    clearance_mm:gap,median,maximum:max,above,aboveRef,selected};
 }
 await draw();
 $('load-map').on('plotly_click',event=>{
  selector.value=String(event.points[0].customdata[0]);inspect();
 });
 selector.addEventListener('change',inspect);
 for(const id of inputs)$(id).addEventListener('change',()=>draw().catch(fail));
};
