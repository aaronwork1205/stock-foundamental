function finite(value, name) {
  const result=Number(value);
  if (value === null || value === '' || !Number.isFinite(result)) throw new RangeError(`${name} must be a number.`);
  return result;
}

export function discountedCashFlow(input) {
  const model=input.model;
  if (!['fcfe','fcff'].includes(model)) throw new RangeError('Choose FCFE or FCFF.');
  const method=input.cashFlowMethod || 'direct';
  if (!['direct','operating'].includes(method) || (method==='operating' && model!=='fcff')) throw new RangeError('Choose a valid cash flow method.');
  let startingCashFlow;
  let operatingAssumptions=null;
  if (method==='operating') {
    const revenue=finite(input.startingRevenue,'Starting revenue');
    const operatingMargin=finite(input.operatingMargin,'Operating margin');
    const taxRate=finite(input.taxRate,'Tax rate');
    const reinvestmentRate=finite(input.reinvestmentRate,'Reinvestment rate');
    if (revenue<=0 || operatingMargin<=0 || operatingMargin>1 || taxRate<0 || taxRate>=1 || reinvestmentRate<0 || reinvestmentRate>=1) {
      throw new RangeError('Check revenue, operating margin, tax rate and reinvestment rate.');
    }
    startingCashFlow=revenue*operatingMargin*(1-taxRate)*(1-reinvestmentRate);
    operatingAssumptions={revenue,operatingMargin,taxRate,reinvestmentRate};
  } else startingCashFlow=finite(input.startingCashFlow,'Starting cash flow');
  const growth=finite(input.growth,'Growth rate');
  const discount=finite(input.discount,'Discount rate');
  const terminalGrowth=finite(input.terminalGrowth,'Terminal growth rate');
  const years=finite(input.years,'Forecast years');
  const shares=finite(input.shares,'Shares outstanding');
  const netCash=model==='fcff' ? finite(input.netCash,'Cash less debt') : 0;
  if (startingCashFlow<=0 || shares<=0 || growth<=-1 || terminalGrowth<=-1 || discount<=0 || terminalGrowth>=discount ||
      !Number.isInteger(years) || years<1 || years>30 || growth>3 || discount>2 || terminalGrowth>1) {
    throw new RangeError('Check the inputs: cash flow and shares must be positive, and discount rate must exceed terminal growth.');
  }
  const forecast=[];
  for (let year=1;year<=years;year++) {
    const cashFlow=startingCashFlow*(1+growth)**year;
    forecast.push({year,cashFlow,presentValue:cashFlow/(1+discount)**year});
  }
  const terminalValue=forecast.at(-1).cashFlow*(1+terminalGrowth)/(discount-terminalGrowth);
  const terminalPresentValue=terminalValue/(1+discount)**years;
  const businessValue=forecast.reduce((sum,item)=>sum+item.presentValue,0)+terminalPresentValue;
  const equityValue=businessValue+netCash;
  const perShare=equityValue/shares;
  if (![terminalValue,terminalPresentValue,businessValue,equityValue,perShare].every(Number.isFinite)) throw new RangeError('Inputs exceed the supported range.');
  return {model,forecast,terminalValue,terminalPresentValue,businessValue,equityValue,perShare,
    assumptions:{startingCashFlow,cashFlowMethod:method,operatingAssumptions,growth,discount,terminalGrowth,years,shares,netCash},
    formula:model==='fcff' ? (method==='operating' ? 'FCFF = revenue × operating margin × (1 − tax rate) × (1 − reinvestment rate). Discount at WACC, add cash less debt and divide by shares.' : 'Discount FCFF at WACC, then add cash less debt and divide by shares.') :
      'Discount FCFE at the cost of equity and divide by shares.'};
}

export function reverseDiscountedCashFlow(input, targetPrice) {
  const target=finite(targetPrice,'Target price');
  if (target<=0) throw new RangeError('Target price must be positive.');
  let low=-0.90, high=3;
  const at=rate=>discountedCashFlow({...input,growth:rate}).perShare;
  if (target<at(low) || target>at(high)) return {growth:null,reason:'No solution in the supported growth range (−90% to 300%).'};
  for (let i=0;i<80;i++) {
    const middle=(low+high)/2;
    if (at(middle)<target) low=middle;
    else high=middle;
  }
  const growth=(low+high)/2;
  return {growth,targetPrice:target,model:discountedCashFlow({...input,growth})};
}

export function earningsAttribution(startPrice,endPrice,startEps,endEps) {
  const [p0,p1,e0,e1]=[startPrice,endPrice,startEps,endEps].map((value,index)=>finite(value,['Starting price','Ending price','Starting EPS','Ending EPS'][index]));
  if ([p0,p1,e0,e1].some(value=>value<=0)) return {priceReturn:null,reason:'Both prices and EPS values must be positive.'};
  const earnings=Math.log(e1/e0);
  const multiple=Math.log((p1/e1)/(p0/e0));
  return {priceReturn:p1/p0-1,logPriceReturn:Math.log(p1/p0),logEarnings:earnings,logMultiple:multiple,
    explanation:'Log decomposition of price return. Dividends are excluded and the split basis must match.'};
}
