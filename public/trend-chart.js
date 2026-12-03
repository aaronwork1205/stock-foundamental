import {colorFor,timeLabel} from './desk-model.mjs';
import { chartData } from './chart-data.mjs';

function formatted(value,unit,format) {
  if (value==null || !Number.isFinite(Number(value))) return 'N/A';
  if (unit==='%' || unit==='pp' || unit==='index') return Number(value).toLocaleString('en-US',{maximumFractionDigits:2})+(unit==='%'?'%':unit==='pp'?' pp':'');
  return format(value,unit);
}
function signed(value,unit,format) {
  return value==null ? 'N/A' : (value>0?'+':'')+formatted(value,unit,format);
}
function sourceFacts(row) { return row?.inputs?.length ? row.inputs.flatMap(sourceFacts) : row ? [row] : []; }

export function renderTrendChart(parent,rows,{element,format,link,state,set,initialMetrics=['Revenue','Net Income','Free Cash Flow']}) {
  const section=element('section',null,parent);
  section.className='trend-panel';section.id='trends';
  element('small','OPERATING PERFORMANCE',section).className='kicker';
  element('h2','Financial trends',section);
  const options=new Map(rows.filter(row=>row.period_end).map(row=>[row.metric,row.unit]));
  if (!options.size) {element('p','Financial data is not available yet.',section);return;}
  const controls=element('div',null,section);controls.className='chart-controls';
  const frequency=element('select',null,element('label','Frequency ',controls));
  for (const [key,label] of [['quarterly','Quarterly'],['annual','Annual'],['ttm','Trailing twelve months']]) element('option',label,frequency).value=key;
  if(state){frequency.value=state.basis;frequency.parentElement.hidden=true;}
  const mode=element('select',null,element('label','Display ',controls));
  for (const [key,label] of [['value','Absolute value'],['change','Absolute change'],['qoq','Period growth'],['yoy','Year-over-year growth'],
    ['qoq_acceleration','Period growth acceleration'],['yoy_acceleration','YoY growth acceleration'],['indexed','Indexed to 100']]) element('option',label,mode).value=key;
  const type=element('select',null,element('label','Chart ',controls));
  for (const [key,label] of [['bar','Grouped bars'],['line','Lines']]) element('option',label,type).value=key;
  const rangeSelect=element('select',null,element('label','Periods ',controls));
  for (const count of [4,8,12,16,20,'all']) element('option',count==='all'?'All':String(count),rangeSelect).value=count;
  rangeSelect.value=state?.range||'8';if(state?.chartMode)mode.value=state.chartMode;if(state?.chartType)type.value=state.chartType;
  const choices=element('details',null,controls);const summary=element('summary','Metrics',choices);
  const fields=element('div',null,choices);fields.className='chart-metrics';
  const saved=state?.chartMetrics?.split('|').filter(s=>options.has(s)).slice(0,4);
  const selected=new Set(saved?.length?saved:initialMetrics.filter(metric=>options.has(metric)));
  if (!selected.size) selected.add(options.keys().next().value);
  const boxes=[];
  const legend=element('div',null,section);legend.className='chart-legend';
  const scroll=element('div',null,section);scroll.className='chart-scroll';
  const detail=element('div',null,section);detail.className='chart-detail';
  const help='Inspect a bar or point for value, growth and acceleration. Click to pin; Escape to clear.';

  for (const [metric,unit] of options) {
    const label=element('label',null,fields);const input=element('input',null,label);input.type='checkbox';label.append(metric);
    boxes.push({metric,unit,input});
    input.addEventListener('change',()=>{if(input.checked)selected.add(metric);else selected.delete(metric);if(state)set('chartMetrics',[...selected].join('|'));render();});
  }
  function render() {
    if(state){set('range',rangeSelect.value);set('chartMode',mode.value);set('chartType',type.value);}
    let pinned=null;
    scroll.replaceChildren();legend.replaceChildren();detail.textContent=help;
    const normalized=['qoq','yoy','qoq_acceleration','yoy_acceleration','indexed'].includes(mode.value);
    const first=[...selected][0];
    if (!normalized && first) for (const metric of selected) if (options.get(metric)!==options.get(first)) selected.delete(metric);
    const metrics=[...selected];const colors=metrics.map(colorFor);summary.textContent=`Metrics (${metrics.length}/4)`;
    for (const box of boxes) {
      box.input.checked=selected.has(box.metric);
      box.input.disabled=!box.input.checked && (metrics.length>=4 || (!normalized && first && box.unit!==options.get(first)));
    }
    if (!metrics.length) {element('p','Select at least one metric.',scroll);return;}
    const dataset=chartData(rows,{frequency:frequency.value,mode:mode.value,
      range:rangeSelect.value==='all'?'all':Number(rangeSelect.value),metrics});
    const unit=dataset.unit || options.get(metrics[0]);
    const values=dataset.series.flatMap(series=>series.points).filter(point=>point.value!=null).map(point=>point.value);
    if (!values.length) {element('p','No comparable values are available for this selection.',scroll);return;}
    let high=Math.max(0,...values), low=Math.min(0,...values);
    if (high===low) high=low+1;
    const rough=(high-low)/4,power=10**Math.floor(Math.log10(rough)),raw=rough/power;const step=([1,2,2.5,3,4,5,10].find(s=>s>=raw)||10)*power;
    high=Math.ceil(high/step)*step;low=Math.floor(low/step)*step;
    const span=high-low,zero=100*high/span,ticks=Math.max(1,Math.round(span/step));
    dataset.series.forEach((series,i)=>{const item=element('span',series.metric,legend);item.style.borderColor=colors[i];});
    element('small',`${mode.options[mode.selectedIndex].text} · ${unit} · Fiscal period end`,legend);
    let active=null;
    function show(point,metric,mark) {
      if(pinned && pinned!==mark)return;
      active?.classList.remove('active');active=mark;mark.classList.add('active');
      const plot=mark.closest('.chart-plot,.trend-line-chart');
      for (const peer of plot.querySelectorAll('[data-series]')) peer.classList.toggle('series-active',peer.dataset.series===metric);
      plot.classList.add('has-active');
      detail.replaceChildren();
      element('strong',`${metric} · ${point.date} · ${formatted(point.value,unit,format)}`,detail);
      element('span',`Underlying amount · ${formatted(Number(point.row.value),point.row.unit,format)}`,detail);
      element('span',`Change: ${signed(point.change,point.row.unit,format)}`,detail);
      element('span',`Period growth: ${signed(point.qoq,'%',format)}`,detail);
      element('span',`YoY growth: ${signed(point.yoy,'%',format)}`,detail);
      element('span',`Growth acceleration · ${signed(mode.value.startsWith('yoy')?point.yearAcceleration:point.acceleration,'pp',format)}`,detail);
      element('span',point.row.inputs?'Derived':point.row.data_status || 'Reported',detail);
      const seen=new Set();
      for (const input of point.inputs) for (const source of sourceFacts(input)) {
        if (source?.url && !seen.has(source.url)) {seen.add(source.url);link(detail,'Source',source.url);}
      }
    }
    function events(mark,point,metric) {
      mark.addEventListener('pointerenter',()=>show(point,metric,mark));
      mark.addEventListener('focus',()=>show(point,metric,mark));
      function pin(){pinned=pinned===mark?null:mark;show(point,metric,mark);}
      mark.addEventListener('click',pin);
      mark.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=null;reset();}else if((e.key==='Enter'||e.key===' ') && mark.tagName?.toLowerCase()!=='button'){e.preventDefault();pin();}});
      function reset() {
        if (pinned||active!==mark) return;
        const plot=mark.closest('.chart-plot,.trend-line-chart');
        mark.classList.remove('active');
        plot.classList.remove('has-active');
        for (const peer of plot.querySelectorAll('.series-active')) peer.classList.remove('series-active');
        detail.textContent=help;active=null;
      }
      mark.addEventListener('pointerleave',()=>{if(document.activeElement!==mark)reset();});
      mark.addEventListener('blur',()=>{if(!mark.matches(':hover'))reset();});
    }
    scroll.classList.toggle('line-mode',type.value==='line');
    if (type.value==='line') {
      const ns='http://www.w3.org/2000/svg';
      const svg=(name,attributes,parentNode)=>{
        const node=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
        parentNode.append(node);return node;
      };
      const width=Math.max(570,dataset.periods.length*39);
      const chart=svg('svg',{viewBox:`0 0 ${width} 260`,class:'trend-line-chart',role:'group','aria-label':'Financial trends'},scroll);
      chart.style.minWidth=dataset.periods.length>12?width+'px':'0';
      const start=Date.parse(dataset.periods[0]),elapsed=Date.parse(dataset.periods.at(-1))-start;
      const x=index=>70+(width-100)*(elapsed?(Date.parse(dataset.periods[index])-start)/elapsed:.5);
      const y=value=>20+190*(high-value)/span;
      for(let i=0;i<=ticks;i++) {
        const value=high-i*span/ticks,axis=y(value);
        svg('line',{x1:70,x2:width-30,y1:axis,y2:axis,class:'line-grid'},chart);
        svg('text',{x:62,y:axis+4,'text-anchor':'end'},chart).textContent=formatted(value,unit,format);
      }
      dataset.periods.forEach((date,i)=>svg('text',{x:x(i),y:238,'text-anchor':'middle'},chart).textContent=timeLabel(date));
      dataset.series.forEach((series,i)=>{
        let previous=null;
        series.points.forEach((point,index)=>{
          if(point.value==null){previous=null;return;}
          const gap=previous ? (Date.parse(point.date)-Date.parse(previous.date))/86400000 : null;
          if(previous && gap<=(frequency.value==='annual'?380:125)) svg('line',{x1:x(previous.index),x2:x(index),y1:y(previous.value),y2:y(point.value),stroke:colors[i],class:'trend-series-line','data-series':series.metric},chart);
          const dot=svg('circle',{cx:x(index),cy:y(point.value),r:6,fill:colors[i],tabindex:0,class:'trend-series-dot','data-series':series.metric,
            'aria-label':`${series.metric}, ${point.date}, ${formatted(point.value,unit,format)}`},chart);
          svg('title',{},dot).textContent=`${series.metric} · ${point.date} · ${formatted(point.value,unit,format)}`;
          events(dot,point,series.metric);previous={index,value:point.value,date:point.date};
        });
      });
      return;
    }
    const plot=element('div',null,scroll);plot.className='chart-plot';plot.style.minWidth=dataset.periods.length>8?dataset.periods.length* 43+'px':'0';
    for(let i=0;i<=ticks;i++) {
      const tick=element('div',null,plot);tick.className='chart-tick';tick.style.top=(i*100/ticks)+'%';
      element('span',formatted(high-i*span/ticks,unit,format),tick);
    }
    const zeroLine=element('div',null,plot);zeroLine.className='chart-zero';zeroLine.style.top=zero+'%';
    dataset.periods.forEach((date,index)=>{
      if(index>0&&(Date.parse(date)-Date.parse(dataset.periods[index-1]))/864e5>(frequency.value==='annual'?380:125)){const gap=element('div','⋯',plot);gap.className='period-gap';gap.title='One or more fiscal periods unavailable';gap.setAttribute('aria-label',gap.title);}const group=element('div',null,plot);group.className='chart-group';
      const cluster=element('div',null,group);cluster.className='chart-cluster';
      element('small',timeLabel(date),group).className='chart-date';
      dataset.series.forEach((series,i)=>{
        const track=element('div',null,cluster);track.className='chart-track';
        const point=series.points[index];if(point.value==null)return;
        const bar=element('button',null,track);bar.type='button';bar.className='chart-bar';bar.dataset.series=series.metric;
        bar.style.background=colors[i];bar.style.height=`max(3px, ${100*Math.abs(point.value)/span}%)`;
        if(point.value>=0)bar.style.bottom=(100-zero)+'%';else bar.style.top=zero+'%';
        bar.setAttribute('aria-label',`${series.metric}, ${date}, ${formatted(point.value,unit,format)}`);
        const label=element('span',null,bar);label.className='chart-value';label.setAttribute('aria-hidden','true');
        element('strong',formatted(point.value,unit,format),label);
        const arrow=value=>value==null?'':value>0?'↑ ':value<0?'↓ ':'→ ';
        const yearly=mode.value.startsWith('yoy')||frequency.value==='annual',growth=yearly?point.yoy:point.qoq,accel=yearly?point.yearAcceleration:point.acceleration;
        element('span',`${yearly?'YoY':'QoQ'} ${arrow(growth)}${signed(growth,'%',format)}`,label);
        element('span',`Accel. ${arrow(accel)}${signed(accel,'pp',format)}`,label);
        events(bar,point,series.metric);
      });
    });
  }
  for (const control of [frequency,mode,type,rangeSelect]) control.addEventListener('change',render);
  element('small','Growth requires comparable positive prior values. Indexed values use the first displayed period as 100.',section);
  render();
}
