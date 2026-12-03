import {sections,statementData,money,shortDate,sourcesOf,missingStatus,frequencies} from './desk-model.mjs';
export function statementWorkspace(view,rows,data,ctx){
 const {element:e,link,state,set}=ctx;view.id='statements';
 const controls=e('div',null,view);controls.className='statement-tabs';
 const buttons=new Map();for(const group of Object.keys(sections)){const b=e('button',group,controls);b.type='button';buttons.set(group,b);b.onclick=()=>{set('statement',group);render();};}
 const tools=e('div',null,view);tools.className='formbar';
 const choice=(title,opts,value,change)=>{const sel=e('select',null,e('label',title+' ',tools));for(const [k,t] of opts){e('option',t,sel).value=k;}sel.value=value;sel.onchange=()=>change(sel.value);return sel;};
 const mode=choice('Comparison',[['value','Reported amounts'],['yoy','YoY change'],['qoq','QoQ change'],['common','Common size']],state.comparison,v=>{set('comparison',v);render();});
 const count=choice('Periods',[['4','4'],['8','8'],['12','12']],state.columns,v=>{set('columns',v);render();});
 const note=e('span',null,tools);const content=e('div',null,view);content.className='statement-content';
 const inspect=e('section',null,view);inspect.className='source-inspector';inspect.setAttribute('aria-live','polite');
 const closed=new Set();
 function drawSources(name,date,cell){
  inspect.replaceChildren();e('small','CELL INSPECTOR',inspect);e('h3',name+' · '+shortDate(date),inspect);
  if(cell.value==null)e('p',cell.reason||missingStatus(data),inspect);else e('p',money(cell.value,cell.unit,true)+' '+(cell.unit||'')+' · '+(mode.value!=='value'||cell.row?.inputs?'Calculated':cell.row?.data_status||'Reported'),inspect);
  const seen=new Set();for(const s of cell.inputs.flatMap(sourcesOf)){const key=[s.accession,s.metric,s.period_start,s.period_end,s.value].join('|');if(seen.has(key))continue;seen.add(key);const line=e('div',null,inspect);line.className='source-row';e('span',s.metric+' · '+money(s.value,s.unit,true)+' · '+(s.period_start?s.period_start+' – ':'')+s.period_end,line);if(s.url)link(line,(s.form||'SEC filing')+' ↗',s.url);}
 }
 function render(){
  const group=Object.hasOwn(sections,state.statement)?state.statement:'Income Statement';buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===group)));
  const qopt=[...mode.options].find(o=>o.value==='qoq');qopt.disabled=state.basis==='annual';
  if(qopt.disabled&&state.comparison==='qoq')set('comparison','yoy');mode.value=state.comparison;count.value=state.columns;
  const ds=statementData(rows,{frequency:state.basis,group,mode:mode.value,count:Number(count.value)});
  content.replaceChildren();inspect.replaceChildren();e('small','Select a value or missing marker to inspect its inputs.',inspect);
  note.textContent=(group==='Balance Sheet'?'Balances at period end':frequencies[state.basis]+' flows')+' · '+(mode.value==='common'?'% of '+ds.base.toLowerCase():mode.value==='value'?'USD unless indicated':'percent change');
  if(!ds.periods.length){e('p',missingStatus(data),content).className='empty-note';return;}
  const wrap=e('div',null,content);wrap.className='table-wrap statement-grid';wrap.tabIndex=0;wrap.setAttribute('aria-label','Financial statement. Scroll for older periods.');
  const table=e('table',null,wrap);e('caption',group+' · '+frequencies[state.basis]+' · fiscal period ends',table);
  const tr=e('tr',null,e('thead',null,table));e('th','Metric',tr).scope='col';ds.periods.forEach(d=>e('th',shortDate(d),tr).scope='col');
  for(const [label,names] of sections[group]){
   const body=e('tbody',null,table),groupRow=e('tr',null,body),head=e('th',null,groupRow);head.scope='rowgroup';head.colSpan=ds.periods.length+1;head.className='rowgroup';
   const disclosure=e('button',null,head);disclosure.type='button';const key=group+label;const members=[];
   const update=()=>{disclosure.textContent=(closed.has(key)?'▸ ':'▾ ')+label;disclosure.setAttribute('aria-expanded',String(!closed.has(key)));members.forEach(tr=>tr.hidden=closed.has(key));};
   disclosure.onclick=()=>{if(closed.has(key))closed.delete(key);else closed.add(key);update();};
   for(const name of names){const tr=e('tr',null,body);members.push(tr);if(['Revenue','Net Income','Free Cash Flow','Operating Income','Total Assets','Total Liabilities'].includes(name))tr.className='total-row';
    e('th',name,tr).scope='row';for(const d of ds.periods){const cell=ds.cell(name,d),td=e('td',null,tr);const b=e('button',cell.value==null?'—':money(cell.value,cell.unit),td);b.type='button';if(cell.value==null)b.className='missing';else if(cell.value<0)b.className='negative';b.title=cell.reason||'Inspect value and source';b.setAttribute('aria-label',name+', '+d+', '+(cell.value==null?cell.reason:money(cell.value,cell.unit)));b.onclick=()=>drawSources(name,d,cell);}
   }update();
  }
 }
 render();return render;
}
