'use strict';
const lines={
 desk:'M4 3h5v7H3V4a1 1 0 0 1 1-1zm11 0h5a1 1 0 0 1 1 1v4h-7V3zM3 15h6v6H4a1 1 0 0 1-1-1zm11-2h7v7a1 1 0 0 1-1 1h-6z',
 prompt:'M9 3c0 5-2 8-7 9 5 1 7 4 7 9 1-5 3-8 8-9-5-1-7-4-8-9ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5',
 article:'M5 4h15v16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 0v16m4-12h5m-5 4h5m-5 4h3',
 episode:'M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Zm0 0L2 5l17-3 1 4L3 9Zm3-5 3 3m3-4 3 3m-5 6v6l5-3-5-3Z',
 review:'M8 18H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6l-5 3 1-3Zm-1-7h.1m4.9 0h.1m4.9 0h.1',
 members:'M3 20v-1a6 6 0 0 1 12 0v1M9 4a3.5 3.5 0 1 0 .01 0M16 4c4 0 4 7 0 7m1 3c3 0 4 3 4 6',
 site:'M3 7h4m4 0h10M3 17h10m4 0h4M9 4a3 3 0 1 0 .01 0m6 10a3 3 0 1 0 .01 0',
 plus:'M12 5v14M5 12h14',close:'m6 6 12 12M18 6 6 18',
 edit:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1 1-5Zm10-10 4 4',
 visit:'M13 5H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M6 9h5m-5 4h8M19 2v6m-3-3h6',
 refresh:'M20 9a8.5 8.5 0 1 0-.5 8m.5-8V3m0 6h-6',
 search:'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
 more:'M5 11a1 1 0 1 0 .01 0m7 0a1 1 0 1 0 .01 0m7 0a1 1 0 1 0 .01 0',
 tag:'M4 3h8l9 9-9 9-9-9V4a1 1 0 0 1 1-1Zm4 4a1 1 0 1 0 .01 0',
 file:'M6 3h8l5 5v12H5V3Zm7 0v6h6m-10 4h6m-6 3h4',
 calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2',
 visitCount:'M2 12C5 6 8 5 12 5s7 1 10 7c-3 6-6 7-10 7s-7-1-10-7Zm10-3a3 3 0 1 0 .01 0',
};
function svg(name){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'ico'}))s.setAttribute(k,v);
  p.setAttribute('d',lines[name]||lines.desk);s.append(p);return s;
}
function el(tag,cls='',text){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;
}
function block(cls,...items){const n=el('div',cls);n.append(...items);return n}
function button(label,fn,cls='button',icon=''){
  const b=el('button',cls);b.type='button';if(icon)b.append(svg(icon));b.append(label);b.onclick=fn;return b;
}
function selectBox(label,options,selected,fn){
  const n=el('select');n.setAttribute('aria-label',label);
  for(const item of options){const [val,txt]=Array.isArray(item)?item:[item,item];n.add(new Option(txt,val))}
  if([...n.options].some(o=>o.value===String(selected)))n.value=selected;
  if(fn)n.onchange=()=>fn(n.value);return n;
}
