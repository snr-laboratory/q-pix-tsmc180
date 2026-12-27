'use strict';
(() => {
 const nav=document.querySelector('.sidebar .local-index');
 if(!nav) return;
 const toc=Array.from(nav.querySelectorAll('a'),a=>[a,document.getElementById(a.hash.slice(1))]);
 toc.sort((a,b)=>a[1].compareDocumentPosition(b[1])&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
 const mobile=matchMedia('(max-width: 875px)');
 function width(){nav.open=!mobile.matches}
 width();mobile.addEventListener('change',width);
 let queued=false,active;
 function update(){
   queued=false;
   const y=innerHeight*.22;
   const current=toc.filter(([a,n])=>n.getClientRects().length&&n.getBoundingClientRect().top<=y).at(-1)?.[0];
   if(current===active)return;
   active?.removeAttribute('aria-current');
   active=current;
   if(!active)return;
   active.setAttribute('aria-current','location');
   if(!mobile.matches){
     const bound=active.getBoundingClientRect(),pane=nav.parentNode.getBoundingClientRect();
     if(bound.top<pane.top+4||bound.bottom>pane.bottom-12){
       nav.parentNode.scrollTop+=bound.top-pane.top-pane.height*.5;
     }
   }
 }
 function request(){if(!queued){queued=true;requestAnimationFrame(update)}}
 addEventListener('scroll',request,{passive:true});
 addEventListener('resize',request);
 addEventListener('load',request);
 addEventListener('hashchange',()=>{
   if(mobile.matches)nav.open=false;
   reveal();
 });
 function reveal(){
   const target=document.getElementById(location.hash.slice(1));
   if(!target)return;
   let node=target.matches('summary')?target:target.parentElement,changed=false;
   while(node){
     if(node.tagName==='DETAILS'&&!node.open){node.open=true;changed=true}
     node=node.parentElement;
   }
   if(changed)requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
   request();
 }
 document.addEventListener('toggle',event=>{
    const target=event.target;
    if(target.tagName==='DETAILS'&&target.open&&window.Plotly)
       requestAnimationFrame(()=>target.querySelectorAll('.js-plotly-plot').forEach(el=>{
         if(el.getBoundingClientRect().width>0)Plotly.Plots.resize(el);
       }));
 },true);
 reveal();
})();
