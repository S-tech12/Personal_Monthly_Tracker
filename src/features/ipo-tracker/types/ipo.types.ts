export type IpoStatus = 'applied' | 'allotted' | 'partly_allotted' | 'not_allotted' | 'listed' | 'sold';

export interface Account {
  id: string;
  _id?: string;
  nickname: string;
  brokerName: string;
  balance: number;
  pendingProceeds?: number;
  lastVerifiedAt?: string; // ISO date string
}

export interface AccountWithDerived extends Account {
  blockedAmount: number;
  freeAmount: number;
  pendingProceeds: number;
  activeIpoCount: number;
}

export interface IpoApplication {
  id: string;
  ipoName: string;
  accountId: string;
  amountBlocked: number;
  lots: number;
  appliedLots?: number;
  sharesPerLot?: number;
  pricePerShare?: number;
  appliedAmount?: number;
  allottedLots?: number | null;
  allottedAmount?: number;
  releasedAmount?: number;
  appliedDate: string; // YYYY-MM-DD
  resultDate?: string; // YYYY-MM-DD (Result / Allotment Date)
  allotmentDate: string; // YYYY-MM-DD
  refundDate: string; // YYYY-MM-DD
  status: IpoStatus;
  listingDate?: string;
  notes?: string;
}

export interface UpcomingIpo {
  id: string;
  _id?: string;
  companyName: string;
  priceBand: string;
  shares: number;
  openingDate: string; // YYYY-MM-DD
  closingDate: string; // YYYY-MM-DD
  resultDate: string; // YYYY-MM-DD (Allotment)
  listingDate: string; // YYYY-MM-DD
  status?: 'upcoming' | 'open' | 'closed' | 'allotted' | 'listed';
  createdAt?: string;
}

export interface MarketUpcomingIpo {
  id: string;
  slug: string;
  symbol?: string;
  companyName: string;
  ipoType: string;
  openingDate: string | null;
  closingDate: string | null;
  listingDate: string | null;
  priceBand: string | null;
  lotSize: number | null;
  minAmount: number | null;
  issueSize: string | null;
  status: string;
}

export interface MarketUpcomingIposResponse {
  startDate: string;
  endDate: string;
  effectiveStatus?: string;
  planNotice?: string | null;
  totalCount: number;
  pagesFetched: number;
  totalPages: number;
  truncatedByLimit: boolean;
  rateLimited: boolean;
  cached: boolean;
  stale?: boolean;
  fetchedAt: string;
  ipos: MarketUpcomingIpo[];
}

export interface AddUpcomingIpoPayload {
  companyName: string;
  priceBand: string;
  shares: number;
  openingDate: string;
  closingDate: string;
  resultDate: string;
  listingDate: string;
}

export interface IpoGroup {
  ipoName: string;
  totalBlocked: number;
  totalLots: number;
  applicationCount: number;
  statusBreakdown: Record<IpoStatus, number>;
  applications: (IpoApplication & { accountNickname?: string; brokerName?: string })[];
  allotmentDate: string;
  refundDate: string;
  primaryStatus: IpoStatus;
}

export interface ApplicationSectionAccount {
  id: string;
  accountNickname: string;
  brokerName: string;
  lots: number;
  appliedLots?: number;
  allottedLots?: number | null;
  amountBlocked: number;
  appliedAmount?: number;
  status: IpoStatus;
}

export interface ApplicationSectionGroup {
  companyName: string;
  date: string;
  totalLots: number;
  accounts: ApplicationSectionAccount[];
}

export interface IpoSummaryStats {
  totalBalance: number;
  totalBlocked: number;
  totalFree: number;
  totalPendingProceeds?: number;
  activeApplicationsCount: number;
  needsActionCount: number;
  totalAccounts: number;
  verifiedTodayCount: number;
}

export interface ApplyIpoPayload {
  ipoId?: string;
  ipoName: string;
  entries?: { accountId: string; lots: number }[];
  sharesPerLot?: number;
  pricePerShare?: number;
  accountIds: string[];
  amountPerAccount: number;
  lots: number;
  appliedDate: string;
  allotmentDate: string;
  resultDate?: string;
  refundDate: string;
  notes?: string;
}

export interface VoiceCommandParseResult {
  intent: 'apply_ipo' | 'update_result' | 'query_blocked' | 'query_free_balance' | 'unknown';
  rawTranscript: string;
  confirmationMessage?: string;
  queryAnswer?: string;
  payload?: {
    ipoName?: string;
    accountId?: string;
    accountNickname?: string;
    amount?: number;
    status?: IpoStatus;
  };
}

export interface StockHolding {
  id: string;
  _id?: string;
  accountId: string;
  stockName: string;
  symbol?: string;
  exchange?: 'NSE' | 'BSE' | '';
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  latestPriceDate?: string | null;
  investedAmount: number;
  currentValue: number;
  status: 'holding' | 'sold';
  purchaseDate?: string;
  notes?: string;
  createdAt?: string;
}

export interface StockAccountSummary extends Account {
  totalInvested: number;
  totalReturns: number;
  netProfit: number;
  profitPct: number;
  holdingsCount: number;
  holdings: StockHolding[];
}

export interface AddStockHoldingPayload {
  accountId: string;
  stockName: string;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  status?: 'holding' | 'sold';
  date?: string;
  notes?: string;
}

export interface UpdateTodayPricesResult {
  date: string;
  previousDate?: string;
  usedPreviousDay?: boolean;
  missingTodayData?: boolean;
  isWeekend: boolean;
  totalStocks: number;
  updated: {
    stockName: string;
    symbol: string;
    exchange: string;
    date: string;
    close: number;
  }[];
  failed: {
    stockName: string;
    symbol: string;
    exchange: string;
    code: string;
    reason: string;
  }[];
  skipped: {
    stockName: string;
    symbol: string;
    exchange: string;
    code: string;
    reason: string;
  }[];
  dailyReturn?: {
    id: string;
    date: string;
    totalInvested: number;
    totalReturns: number;
    oneDayReturns: number;
  } | null;
  message: string;
  accountDetail: StockAccountSummary;
}

export interface StockTransactionPayload {
  accountId: string;
  action: 'withdraw' | 'add';
  companyName: string;
  shares: number;
  price: number;
  date?: string;
}

export interface DailyReturnEntryInput {
  accountId: string;
  totalInvested: number;
  totalReturns: number;
  oneDayReturns: number;
}

export interface DailyReturnEntry extends DailyReturnEntryInput {
  id: string;
  date: string;
}

export interface DailyReturnRow {
  date: string;
  totalInvested: number;
  totalReturns: number;
  oneDayReturns: number;
  returnPct: number;
}

export interface DailyReturnsWeekData {
  weekStart: string;
  today: string;
  weekGainLoss: number;
  rows: DailyReturnRow[];
}

export interface DailyReturnsHistoryData {
  rows: DailyReturnRow[];
  summary: {
    latestInvested: number;
    latestTotalReturn: number;
    latestTotalReturnPct: number;
    bestDay: { date: string; oneDayReturns: number } | null;
  };
}

export interface MonthlyReportRow {
  month: string;
  monthLabel: string;
  boughtCompanies: number;
  boughtInvested: number;
  withdrawnReceived: number;
  realisedProfit: number;
  holdingReturns: number;
  totalProfitTillDate: number;
  monthlyPL: number;
  status: 'PROFIT' | 'LOSS' | 'FLAT';
  hasActivity: boolean;
}

export interface MonthlyReportData {
  range: {
    fromMonth: string;
    toMonth: string;
    earliestMonth: string;
    currentMonth: string;
  };
  accountName: string;
  accounts: Array<{ id: string; nickname: string; brokerName: string }>;
  months: MonthlyReportRow[];
  summary: {
    profitMonths: number;
    totalMonths: number;
    totalProfitTillDate: number;
    bestMonth: { month: string; monthLabel: string; monthlyPL: number } | null;
    worstMonth: { month: string; monthLabel: string; monthlyPL: number } | null;
    totalWithdrawn: number;
    totalRealisedProfit: number;
  };
}

export interface FinalStatementAccountRow {
  accountId: string;
  accountName: string;
  brokerName: string;
  isCashAccount: boolean;
  amountInBank: number;
  pendingProceeds: number;
  investedInStock: number;
  profitLoss: number;
  finalAmount: number;
  hasMissingCurrentPrice: boolean;
}

export interface FinalStatementData {
  asOn: string;
  includeCash: boolean;
  hasCashAccounts: boolean;
  rows: FinalStatementAccountRow[];
  totals: {
    amountInBank: number;
    pendingProceeds: number;
    investedInStock: number;
    profitLoss: number;
    finalAmount: number;
  };
}

export interface StockSaleChargesBreakdown {
  brokerage: number;
  stt: number;
  dpCharges: number;
  exchangeCharges: number;
  tax: number;
}

export interface StockSaleAllocation {
  holdingId: string;
  quantity: number;
  buyPrice: number;
  costAmount: number;
  purchaseDate: string;
}

export interface StockSaleWithdrawal {
  _id: string;
  amount: number;
  date: string;
  notes?: string;
  withdrawnAt: string;
}

export interface StockSale {
  id: string;
  _id?: string;
  accountId: string;
  accountName: string;
  brokerName: string;
  companyName: string;
  sharesSold: number;
  sellPrice: number;
  grossAmount: number;
  chargesBreakdown: StockSaleChargesBreakdown;
  totalCharges: number;
  netReceivable: number;
  costOfShares: number;
  realisedPL: number;
  realisedPLPct: number;
  saleDate: string;
  holdingDays: number;
  termType: 'Long term' | 'Short term';
  allocationMethod: 'fifo' | 'specific';
  allocations: StockSaleAllocation[];
  withdrawnAmount: number;
  pendingAmount: number;
  pendingDays: number;
  status: 'pending' | 'partly_withdrawn' | 'withdrawn';
  withdrawals: StockSaleWithdrawal[];
  notes?: string;
  warnings?: string[];
  isLegacyMigrated?: boolean;
}

export interface StockSaleListResponse {
  items: StockSale[];
  summary: {
    pendingProceeds: number;
    withdrawnSoFar: number;
    totalRealisedPL: number;
    pendingCount: number;
    totalCount: number;
  };
  totals: {
    sharesSold: number;
    grossAmount: number;
    totalCharges: number;
    netReceivable: number;
    costOfShares: number;
    realisedPL: number;
    pendingAmount: number;
    withdrawnAmount: number;
  };
}

export interface CreateStockSalePayload {
  accountId: string;
  companyName: string;
  sharesSold: number;
  sellPrice: number;
  saleDate: string;
  totalCharges?: number;
  chargesBreakdown?: Partial<StockSaleChargesBreakdown>;
  netAmountReceived?: number;
  allocationMethod?: 'fifo' | 'specific';
  specificAllocations?: { holdingId: string; quantity: number }[];
  notes?: string;
}

export interface AccountLedgerEntry {
  id: string;
  accountId: string;
  ipoName: string;
  type: string;
  amount: number;
  lots: number;
  note: string;
  entryDate: string;
}

export interface ProfitLossSoldRow {
  rowKey: string;
  company: string;
  accountId: string;
  accountName: string;
  sharesSold: number;
  cost: number;
  netReceived: number;
  charges: number;
  realisedPL: number;
  realisedPLPct: number;
  holdingDays: number;
  sales: {
    id: string;
    saleDate: string;
    sharesSold: number;
    sellPrice: number;
    netReceivable: number;
    costOfShares: number;
    charges: number;
    realisedPL: number;
    holdingDays: number;
  }[];
}

export interface ProfitLossHoldingRow {
  rowKey: string;
  company: string;
  accountId: string;
  accountName: string;
  quantity: number;
  avgBuyPrice: number;
  currentPrice: number;
  priceAsOf: string | null;
  priceMissing: boolean;
  invested: number;
  currentValue: number;
  unrealisedPL: number;
  unrealisedPLPct: number;
}

export interface ProfitLossSummaryData {
  filters: {
    period: string;
    from: string;
    to: string;
    isAllTime: boolean;
    accountId: string;
    accountLabel: string;
    company: string;
    companyLabel: string;
    mode: 'A' | 'B';
  };
  availableCompanies: string[];
  banner: {
    result: 'PROFIT' | 'LOSS' | 'BREAK_EVEN';
    overallPL: number;
    returnPct: number | null;
    costBasis: number;
  };
  cards: {
    realisedPL: number;
    currentPL: number;
    overallPL: number;
    numberOfSales: number;
    companiesHeldCount: number;
    totalCharges: number;
    winnersCount: number;
    losersCount: number;
  };
  soldShares: {
    rows: ProfitLossSoldRow[];
    totals: {
      sharesSold: number;
      cost: number;
      netReceived: number;
      charges: number;
      realisedPL: number;
      realisedPLPct: number;
    };
  };
  currentHoldings: {
    rows: ProfitLossHoldingRow[];
    totals: {
      quantity: number;
      invested: number;
      currentValue: number;
      unrealisedPL: number;
      unrealisedPLPct: number;
    };
  };
  highlights: {
    bestCompany: { company: string; overallPL: number } | null;
    worstCompany: { company: string; overallPL: number } | null;
    bestSale: { company: string; saleDate: string; realisedPL: number } | null;
    worstSale: { company: string; saleDate: string; realisedPL: number } | null;
  };
  monthlyRealisedChart: { month: string; monthLabel: string; realisedPL: number }[];
  warnings: {
    missingPriceCompanies: string[];
    salesWithoutDate: {
      holdingId: string;
      company: string;
      accountName: string;
      sharesSold: number;
      netReceivable: number;
      realisedPL: number;
    }[];
  };
}

