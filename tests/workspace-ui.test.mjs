import test from 'node:test';
import assert from 'node:assert/strict';

class Node {
  constructor(tag) {
    this.tag=tag;this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.dataset={};this.style={};
    this.attributes={};this.handlers={};this._text='';this._value=null;this.className='';this.hidden=false;
    this.classList={toggle:(name,on)=>{const parts=new Set(this.className.split(/\s+/).filter(Boolean));
      if(on)parts.add(name);else parts.delete(name);this.className=[...parts].join(' ');},
      add:name=>this.classList.toggle(name,true),remove:name=>this.classList.toggle(name,false)};
  }
  set textContent(value) {this._text=String(value);this.children=[];}
  get textContent() {return this._text+this.children.map(child=>child.textContent).join('');}
  set value(value) {this._value=String(value);}
  get value() {return this._value ?? (this.tag==='select' ? this.children[0]?.value : this._text) ?? '';}
  get options() {return this.children;}
  get selectedIndex() {return this.children.findIndex(item=>item.value===this.value);}
  set selectedIndex(index) {this.value=this.children[index]?.value || '';}
  get isConnected() {return true;}
  append(child) {if(typeof child==='string')this._text+=child;else {child.parentElement=this;this.children.push(child);}}
  replaceChildren(...children) {this._text='';this.children=[];children.forEach(child=>this.append(child));}
  setAttribute(key,value) {this.attributes[key]=String(value);if(key==='class')this.className=String(value);}
  removeAttribute(key) {delete this.attributes[key];}
  addEventListener(name,handler) {(this.handlers[name] ||= []).push(handler);}
  emit(name) {this['on'+name]?.({target:this,preventDefault(){}});for(const handler of this.handlers[name] || [])handler({target:this,preventDefault(){}});}
  querySelectorAll(selector) {
    const match=node=>selector.startsWith('#') ? node.id===selector.slice(1) :
      selector.startsWith('.') ? node.className.split(/\s+/).includes(selector.slice(1)) : node.tag===selector;
    const found=[];const visit=node=>{for(const child of node.children){if(match(child))found.push(child);visit(child);}};
    visit(this);return found;
  }
  querySelector(selector) {return this.querySelectorAll(selector)[0] || null;}
}

test('company workspace renders a useful overview and switches statements and research views',async()=>{
  const elements=Object.fromEntries(['status','results','company','query','search','theme'].map(id=>[id,new Node(id==='search'?'form':'div')]));
  for(const [id,node] of Object.entries(elements))node.id=id;
  globalThis.document={querySelector:selector=>elements[selector.slice(1)],createElement:tag=>new Node(tag),
    createElementNS:(_namespace,tag)=>new Node(tag),documentElement:new Node('html'),activeElement:null};
  globalThis.window={addEventListener(){},removeEventListener(){}};
  globalThis.location={hash:''};
  globalThis.localStorage={getItem(){return 'dark';},setItem(){}};
  const financials=[];
  for(let index=0;index<4;index++) {
    const start=new Date(Date.UTC(2025,index*3,1)).toISOString().slice(0,10);
    const end=new Date(Date.UTC(2025,index*3+3,0)).toISOString().slice(0,10);
    for(const [metric,value,unit] of [['Revenue',100+index*10,'USD'],['Net Income',30+index*5,'USD'],
      ['Diluted EPS',1+index,'USD/shares'],['Operating Cash Flow',40+index*5,'USD'],['Capital Expenditures',5,'USD']]) {
      financials.push({metric,value,unit,period_start:start,period_end:end,tag:metric,accession:'fixture',url:'https://example.test/filing'});
    }
  }
  const company={company:{cik:1,legal_name:'Example Corporation',sic_description:'Industry'},
    securities:[{ticker:'EXM',exchange:'Nasdaq'}],financials,filings:[],history:{status:'ready'},priceHistory:[]};
  globalThis.fetch=async path=>{
    const url=new URL(path,'http://example.test');let data;
    if(url.pathname==='/api/companies')data=[{cik:1,ticker:'EXM',legal_name:'Example Corporation'}];
    else if(url.pathname==='/api/companies/1')data=company;
    else if(url.pathname.endsWith('/prices'))data={currency:'USD',prices:[{traded_on:'2025-12-30',close:10},{traded_on:'2025-12-31',close:11}]};
    else if(url.pathname.endsWith('/metrics'))data={metrics:[]};
    else if(url.pathname.endsWith('/anomalies'))data={anomalies:[]};
    else if(url.pathname.endsWith('/valuation'))data={points:[]};
    else throw new Error('Unexpected route '+url.pathname);
    return {ok:true,async json(){return data;}};
  };
  try {
    await import('../public/app.js');
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(elements.status.textContent,'','The company shell must finish initial rendering');
    const root=elements.company;
    const views=root.querySelectorAll('.workspace-view');
    const byView=name=>views.find(node=>node.dataset.view===name);
    assert.equal(byView('overview').hidden,false);
    assert.equal(byView('research').hidden,true);
    assert.match(byView('overview').textContent,/Financial trends/);
    assert.match(byView('overview').textContent,/Recent financials/);
    assert.match(root.textContent,/Example Corporation/);
    const nav=root.querySelector('.workspace-tabs');
    nav.children.find(node=>node.textContent==='Statements').emit('click');
    assert.equal(byView('statements').hidden,false);
    assert.equal(byView('overview').hidden,true);
    const tabs=byView('statements').querySelector('.statement-tabs');
    tabs.children.find(node=>node.textContent==='Cash Flow').emit('click');
    assert.match(byView('statements').textContent,/Operating Cash Flow/);
    assert.doesNotMatch(byView('statements').querySelector('.statement-content').textContent,/Gross Profit/);
    nav.children.find(node=>node.textContent==='Research').emit('click');
    assert.equal(byView('research').hidden,false);
    assert.match(byView('research').textContent,/Fundamental screener/);
  } finally {
    delete globalThis.document;delete globalThis.window;delete globalThis.location;delete globalThis.localStorage;delete globalThis.fetch;
  }
});
