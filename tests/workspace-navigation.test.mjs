import test from 'node:test';
import assert from 'node:assert/strict';
import { activateWorkspace } from '../public/workspace-navigation.mjs';

test('workspace navigation keeps deep links, selected state, and disclosure panels in sync',()=>{
  const names=['overview','fundamentals','statements','valuation','market','research','filings'];
  const views=new Map(names.map(name=>[name,{hidden:false}]));
  const navLinks=new Map(names.map(name=>[name,{attributes:{},
    setAttribute(key,value){this.attributes[key]=value;},removeAttribute(key){delete this.attributes[key];}}]));
  const filings={tagName:'DETAILS',open:false},insiders={tagName:'DETAILS',open:false};
  const panel={querySelector(selector){return {'#filings':filings,'#insiders':insiders,'#overview':{tagName:'SECTION'}}[selector] || null;}};
  assert.equal(activateWorkspace('insiders',{views,navLinks,panel}).key,'research');
  assert.equal(insiders.open,true);
  assert.equal(views.get('research').hidden,false);
  assert.equal(views.get('overview').hidden,true);
  assert.equal(navLinks.get('research').attributes['aria-current'],'page');
  assert.equal(activateWorkspace('filings',{views,navLinks,panel}).key,'filings');
  assert.equal(filings.open,true);
  assert.equal(navLinks.get('research').attributes['aria-current'],undefined);
  assert.equal(activateWorkspace('__proto__',{views,navLinks,panel}).key,'overview');
  assert.equal(views.get('overview').hidden,false);
});
