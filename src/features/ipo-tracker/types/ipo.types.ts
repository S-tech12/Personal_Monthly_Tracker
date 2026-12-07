export type IpoStatus = 'applied' | 'allotted' | 'partly_allotted' | 'not_allotted' | 'listed' | 'sold';

export interface Account {
  id: string;
  _id?: string;
  nickname: string;
  brokerName: string;
  balance: number;
  lastVerifiedAt?: string; // ISO date string
}

export interface AccountWithDerived extends Account {
  blockedAmount: number;
  freeAmount: number;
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
  quantity: number;
  buyPrice: number;
  currentPrice: number;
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
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  status?: 'holding' | 'sold';
  date?: string;
  notes?: string;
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
    investedInStock: number;
    profitLoss: number;
    finalAmount: number;
  };
}

