import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTrendChart } from '../public/trend-chart.js';

class Node {
  constructor(tag) {
    this.tag=tag;this.children=[];this.parent=null;this.style={};this.dataset={};this.attributes={};this.handlers={};
    this._text='';this._value=null;this.className='';this.checked=false;this.disabled=false;
    this.classList={
      add:(name)=>this.setClass(name,true),
      remove:(name)=>this.setClass(name,false),
      toggle:(name,on)=>this.setClass(name,on)
    };
  }
  setClass(name,on) {
    const classes=new Set(this.className.split(/\s+/).filter(Boolean));
    if(on)classes.add(name);else classes.delete(name);
    this.className=[...classes].join(' ');
  }
  set textContent(value) {this._text=String(value);this.children=[];}
  get textContent() {return this._text+this.children.map(child=>child.textContent).join('');}
  get text() {return this.textContent;}
  set value(value) {this._value=String(value);}
  get value() {return this._value ?? (this.tag==='select' ? this.children[0]?.value : this._text) ?? '';}
  get options() {return this.children;}
  get selectedIndex() {return this.children.findIndex(item=>item.value===this.value);}
  setAttribute(key,value) {
    this.attributes[key]=String(value);
    if(key==='class')this.className=String(value);
    if(key==='data-series')this.dataset.series=String(value);
  }
  getAttribute(key) {return this.attributes[key];}
  append(child) {if(typeof child==='string')this._text+=child;else {child.parent=this;this.children.push(child);}}
  replaceChildren(...children) {this._text='';this.children=[];for(const child of children)this.append(child);}
  addEventListener(name,handler) {(this.handlers[name] ||= []).push(handler);}
  emit(name) {for(const handler of this.handlers[name] || [])handler({target:this,preventDefault(){}});}
  matches(selector) {return selector===':hover' ? false : this.className.split(/\s+/).includes(selector.slice(1));}
  closest(selector) {
    for(let node=this;node;node=node.parent) if(selector.split(',').some(part=>node.matches(part))) return node;
    return null;
  }
  querySelectorAll(selector) {
    const found=[];
    const visit=node=>{
      for(const child of node.children) {
        if(selector==='[data-series]' ? child.dataset.series!=null : child.matches(selector)) found.push(child);
        visit(child);
      }
    };
    visit(this);return found;
  }
}

test('chart controls switch view and highlight a full series with source detail',()=>{
  const originalDocument=globalThis.document;
  globalThis.document={createElementNS:(_ns,tag)=>new Node(tag),activeElement:null};
  try {
    const root=new Node('main');
    const element=(tag,text,parent)=>{
      const node=new Node(tag);
      if(text!=null)node.textContent=text;
      parent?.append(node);return node;
    };
    const rows=[];
    for(let i=0;i<5;i++) {
      const start=new Date(Date.UTC(2024,3*i,1)).toISOString().slice(0,10);
      const end=new Date(Date.UTC(2024,3*i+3,0)).toISOString().slice(0,10);
      for(const metric of ['Revenue','Net Income']) rows.push({metric,period_start:start,period_end:end,
        value:(metric==='Revenue'?100:40)+i*10,unit:'USD',tag:metric,accession:'same',url:'https://example.com/filing'});
    }
    const link=(parent,text,url)=>{const node=element('a',text,parent);node.href=url;};
    renderTrendChart(root,rows,{element,link,format:value=>String(Number(value))});
    const bars=root.querySelectorAll('.chart-bar');
    assert.equal(bars.length,10);
    const revenue=bars.filter(bar=>bar.dataset.series==='Revenue');
    revenue.at(-1).emit('pointerenter');
    assert.equal(root.querySelectorAll('.series-active').length,5);
    assert.match(root.querySelectorAll('.chart-detail')[0].textContent,/Revenue/);
    assert.match(root.querySelectorAll('.chart-detail')[0].textContent,/Source/);
    revenue.at(-1).emit('pointerleave');
    assert.equal(root.querySelectorAll('.series-active').length,0);
    const selectors=[];
    function visit(node){if(node.tag==='select')selectors.push(node);for(const child of node.children)visit(child);}
    visit(root);
    selectors[2].value='line';selectors[2].emit('change');
    assert.equal(root.querySelectorAll('.trend-series-dot').length,10);
    selectors[1].value='indexed';selectors[1].emit('change');
    assert.match(root.querySelectorAll('.chart-legend')[0].textContent,/Indexed/);
  } finally {globalThis.document=originalDocument;}
});
