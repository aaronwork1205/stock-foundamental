import test from 'node:test';
import assert from 'node:assert/strict';
import { portfolioPanel, screenerPanel, insiderPanel } from '../public/research-ui.js';

class Node {
  constructor(tag) {this.tag=tag;this.children=[];this.handlers={};this.style={};this.attributes={};this._text='';this._value=null;}
  append(child) {child.parent=this;this.children.push(child);}
  set textContent(value) {this._text=String(value);this.children=[];}
  get textContent() {return this._text+this.children.map(child=>child.textContent).join('');}
  set value(value) {this._value=String(value);}
  get value() {return this._value ?? (this.tag==='select' ? this.children[0]?.value : this._text) ?? '';}
  setAttribute(key,value) {this.attributes[key]=String(value);}
  replaceChildren() {this._text='';this.children=[];}
  addEventListener(name,handler) {this.handlers[name]=handler;}
  remove() {this.parent.children=this.parent.children.filter(child=>child!==this);}
  async emit(name) {await this.handlers[name]({preventDefault(){}});}
  get isConnected() {return true;}
}

test('portfolio form resolves tickers, sends weights and shows incomplete coverage',async()=>{
  const root=new Node('main');
  const element=(tag,text,parent)=>{const node=new Node(tag);if(text!=null)node.textContent=text;parent?.append(node);return node;};
  const calls=[];
  const metric={key:'revenue_yoy',name:'Revenue growth YoY',unit:'%',value:20,period_end:'2025-12-31',
    formula:'Revenue growth',formula_version:'1',sources:[]};
  const get=async url=>{
    calls.push(url);
    if(url.startsWith('/api/companies?q=')) {
      const ticker=new URL(url,'http://example.test').searchParams.get('q');
      return [{ticker,cik:ticker==='AAA'?'1':'2'}];
    }
    return {weighted_average:null,coverage_weight:.6,unit:'%',note:'Portfolio note',holdings:[
      {company:'First',weight:.6,metric},{company:'Second',weight:.4,metric:null}]};
  };
  portfolioPanel(root,{securities:[{ticker:'AAA'}]},{element,get,format:String,link(){}});
  const find=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.flatMap(child=>find(child,predicate))];
  const form=find(root,node=>node.tag==='form')[0];
  const inputs=find(form,node=>node.tag==='input');
  inputs[0].value='AAA:60, BBB:40';
  await form.emit('submit');
  const request=new URL(calls.find(url=>url.startsWith('/api/portfolio/')),'http://example.test');
  assert.equal(request.searchParams.get('ciks'),'1,2');
  assert.equal(request.searchParams.get('weights'),'60,40');
  assert.match(root.textContent,/Weighted average: N\/A/);
  assert.match(root.textContent,/Data coverage: 60\.0%/);
  const bars=find(root,node=>node.className==='portfolio-allocation-bar');
  assert.deepEqual(bars.map(bar=>bar.style.width),['60%','40%']);
  const previous=calls.length;
  inputs[0].value='AAA:0';
  await form.emit('submit');
  assert.equal(calls.length,previous);
  assert.match(root.textContent,/positive weights/);
});

test('screener form combines conditions and shows matching metrics',async()=>{
  const root=new Node('main');
  const element=(tag,text,parent)=>{const node=new Node(tag);if(text!=null)node.textContent=text;parent?.append(node);return node;};
  const definitions=[{key:'revenue_yoy',name:'Revenue growth',unit:'%'},{key:'operating_margin',name:'Operating margin',unit:'%'}];
  const calls=[];
  const get=async url=>{
    calls.push(url);
    if (url==='/api/metrics/definitions') return {definitions};
    const filters=JSON.parse(new URL(url,'http://example.test').searchParams.get('filters'));
    return {filters,examined:1,unavailable:0,hasNext:false,note:'All conditions must match.',matches:[{
      cik:'1',legal_name:'First',sic_description:'Industry',metrics:[
        {key:'revenue_yoy',unit:'%',value:25,period_end:'2025-12-31',formula:'Growth',formula_version:'1',sources:[]},
        {key:'operating_margin',unit:'%',value:35,period_end:'2025-12-31',formula:'Margin',formula_version:'1',sources:[]}]}]};
  };
  screenerPanel(root,{element,get,format:String,openCompany(){},link(){}});
  const find=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.flatMap(child=>find(child,predicate))];
  const section=find(root,node=>node.id==='screener')[0];section.open=true;await section.emit('toggle');
  const form=find(section,node=>node.tag==='form')[0];
  const add=find(form,node=>node.tag==='button' && node.textContent==='Add condition')[0];await add.emit('click');
  const conditions=find(form,node=>node.className==='assumptions screener-condition');
  find(conditions[0],node=>node.tag==='input')[0].value='15';
  find(conditions[1],node=>node.tag==='select')[0].value='operating_margin';
  find(conditions[1],node=>node.tag==='input')[0].value='20';
  await form.emit('submit');
  await new Promise(resolve=>setTimeout(resolve,0));
  const request=new URL(calls.find(url=>url.startsWith('/api/screener?')),'http://example.test');
  const filters=JSON.parse(request.searchParams.get('filters'));
  assert.deepEqual(filters.map(item=>[item.metric,item.minimum]),[['revenue_yoy','15'],['operating_margin','20']]);
  assert.match(section.textContent,/First/);
  assert.match(section.textContent,/25%/);
  assert.match(section.textContent,/35%/);
});

test('insider activity remains browsable in compact pages',async()=>{
  const root=new Node('main');
  const element=(tag,text,parent)=>{const node=new Node(tag);if(text!=null)node.textContent=text;parent?.append(node);return node;};
  const transactions=Array.from({length:12},(_,index)=>({transaction_date:'2025-01-01',owners:[{name:`Owner ${index+1}`}],
    security_title:'Common',transaction_code:'S',direction:'D',shares:'10',price:'2',source_url:'https://example.test'}));
  insiderPanel(root,{company:{cik:1}},{element,get:async()=>({transactions,note:'Review source.'}),
    link:(parent,text,url)=>{const item=element('a',text,parent);item.href=url;}});
  const find=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.flatMap(child=>find(child,predicate))];
  const section=find(root,node=>node.id==='insiders')[0];section.open=true;await section.emit('toggle');
  assert.match(section.textContent,/Owner 10/);
  assert.doesNotMatch(section.textContent,/Owner 11/);
  const next=find(section,node=>node.tag==='button' && node.textContent==='Next')[0];await next.emit('click');
  assert.match(section.textContent,/Owner 11/);
  assert.match(section.textContent,/Page 2 of 2/);
});
