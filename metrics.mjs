export const metrics = {
  Revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
  'Cost of Revenue': ['CostOfRevenue', 'CostOfGoodsAndServicesSold'],
  'Gross Profit': ['GrossProfit'],
  'Operating Income': ['OperatingIncomeLoss'],
  'Net Income': ['NetIncomeLoss'],
  'Basic EPS': ['EarningsPerShareBasic'],
  'Diluted EPS': ['EarningsPerShareDiluted'],
  'Diluted Weighted Average Shares': ['WeightedAverageNumberOfDilutedSharesOutstanding'],
  'R&D Expense': ['ResearchAndDevelopmentExpense'],
  'SG&A Expense': ['SellingGeneralAndAdministrativeExpense'],
  'Income Before Tax': ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  'Income Tax Expense': ['IncomeTaxExpenseBenefit'],
  'Interest Expense': ['InterestExpenseNonOperating', 'InterestAndDebtExpense'],
  'Interest Income': ['InvestmentIncomeInterest'],
  'Current Assets': ['AssetsCurrent'],
  'Current Liabilities': ['LiabilitiesCurrent'],
  'Accounts Receivable': ['AccountsReceivableNetCurrent'],
  'Inventory': ['InventoryNet'],
  'Accounts Payable': ['AccountsPayableCurrent'],
  'Cash and Cash Equivalents': ['CashAndCashEquivalentsAtCarryingValue'],
  'Short-Term Investments': ['ShortTermInvestments', 'MarketableSecuritiesCurrent'],
  // Reviewed-only components. Generic XBRL tags are intentionally not inferred.
  'Marketable Debt Securities': [],
  'Marketable Equity Securities': [],
  'Total Assets': ['Assets'],
  'Total Liabilities': ['Liabilities'],
  'Shareholders’ Equity': ['StockholdersEquity'],
  'Short-Term Debt': ['ShortTermBorrowings', 'LongTermDebtCurrent'],
  'Current Debt (Total)': [],
  'Current Portion of Long-Term Debt': ['LongTermDebtCurrent'],
  'Long-Term Debt': ['LongTermDebtNoncurrent'],
  'Preferred Equity': ['PreferredStockValue'],
  'Noncontrolling Interest': ['MinorityInterest'],
  'Shares Outstanding': ['dei:EntityCommonStockSharesOutstanding', 'CommonStockSharesOutstanding'],
  'Operating Cash Flow': ['NetCashProvidedByUsedInOperatingActivities'],
  'Capital Expenditures': ['PaymentsToAcquireProductiveAssets', 'PaymentsToAcquirePropertyPlantAndEquipment'],
  'Stock-Based Compensation': ['ShareBasedCompensation'],
  'Depreciation and Amortization': ['DepreciationDepletionAndAmortization', 'DepreciationDepletionAndAmortizationPropertyPlantAndEquipment'],
  'Share Repurchases': ['PaymentsForRepurchaseOfCommonStock'],
  'Share Issuance': ['ProceedsFromIssuanceOfCommonStock'],
  'Acquisitions': ['PaymentsToAcquireBusinessesNetOfCashAcquired'],
  'Debt Issuance': ['ProceedsFromIssuanceOfLongTermDebt'],
  'Debt Repayment': ['RepaymentsOfLongTermDebt'],
  'Dividends Paid': ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock']
};
export function normalize(facts) {
  const rows = [];
  for (const [metric, tags] of Object.entries(metrics)) {
    const values = new Map();
    for (const tag of tags) {
      const unit = metric.endsWith('EPS') ? 'USD/shares' : metric.endsWith('Shares') || metric === 'Shares Outstanding' ? 'shares' : 'USD';
      const candidates = new Map();
      for (const fact of facts[tag]?.[unit] ?? []) {
        const key = JSON.stringify([fact.start ?? null, fact.end]);
        const existing = candidates.get(key);
        if (existing && existing.val !== fact.val) candidates.set(key, {conflict:true});
        else if (!existing) candidates.set(key, fact);
      }
      for (const [key, fact] of candidates) {
        if (!values.has(key)) values.set(key, {fact, tag, unit});
      }
    }
    for (const {fact, tag, unit} of values.values()) {
      if (!fact.conflict) rows.push({metric, tag, unit, period_start:fact.start ?? null, period_end:fact.end, value:fact.val});
    }
  }
  return rows;
}
