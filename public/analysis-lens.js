import {seriesPlot,waterfall,fundingComposition} from './plots.js';
import {money,shortDate,frequencies,lenses,missingStatus,sourcesOf} from './desk-model.mjs';
export function analysisLens(parent,data,{element:e,get,link,state,set}){
 const wrap=e('section',null,parent);wrap.id='fundamentals';
 const bank=Number(data.company.sic)>=6000&&Number(data.company.sic)<=6799;
 const tabs=e('div',null,wrap);tabs.className='lens-tabs';
 const btns=new Map();for(const [key,spec] of Object.entries(lenses)){const b=e('button',spec.name,tabs);b.type='button';b.onclick=()=>{set('lens',key);chosen='';show();};btns.set(key,b);}
 const controls=e('div',null,wrap);controls.className='formbar';const date=e('input',null,e('label','Known by ',controls));date.type='date';date.value=state.known||'';
 e('small','Leave blank to use the latest stored disclosures.',controls);
 const msg=e('p',null,wrap);msg.className='inline-status';msg.setAttribute('role','status');
 const area=e('div',null,wrap),alerts=e('div',null,wrap);let observations=[],req=0,chosen='',activeSignature='';
 function show(){
  area.replaceChildren();const bankingHealth=bank&&state.lens==='health';const spec=bankingHealth?{name:'Balance sheet',question:'How are assets funded?',keys:['bank_assets','bank_liabilities','bank_equity'],categories:['Financial health','Capital efficiency']}:lenses[state.lens]||lenses.growth;btns.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===state.lens)));if(!observations.length){e('p',date.value?'No eligible observations by this date.':missingStatus(data),area).className='empty-note';return;}
  const layout=e('div',null,area);layout.className='analysis-grid';const main=e('div',null,layout),side=e('div',null,layout);main.className='sheet';side.className='sheet';
  const latest=[...new Set(observations.map(o=>o.period_end))].sort().at(-1);
  const last=observations.filter(o=>o.period_end===latest);const opts=last.filter(o=>spec.categories.includes(o.category));
  const title=e('div',null,main);title.className='sheet-heading';e('small','COMPARATIVE HISTORY',title);e('h3',spec.question,title);
  const keys=spec.keys;const histories=keys.map((key,i)=>{const hist=observations.filter(o=>o.key===key).sort((a,b)=>a.period_end.localeCompare(b.period_end));return {key,name:hist.at(-1)?.name||key,points:hist.map(o=>({date:o.period_end,value:o.value})),dash:i===2?'6 3':''};});
  if(bankingHealth){e('p','Bank balance sheets use deposits and wholesale funding. Corporate liquidity and leverage ratios do not have the same interpretation.',main).className='period-source';
   const series=['Total Assets','Total Liabilities','Shareholders’ Equity'].map(key=>({name:key,key,points:(data.financials||[]).filter(o=>o.metric===key&&!o.period_start&&(!date.value||o.available_at&&o.available_at.slice(0,10)<=date.value)).map(o=>({date:o.period_end,value:o.value}))}));if(date.value)e('p','The archived metric directory below uses your disclosure cutoff. Open Statements for exact balance-sheet figures.',main);else if(!fundingComposition(main,data.financials||[],[...new Set(last.map(x=>x.period_end).concat(observations.map(x=>x.period_end)))],v=>money(v,'USD')))seriesPlot(main,{title:'Reported balance sheet',definition:'USD · reported balance-sheet dates',series,formatValue:v=>money(v,'USD'),columns:true,zero:true,maxGap:385});}
  if(state.lens==='cash')waterfall(main,...keys.map(k=>last.find(o=>o.key===k)?.value),v=>money(v,'USD'));
  if(!bankingHealth)seriesPlot(main,{title:state.lens==='cash'?'Cash flow history':spec.name+' comparison',definition:frequencies[state.basis]+' · '+(state.lens==='cash'?'USD':state.lens==='health'?'coverage multiples':state.lens==='growth'?'YoY growth, %':'margin, %')+' · fiscal period ends',series:histories,formatValue:v=>money(v,state.lens==='cash'?'USD':state.lens==='health'?'x':'%'),zero:state.lens==='growth'||state.lens==='margins',columns:state.lens==='cash',maxGap:state.basis==='annual'?385:125,missing:'No comparable observations for this group and period.'});
  if(state.lens==='health'&&!bank&&!date.value)fundingComposition(main,data.financials||[],[...new Set(observations.map(x=>x.period_end))],v=>money(v,'USD'));
  const sh=e('div',null,side);sh.className='sheet-heading';e('small','METRIC DIRECTORY',sh);e('h3','Period ended '+shortDate(latest),sh);
  const list=e('div',null,side);list.className='metric-directory';const detail=e('div',null,area);detail.className='source-inspector';
  function inspect(o){chosen=o.key;for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===chosen));detail.replaceChildren();
   const h=e('div',null,detail);h.className='sheet-heading';e('small','METRIC INSPECTOR',h);e('h3',o.name,h);e('p',o.formula+' · '+(o.status||'Calculated')+' · '+o.formula_version,detail);
   if(o.missing_reason)e('p',o.missing_reason,detail).className='empty-note';
   if(!keys.includes(o.key)){const hist=observations.filter(p=>p.key===o.key);seriesPlot(detail,{title:o.name+' history',definition:frequencies[state.basis]+' · '+o.unit,series:[{name:o.name,key:o.key,points:hist.map(p=>({date:p.period_end,value:p.value}))}],formatValue:v=>money(v,o.unit),maxGap:state.basis==='annual'?385:125,zero:o.unit==='%',compact:true});}
   const refs=e('details',null,detail);e('summary','Calculation inputs and filings',refs);const seen=new Set();for(const s of (o.sources||[]).flatMap(sourcesOf)){const id=[s.fact_id,s.accession,s.metric,s.period_end,s.period_start].join('|');if(seen.has(id))continue;seen.add(id);const row=e('div',null,refs);row.className='source-row';e('span',s.metric+' · '+money(s.value,s.unit)+' · '+shortDate(s.period_end),row);if(s.url)link(row,s.form||'SEC filing',s.url);}
  }
  for(const o of opts){const b=e('button',null,list);b.type='button';b.dataset.key=o.key;e('span',o.name,b);e('b',o.value==null?'—':money(o.value,o.unit),b);if(o.value==null){b.title=o.missing_reason||'Missing source inputs';b.setAttribute('aria-label',o.name+', '+b.title);}b.onclick=()=>inspect(o);}
  if(opts.length)inspect(opts.find(o=>o.key===chosen)||opts.find(o=>o.value!=null)||opts[0]);
 }
 async function load(){const id=++req, sig=state.basis+'|'+date.value;msg.textContent=observations.length?'Updating comparison…':'Loading financial metrics…';if(activeSignature&&activeSignature!==sig){observations=[];area.replaceChildren();alerts.replaceChildren();}
  try{const q=new URLSearchParams({frequency:state.basis,limit:'16'});if(date.value)q.set('as_of_date',date.value);const res=await get('/api/companies/'+data.company.cik+'/metrics?'+q);if(id!==req||!wrap.isConnected)return;observations=res.metrics;activeSignature=sig;msg.textContent='';show();
  const a=await get('/api/companies/'+data.company.cik+'/anomalies'+(date.value?'?as_of_date='+date.value:''));if(id!==req||!wrap.isConnected)return;alerts.replaceChildren();if(a.anomalies?.length){const d=e('details',null,alerts);e('summary','Changes to review ('+a.anomalies.length+')',d);for(const item of a.anomalies){e('h4',item.title,d);e('p',item.explanation,d);const src=item.sources?.find(s=>s.url);if(src)link(d,'Open filing',src.url);}}}
  catch(err){if(id!==req||!wrap.isConnected)return;msg.textContent=err.message+' ';const b=e('button','Retry',msg);b.onclick=load;}}
 date.onchange=()=>{set('known',date.value);load();};load();return load;
}
