const routes=Object.freeze({
  overview:'overview',trends:'overview',fundamentals:'fundamentals',statements:'statements',
  valuation:'valuation',dcf:'valuation',market:'market',macro:'market',benchmark:'market',
  research:'research',business:'research',expectations:'research',insiders:'research',
  peers:'research',screener:'research',portfolio:'research',backtest:'research',filings:'filings'
});

export function activateWorkspace(anchor,{views,navLinks,panel}) {
  const known=Object.hasOwn(routes,anchor);
  const key=known ? routes[anchor] : 'overview';
  for (const [name,section] of views) section.hidden=name!==key;
  for (const [name,item] of navLinks) {
    if (name===key) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  const target=panel.querySelector('#'+(known ? anchor : key));
  if (target?.tagName==='DETAILS') target.open=true;
  return {key,target};
}
