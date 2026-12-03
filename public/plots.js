import {numeric,timeLabel,shortDate,colorFor} from './desk-model.mjs';
const NS='http://www.w3.org/2000/svg';
function svg(type,attrs,p){const el=document.createElementNS(NS,type);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);p.append(el);return el;}
function text(type,value,parent,cls){const el=document.createElement(type);if(value!=null)el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;}
export function seriesPlot(parent,{title,definition,series,formatValue,maxGap=125,zero=false,band=null,missing,compact=false,columns=false,sync=null}){
 const fig=text('figure',null,parent,'instrument'+(compact?' compact':''));const cap=text('figcaption',null,fig);
 text('h3',title,cap);text('small',definition,cap);
 const dates=[...new Set(series.flatMap(s=>s.points.map(p=>p.date)).filter(d=>Number.isFinite(Date.parse(d))))].sort();
 const sets=series.map(s=>({...s,color:s.color||colorFor(s.key||s.name),map:new Map(s.points.map(p=>[p.date,numeric(p.value)]))}));
 const values=sets.flatMap(s=>[...s.map.values()].filter(v=>v!==null));
 if(!dates.length||!values.length){text('p',missing||'Comparable observations are unavailable for this selection.',fig,'empty-note');return fig;}
 const bandMap=new Map((band||[]).map(p=>[p.date,p]));const ext=[...values,...dates.flatMap(d=>[bandMap.get(d)?.low,bandMap.get(d)?.high]).filter(n=>n!=null)];
 const lo=Math.min(...ext),hi=Math.max(...ext);let low=zero||columns?Math.min(0,lo):lo,high=zero||columns?Math.max(0,hi):hi;
 const pad=(high-low)*.065||Math.max(1,Math.abs(hi)*.05);
 if(!zero&&!columns||low<0)low-=pad;if(!zero&&!columns||high>0)high+=pad;if(high===low)high+=1;
 const rail=text('div',null,fig,'plot-readout'),dateOut=text('small','',rail);const outs=sets.map(s=>{const el=text('span',null,rail);const dot=text('i',null,el);dot.style.background=s.color;text('span',s.name,el);return text('b','',el);});
 const W=compact?430:680,H=compact?145:210,L=compact?52:65,R=W-15,T=12,B=H-27;
 const plot=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':title+', '+definition,class:'instrument-svg'},fig);
 const t=d=>Date.parse(d);const first=t(dates[0]),last=t(dates.at(-1));const margin=columns?Math.min(25,(R-L)/(dates.length+1)/2):0;
 const x=d=>dates.length===1?(L+R)/2:L+margin+(R-L-2*margin)*(t(d)-first)/(last-first);
 const y=v=>T+(B-T)*(high-v)/(high-low);
 const ticks=Array.from(new Set([low,(low+high)/2,high,...(low<0&&high>0?[0]:[])])).sort((a,b)=>b-a);
 for(let i=0;i<ticks.length;i++){let v=ticks[i];if(v!==0&&low<0&&high>0&&Math.abs(y(v)-y(0))<14)continue;
 svg('line',{x1:L,x2:R,y1:y(v),y2:y(v),class:v===0?'axis-zero':'axis-grid'},plot);
 svg('text',{x:L-7,y:y(v)+4,'text-anchor':'end'},plot).textContent=formatValue(v);}
 const indices=[0],minLabelGap=compact?76:82;
 for(const fraction of (compact?[.5]:[1/3,2/3])){const goal=L+(R-L)*fraction;const idx=dates.reduce((best,d,i)=>Math.abs(x(d)-goal)<Math.abs(x(dates[best])-goal)?i:best,0);if(x(dates[idx])-x(dates[indices.at(-1)])>minLabelGap&&x(dates.at(-1))-x(dates[idx])>minLabelGap)indices.push(idx);}indices.push(dates.length-1);
 const tickLabel=d=>last-first<=110*864e5?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z')):timeLabel(d);
 for(const i of new Set(indices)){svg('text',{x:x(dates[i]),y:H-6,'text-anchor':i===0?'start':i===dates.length-1?'end':'middle'},plot).textContent=tickLabel(dates[i]);}
 const chunks=(items,valid)=>{const groups=[];let run=[];for(const d of items){if(!valid(d)||(run.length&&(t(d)-t(run.at(-1)))/864e5>maxGap)){if(run.length)groups.push(run);run=[];}if(valid(d))run.push(d);}if(run.length)groups.push(run);return groups;};
 if(band)for(const ds of chunks(dates,d=>numeric(bandMap.get(d)?.low)!==null&&numeric(bandMap.get(d)?.high)!==null)){if(ds.length<2)continue;
 const coords=[...ds.map(d=>[x(d),y(bandMap.get(d).high)]),...ds.slice().reverse().map(d=>[x(d),y(bandMap.get(d).low)])];
 svg('polygon',{points:coords.map(v=>v.join(',')).join(' '),class:'percentile-band'},plot);}
 sets.forEach((s,j)=>{for(const group of chunks(dates,d=>s.map.get(d)!=null)){
 if(columns){const bw=Math.min(28,(R-L)/Math.max(dates.length,2)*.68/sets.length);for(const d of group){const v=s.map.get(d);svg('rect',{x:x(d)+(j-sets.length/2)*bw,y:Math.min(y(0),y(v)),width:bw-.6,height:Math.max(1,Math.abs(y(v)-y(0))),fill:s.color},plot);}}
 else{svg('path',{d:group.map((d,i)=>(i?'L':'M')+x(d).toFixed(2)+' '+y(s.map.get(d)).toFixed(2)).join(' '),fill:'none',stroke:s.color,'stroke-width':2.4,'vector-effect':'non-scaling-stroke','stroke-dasharray':s.dash||'none'},plot);
 if(group.length===1||dates.length<18)for(const d of group)svg('circle',{cx:x(d),cy:y(s.map.get(d)),r:2.7,fill:s.color},plot);}
 }});
 const cross=svg('line',{x1:L,x2:L,y1:T,y2:B,class:'plot-cross'},plot);const dots=sets.map(s=>svg('circle',{r:4,fill:s.color,class:'inspect-dot'},plot));
 const controls=text('div',null,fig,'plot-inspector');const lbl=text('label','Inspect period',controls);const slider=text('input',null,lbl);slider.type='range';slider.min=0;slider.max=dates.length-1;slider.step=1;slider.setAttribute('aria-label','Inspect '+title+' by date');
 const tableToggle=text('details',null,fig,'plot-values');text('summary','Exact observations',tableToggle);
 tableToggle.addEventListener('toggle',()=>{if(!tableToggle.open||tableToggle.querySelector('table'))return;const wrap=text('div',null,tableToggle,'table-wrap');const table=text('table',null,wrap);const head=text('tr',null,text('thead',null,table));['Date',...sets.map(s=>s.name)].forEach(v=>text('th',v,head).scope='col');const body=text('tbody',null,table);for(const d of dates.slice().reverse()){const row=text('tr',null,body);text('th',shortDate(d),row).scope='row';sets.forEach(s=>text('td',s.map.get(d)==null?'Unavailable':formatValue(s.map.get(d)),row));}});
 function read(i,emit){i=Math.max(0,Math.min(dates.length-1,i));let d=dates[i];slider.value=i;slider.setAttribute('aria-valuetext',shortDate(d));dateOut.textContent=shortDate(d);cross.setAttribute('x1',x(d));cross.setAttribute('x2',x(d));
 sets.forEach((s,j)=>{const v=s.map.get(d);outs[j].textContent=v==null?'—':formatValue(v);dots[j].setAttribute('visibility',v==null?'hidden':'visible');if(v!=null){dots[j].setAttribute('cx',x(d));dots[j].setAttribute('cy',y(v));}});if(emit&&sync)sync.dispatchEvent(new CustomEvent('period',{detail:{origin:fig,date:d}}));}
 function position(e){const box=plot.getBoundingClientRect();let px=(e.clientX-box.left)/box.width*W;const ctm=plot.getScreenCTM?.();if(ctm&&plot.createSVGPoint){const p=plot.createSVGPoint();p.x=e.clientX;p.y=e.clientY;px=p.matrixTransform(ctm.inverse()).x;}let nearest=0;dates.forEach((d,i)=>{if(Math.abs(x(d)-px)<Math.abs(x(dates[nearest])-px))nearest=i;});read(nearest,true);}
 slider.addEventListener('input',()=>read(Number(slider.value),true));plot.addEventListener('pointermove',position);plot.addEventListener('click',position);
 if(sync)sync.addEventListener('period',e=>{const i=dates.indexOf(e.detail.date);if(e.detail.origin!==fig&&i>=0)read(i,false);});
 if(dates.some((d,i)=>i&&(t(d)-t(dates[i-1]))/864e5>maxGap))text('small','Gaps mark intervals without comparable observations.',fig,'plot-gap-note');read(dates.length-1,false);return fig;
}
export function waterfall(parent,cfo,capex,fcf,formatValue){
 const wrap=text('figure',null,parent,'cash-bridge');text('figcaption','Operating cash to free cash flow',wrap);
 if([cfo,capex,fcf].some(v=>numeric(v)===null)||Math.abs(cfo-Math.abs(capex)-fcf)>Math.max(1,Math.abs(cfo)*1e-8)){text('p','The bridge requires matching operating cash flow, capex and free cash flow for this period.',wrap,'empty-note');return;}
 const low=Math.min(0,cfo,fcf),high=Math.max(0,cfo,fcf),span=high-low||1;const y=v=>18+(high-v)/span*87;
 const chart=svg('svg',{viewBox:'0 0 450 147',role:'img','aria-label':'Cash reconciliation. Operating cash '+formatValue(cfo)+', less capex '+formatValue(Math.abs(capex))+', equals free cash flow '+formatValue(fcf)},wrap);
 svg('line',{x1:10,x2:440,y1:y(0),y2:y(0),class:'axis-zero'},chart);
 const marks=[[0,cfo,'Operating cash',cfo,'Operating Cash Flow'],[cfo,fcf,'Cash capex',-Math.abs(capex),'Capital Expenditures'],[0,fcf,'Free cash flow',fcf,'Free Cash Flow']];
 marks.forEach(([a,b,label,val,key],i)=>{const x=24+145*i;svg('rect',{x,y:Math.min(y(a),y(b)),width:105,height:Math.max(1,Math.abs(y(a)-y(b))),fill:colorFor(key)},chart);svg('text',{x:x+52,y:123,'text-anchor':'middle'},chart).textContent=label;svg('text',{x:x+52,y:141,'text-anchor':'middle'},chart).textContent=formatValue(val);if(i<2)svg('line',{x1:x+105,x2:x+145,y1:y(b),y2:y(b),class:'plot-cross'},chart);});
}

export function fundingComposition(parent,rows,periods,formatValue){
 const data=periods.map(date=>{const a=['Total Assets','Total Liabilities','Shareholders’ Equity'].map(k=>numeric(rows.find(r=>r.metric===k&&!r.period_start&&r.period_end===date&&r.unit==='USD')?.value));return {date,a};}).filter(p=>p.a.every(n=>n!==null)&&p.a[0]>0&&p.a[1]>=0&&p.a[2]>=0&&Math.abs(p.a[0]-p.a[1]-p.a[2])<=Math.max(1,p.a[0]*.001)).sort((a,b)=>a.date.localeCompare(b.date)).slice(-8);
 if(!data.length)return false;
 const fig=text('figure',null,parent,'funding-chart');const cap=text('figcaption',null,fig);text('h3','Balance sheet funding',cap);text('small','Share of reported assets · matching positive liabilities and equity',cap);
 const legend=text('div',null,fig,'funding-legend');text('span','Liabilities',legend);text('span','Equity',legend);
 for(const p of data){const [assets,liab,eq]=p.a;const row=text('div',null,fig,'funding-row');text('time',shortDate(p.date),row);const bar=text('div',null,row,'funding-bar');const x=text('i',null,bar),y=text('i',null,bar);x.style.flexGrow=liab/(eq+liab);y.style.flexGrow=eq/(eq+liab);bar.setAttribute('aria-hidden','true');const value=text('span',(eq/assets*100).toFixed(1)+'% equity',row);value.title='Assets '+formatValue(assets)+' · liabilities '+formatValue(liab)+' · equity '+formatValue(eq);row.setAttribute('aria-label',shortDate(p.date)+', '+value.title+', '+value.textContent);}
 return true;
}
