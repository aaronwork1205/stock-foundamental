import {expandingBand,colorFor,money,shortDate} from './desk-model.mjs';
import {seriesPlot} from './plots.js';
const categories=['Growth','Profitability','Earnings quality','Financial health','Capital allocation','Capital efficiency'];

function display(item,format) {
  if (!item || item.value==null) return 'N/A';
  if (item.unit==='USD') return format(item.value,'USD');
  if (item.unit==='USD/shares') return format(item.value,'USD/shares');
  return new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(item.value)+(item.unit==='x'?'×':item.unit==='pp'?' pp':item.unit==='%'?'%':'');
}

function sources(parent,item,element,link,format) {
  const detail=element('details',null,parent);
  detail.className='source-details';
  element('summary','Formula and sources',detail);
  element('p',`${item.formula} · Version ${item.formula_version}`,detail);
  if (item.missing_reason) element('p',item.missing_reason,detail);
  const list=element('ul',null,detail);
  const seen=new Set();
  for (const source of item.sources) {
    const key=JSON.stringify([source.accession,source.metric,source.period_start,source.period_end,source.tag]);
    if (seen.has(key)) continue;
    seen.add(key);
    const row=element('li',`${source.metric}: ${format(source.value,source.unit)} · ${source.period_start ? source.period_start+' to ' : ''}${source.period_end} · ${source.status}`,list);
    if (source.url) { row.append(' · '); link(row,source.form || 'Source',source.url); }
  }
}

function businessPanel(parent,data,{element,get,format,link}) {
  const section=element('details',null,parent);
  section.className='research-disclosure';
  section.id='business';
  element('summary','Business disclosures',section);
  const output=element('div',null,section);
  let loaded=false;
  async function load() {
    output.textContent='Loading dimensional disclosures…';
    try {
      const response=await get(`/api/companies/${data.company.cik}/segments`);
      if (!section.isConnected) return;
      output.replaceChildren();
      if (!response.facts.length) {
        element('p','Segment disclosures are not available yet. XBRL processing may still be running.',output);
        return;
      }
      element('small','Reported XBRL dimensions can overlap. Open the source before combining categories.',output);
      const period=element('select',null,element('label',' Period end ',output));
      for (const end of [...new Set(response.facts.map(row=>row.period_end))]) element('option',end,period);
      const tableArea=element('div',null,output);
      function render() {
        tableArea.replaceChildren();
        const wrap=element('div',null,tableArea);
        wrap.className='table-wrap';
        const table=element('table',null,wrap);
        const tr=element('tr',null,element('thead',null,table));
        for (const name of ['Reported concept','Dimensions','Period','Amount','Source']) element('th',name,tr);
        const body=element('tbody',null,table);
        const visible=response.facts.filter(row=>row.period_end===period.value).slice(0,100);
        for (const row of visible) {
          const line=element('tr',null,body);
          element('td',row.concept.split('}').at(-1),line);
          element('td',row.dimensions.map(dimension=>`${dimension.axis}: ${dimension.member}`).join(' · '),line);
          element('td',`${row.period_start} to ${row.period_end}`,line);
          element('td',format(row.value,row.unit),line);
          link(element('td',null,line),'XBRL',row.source_url);
        }
        if (visible.length===100) element('small','Showing the first 100 facts for this period.',tableArea);
      }
      period.addEventListener('change',render);
      render();
      loaded=true;
    } catch (error) { output.textContent=error.message; }
  }
  section.addEventListener('toggle',()=>{if (section.open && !loaded) load();});
}

function dcfPanel(parent,{element,get,format}) {
  const section=element('details',null,parent);
  section.id='dcf';
  section.className='research-disclosure';
  element('summary','DCF and reverse DCF',section);
  element('p','Enter your assumptions. FCFF uses WACC and an explicit cash less debt bridge; FCFE uses cost of equity.',section);
  const form=element('form',null,section);
  form.className='assumptions';
  const model=element('select',null,element('label','Cash flow model',form));
  for (const [value,label] of [['fcfe','FCFE · cost of equity'],['fcff','FCFF · WACC'],['fcff_operating','FCFF from operating assumptions']]) element('option',label,model).value=value;
  function field(name,label,value,step) {
    const input=element('input',null,element('label',label,form));
    input.type='number';input.name=name;input.step=step;input.value=value;input.required=true;
    return input;
  }
  const cashFlow=field('startingCashFlow','Starting annual cash flow ($B)','','any');
  const revenue=field('startingRevenue','Starting annual revenue ($B)','','any');
  const margin=field('operatingMargin','Operating margin (%)','','any');
  const tax=field('taxRate','Tax rate (%)','21','any');
  const reinvestment=field('reinvestmentRate','Reinvestment / NOPAT (%)','25','any');
  field('shares','Shares outstanding (billions)','','any');
  field('growth','Annual growth (%)','10','any');
  field('discount','Discount rate (%)','12','any');
  field('terminalGrowth','Terminal growth (%)','2.5','any');
  field('years','Forecast years','5','1');
  const bridge=field('netCash','Cash less debt ($B)','','any');
  const target=field('targetPrice','Current price, for reverse DCF ($)','','any');
  target.required=false;
  function update() {
    const operating=model.value==='fcff_operating';
    cashFlow.disabled=operating;cashFlow.parentElement.hidden=operating;
    for (const input of [revenue,margin,tax,reinvestment]) {input.disabled=!operating;input.parentElement.hidden=!operating;}
    bridge.disabled=model.value==='fcfe';bridge.parentElement.hidden=bridge.disabled;
  }
  model.addEventListener('change',update);
  update();
  element('button','Calculate',form).type='submit';
  const result=element('div',null,section);
  result.setAttribute('aria-live','polite');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    values.model=model.value==='fcff_operating'?'fcff':model.value;
    values.cashFlowMethod=model.value==='fcff_operating'?'operating':'direct';
    for (const key of ['growth','discount','terminalGrowth']) values[key]=String(Number(values[key])/100);
    if (values.cashFlowMethod==='operating') for (const key of ['operatingMargin','taxRate','reinvestmentRate']) values[key]=String(Number(values[key])/100);
    if (!values.targetPrice) delete values.targetPrice;
    result.textContent='Calculating…';
    try {
      const response=await get('/api/valuation/dcf?'+new URLSearchParams(values));
      if (!section.isConnected) return;
      result.replaceChildren();
      element('p',`Estimated equity value per share: ${format(response.perShare,'USD/shares')}`,result);
      element('small',response.formula,result);
      if (response.reverse) element('p',response.reverse.growth==null ? response.reverse.reason :
        `Growth implied by the entered price: ${(response.reverse.growth*100).toFixed(2)}% per year.`,result);
      const scenarios=response.sensitivity.find(row=>Math.abs(row.discount-response.assumptions.discount)<1e-10);
      if (scenarios) {
        const labels=['Bear','Base','Bull'];
        const summary=element('p',null,result);
        summary.textContent=labels.map((name,index)=>`${name} (${((response.assumptions.growth+response.growthChanges[index])*100).toFixed(1)}% growth): ${scenarios.values[index]==null?'N/A':format(scenarios.values[index],'USD/shares')}`).join(' · ');
      }
      const wrap=element('div',null,result);wrap.className='table-wrap';
      const grid=element('table',null,wrap);
      const head=element('tr',null,element('thead',null,grid));
      element('th','Discount / growth',head);
      for (const delta of response.growthChanges) element('th',`${((response.assumptions.growth+delta)*100).toFixed(1)}%`,head);
      const body=element('tbody',null,grid);
      for (const row of response.sensitivity) {
        const tr=element('tr',null,body);
        element('th',(row.discount*100).toFixed(1)+'%',tr);
        for(const [col,value] of row.values.entries()){const td=element('td',value==null?'Outside model domain':format(value,'USD/shares'),tr);td.className='heat-cell';if(value!=null){const vals=response.sensitivity.flatMap(r=>r.values).filter(v=>v!=null);const min=Math.min(...vals),max=Math.max(...vals);td.style.background='color-mix(in srgb,var(--series-revenue) '+(8+(max===min?.5:(value-min)/(max-min))*30)+'%,var(--surface))';}if(col===1&&row===scenarios){td.className+=' heat-base';td.setAttribute('aria-label','Base case '+td.textContent);}}
      }
      element('small','Sensitivity values are per share. Cash flow, growth and discount assumptions are yours.',result);
    } catch (error) {result.textContent=error.message;}
  });
}

function expectationsPanel(parent,data,{element,get,link}) {
  const section=element('details',null,parent);
  section.id='expectations';
  section.className='research-disclosure';
  element('summary','Earnings and guidance',section);
  const output=element('div',null,section);
  let initialized=false;
  section.addEventListener('toggle',async()=>{
    if (!section.open || initialized) return;
    output.textContent='Loading earnings excerpts…';
    try {
      const response=await get(`/api/companies/${data.company.cik}/expectations`);
      if (!section.isConnected) return;
      output.replaceChildren();
      if (!response.excerpts.length) {
        element('p','No guidance excerpts are available yet. Earnings exhibit processing may still be running.',output);
        initialized=true;
        return;
      }
      element('small',response.note,output);
      for (const excerpt of response.excerpts) {
        const item=element('details',null,output);
        element('summary',`Possible guidance · ${excerpt.filed}`,item);
        element('p',excerpt.content,item);
        link(item,'Open original exhibit',excerpt.source_url);
      }
      initialized=true;
    } catch (error) {output.textContent=error.message;}
  });
}

export function insiderPanel(parent,data,{element,get,link}) {
  const section=element('details',null,parent);
  section.id='insiders';section.className='research-disclosure';
  element('summary','Insider transactions',section);
  const output=element('div',null,section);
  let initialized=false;
  section.addEventListener('toggle',async()=>{
    if(!section.open || initialized)return;
    output.textContent='Loading imported Form 4 transactions…';
    try {
      const result=await get(`/api/companies/${data.company.cik}/insiders`);
      if(!section.isConnected)return;
      output.replaceChildren();
      if(!result.transactions.length) element('p','No transactions have been imported for this issuer.',output);
      else {
        const area=element('div',null,output);
        const totalPages=Math.ceil(result.transactions.length/10);
        function show(page) {
          area.replaceChildren();
          const wrap=element('div',null,area);wrap.className='table-wrap';
          const table=element('table',null,wrap);
          const header=element('tr',null,element('thead',null,table));
          for(const text of ['Date','Reporting owner','Security','Code','Acquired / disposed','Shares','Reported price','Source']) element('th',text,header);
          const body=element('tbody',null,table);
          for(const transaction of result.transactions.slice((page-1)*10,page*10)) {
            const row=element('tr',null,body);
            for(const text of [transaction.transaction_date || 'N/A',transaction.owners.map(owner=>owner.name || 'Unknown').join(', '),
              `${transaction.security_title || 'Unknown'}${transaction.derivative?' · derivative':''}`,transaction.transaction_code || 'N/A',
              ({A:'Acquired',D:'Disposed'})[transaction.direction] || 'N/A',
              transaction.shares==null?'N/A':Number(transaction.shares).toLocaleString('en-US'),
              transaction.price==null?'N/A':Number(transaction.price).toLocaleString('en-US',{maximumFractionDigits:4})]) element('td',text,row);
            link(element('td',null,row),'Form 4',transaction.source_url);
          }
          if (totalPages>1) {
            const controls=element('nav',null,area);controls.className='filing-pages';controls.setAttribute('aria-label','Insider transaction pages');
            const previous=element('button','Previous',controls);previous.type='button';previous.disabled=page===1;previous.addEventListener('click',()=>show(page-1));
            element('span',`Page ${page} of ${totalPages}`,controls);
            const next=element('button','Next',controls);next.type='button';next.disabled=page===totalPages;next.addEventListener('click',()=>show(page+1));
          }
        }
        show(1);
      }
      element('small',result.note,output);
      initialized=true;
    } catch(error) {output.textContent=error.message;}
  });
}

function peersPanel(parent,data,{element,get,format,link,state}) {
  const section=element('details',null,parent);
  section.id='peers';
  section.className='research-disclosure';
  element('summary','Peer comparison',section);
  const form=element('form',null,section);
  const input=element('input',null,element('label','Tickers separated by commas ',form));
  input.type='text';input.placeholder='AAPL, MSFT';input.required=true;
  const frequency=element('select',null,element('label',' Frequency ',form));
  for (const [value,name] of [['quarterly','Quarterly'],['annual','Annual'],['ttm','Trailing twelve months']]) element('option',name,frequency).value=value;
  if(state)frequency.value=state.basis;section.addEventListener('toggle',()=>{if(section.open&&state)frequency.value=state.basis;});
  element('button','Compare',form).type='submit';
  const output=element('div',null,section);
  output.setAttribute('aria-live','polite');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const symbols=[...new Set(input.value.toUpperCase().split(',').map(value=>value.trim()).filter(Boolean))];
    if (!symbols.length || symbols.length>7 || symbols.some(symbol=>!/^[A-Z0-9.\-]{1,20}$/.test(symbol))) {
      output.textContent='Enter up to seven ticker symbols.';return;
    }
    output.textContent='Loading companies…';
    try {
      const matches=await Promise.all(symbols.map(symbol=>get('/api/companies?q='+encodeURIComponent(symbol))));
      const selected=matches.map((items,i)=>items.find(item=>item.ticker===symbols[i]));
      if (selected.some(item=>!item)) throw new Error('Some tickers could not be found in the SEC directory.');
      const ids=[data.company.cik,...selected.map(item=>item.cik)];
      const response=await get('/api/peers/comparison?'+new URLSearchParams({ciks:[...new Set(ids)].join(','),frequency:frequency.value}));
      if (!section.isConnected) return;
      output.replaceChildren();
      const wrap=element('div',null,output);wrap.className='table-wrap';
      const table=element('table',null,wrap);
      const header=element('tr',null,element('thead',null,table));
      for (const name of ['Company','Period end','Revenue growth YoY','Operating margin','FCF margin','Cash conversion','Debt / equity','ROIC']) element('th',name,header);
      const body=element('tbody',null,table);
      for (const company of response.companies) {
        const row=element('tr',null,body);
        element('th',company.legal_name,row);
        element('td',company.metrics[0]?.period_end || 'N/A',row);
        for (const key of ['revenue_yoy','operating_margin','fcf_margin','ocf_conversion','debt_equity','roic']) {
          const metric=company.metrics.find(item=>item.key===key);
          const cell=element('td',display(metric,format),row);
          if (metric?.missing_reason) cell.title=metric.missing_reason;
          if (metric) sources(cell,metric,element,link,format);
        }
      }
      element('small',response.note+' History for newly selected companies is queued automatically.',output);
      peerScatter(output,response.companies,element,format);
    } catch (error) {output.textContent=error.message;}
  });
}

function peerScatter(parent,companies,element,format) {
  const definitions=[['revenue_yoy','Revenue growth YoY'],['operating_margin','Operating margin'],['fcf_margin','FCF margin'],
    ['ocf_conversion','Cash conversion'],['debt_equity','Debt / equity'],['roic','ROIC']];
  const section=element('div',null,parent);
  element('h3','Compare metrics',section);
  const controls=element('div',null,section);controls.className='research-controls';
  const xSelect=element('select',null,element('label','Horizontal axis ',controls));
  const ySelect=element('select',null,element('label','Vertical axis ',controls));
  for (const [key,label] of definitions) {
    element('option',label,xSelect).value=key;
    element('option',label,ySelect).value=key;
  }
  ySelect.value='operating_margin';
  const chart=element('div',null,section);
  chart.className='peer-scatter-wrap';
  function render() {
    chart.replaceChildren();
    const candidates=companies.flatMap(company=>{
      const x=company.metrics.find(item=>item.key===xSelect.value);
      const y=company.metrics.find(item=>item.key===ySelect.value);
      return x?.value!=null && y?.value!=null ? [{company,x,y}] : [];
    });
    const dated=candidates.filter(p=>p.x.period_end&&p.y.period_end&&p.x.period_end===p.y.period_end);const end=dated.map(p=>p.x.period_end).sort().at(-1);const points=dated.filter(p=>Date.parse(end)-Date.parse(p.x.period_end)<=92*864e5);if(candidates.length!==points.length)element('small','The plot excludes unmatched periods and fiscal ends more than 92 days behind the latest comparable observation. All reported dates remain in the table.',chart);
    if (points.length<2) {element('p','At least two companies need both selected metrics in comparable periods.',chart);return;}
    const ns='http://www.w3.org/2000/svg';
    function svg(tag,attrs,parentNode) {
      const node=document.createElementNS(ns,tag);
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      parentNode.append(node);return node;
    }
    const graphic=svg('svg',{viewBox:'0 0 600 240',role:'group','aria-label':'Peer metric comparison',class:'peer-scatter'},chart);
    const minimumX=Math.min(...points.map(p=>p.x.value)), maximumX=Math.max(...points.map(p=>p.x.value));
    const minimumY=Math.min(...points.map(p=>p.y.value)), maximumY=Math.max(...points.map(p=>p.y.value));
    const padX=(maximumX-minimumX)*.1 || 1,padY=(maximumY-minimumY)*.1 || 1;
    const x=value=>75+(value-(minimumX-padX))/(maximumX-minimumX+2*padX)*500;
    const y=value=>190-(value-(minimumY-padY))/(maximumY-minimumY+2*padY)*165;
    svg('line',{x1:75,y1:190,x2:575,y2:190,class:'line-grid'},graphic);
    svg('line',{x1:75,y1:25,x2:75,y2:190,class:'line-grid'},graphic);
    svg('text',{x:75,y:208},graphic).textContent=display({...points[0].x,value:minimumX-padX},format);
    svg('text',{x:575,y:208,'text-anchor':'end'},graphic).textContent=display({...points[0].x,value:maximumX+padX},format);
    svg('text',{x:65,y:190,'text-anchor':'end'},graphic).textContent=display({...points[0].y,value:minimumY-padY},format);
    svg('text',{x:65,y:30,'text-anchor':'end'},graphic).textContent=display({...points[0].y,value:maximumY+padY},format);
    svg('text',{x:325,y:232,'text-anchor':'middle'},graphic).textContent=xSelect.options[xSelect.selectedIndex].text;
    const detail=element('p','Select or hover over a company to inspect its values.',chart);
    for (const point of points) {
      const dot=svg('circle',{cx:x(point.x.value),cy:y(point.y.value),r:7,fill:'#63b8da',tabindex:0},graphic);
      const text=`${point.company.legal_name} · ${point.x.name}: ${display(point.x,format)} · ${point.y.name}: ${display(point.y,format)} · ${point.x.period_end}`;
      svg('title',{},dot).textContent=text;
      dot.setAttribute('aria-label',text);
      dot.addEventListener('focus',()=>detail.textContent=text);
      dot.addEventListener('pointerenter',()=>detail.textContent=text);
      dot.addEventListener('click',()=>detail.textContent=text);
    }
    element('small',`Vertical axis: ${ySelect.options[ySelect.selectedIndex].text}. Companies may have different fiscal period ends.`,chart);
  }
  xSelect.addEventListener('change',render);ySelect.addEventListener('change',render);render();
}

export function screenerPanel(parent,{element,get,format,openCompany,link}) {
  const section=element('details',null,parent);
  section.id='screener';section.className='research-disclosure';
  element('summary','Fundamental screener',section);
  element('p','Companies must meet all conditions. Missing values are excluded and counted separately.',section);
  const form=element('form',null,section);
  const conditionList=element('div',null,form);
  const conditions=[];
  let definitions=[];
  function addCondition() {
    if (conditions.length>=4) return;
    const row=element('div',null,conditionList);row.className='assumptions screener-condition';
    const metric=element('select',null,element('label','Metric',row));
    for (const definition of definitions) element('option',`${definition.name} (${definition.unit})`,metric).value=definition.key;
    if (!conditions.length) metric.value='revenue_yoy';
    const minimum=element('input',null,element('label','Minimum',row));minimum.type='number';minimum.step='any';
    const maximum=element('input',null,element('label','Maximum',row));maximum.type='number';maximum.step='any';
    const remove=element('button','Remove',row);remove.type='button';
    const condition={row,metric,minimum,maximum};conditions.push(condition);
    remove.addEventListener('click',()=>{
      if (conditions.length===1) return;
      conditions.splice(conditions.indexOf(condition),1);row.remove();
    });
  }
  const add=element('button','Add condition',form);add.type='button';add.disabled=true;add.addEventListener('click',addCondition);
  const controls=element('div',null,form);controls.className='assumptions';
  const frequency=element('select',null,element('label','Frequency',controls));
  for (const [value,name] of [['quarterly','Quarterly'],['annual','Annual'],['ttm','Trailing twelve months']]) element('option',name,frequency).value=value;
  const cutoff=element('input',null,element('label','Known by date (optional)',controls));cutoff.type='date';
  element('button','Screen',controls).type='submit';
  const output=element('div',null,section);output.setAttribute('aria-live','polite');
  let ready=false,params=new URLSearchParams();
  section.addEventListener('toggle',async()=>{
    if (!section.open || ready) return;
    try {
      const result=await get('/api/metrics/definitions');
      definitions=result.definitions;addCondition();ready=true;add.disabled=false;
    } catch (error) {output.textContent=error.message;}
  });
  async function run(page) {
    params.set('page',page);output.textContent='Screening imported company data…';
    try {
      const result=await get('/api/screener?'+params);
      if (!section.isConnected) return;
      output.replaceChildren();
      element('p',`${result.matches.length} matches · ${result.examined} companies checked · ${result.unavailable} missing values`,output);
      if (result.matches.length) {
        const wrap=element('div',null,output);wrap.className='table-wrap';
        const table=element('table',null,wrap);
        const header=element('tr',null,element('thead',null,table));
        for (const label of ['Company','Period end',...result.filters.map(filter=>definitions.find(item=>item.key===filter.metric)?.name || filter.metric),'Industry']) element('th',label,header);
        const body=element('tbody',null,table);
        for (const match of result.matches) {
          const row=element('tr',null,body);
          const button=element('button',match.legal_name,element('td',null,row));button.type='button';
          button.addEventListener('click',()=>openCompany(match.cik));
          element('td',match.metrics[0].period_end,row);
          for (const metric of match.metrics) {
            const cell=element('td',display(metric,format),row);
            sources(cell,metric,element,link,format);
          }
          element('td',match.sic_description || 'Unavailable',row);
        }
      }
      if (page>1 || result.hasNext) {
        const navigation=element('nav',null,output);navigation.className='filing-pages';
        const previous=element('button','Previous batch',navigation);previous.disabled=page===1;previous.addEventListener('click',()=>run(page-1));
        element('span','Batch '+page,navigation);
        const next=element('button','Next batch',navigation);next.disabled=!result.hasNext;next.addEventListener('click',()=>run(page+1));
      }
      element('small',result.note,output);
    } catch (error) {output.textContent=error.message;}
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if (!ready || !conditions.length || conditions.some(item=>(item.minimum.value==='' && item.maximum.value==='') ||
        (item.minimum.value!=='' && item.maximum.value!=='' && Number(item.minimum.value)>Number(item.maximum.value)))) {
      output.textContent='Enter an ordered minimum or maximum for every condition.';return;
    }
    const filters=conditions.map(item=>({metric:item.metric.value,minimum:item.minimum.value===''?null:item.minimum.value,
      maximum:item.maximum.value===''?null:item.maximum.value}));
    params=new URLSearchParams({filters:JSON.stringify(filters),frequency:frequency.value});
    if(cutoff.value)params.set('as_of_date',cutoff.value);
    run(1);
  });
}

export function portfolioPanel(parent,data,{element,get,format,link}) {
  const section=element('details',null,parent);
  section.className='research-disclosure';section.id='portfolio';
  element('summary','Portfolio fundamentals',section);
  element('p','Enter holdings as ticker:weight. Weights are normalized; use percentages or another consistent unit.',section);
  const form=element('form',null,section);form.className='assumptions';
  const input=element('input',null,element('label','Holdings',form));
  input.placeholder='NVDA:40, AAPL:35, MSFT:25';input.required=true;
  if (data.securities[0]?.ticker) input.value=data.securities[0].ticker+':100';
  const metric=element('select',null,element('label','Company metric',form));
  for (const [key,name] of [['revenue_yoy','Revenue growth YoY'],['gross_margin','Gross margin'],
    ['operating_margin','Operating margin'],['net_margin','Net margin'],['fcf_margin','FCF margin'],
    ['ocf_conversion','Operating cash conversion'],['fcf_conversion','FCF conversion'],
    ['debt_equity','Debt / equity'],['roe','ROE'],['roa','ROA'],['roic','ROIC']]) element('option',name,metric).value=key;
  const frequency=element('select',null,element('label','Frequency',form));
  for (const [key,name] of [['quarterly','Quarterly'],['annual','Annual'],['ttm','Trailing twelve months']]) element('option',name,frequency).value=key;
  const cutoff=element('input',null,element('label','Known by date (optional)',form));cutoff.type='date';
  element('button','Analyze portfolio',form).type='submit';
  const output=element('div',null,section);output.setAttribute('aria-live','polite');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const entries=input.value.toUpperCase().split(',').map(value=>value.trim());
    const holdings=entries.map(value=>value.match(/^([A-Z0-9.\-]{1,20})\s*:\s*(\d+(?:\.\d+)?)$/));
    if (!entries.length || entries.length>12 || holdings.some(value=>!value || Number(value[2])<=0) ||
        new Set(holdings.filter(Boolean).map(value=>value[1])).size!==entries.length) {
      output.textContent='Enter up to twelve unique holdings with positive weights, for example NVDA:40, MSFT:60.';return;
    }
    output.textContent='Loading company disclosures…';
    try {
      const matches=await Promise.all(holdings.map(item=>get('/api/companies?q='+encodeURIComponent(item[1]))));
      const selected=matches.map((items,index)=>items.find(item=>item.ticker===holdings[index][1]));
      if (selected.some(item=>!item)) throw new Error('Some tickers could not be found in the SEC directory.');
      if (new Set(selected.map(item=>String(item.cik))).size!==selected.length) throw new Error('Choose only one share class per company.');
      const params=new URLSearchParams({ciks:selected.map(item=>item.cik).join(','),weights:holdings.map(item=>item[2]).join(','),
        metric:metric.value,frequency:frequency.value});
      if (cutoff.value) params.set('as_of_date',cutoff.value);
      const response=await get('/api/portfolio/fundamentals?'+params);
      if (!section.isConnected) return;
      output.replaceChildren();
      const average=response.weighted_average==null ? 'N/A' : display({value:response.weighted_average,unit:response.unit},format);
      element('p',`Weighted average: ${average} · Data coverage: ${(response.coverage_weight*100).toFixed(1)}% of portfolio weight`,output);
      const allocation=element('div',null,output);allocation.className='portfolio-allocation';
      allocation.setAttribute('role','group');allocation.setAttribute('aria-label','Portfolio weights');
      response.holdings.forEach((holding,index)=>{
        const line=element('div',null,allocation);line.className='portfolio-allocation-row';
        element('span',selected[index].ticker,line);
        const track=element('span',null,line);track.className='portfolio-allocation-track';track.setAttribute('aria-hidden','true');
        const bar=element('span',null,track);bar.className='portfolio-allocation-bar';bar.style.width=(holding.weight*100)+'%';
        element('span',(holding.weight*100).toFixed(1)+'%',line);
      });
      const wrap=element('div',null,output);wrap.className='table-wrap';
      const table=element('table',null,wrap);
      const header=element('tr',null,element('thead',null,table));
      for (const name of ['Holding','Weight','Period end','Company metric','Calculation']) element('th',name,header);
      const body=element('tbody',null,table);
      response.holdings.forEach((holding,index)=>{
        const row=element('tr',null,body);
        element('th',selected[index].ticker+' · '+holding.company,row);
        element('td',(holding.weight*100).toFixed(1)+'%',row);
        element('td',holding.metric?.period_end || 'N/A',row);
        const cell=element('td',display(holding.metric,format),row);
        if (holding.metric?.missing_reason) cell.title=holding.metric.missing_reason;
        const detail=element('td',null,row);
        if (holding.metric) sources(detail,holding.metric,element,link,format);
        else element('span','Not available',detail);
      });
      element('small',response.note+' SEC history for newly selected companies is queued automatically.',output);
    } catch (error) {output.textContent=error.message;}
  });
}

function backtestPanel(parent,data,{element,get,format}) {
  const section=element('details',null,parent);
  section.className='research-disclosure';
  section.id='backtest';
  element('summary','Fundamental screen and historical return',section);
  element('p','Compare a fixed list of companies, optionally keeping only those that met a fundamental threshold before the entry date.',section);
  const form=element('form',null,section);form.className='assumptions';
  const tickers=element('input',null,element('label','Additional tickers, comma separated',form));
  tickers.placeholder='AAPL, MSFT';
  const start=element('input',null,element('label','Entry date',form));start.type='date';start.required=true;
  const end=element('input',null,element('label','Exit date',form));end.type='date';end.required=true;
  const metric=element('select',null,element('label','Filter',form));
  for (const [key,name] of [['','No filter'],['revenue_yoy','Revenue growth YoY (%)'],['operating_margin','Operating margin (%)'],
    ['fcf_margin','Free cash flow margin (%)'],['ocf_conversion','Cash conversion (×)'],['roe','ROE (%)'],['roic','ROIC (%)']]) {
    element('option',name,metric).value=key;
  }
  const minimum=element('input',null,element('label','Minimum value',form));minimum.type='number';minimum.step='any';minimum.disabled=true;
  metric.addEventListener('change',()=>{minimum.disabled=!metric.value;minimum.required=Boolean(metric.value);});
  element('button','Run analysis',form).type='submit';
  const result=element('div',null,section);result.setAttribute('aria-live','polite');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const symbols=[...new Set(tickers.value.toUpperCase().split(',').map(item=>item.trim()).filter(Boolean))];
    if (symbols.length>7 || symbols.some(symbol=>!/^[A-Z0-9.\-]{1,20}$/.test(symbol))) {result.textContent='Enter up to seven valid ticker symbols.';return;}
    result.textContent='Loading prices and historical disclosures. This may take a moment…';
    try {
      const matches=await Promise.all(symbols.map(symbol=>get('/api/companies?q='+encodeURIComponent(symbol))));
      const selected=matches.map((items,index)=>items.find(item=>item.ticker===symbols[index]));
      if (selected.some(item=>!item)) throw new Error('Some tickers were not found in the SEC directory.');
      const ids=[...new Set([data.company.cik,...selected.map(item=>item.cik)])];
      const params=new URLSearchParams({ciks:ids.join(','),start_date:start.value,end_date:end.value});
      if (metric.value) {params.set('metric',metric.value);params.set('minimum',minimum.value);}
      const response=await get('/api/backtests?'+params);
      if (!section.isConnected) return;
      result.replaceChildren();
      element('p',response.portfolio_return==null ? 'Portfolio return is unavailable because inputs or common trading dates are incomplete, or no company met the filter.' :
        `Equal-weight portfolio return: ${(response.portfolio_return*100).toFixed(2)}%`,result);
      if (response.holdings.length) {
        const wrap=element('div',null,result);wrap.className='table-wrap';
        const table=element('table',null,wrap);
        const heading=element('tr',null,element('thead',null,table));
        for (const name of ['Company','Entry date','Exit date','Return']) element('th',name,heading);
        const body=element('tbody',null,table);
        for (const holding of response.holdings) {
          const row=element('tr',null,body);
          element('th',holding.company,row);element('td',holding.entry_date,row);element('td',holding.exit_date,row);
          element('td',(holding.return*100).toFixed(2)+'%',row);
        }
      }
      for (const item of response.excluded) element('p',`${item.company}: ${item.reason}`,result);
      element('small',response.note,result);
    } catch (error) {result.textContent=error.message;}
  });
}

function macroPanel(parent,company,{element,get,linePanel}) {
  const section=element('details',null,parent);
  section.id='macro';
  section.className='research-disclosure';
  element('summary','Macro context',section);
  const label=element('label','Series ',section);
  const choice=element('select',null,label);
  const output=element('div',null,section);
  let initialized=false;
  let requestId=0;
  async function loadSeries() {
    const id=++requestId;
    output.textContent='Loading FRED data…';
    try {
      const data=await get('/api/macro/series?id='+encodeURIComponent(choice.value));
      if (id!==requestId || !section.isConnected) return;
      output.replaceChildren();
      const latestDate=data.observations.at(-1)?.observation_date;
      const cutoff=latestDate ? Date.parse(latestDate)-2*365*86400000 : 0;
      const points=data.observations.filter(row=>Date.parse(row.observation_date)>=cutoff)
        .map(row=>({date:row.observation_date,value:row.value==null?null:Number(row.value)}));
      linePanel(output,{title:data.name,definition:`FRED · ${data.frequency} · ${data.unit}${data.stale?' · cached':''}`,
        points,color:'#4b90cf',maxGap:data.frequency==='quarterly'?110:data.frequency==='monthly'?45:data.frequency==='weekly'?15:7,
        formatValue:value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2,notation:data.unit==='millions USD'?'compact':'standard'}).format(value)+(data.unit==='%'?'%':data.unit==='pp'?' pp':'')});
      element('small','Latest published series. Historical revisions are captured only from the time this application first retrieves them.',output);
      if (data.frequency==='daily') {
        const form=element('form',null,output);
        const window=element('select',null,element('label','Rolling window ',form));
        for (const value of [30,60,90]) element('option',`${value} observations`,window).value=value;
        window.value='60';
        element('button','Compare daily changes with stock',form).type='submit';
        const comparison=element('div',null,output);
        form.addEventListener('submit',async event=>{
          event.preventDefault();
          comparison.textContent='Loading correlation…';
          try {
            const params=new URLSearchParams({series:data.id,window:window.value});
            const result=await get(`/api/companies/${company.company.cik}/macro-overlay?${params}`);
            if (!comparison.isConnected) return;
            comparison.replaceChildren();
            const points=result.points.slice(-260);
            linePanel(comparison,{title:'Rolling correlation',definition:`${window.value} matched observations`,points,color:'#4b90cf',
              maxGap:7,formatValue:value=>value.toFixed(2),missing:'Not enough matched observations for this window.'});
            element('small',result.note,comparison);
          } catch (error) {comparison.textContent=error.message;}
        });
      }
    } catch (error) {if(id===requestId) output.textContent=error.message;}
  }
  section.addEventListener('toggle',async()=>{
    if (!section.open || initialized) return;
    try {
      const data=await get('/api/macro/series');
      for (const [id,info] of Object.entries(data.series)) element('option',info.name,choice).value=id;
      initialized=true;
      loadSeries();
    } catch (error) {output.textContent=error.message;}
  });
  choice.addEventListener('change',loadSeries);
}

export function renderMarketValuation(parent,data,helpers,marketCard) {
  const {element,get,format,linePanel}=helpers;
  const output=element('div',null,parent);
  output.textContent='Loading closing-price valuation…';
  get(`/api/companies/${data.company.cik}/valuation`).then(history=>{
    if (!parent.isConnected) return;
    output.replaceChildren();
    if (!history.points?.length) {
      if (marketCard?.querySelectorAll('small')[1]) marketCard.querySelectorAll('small')[1].textContent='Price or shares unavailable';
      element('p',history.reason || 'Valuation history is unavailable.',output);return;
    }
    const latest=history.points.at(-1);
    if (latest.market_cap!=null && marketCard) {
      marketCard.querySelector('strong').textContent=format(latest.market_cap,'USD');
      const details=marketCard.querySelectorAll('small');
      if (details[1]) details[1].textContent=`Close ${latest.date} · shares ${latest.shares_date}${latest.shares_stale?' · Aged input':''}`;
    } else if (marketCard?.querySelectorAll('small')[1]) {
      const s=marketCard.querySelectorAll('small')[1];s.textContent=latest.reason?.includes('split coverage')?'Split coverage unavailable':latest.reason?.includes('450 days')?'Share count outdated':'Eligible share count unavailable';s.title=latest.reason||s.textContent;
    }
    const split=element('div',null,output);split.className='valuation-split';
    const histSide=element('div',null,split), compSide=element('div',null,split);
    element('h3','Current valuation inputs',compSide);element('small','Estimated at the '+shortDate(latest.date)+' close',compSide);
    const wrap=element('div',null,compSide);wrap.className='table-wrap';
    const table=element('table',null,wrap);
    const heading=element('tr',null,element('thead',null,table));
    for (const label of ['Metric','Estimate','Basis']) element('th',label,heading);
    const body=element('tbody',null,table);
    const unavailable=[];
    for (const [label,value,basis] of [
      ['Closing price',format(latest.close,'USD/shares'),latest.date],
      ['Market cap',format(latest.market_cap,'USD'),latest.shares_date ? `Shares observed ${latest.shares_date}` : (latest.reason || 'Shares unavailable')],
      ['P/E (TTM)',latest.pe==null?'N/A':latest.pe.toFixed(2)+'×',latest.pe==null ? (latest.missing_reasons?.pe||latest.reason||'Positive comparable trailing EPS required') : `${latest.eps_basis||'Diluted EPS'} through ${latest.eps_end}`],
      ['P/S (TTM)',latest.ps==null?'N/A':latest.ps.toFixed(2)+'×',latest.ps==null?(latest.reason||'Positive trailing revenue and four compatible quarters are required.'):`Revenue through ${latest.revenue_end}`],
      ['P/B',latest.pb==null?'N/A':latest.pb.toFixed(2)+'×',latest.pb==null?(latest.reason||'Positive common equity at the balance-sheet date is required.'):latest.balance_date],
      ['P/FCF (TTM)',latest.pfcf==null?'N/A':latest.pfcf.toFixed(2)+'×',latest.pfcf==null?(latest.missing_reasons?.fcf||latest.reason||'Positive trailing FCF required'):(latest.fcf_end||latest.date)],
      ['Earnings yield (TTM)',latest.earnings_yield==null?'N/A':latest.earnings_yield.toFixed(2)+'%',latest.earnings_yield==null?(latest.missing_reasons?.pe||latest.reason||'Trailing EPS unavailable'):latest.eps_end],
      ['FCF yield (TTM)',latest.fcf_yield==null?'N/A':latest.fcf_yield.toFixed(2)+'%',latest.fcf_yield==null?(latest.missing_reasons?.fcf||latest.reason||'Market cap and trailing FCF required'):(latest.fcf_end||latest.date)],
      ['Enterprise value',format(latest.enterprise_value,'USD'),latest.enterprise_value==null ? ('Missing '+(latest.missing_reasons?.enterprise_value||'debt, equity or cash components')) : latest.balance_date],
      ['EV / FCF (TTM)',money(latest.ev_fcf,'x'),latest.ev_fcf==null?(latest.missing_reasons?.enterprise_value||latest.missing_reasons?.fcf||'Positive enterprise value and FCF required'):(latest.fcf_end||latest.date)],
      ['EV / Revenue (TTM)',latest.ev_revenue==null?'N/A':latest.ev_revenue.toFixed(2)+'×',latest.ev_revenue==null?(latest.missing_reasons?.enterprise_value||'Four comparable quarters of positive revenue required'):latest.revenue_end],
      ['EV / estimated EBITDA (TTM)',latest.ev_ebitda==null?'N/A':latest.ev_ebitda.toFixed(2)+'×',latest.ev_ebitda==null?(latest.missing_reasons?.enterprise_value||'Four comparable quarters of operating income and depreciation required'):'Operating income + cash flow depreciation']
    ]) {
      if(value==='N/A'||value==='—'){unavailable.push([label,basis]);continue;}
      const row=element('tr',null,body);element('th',label,row).scope='row';element('td',value,row);element('td',basis,row);
    }
    if(unavailable.length){const d=element('details',null,compSide);d.className='unavailable-multiples';element('summary','Unavailable calculations ('+unavailable.length+')',d);const dl=element('dl',null,d);for(const [name,reason] of unavailable){element('dt',name,dl);element('dd',reason,dl);}}
    if(history.stale)element('p','The price provider is unavailable. Observations retain their original trading dates.',output).className='period-source';
    element('small',history.note,output);
    if (latest.note) element('p',latest.note,output);
    if (latest.source_urls?.length) {
      const source=element('details',null,output);source.className='source-details';
      element('summary','Financial sources',source);
      for (const [index,url] of latest.source_urls.entries()) {
        const row=element('p',null,source);const link=element('a',`SEC filing ${index+1}`,row);
        link.href=url;link.target='_blank';link.rel='noopener noreferrer';
      }
    }
    const multiple=element('select',null,element('label','Historical multiple ',histSide));
    for (const [value,name] of [['pe','P/E'],['ps','P/S'],['pb','P/B'],['pfcf','P/FCF'],['ev_revenue','EV / Revenue'],['ev_ebitda','EV / EBITDA'],['ev_fcf','EV / FCF']]) element('option',name,multiple).value=value;
    const historyRange=element('select',null,element('label',' Range ',histSide));
    for (const [value,name] of [['12','1 year'],['36','3 years'],['60','5 years']]) element('option',name,historyRange).value=value;
    historyRange.value='12';
    const historyArea=element('div',null,histSide);
    function showHistory() {
      historyArea.replaceChildren();
      const key=multiple.value,label=multiple.options[multiple.selectedIndex].text;
      const window=history.points.slice(-Number(historyRange.value));
      const points=window.map(point=>({date:point.date,value:point[key]}));
      linePanel(historyArea,{title:`Historical ${label}`,definition:'Monthly observations · Financial data public before each price date',
        points,band:expandingBand(history.points.map(p=>({date:p.date,value:p[key]}))),color:colorFor('Net Income'),maxGap:45,formatValue:value=>value.toFixed(1)+'×',
        missing:'This multiple needs compatible financial inputs and prices.'});
      element('small','Shading shows the 25th–75th percentiles using up to 60 eligible monthly observations through each date. At least six positive observations are required. The last month may be incomplete.',historyArea);
      const values=window.filter(point=>point[key]!=null && point[key]>0).map(point=>point[key]).sort((a,b)=>a-b);
      if (values.length>=2 && latest[key]!=null && latest[key]>0) {
        const middle=Math.floor(values.length/2);
        const median=values.length%2 ? values[middle] : (values[middle-1]+values[middle])/2;
        const percentile=values.filter(value=>value<=latest[key]).length/values.length*100;
        element('p',`Median: ${median.toFixed(1)}× · Latest rank: ${percentile.toFixed(0)}% of ${values.length} observed months at or below this value`,historyArea);
      }
    }
    multiple.addEventListener('change',showHistory);historyRange.addEventListener('change',showHistory);showHistory();
    const attribution=element('details',null,output);
    element('summary','Price return decomposition',attribution);
    const period=element('select',null,element('label','Period ',attribution));
    for (const months of [3,6,12,24]) element('option',months+' months',period).value=months;
    const result=element('p',null,attribution);
    function showAttribution() {
      const entry=history.attributions?.[period.value];
      result.textContent=entry ? `${entry.start_date} to ${entry.end_date} · Price return ${(entry.priceReturn*100).toFixed(2)}% · Log EPS change ${(entry.logEarnings*100).toFixed(2)} points · Log P/E change ${(entry.logMultiple*100).toFixed(2)} points.` :
        'Comparable positive EPS and valuation data are unavailable for this range.';
    }
    period.addEventListener('change',showAttribution);
    showAttribution();
    element('small','Log changes add to the log price return. Dividends are excluded. This is a mathematical decomposition.',attribution);
  }).catch(()=>{
    if (!parent.isConnected) return;
    output.textContent='The valuation request failed. Stored financial statements remain available. ';const retry=element('button','Retry valuation',output);retry.onclick=()=>{output.remove();renderMarketValuation(parent,data,helpers,marketCard);};
    if (marketCard?.querySelectorAll('small')[1]) marketCard.querySelectorAll('small')[1].textContent='Valuation feed unavailable';
  });
}

function benchmarkPanel(parent,data,{element,get,linePanel}) {
  const section=element('details',null,parent);
  section.id='benchmark';section.className='research-disclosure';
  element('summary','Benchmark comparison',section);
  const select=element('select',null,element('label','Benchmark ',section));
  for (const symbol of ['SPY','QQQ']) element('option',symbol,select);
  const output=element('div',null,section);
  let initialized=false,requestId=0;
  async function load() {
    const token=++requestId;
    output.textContent='Loading adjusted prices…';
    try {
      const result=await get(`/api/companies/${data.company.cik}/benchmark?symbol=${select.value}`);
      if (token!==requestId || !section.isConnected) return;
      output.replaceChildren();
      const series=[{key:'price',name:result.ticker||'Company',points:result.points.map(r=>({date:r.date,value:r.stock_return}))},{key:'benchmark',name:result.benchmark||select.value,dash:'5 3',points:result.points.map(r=>({date:r.date,value:r.benchmark_return}))}];
      const synced=new EventTarget();seriesPlot(output,{title:'Cumulative returns',definition:'Matched adjusted closes · % from the same starting date',series,formatValue:v=>money(v,'%'),zero:true,maxGap:7,sync:synced});
      const points=result.points.map(row=>({date:row.date,value:row.stock_return==null||row.benchmark_return==null?null:row.stock_return-row.benchmark_return}));
      seriesPlot(output,{title:`${result.ticker || 'Stock'} relative to ${result.benchmark || select.value}`,
        definition:'Difference in cumulative returns · percentage points',series:[{key:'Net Income',name:'Spread',points}],sync:synced,zero:true,maxGap:7,
        formatValue:value=>value.toFixed(1)+' pp',missing:result.note});
      element('small',result.note,output);
    } catch (error) {if(token===requestId) output.textContent=error.message;}
  }
  section.addEventListener('toggle',()=>{if(section.open && !initialized){initialized=true;load();}});
  select.addEventListener('change',load);
}

export function renderResearch(parent,data,helpers) {
  const destination=key=>helpers.destinations?.[key] || parent;
  // The shared analytical lenses own the fundamentals workspace.
  businessPanel(destination('companyResearch'),data,helpers);
  expectationsPanel(destination('companyResearch'),data,helpers);
  insiderPanel(destination('companyResearch'),data,helpers);
  dcfPanel(destination('valuation'),helpers);
  peersPanel(destination('comparisons'),data,helpers);
  macroPanel(destination('market'),data,helpers);
  benchmarkPanel(destination('market'),data,helpers);
  screenerPanel(destination('comparisons'),helpers);
  portfolioPanel(destination('portfolio'),data,helpers);
  backtestPanel(destination('portfolio'),data,helpers);
  const descriptions={business:'Segment and dimensional facts from issuer disclosures.',expectations:'Source-linked management guidance and earnings text.',insiders:'Reported insider ownership transactions.',peers:'Compare growth, returns and margins across issuers.',screener:'Filter the local company universe by fundamentals.',portfolio:'Evaluate a weighted group of holdings.',backtest:'Inspect historical returns of a fixed universe.',dcf:'Model cash flows and test growth and discount assumptions.',macro:'Inspect FRED history and rolling correlations.',benchmark:'Compare the stock with SPY or QQQ on matched dates.'};
  for(const [id,copy] of Object.entries(descriptions)){const el=parent.querySelector('#'+id);const summary=el?.querySelector('summary');if(summary){const n=helpers.element('span',copy,summary);n.className='tool-desc';}}
}
