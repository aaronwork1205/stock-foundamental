import { groups, days, prepare } from './financials.mjs';
import { renderResearch, renderMarketValuation } from './research-ui.js';
import { renderTrendChart } from './trend-chart.js';
import { activateWorkspace } from './workspace-navigation.mjs';
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const panel = document.querySelector('#company');
const query = document.querySelector('#query');
let operation = 0;
let disposeWorkspace = () => {};

function element(tag,text,parent) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
}
function link(parent,text,url) {
  const node = element('a',text,parent);
  node.href = url;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
}
async function get(path) {
  const response = await fetch(path);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error);
  return payload;
}
function format(value,unit='USD') {
  const number = Number(value);
  if (value == null || !Number.isFinite(number)) return '—';
  const currency = unit.startsWith('USD');
  return new Intl.NumberFormat('en-US',{
    ...(currency ? {style:'currency',currency:'USD'} : {}),
    notation:unit==='USD/shares' ? 'standard' : 'compact',
    maximumFractionDigits:2
  }).format(number);
}
function table(parent,headers) {
  const wrap = element('div',null,parent);
  wrap.className='table-wrap';
  const grid = element('table',null,wrap);
  const heading = element('tr',null,element('thead',null,grid));
  for (const label of headers) element('th',label,heading).scope='col';
  return element('tbody',null,grid);
}
function linePanel(parent,{title,definition,points,formatValue,color,maxGap,missing}) {
  const figure=element('figure',null,parent);
  figure.className='line-panel';
  const caption=element('figcaption',null,figure);
  element('h3',title,caption);
  element('small',definition,caption);
  const observed=points.filter(point=>point.value!=null && Number.isFinite(point.value));
  if (observed.length<2) {
    element('p',missing || 'At least two comparable observations are needed.',figure);
    return;
  }

  const latest=observed.at(-1);
  const readout=element('div',null,figure);
  readout.className='line-readout';
  function show(point) {
    readout.replaceChildren();
    element('strong',formatValue(point.value),readout);
    element('small',point.date,readout);
  }
  show(latest);

  const svg=(name,attrs,parent)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    parent.append(node);
    return node;
  };
  const chart=svg('svg',{viewBox:'0 0 380 155',class:'line-chart',role:'group','aria-label':title+' over time'},figure);
  const values=observed.map(point=>point.value);
  const minimum=Math.min(...values);
  const maximum=Math.max(...values);
  const padding=(maximum-minimum)*.1 || Math.max(Math.abs(maximum)*.1,.1);
  const low=minimum-padding;
  const high=maximum+padding;
  const start=Date.parse(points[0].date);
  const end=Date.parse(points.at(-1).date);
  const x=point=>60+306*(Date.parse(point.date)-start)/(end-start || 1);
  const y=value=>12+110*(high-value)/(high-low);
  const ticks=[low,(low+high)/2,high];
  if (minimum<0 && maximum>0) ticks[1]=0;
  for (const tick of ticks) {
    const axisY=y(tick);
    svg('line',{x1:60,x2:366,y1:axisY,y2:axisY,class:tick===0?'line-reference':'line-grid'},chart);
    svg('text',{x:53,y:axisY+4,'text-anchor':'end'},chart).textContent=formatValue(tick);
  }
  for (const [date,position,anchor] of [[points[0].date,60,'start'],[points.at(-1).date,366,'end']]) {
    svg('text',{x:position,y:148,'text-anchor':anchor},chart).textContent=date;
  }
  let previous=null;
  for (const point of points) {
    if (point.value==null || !Number.isFinite(point.value)) {
      previous=null;
      continue;
    }
    if (previous && (Date.parse(point.date)-Date.parse(previous.date))/86400000<=maxGap) {
      svg('line',{x1:x(previous),x2:x(point),y1:y(previous.value),y2:y(point.value),stroke:color,class:'line-segment'},chart);
    }
    previous=point;
  }
  const sparse=observed.length<=16;
  for (const point of observed) {
    const mark=svg('circle',{cx:x(point),cy:y(point.value),r:sparse?5:3,fill:color,
      class:sparse || point===latest?'line-mark':'line-mark dense'},chart);
    svg('title',{},mark).textContent=point.date+' · '+formatValue(point.value);
    if (sparse || point===latest) mark.setAttribute('tabindex','0');
    mark.addEventListener('pointerenter',()=>show(point));
    mark.addEventListener('pointerleave',()=>{if(document.activeElement!==mark) show(latest);});
    mark.addEventListener('focus',()=>show(point));
    mark.addEventListener('blur',()=>show(latest));
  }
}

function marketContext(parent,data,{compact=false}={}) {
  const section=element('section',null,parent);
  if (!compact) section.id='market';
  section.className=compact?'market-context overview-price':'market-context';
  element('h2',compact?'Stock price':'Price and market context',section);
  const label=element('label','Trading symbol ',section);
  const selector=element('select',null,label);
  const securities=data.securities ?? [];
  label.hidden=securities.length<=1;
  securities.forEach((row,index)=>{
    element('option',row.ticker+' · '+row.exchange,selector).value=index;
  });
  const plot=element('div',null,section);
  let requestId=0;
  function drawPrice(ticker,currency,prices,definition) {
    plot.replaceChildren();
    const last=prices.at(-1)?.traded_on;
    const cutoff=last ? Date.parse(last)-365*86400000 : 0;
    const points=prices.filter(row=>Date.parse(row.traded_on)>=cutoff).map(row=>({date:row.traded_on,value:Number(row.close)}));
    linePanel(plot,{title:ticker+' closing price',definition,points,color:'#8bb6ff',maxGap:7,
      formatValue:value=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(value),
      missing:'At least two daily closing prices are needed.'});
  }
  async function renderPrice() {
    const id=++requestId;
    const security=securities[Number(selector.value)];
    plot.replaceChildren();
    if (!security) {
      element('p','No active trading symbol is available.',plot);
      return;
    }
    const {ticker,exchange}=security;
    element('p','Loading daily prices…',plot).setAttribute('role','status');
    try {
      const params=new URLSearchParams({ticker,exchange});
      const result=await get('/api/companies/'+data.company.cik+'/prices?'+params);
      if (id!==requestId || !plot.isConnected) return;
      drawPrice(ticker,result.currency,result.prices,result.currency+' per share · Yahoo Finance · 1 year'+
        (result.stale?' · Cached prices':''));
    } catch {
      if (id!==requestId || !plot.isConnected) return;
      const stored=(data.priceHistory ?? []).filter(row=>row.exchange===exchange && row.ticker===ticker);
      const currency=stored.at(-1)?.currency;
      if (currency) drawPrice(ticker,currency,stored.filter(row=>row.currency===currency),
        currency+' per share · Stored prices · Yahoo Finance unavailable');
      else {
        plot.replaceChildren();
        element('p','Yahoo Finance prices are unavailable right now.',plot);
      }
      const retry=element('button','Retry Yahoo Finance',plot);
      retry.type='button';
      retry.addEventListener('click',renderPrice);
    }
  }
  selector.addEventListener('change',renderPrice);
  renderPrice();
  if (!compact) {
    element('p','Reported results show what happened. To examine a price move, also look at changes in expectations, interest rates, and the risk premium.',section);
    element('small','See Macro context and Benchmark comparison for additional market data.',section);
  }
}

function overviewSnapshot(parent,data) {
  const section=element('section',null,parent);section.className='overview-snapshot';
  const head=element('div',null,section);head.className='section-heading';
  const title=element('div',null,head);
  element('h2','Growth & profitability',title);
  element('small','Latest available quarter',title);
  const more=element('a','Explore metrics →',head);more.href='#fundamentals';
  const grid=element('div',null,section);grid.className='snapshot-grid';
  const specs=[['revenue_yoy','Revenue growth · YoY'],['net_income_yoy','Net income growth · YoY'],
    ['gross_margin','Gross margin'],['operating_margin','Operating margin'],['fcf_margin','Free cash flow margin'],['roic','ROIC · TTM']];
  const entries=new Map();
  for (const [key,label] of specs) {
    const item=element('div',null,grid);item.className='snapshot-item';
    element('span',label,item);
    const value=element('strong','—',item);
    const date=element('small','Loading…',item);
    entries.set(key,{item,value,date});
  }
  get(`/api/companies/${data.company.cik}/metrics?frequency=quarterly&limit=1`).then(response=>{
    if (!section.isConnected) return;
    for (const [key,entry] of entries) {
      const metric=response.metrics.find(row=>row.key===key);
      if (metric?.value==null) {
        entry.value.textContent='N/A';entry.date.textContent='Data unavailable';
        if (metric?.missing_reason) entry.item.title=metric.missing_reason;
        continue;
      }
      entry.value.textContent=new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(metric.value)+(metric.unit==='%'?'%':metric.unit==='x'?'×':'');
      entry.date.textContent=metric.period_end ? `Period ended ${metric.period_end}` : '';
      if (metric.formula) entry.item.title=metric.formula;
      const urls=[...new Set((metric.sources || []).map(source=>source.url).filter(Boolean))];
      urls.forEach((url,index)=>{entry.date.append(' · ');link(entry.date,urls.length===1?'SEC':`SEC ${index+1}`,url);});
    }
  }).catch(()=>{if(section.isConnected) for (const entry of entries.values()) {entry.value.textContent='N/A';entry.date.textContent='Data unavailable';}});
}

function recentFinancials(parent,rows) {
  const section=element('section',null,parent);section.className='recent-financials';
  const head=element('div',null,section);head.className='section-heading';
  const title=element('div',null,head);
  element('h2','Recent financials',title);
  element('small','Quarterly · fiscal period end',title);
  const more=element('a','View statements →',head);more.href='#statements';
  const isQuarter=row=>row.period_start && days(row)>=65 && days(row)<=125;
  const periods=[...new Set(rows.filter(isQuarter).map(row=>row.period_end))].sort().reverse().slice(0,4);
  if (!periods.length) {element('p','Quarterly financial data is not available yet.',section);return;}
  const metrics=['Revenue','Net Income','Diluted EPS','Free Cash Flow'];
  const body=table(section,['Period end',...metrics]);
  for (const period of periods) {
    const tr=element('tr',null,body);element('th',period,tr).scope='row';
    for (const metric of metrics) {
      const row=rows.find(item=>item.metric===metric && item.period_end===period && isQuarter(item));
      const cell=element('td',null,tr);
      if (!row) {cell.textContent='—';continue;}
      const expand=item=>item.inputs?.length ? item.inputs.flatMap(expand) : [item];
      const urls=[...new Set(expand(row).map(item=>item.url).filter(Boolean))];
      if (urls.length) link(cell,format(row.value,row.unit),urls[0]);
      else cell.textContent=format(row.value,row.unit);
      if (row.inputs?.length) {const indicator=element('span',' · Derived',cell);indicator.className='data-note';}
      else if (row.data_status==='Preliminary') {const indicator=element('span',' · Release',cell);indicator.className='data-note';}
      urls.slice(1).forEach((url,index)=>link(cell,` [${index+2}]`,url));
    }
  }
}

function present(data) {
  disposeWorkspace();
  panel.replaceChildren();
  const heading=element('div',null,panel);
  heading.className='company-heading';
  const identity=element('div',null,heading);
  identity.className='company-identity';
  const identityLine=element('div',null,identity);identityLine.className='identity-line';
  element('h1',data.company.legal_name,identityLine);
  if (data.securities[0]?.ticker) element('span',data.securities[0].ticker,identityLine).className='ticker-label';
  element('p',[data.securities.map(item=>item.exchange).filter(Boolean).join(' / '),data.company.sic_description].filter(Boolean).join(' · '),identity);
  if (data.history?.status==='pending' || data.filings.some(filing=>filing.status==='pending')) {
    const notice=element('p',data.history?.status==='pending' ? 'SEC history import is queued.' : 'Financial filings are processing.',heading);
    notice.className='sync-notice';
    notice.append(' ');
    const refresh=element('button','Refresh data',notice);
    refresh.type='button';
    refresh.addEventListener('click',()=>load(data.company.cik));
  }
  const nav=element('nav',null,panel);nav.className='workspace-tabs';
  nav.setAttribute('aria-label','Company research sections');
  const tabs=[['overview','Overview'],['fundamentals','Fundamentals'],['statements','Statements'],
    ['valuation','Valuation'],['market','Market'],['research','Research'],['filings','Filings']];
  const navLinks=new Map(tabs.map(([id,label])=>{const item=element('a',label,nav);item.href='#'+id;return [id,item];}));
  const all = prepare(data.financials);
  const ordered = rows=>rows.sort((a,b)=>b.period_end.localeCompare(a.period_end));
  const quarter = row=>row.period_start && days(row)>=65 && days(row)<=125;
  const annual = row=>row.period_start && days(row)>=350 && days(row)<=380;
  const latest = (metric,filter)=>ordered(all.filter(row=>row.metric===metric && filter(row)))[0];
  const cards = element('section',null,panel);
  cards.className='cards';
  function card(label,value,detail) {
    const box = element('div',null,cards);
    box.className='card';
    element('small',label,box);
    element('strong',value,box);
    if (detail) element('small',detail,box);
    return box;
  }
  for (const metric of ['Revenue','Net Income','Diluted EPS','Free Cash Flow']) {
    const row = latest(metric,quarter);
    card(metric+' (Quarterly)',format(row?.value,row?.unit),row ? 'Period ended '+row.period_end+(row.data_status==='Preliminary'?' · Earnings release':'') : 'Data unavailable');
  }
  const marketCard=card('Market Cap (Estimate)','—','Loading dated inputs');
  const screens=element('div',null,panel);screens.className='workspace-content';
  const views=new Map();
  function view(key) {
    const section=element('section',null,screens);section.className='workspace-view';section.dataset.view=key;
    views.set(key,section);return section;
  }
  const overview=view('overview');overview.id='overview';
  const overviewLayout=element('div',null,overview);overviewLayout.className='overview-layout';
  const chartArea=element('div',null,overviewLayout);chartArea.className='overview-chart';
  const side=element('aside',null,overviewLayout);side.className='overview-side';
  renderTrendChart(chartArea,all,{element,format,link});
  marketContext(side,data,{compact:true});
  overviewSnapshot(side,data);
  recentFinancials(overview,all);

  const fundamentalView=view('fundamentals');
  const statementView=view('statements');statementView.id='statements';
  const statementHeader=element('div',null,statementView);statementHeader.className='section-heading statement-heading';
  const statementTitle=element('div',null,statementHeader);
  element('h2','Financial statements',statementTitle);
  element('small','Reported and derived amounts · click a value to view its filing',statementTitle);
  const mode = element('select',null,statementHeader);
  mode.setAttribute('aria-label','Financial period');
  for (const text of ['Quarterly','Annual']) element('option',text,mode);
  const statementTabs=element('div',null,statementView);statementTabs.className='statement-tabs';
  statementTabs.setAttribute('aria-label','Statement type');
  const statementButtons=new Map();
  let activeStatement='Income Statement';
  const statements = element('div',null,statementView);statements.className='statement-content';
  function statementTables() {
    statements.replaceChildren();
    for (const [name,button] of statementButtons) button.setAttribute('aria-pressed',String(name===activeStatement));
    const filter = mode.value==='Annual' ? annual : quarter;
    const periods = [...new Set(ordered(all.filter(filter)).map(row=>row.period_end))].slice(0,8);
    if (!periods.length) {
      const reports = data.filings.filter(row=>/^10-[KQ](\/A)?$/.test(row.form));
      const message = reports.some(row=>row.status==='pending')
        ? 'Annual or quarterly reports are queued for processing.'
        : reports.some(row=>row.status==='failed')
          ? 'Financial data import failed. See the filing status below.'
          : 'Financial data is not available for this view yet.';
      element('p',message,statements);
      return;
    }
    for (const [group,metrics] of Object.entries(groups).filter(([name])=>name===activeStatement)) {
      const body = table(statements,['Metric',...periods]);
      for (const metric of metrics) {
        const tr = element('tr',null,body);
        element('th',metric,tr).scope='row';
        for (const period of periods) {
          const cell = element('td',null,tr);
          const row = all.find(row=>row.metric===metric && row.period_end===period && (group==='Balance Sheet' ? !row.period_start : filter(row)));
          if (!row) cell.textContent='—';
          else if (!row.inputs) link(cell,format(row.value,row.unit)+(row.data_status==='Preliminary'?' · Release':''),row.url);
          else {
            element('span',format(row.value,row.unit)+' · Derived · ',cell);
            [...new Set(row.inputs.map(item=>item.url).filter(Boolean))].forEach((url,index)=>link(cell,' ['+(index+1)+'] ',url));
          }
        }
      }
    }
  }
  for (const name of Object.keys(groups)) {
    const button=element('button',name,statementTabs);button.type='button';statementButtons.set(name,button);
    button.addEventListener('click',()=>{activeStatement=name;statementTables();});
  }
  mode.addEventListener('change',statementTables);
  statementTables();

  const valuationView=view('valuation');valuationView.id='valuation';
  element('h2','Valuation',valuationView);
  const valuationMain=element('div',null,valuationView);
  const valuationTools=element('div',null,valuationView);
  const marketView=view('market');
  marketContext(marketView,data);
  const marketTools=element('div',null,marketView);marketTools.className='research-group';
  const researchView=view('research');researchView.id='research';
  element('h2','Research tools',researchView);
  element('p','Explore company disclosures, compare peers, and examine a portfolio.',researchView);
  function researchGroup(title,description) {
    const group=element('section',null,researchView);group.className='research-group';
    const heading=element('div',null,group);heading.className='research-group-heading';
    element('h3',title,heading);element('small',description,heading);
    const content=element('div',null,group);content.className='research-tool-grid';return content;
  }
  const companyResearch=researchGroup('Company research','Original disclosures and insider activity');
  const comparisons=researchGroup('Explore and compare','Compare companies or screen for fundamentals');
  const portfolio=researchGroup('Portfolio tools','Examine a weighted portfolio or historical returns');
  const filingView=view('filings');
  filingSearch(filingView,data.company.cik);
  renderResearch(panel,data,{element,get,format,linePanel,link,openCompany:load,destinations:{
    fundamentals:fundamentalView,valuation:valuationTools,market:marketTools,companyResearch,comparisons,portfolio}});
  renderMarketValuation(valuationMain,data,{element,get,format,linePanel,link},marketCard);
  const footer=element('p','SEC EDGAR · Prices are displayed as of their recorded trading date.',panel);footer.className='workspace-footer';

  function activate(anchor) {
    activateWorkspace(anchor,{views,navLinks,panel});
  }
  const onHashChange=()=>activate(location.hash.slice(1));
  window.addEventListener('hashchange',onHashChange);
  disposeWorkspace=()=>window.removeEventListener('hashchange',onHashChange);
  for (const [name,item] of navLinks) item.addEventListener('click',()=>activate(name));
  activate(location.hash.slice(1));
}
function filingSearch(parent,cik) {
  const section=element('details',null,parent);
  section.id='filings';
  section.className='filing-search';
  element('summary','SEC filings',section);
  const form=element('form',null,section);
  form.className='filing-filters';
  const type=element('select',null,element('label','Form type',form));
  for (const [value,name] of [['','All forms'],['10-K','10-K · Annual'],['10-Q','10-Q · Quarterly'],['8-K','8-K · Current report'],['4','Form 4 · Insider'],['DEF 14A','DEF 14A · Proxy'],['13F-HR','13F-HR · Holdings']]) {
    element('option',name,type).value=value;
  }
  const from=element('input',null,element('label','Filed from',form));
  const to=element('input',null,element('label','Filed through',form));
  from.type=to.type='date';
  const query=element('input',null,element('label','Accession, form, or item',form));
  query.type='search';
  query.maxLength=100;
  query.placeholder='e.g. 2.02';
  element('button','Find filings',form).type='submit';
  const status=element('p',null,section);
  status.setAttribute('role','status');
  const results=element('div',null,section);
  const comparison=element('details',null,section);
  comparison.className='filing-compare';
  element('summary','Compare two filings',comparison);
  const compareForm=element('form',null,comparison);
  compareForm.className='filing-filters';
  const compareType=element('select',null,element('label','Form type',compareForm));
  for (const name of ['10-K','10-Q']) element('option',name,compareType);
  const older=element('select',null,element('label','Earlier filing',compareForm));
  const newer=element('select',null,element('label','Later filing',compareForm));
  const scope=element('select',null,element('label','Section',compareForm));
  for (const [value,name] of [['risk','Risk factors'],['all','Full document']]) element('option',name,scope).value=value;
  element('button','Compare',compareForm).type='submit';
  const differences=element('div',null,comparison);
  differences.setAttribute('aria-live','polite');
  let compareInitialized=false;
  async function loadCompareOptions() {
    differences.textContent='Loading filing choices…';
    try {
      const response=await get(`/api/companies/${cik}/filings?form=${compareType.value}&page=1`);
      older.replaceChildren();
      newer.replaceChildren();
      for (const filing of response.filings) {
        for (const select of [older,newer]) element('option',`${filing.filed} · ${filing.form}`,select).value=filing.accession;
      }
      if (older.options.length>1) older.selectedIndex=1;
      differences.textContent=older.options.length<2 ? 'At least two imported filings of the same form are needed.' : '';
      compareInitialized=true;
    } catch (error) {differences.textContent=error.message;}
  }
  comparison.addEventListener('toggle',()=>{if(comparison.open && !compareInitialized) loadCompareOptions();});
  compareType.addEventListener('change',loadCompareOptions);
  compareForm.addEventListener('submit',async event=>{
    event.preventDefault();
    differences.textContent='Comparing source documents…';
    try {
      const params=new URLSearchParams({older:older.value,newer:newer.value,section:scope.value});
      const data=await get(`/api/companies/${cik}/filing-diff?${params}`);
      differences.replaceChildren();
      if (data.unavailable) {element('p',data.unavailable,differences);return;}
      element('small',data.note,differences);
      for (const [label,items,source] of [['Added or changed',data.added,data.newer],['Removed or changed',data.removed,data.older]]) {
        const group=element('details',null,differences);
        element('summary',`${label} (${label.startsWith('Added')?data.added_count:data.removed_count})`,group);
        link(group,`Open ${source.filed} filing`,source.url);
        for (const text of items) element('p',text,group);
      }
    } catch (error) {differences.textContent=error.message;}
  });
  let params=new URLSearchParams();
  let initialized=false;
  let currentRequest=0;
  async function load(page) {
    const token=++currentRequest;
    initialized=true;
    results.replaceChildren();
    status.textContent='Finding filings…';
    params.set('page',page);
    try {
      const result=await get('/api/companies/'+cik+'/filings?'+params);
      if (token!==currentRequest) return;
      status.textContent=result.filings.length ? '' : 'No filings match these filters.';
      if (!result.filings.length && page===1) return;
      if (result.filings.length) {
        const body=table(results,['Form','Filed','Report date','Status','Documents']);
        for (const filing of result.filings) {
          const row=element('tr',null,body);
          element('td',filing.form,row);
          element('td',filing.filed,row);
          element('td',filing.report_date || '—',row);
          element('td',({ready:'Available',pending:'Processing',failed:'Processing failed',unsupported:'Financial data unavailable'})[filing.status] || '—',row);
          const cell=element('td',null,row);
          link(cell,'SEC filing',filing.url);
          for (const document of filing.documents ?? []) {
            cell.append(' · ');
            link(cell,document.type,document.url);
          }
        }
      }
      if (page>1 || result.hasNext) {
        const nav=element('nav',null,results);
        nav.className='filing-pages';
        nav.setAttribute('aria-label','Filing search pages');
        const previous=element('button','Previous',nav);
        previous.disabled=page===1;
        previous.addEventListener('click',()=>load(page-1));
        element('span','Page '+page,nav);
        const next=element('button','Next',nav);
        next.disabled=!result.hasNext;
        next.addEventListener('click',()=>load(page+1));
      }
    } catch (error) {
      if (token!==currentRequest) return;
      initialized=false;
      status.textContent=error.message;
    }
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    params=new URLSearchParams({form:type.value,from:from.value,to:to.value,q:query.value.trim()});
    load(1);
  });
  section.addEventListener('toggle',()=>{
    if (section.open && !initialized) load(1);
  });
  parent.querySelector('a[href="#filings"]')?.addEventListener('click',()=>{section.open=true;});
  if (location.hash==='#filings') section.open=true;
}

async function search(term,openFirst) {
  const token = ++operation;
  status.textContent='Searching…';
  results.replaceChildren();
  try {
    const companies = await get('/api/companies?q='+encodeURIComponent(term));
    if (token!==operation) return;
    if (!companies.length) status.textContent='No matching companies. The SEC directory may still be syncing.';
    else {
      status.textContent='';
      for (const company of companies) {
        const item = element('li',null,results);
        const button = element('button',company.ticker+' · '+company.legal_name,item);
        button.addEventListener('click',()=>{results.replaceChildren();load(company.cik);});
      }
      if (openFirst) {
        if (companies.length===1) results.replaceChildren();
        await load(companies[0].cik);
      }
    }
  } catch (error) {
    if (token===operation) status.textContent=error.message;
  }
}
async function load(cik) {
  const token = ++operation;
  status.textContent='Loading company…';
  try {
    const data = await get('/api/companies/'+cik);
    if (token!==operation) return;
    status.textContent='';
    present(data);
  } catch (error) {
    if (token===operation) status.textContent=error.message;
  }
}
document.querySelector('#search').addEventListener('submit',event=>{
  event.preventDefault();
  if (query.value.trim()) search(query.value.trim(),true);
});
search('NVDA',true);

const themeButton=document.querySelector('#theme');
let theme='dark';
try { theme=localStorage.getItem('stock-fundamentals-theme') || 'dark'; } catch {}
function applyTheme() {
  document.documentElement.dataset.theme=theme;
  themeButton.textContent=theme==='dark'?'Light mode':'Dark mode';
}
themeButton.addEventListener('click',()=>{
  theme=theme==='dark'?'light':'dark';
  try { localStorage.setItem('stock-fundamentals-theme',theme); } catch {}
  applyTheme();
});
applyTheme();
