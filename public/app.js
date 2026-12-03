import {prepare} from './financials.mjs';
import {chartData} from './chart-data.mjs';
import {renderResearch,renderMarketValuation} from './research-ui.js';
import {renderTrendChart} from './trend-chart.js';
import {activateWorkspace} from './workspace-navigation.mjs';
import {statementWorkspace} from './statements.js';
import {analysisLens} from './analysis-lens.js';
import {seriesPlot} from './plots.js';
import {money as format,numeric,shortDate,colorFor,frequencies,lenses,missingStatus,sections} from './desk-model.mjs';
const status=document.querySelector('#status'),results=document.querySelector('#results'),panel=document.querySelector('#company'),query=document.querySelector('#query');
function element(tag,value,parent){const n=document.createElement(tag);if(value!=null)n.textContent=value;parent?.append(n);return n;}
function link(p,label,url){if(!url)return;const a=element('a',label,p);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function table(parent,headers){const w=element('div',null,parent);w.className='table-wrap';const t=element('table',null,w),h=element('tr',null,element('thead',null,t));for(const s of headers)element('th',s,h).scope='col';return element('tbody',null,t);}
const queued=new Map(),cache=new Map();
async function get(path){const cached=cache.get(path);if(cached&&Date.now()-cached.at<90000)return cached.data;if(queued.has(path))return queued.get(path);
 const promise=(async()=>{const r=await fetch(path);if(!r.ok){let detail;try{detail=(await r.json()).error;}catch{}throw new Error(detail||'The data request failed.');}const data=await r.json();if(cache.size>60)cache.delete(cache.keys().next().value);cache.set(path,{at:Date.now(),data});return data;})().finally(()=>queued.delete(path));queued.set(path,promise);return promise;}
const defaults={basis:'quarterly',lens:'growth',comparison:'value',statement:'Income Statement',columns:'8',range:'8',marketRange:'1Y',chartMode:'value',chartType:'bar',chartMetrics:'',known:''},state={...defaults};let current=null,operation=0,renderRoute=()=>{},basisAction=()=>{},refreshVisible=()=>{};
function restore(){const p=new URLSearchParams(location.search||'');const options={basis:Object.keys(frequencies),lens:Object.keys(lenses),comparison:['value','yoy','qoq','common'],statement:Object.keys(sections),columns:['4','8','12'],range:['4','8','12','16','20','all'],marketRange:['1M','3M','6M','1Y','3Y','5Y'],chartMode:['value','change','qoq','yoy','qoq_acceleration','yoy_acceleration','indexed'],chartType:['bar','line']};for(const [k,allowed] of Object.entries(options))state[k]=allowed.includes(p.get(k))?p.get(k):defaults[k];state.chartMetrics=(p.get('chartMetrics')||'').slice(0,160);state.known=/^\d{4}-\d{2}-\d{2}$/.test(p.get('known')||'')?p.get('known'):'';return p.get('cik');}
function url(usePush=false,anchor){if(!globalThis.history||!globalThis.location?.href)return;const u=new URL(location.href);if(current)u.searchParams.set('cik',current);for(const [k,v] of Object.entries(state)){if(v&&v!==defaults[k])u.searchParams.set(k,v);else u.searchParams.delete(k);}if(anchor)u.hash=anchor;history[usePush?'pushState':'replaceState']({},'',u);}
const set=(k,v)=>{state[k]=v;url();};
function linePanel(parent,{title,definition,points,formatValue,color,maxGap,missing,band,zero=false,compact=false}){return seriesPlot(parent,{title,definition,series:[{name:title,points,color}],formatValue,maxGap,missing,band,zero,compact});}
const platforms=[
 ['overview','Overview','Research brief','Company overview','Financial performance, market context and the latest filing period.','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
 ['fundamentals','Fundamentals','Company analysis','Fundamental analysis','Compare growth, margins, cash generation and balance-sheet strength.','M3 18l5-6 4 3 8-10 M15 5h5v5'],
 ['statements','Statements','Company analysis','Financial statements','Compare fiscal periods and inspect the inputs to any reported or calculated value.','M3 4h18v16H3z M3 9h18 M3 14h18 M10 9v11'],
 ['valuation','Valuation','Company analysis','Valuation','Relate market prices to financial information available at each observation.','M3 18V6 M3 18h18 M6 14l4-4 4 2 5-7'],
 ['market','Market','Market intelligence','Market context','Track prices, compare a benchmark and investigate economic conditions.','M2 12h5l3-8 4 16 3-8h5'],
 ['research','Research','Research tools','Research workbench','Inspect disclosures, compare companies and test portfolio assumptions.','M3 5h7l2 3h9v12H3z'],
 ['filings','Filings','Primary sources','SEC filings & sources','Find an original disclosure by form, filing date or accession.','M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6']
];
function icon(path,p){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('class','nav-icon');const v=document.createElementNS('http://www.w3.org/2000/svg','path');v.setAttribute('d',path);s.append(v);p.append(s);}
function heading(p,eyebrow,title,desc){const h=element('div',null,p);h.className='sheet-heading';element('small',eyebrow,h);element('h2',title,h);if(desc)element('p',desc,h);return h;}
function labels(p,items){const dl=element('dl',null,p);dl.className='ledger';for(const [k,v] of items){const d=element('div',null,dl);element('dt',k,d);element('dd',v,d);}return dl;}
function quotePanel(parent,data,{compact=false}={}){
 const wrap=element('section',null,parent);wrap.className='sheet quote-panel';const top=heading(wrap,'MARKET DATA',compact?'Price history':'Closing price');const choices=element('div',null,top);choices.className='range-tabs';
 const select=element('select',null,top);select.setAttribute('aria-label','Trading symbol');for(const [i,s] of data.securities.entries())element('option',s.ticker+' · '+s.exchange,select).value=i;select.hidden=data.securities.length<=1;
 const chart=element('div',null,wrap),note=element('small','',wrap);note.className='price-note';let points=[],currency='USD',symbol='',token=0,source='',refreshError='';const buttons=new Map();
 function draw(){chart.replaceChildren();buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===state.marketRange)));const end=points.at(-1)?.date,days=({'1M':31,'3M':92,'6M':183,'1Y':366,'3Y':1096,'5Y':1827})[state.marketRange]||366;const series=points.filter(p=>Date.parse(p.date)>=Date.parse(end)-days*864e5);
 if(!series.length){element('p',source||'No closing prices have been stored for this security.',chart).className='empty-note';}
 else{const fmt=v=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(v);
 seriesPlot(chart,{title:symbol+' closing price',definition:currency+' per share · '+state.marketRange+' · trading dates',series:[{name:'Close',key:'price',points:series}],formatValue:fmt,maxGap:7,compact});}
 note.textContent=refreshError||source;if(refreshError){note.append(' ');const b=element('button','Retry prices',note);b.onclick=loadPrices;}}
 for(const range of ['1M','3M','6M','1Y','3Y','5Y']){const b=element('button',range,choices);b.type='button';buttons.set(range,b);b.onclick=()=>{set('marketRange',range);draw();wrap.dispatchEvent?.(new CustomEvent('price-range',{bubbles:true}));};}
 function ingest(arr,ccy){currency=ccy||'USD';points=arr.filter(p=>numeric(p.close)>0&&(!p.currency||p.currency===currency)).map(p=>({date:p.traded_on,value:Number(p.close)})).sort((a,b)=>a.date.localeCompare(b.date));}
 async function loadPrices(){const s=data.securities[Number(select.value)||0];if(!s){source='No active security is mapped to this issuer.';draw();return;}symbol=s.ticker;const id=++token;refreshError='';const stored=(data.priceHistory||[]).filter(p=>p.ticker===s.ticker&&p.exchange===s.exchange);ingest(stored,stored.at(-1)?.currency);source=points.length?'Stored closes · Checking provider…':'Loading daily closes…';draw();
 try{const r=await get('/api/companies/'+data.company.cik+'/prices?'+new URLSearchParams(s));if(id!==token||!wrap.isConnected)return;ingest(r.prices,r.currency);source=(r.source==='Stored closing prices'?'Stored closes · Provider unavailable':r.stale?'Cached Yahoo Finance history':'Yahoo Finance closes')+(points.length?' · Through '+shortDate(points.at(-1).date):' · No observations');draw();}
 catch(err){if(id!==token||!wrap.isConnected)return;refreshError=points.length?'Provider unavailable. Showing stored closes through '+shortDate(points.at(-1).date)+'.':err.message;source='No stored quotes for this listing.';draw();}}
 select.onchange=loadPrices;loadPrices();return draw;
}
function present(data){
 panel.replaceChildren();const all=prepare(data.financials||[]);const shell=element('div',null,panel);shell.className='desk-shell';
 const rail=element('aside',null,shell);rail.className='side-rail';element('small','WORKSPACE',rail).className='kicker';const nav=element('nav',null,rail);nav.className='workspace-tabs';nav.setAttribute('aria-label','Company research sections');
 const views=new Map(),navLinks=new Map();for(const [id,name,,,,path] of platforms){const a=element('a',null,nav);a.href='#'+id;icon(path,a);element('span',name,a);navLinks.set(id,a);a.addEventListener('click',ev=>{ev.preventDefault();go(id,true);});}
 const meta=element('div',null,rail);meta.className='rail-source';element('small','DATA SOURCES',meta);element('b','SEC EDGAR',meta);element('span','Filings & company facts',meta);element('b','Yahoo Finance',meta);element('span','End-of-day prices',meta);
 const body=element('div',null,shell);body.className='desk-body';const head=element('div',null,body);head.className='company-heading';
 const id=element('div',null,head);const symbol=data.securities[0]?.ticker||'Issuer',bank=Number(data.company.sic)>=6000&&Number(data.company.sic)<=6799;const sub=element('div',null,id);sub.className='identity-line';element('b',symbol,sub);element('span',data.securities.map(s=>s.exchange).join(' / ')||'SEC registrant',sub);
 element('h1',data.company.legal_name,id);element('p',data.company.sic_description||'SEC registrant · CIK '+data.company.cik,id);
 const quote=element('div',null,head);quote.className='header-quote';const latestStored=(data.prices||[]).find(r=>r.ticker===symbol);element('small','LAST CLOSE',quote);const price=element('strong',latestStored?new Intl.NumberFormat('en-US',{style:'currency',currency:latestStored.currency||'USD'}).format(latestStored.close):'—',quote);
 const stamp=element('small',latestStored?shortDate(latestStored.traded_on):'Awaiting price coverage',quote);
 if(data.securities.length===1){const security=data.securities[0];get('/api/companies/'+data.company.cik+'/prices?'+new URLSearchParams(security)).then(r=>{if(!head.isConnected)return;const p=r.prices?.filter(p=>numeric(p.close)>0).at(-1);if(p){price.textContent=new Intl.NumberFormat('en-US',{style:'currency',currency:r.currency}).format(p.close);stamp.textContent=shortDate(p.traded_on)+(r.stale?' · Cached':'');}}).catch(()=>{if(head.isConnected&&!latestStored)stamp.textContent='Price feed unavailable';});}
 const refresh=element('button','Refresh data',head);refresh.className='refresh';refresh.type='button';refresh.onclick=()=>{cache.clear();load(data.company.cik,false,true);};
 const pagehead=element('div',null,body);pagehead.className='page-heading';const ctx=element('div',null,pagehead),ey=element('small','',ctx),h=element('h2','',ctx),de=element('p','',ctx);
 const basis=element('div',null,pagehead);basis.className='basis-select';element('small','REPORTING BASIS',basis);const bos=element('div',null,basis);const basisButtons=new Map();
 for(const [k,n] of Object.entries(frequencies)){const b=element('button',n,bos);b.type='button';basisButtons.set(k,b);b.onclick=()=>{if(state.basis!==k){set('basis',k);basisAction();}};}
 const screens=element('div',null,body);for(const [k] of platforms){const v=element('section',null,screens);v.className='workspace-view';v.dataset.view=k;views.set(k,v);}
 const overview=views.get('overview');overview.id='overview';const strip=element('section',null,overview);strip.className='metric-strip';const periodLine=element('p',null,overview);periodLine.className='basis-caption';const overviewGrid=element('div',null,overview);overviewGrid.className='overview-grid';const main=element('div',null,overviewGrid),side=element('div',null,overviewGrid);main.className='sheet trend-sheet';side.className='overview-side';const priceDraw1=quotePanel(side,data,{compact:true});
 const facts=element('section',null,side);facts.className='sheet snapshot';const recent=element('section',null,overview);recent.className='sheet';const marketCap=element('div',null,quote);marketCap.className='header-market-cap';element('small','MARKET CAP EST.',marketCap);element('strong','—',marketCap);element('small','Checking dated inputs',marketCap);
 let briefReq=0;function summary(){
   const basis=state.basis;const metrics=['Revenue','Net Income','Diluted EPS',bank?'Total Assets':'Free Cash Flow'];const ds=chartData(all,{frequency:basis,range:8,metrics});const last=ds.periods.at(-1);
   strip.replaceChildren();if(!last){const msg=element('p',missingStatus(data),strip);msg.className='coverage-note';}for(const s of (last?ds.series:[])){const p=s.points.at(-1);const c=element('div',null,strip);element('small',s.metric,c);element('b',format(p?.value,p?.row?.unit||'USD'),c);const txt=p?.yoy!=null?((p.yoy>0?'↑ ':p.yoy<0?'↓ ':'')+format(Math.abs(p.yoy),'%')+' YoY'):p?.value==null?(basis==='ttm'&&s.metric.endsWith('EPS')?'Full-year EPS unavailable':'No comparable value'):'YoY basis unavailable';element('span',txt,c).className=p?.yoy>0?'positive':p?.yoy<0?'negative':'';}
   periodLine.replaceChildren();if(last){const fact=ds.series.find(s=>s.metric==='Revenue')?.points.at(-1)?.row;periodLine.append(frequencies[basis]+' · Period ended '+shortDate(last));if((Date.now()-Date.parse(last))/864e5>(basis==='annual'?500:200))periodLine.append(' · Historical coverage only');if(fact?.data_status)periodLine.append(' · '+fact.data_status+(fact.form?' '+fact.form:''));if(fact?.url){periodLine.append(' · ');link(periodLine,'Source filing',fact.url);}}main.replaceChildren();renderTrendChart(main,all,{element,format,link,state,set,initialMetrics:bank?['Revenue','Net Income']:undefined});facts.replaceChildren();heading(facts,'PERIOD SNAPSHOT','Operating profile',last?frequencies[basis]+' · '+shortDate(last):missingStatus(data));
   const id=++briefReq;get('/api/companies/'+data.company.cik+'/metrics?frequency='+basis+'&limit=1').then(r=>{if(id!==briefReq||!facts.isConnected)return;const specs=bank?[['revenue_yoy','Net revenue growth · YoY'],['eps_yoy','Diluted EPS growth · YoY'],['roe','Return on equity · TTM'],['roa','Return on assets · TTM']]:[['revenue_yoy','Revenue growth · YoY'],['gross_margin','Gross margin'],['operating_margin','Operating margin'],['fcf_margin','Free cash flow margin'],['roe','Return on equity · TTM']];if(!r.metrics.some(a=>a.value!=null)){element('p',missingStatus(data),facts).className='empty-note';return;}labels(facts,specs.map(([k,n])=>{const m=r.metrics.find(a=>a.key===k);return [n,m?.value==null?'—':format(m.value,m.unit)];}));const a=element('a','Inspect ratios and inputs →',facts);a.href='#fundamentals';}).catch(err=>{if(id===briefReq&&facts.isConnected)element('p',err.message,facts);});
   recent.replaceChildren();heading(recent,'PERIOD COMPARISON','Recent financials',frequencies[basis]+' · amounts in USD, EPS in USD/share'+(bank?' · assets at period end':' · fiscal period ends'));if(!last){element('p',missingStatus(data),recent);return;}
   const latestRow=ds.series.map(s=>s.points.at(-1)?.row).find(Boolean);if(latestRow){const src=element('p',(latestRow.data_status||'Reported')+' · '+(latestRow.form||'SEC filing')+(latestRow.filed?' · Filed '+shortDate(latestRow.filed):''),recent);src.className='period-source';}const tb=table(recent,['Period ended',...metrics]);ds.periods.slice(-4).reverse().forEach(d=>{const tr=element('tr',null,tb);element('th',shortDate(d),tr).scope='row';ds.series.forEach(s=>{const p=s.points.find(x=>x.date===d);element('td',format(p?.value,p?.row?.unit||'USD'),tr);});});}
 const helpers={element,get,format,linePanel,link,state,set,openCompany:load};
 const ana=analysisLens(views.get('fundamentals'),data,helpers),stm=statementWorkspace(views.get('statements'),all,data,helpers);
 const vv=views.get('valuation');vv.id='valuation';const valuationMain=element('div',null,vv);valuationMain.className='valuation-workspace';const valuationTools=element('div',null,vv);
 const mv=views.get('market');mv.id='market';const priceDraw2=quotePanel(mv,data);const marketTools=element('div',null,mv);
 shell.addEventListener('price-range',()=>{priceDraw1();priceDraw2();});
 const rv=views.get('research');rv.id='research';function toolbox(title,desc){const s=element('section',null,rv);s.className='toolgroup';heading(s,'RESEARCH TOOLS',title,desc);const d=element('div',null,s);d.className='tools-list';return d;}
 const disclosures=toolbox('Company disclosures','Business segments, management guidance and ownership records.'),comparisons=toolbox('Cross-company research','Compare comparable periods, screen ratios and inspect outliers.'),portfolio=toolbox('Portfolio analysis','Use explicit weights and documented historical assumptions.');
 renderResearch(panel,data,{...helpers,destinations:{fundamentals:views.get('fundamentals'),valuation:valuationTools,market:marketTools,companyResearch:disclosures,comparisons,portfolio}});
 renderMarketValuation(valuationMain,data,helpers,marketCap);filingSearch(views.get('filings'),data.company.cik);
 const methodology=element('details',null,views.get('filings'));methodology.className='methodology';element('summary','Sources, timing and calculation methods',methodology);element('p','Reported facts retain fiscal start and end dates, filing accession and units. Calculated figures disclose the inputs. TTM flows require four consecutive quarters. Cash and debt are point-in-time balances. Free cash flow deducts cash capex from operating cash flow. Valuation uses information public before the trading date.',methodology);link(methodology,'SEC EDGAR company filings','https://www.sec.gov/edgar/search/');
 function go(anchor,push=false){const result=activateWorkspace(anchor,{views,navLinks,panel});const row=platforms.find(p=>p[0]===result.key);ey.textContent=row[2];h.textContent=row[3];de.textContent=row[4];basis.hidden=!['overview','fundamentals','statements'].includes(row[0]);if(push)url(true,anchor);if(result.key==='filings'){const fi=panel.querySelector('#filings');if(fi)fi.open=true;}if(push)window.scrollTo?.({top:0,behavior:'instant'});}
 renderRoute=go;basisAction=()=>{basisButtons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===state.basis)));summary();stm();ana();};refreshVisible=()=>{basisButtons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===state.basis)));summary();};
 screens.addEventListener('click',ev=>{const a=ev.target.closest?.('a[href^="#"]');if(a){ev.preventDefault();go(a.getAttribute('href').slice(1),true);}});
 refreshVisible();go(location.hash.slice(1));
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
    status.textContent='Finding filings…';
    params.set('page',page);
    try {
      const result=await get('/api/companies/'+cik+'/filings?'+params);
      if (token!==currentRequest) return;
      results.replaceChildren();
      status.textContent=result.filings.length ? 'Page '+page+' · '+result.filings.length+' filings shown' : 'No filings match these filters. Try another form or date range.';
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
    if(from.value&&to.value&&from.value>to.value){status.textContent='The end date must follow the start date.';return;}
    params=new URLSearchParams({form:type.value,from:from.value,to:to.value,q:query.value.trim()});
    load(1);
  });
  section.addEventListener('toggle',()=>{
    if (section.open && !initialized) load(1);
  });
  parent.querySelector('a[href="#filings"]')?.addEventListener('click',()=>{section.open=true;});
  if (location.hash==='#filings') section.open=true;
}


let searchId=0,timer,items=[],active=-1;
function dismiss(){items=[];active=-1;results.hidden=true;results.replaceChildren();query.setAttribute('aria-expanded','false');query.removeAttribute('aria-activedescendant');}
async function search(term,commit=false){const token=++searchId;if(!term){dismiss();return;}try{const matches=await get('/api/companies?q='+encodeURIComponent(term));if(token!==searchId)return;
 if(commit){const exact=matches.find(m=>m.ticker?.toUpperCase()===term.toUpperCase());if(exact||matches.length===1){pick(exact||matches[0]);return;}}
 results.replaceChildren();items=matches.slice(0,10);active=-1;query.removeAttribute('aria-activedescendant');results.hidden=false;query.setAttribute('aria-expanded','true');
 if(!items.length){const li=element('li','No matching companies. Try another ticker or company name.',results);li.setAttribute('role','option');li.setAttribute('aria-disabled','true');return;}
 items.forEach((m,i)=>{const opt=element('li',null,results);opt.id='company-option-'+i;opt.setAttribute('role','option');opt.setAttribute('aria-selected','false');element('b',m.ticker,opt);element('span',m.legal_name,opt);element('small',m.exchange||'',opt);opt.addEventListener('pointerdown',e=>e.preventDefault());opt.addEventListener('click',()=>pick(m));});
 }catch(err){if(token===searchId){dismiss();status.textContent='Company search failed. '+err.message;}}}
function pick(m){++searchId;dismiss();query.value='';load(m.cik,true);}
async function load(cik,push=false,refresh=false){const token=++operation,position=refresh?(window.scrollY||0):0,priorFocus=refresh?document.activeElement:null,held=priorFocus?.getAttribute?.('aria-label'),wasRefresh=priorFocus?.classList?.contains('refresh');status.textContent=refresh?'Refreshing company data…':'Loading company…';try{const data=await get('/api/companies/'+cik);if(token!==operation)return;current=String(data.company.cik);url(push);status.textContent='';present(data);if(refresh&&globalThis.requestAnimationFrame)requestAnimationFrame(()=>{const next=wasRefresh?panel.querySelector('.refresh'):held?[...panel.querySelectorAll('[aria-label]')].find(n=>n.getAttribute('aria-label')===held):null;next?.focus({preventScroll:true});window.scrollTo(0,position);});}
 catch(err){if(token===operation){status.textContent=(current?'Still showing the previous company data. ':'')+err.message+' ';const b=element('button','Retry',status);b.onclick=()=>load(cik,push,refresh);}}}
query.addEventListener('input',()=>{++searchId;clearTimeout(timer);dismiss();const value=query.value.trim();if(value)timer=setTimeout(()=>search(value),160);});
query.addEventListener('keydown',e=>{if(e.key==='Escape'){++searchId;clearTimeout(timer);dismiss();return;}if(!items.length)return;if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;const nodes=results.querySelectorAll('[role=option]');nodes.forEach((n,i)=>n.setAttribute('aria-selected',String(i===active)));query.setAttribute('aria-activedescendant','company-option-'+active);nodes[active]?.scrollIntoView?.({block:'nearest'});}else if(e.key==='Enter'&&active>=0){e.preventDefault();pick(items[active]);}});
document.querySelector('#search').addEventListener('submit',e=>{e.preventDefault();clearTimeout(timer);if(query.value.trim())search(query.value.trim(),true);});
document.addEventListener?.('pointerdown',e=>{if(!e.target.closest('.search-shell')){++searchId;clearTimeout(timer);dismiss();}});
const theme=document.querySelector('#theme');let scheme='dark';try{scheme=localStorage.getItem('stock-fundamentals-theme')==='light'?'light':'dark';}catch{}
function apply(){document.documentElement.dataset.theme=scheme;theme.textContent=scheme==='dark'?'Light mode':'Dark mode';}
theme.addEventListener('click',()=>{scheme=scheme==='dark'?'light':'dark';apply();try{localStorage.setItem('stock-fundamentals-theme',scheme);}catch{}});apply();
window.addEventListener('hashchange',()=>renderRoute(location.hash.slice(1)));
window.addEventListener('popstate',()=>{const cik=restore();if(cik&&cik!==current)load(cik);else if(current){basisAction();renderRoute(location.hash.slice(1));}});
const start=restore();if(start&&/^\d{1,10}$/.test(start))load(start);else get('/api/companies?q=NVDA').then(m=>{const issuer=m.find(r=>r.ticker==='NVDA')||m[0];if(operation)return;if(issuer)return load(issuer.cik);status.textContent='Search the SEC directory to open a company.';}).catch(err=>{status.textContent=err.message;});
