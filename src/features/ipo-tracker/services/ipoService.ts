import type {
  Account,
  AccountWithDerived,
  IpoApplication,
  IpoGroup,
  IpoStatus,
  IpoSummaryStats,
  ApplyIpoPayload,
  ApplicationSectionGroup,
  UpcomingIpo,
  MarketUpcomingIposResponse,
  AddUpcomingIpoPayload,
  StockAccountSummary,
  StockHolding,
  AddStockHoldingPayload,
  UpdateTodayPricesResult,
  StockTransactionPayload,
  DailyReturnEntryInput,
  DailyReturnEntry,
  DailyReturnsWeekData,
  DailyReturnsHistoryData,
  MonthlyReportData,
  FinalStatementData,
  StockSale,
  StockSaleListResponse,
  CreateStockSalePayload,
  AccountLedgerEntry,
  ProfitLossSummaryData
} from '../types/ipo.types';
import { getTodayDateString, isDateTodayOrPassed, getDaysDifferenceFromToday } from '../utils/formatIpo';
import { API_URL } from '../../../services/apiConfig';

const STORAGE_KEY = 'voicespend_ipo_tracker_state_v2';
const today = getTodayDateString();

interface StoredState {
  accounts: Account[];
  applications: IpoApplication[];
  upcomingIpos?: UpcomingIpo[];
  lastParams: { lots: number; amount: number };
}

class IpoService {
  private state: StoredState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): StoredState {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          applications: Array.isArray(parsed.applications) ? parsed.applications : [],
          upcomingIpos: Array.isArray(parsed.upcomingIpos) ? parsed.upcomingIpos : [],
          lastParams: parsed.lastParams || { lots: 1, amount: 15000 }
        };
      }
    } catch (e) {
      console.warn('Failed to parse saved IPO state, starting clean', e);
    }

    const defaultState: StoredState = {
      accounts: [],
      applications: [],
      upcomingIpos: [],
      lastParams: { lots: 1, amount: 15000 }
    };
    this.saveState(defaultState);
    return defaultState;
  }

  private saveState(state: StoredState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Failed to save IPO state', e);
    }
  }

  // --- ACCOUNTS ---

  private notifyBalancesUpdated(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    }
  }

  public async getAccounts(): Promise<AccountWithDerived[]> {
    const response = await fetch(`${API_URL}/ipo/accounts`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });
    if (!response.ok) {
      throw new Error('Failed to fetch accounts');
    }
    const json = await response.json();
    const list = Array.isArray(json.data) ? json.data : [];
    const serverAccounts: AccountWithDerived[] = list.map((item: any) => ({
      id: item._id || item.id,
      nickname: item.nickname,
      brokerName: item.brokerName,
      balance: Number(item.totalBalance ?? item.balance) || 0,
      blockedAmount: Number(item.blockedAmount ?? item.blocked) || 0,
      freeAmount: Number(item.freeAmount) || 0,
      pendingProceeds: Number(item.pendingProceeds) || 0,
      activeIpoCount: Number(item.activeIpoCount) || 0,
      lastVerifiedAt: item.lastVerifiedAt
    }));
    this.state.accounts = serverAccounts.map(({ blockedAmount: _b, freeAmount: _f, pendingProceeds: _p, activeIpoCount: _c, ...acc }) => acc);
    this.saveState(this.state);
    return serverAccounts;
  }

  public async getAccountById(id: string): Promise<AccountWithDerived | null> {
    const accounts = await this.getAccounts();
    return accounts.find((a) => a.id === id) || null;
  }

  public async addAccount(data: Omit<Account, 'id'>): Promise<Account> {
    try {
      const response = await fetch(`${API_URL}/ipo/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          nickname: data.nickname.trim(),
          brokerName: data.brokerName.trim(),
          balance: Number(data.balance) || 0
        })
      });

      if (response.ok) {
        const json = await response.json();
        const serverAcc = json.data;
        const newAccount: Account = {
          id: serverAcc._id || serverAcc.id,
          nickname: serverAcc.nickname,
          brokerName: serverAcc.brokerName,
          balance: Number(serverAcc.balance) || 0,
          lastVerifiedAt: serverAcc.lastVerifiedAt || new Date().toISOString()
        };

        this.state.accounts.unshift(newAccount);
        this.saveState(this.state);
        return newAccount;
      }
    } catch (err) {
      console.warn('Backend API unavailable, saving to local store', err);
    }

    const newAccount: Account = {
      id: `acc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      nickname: data.nickname.trim(),
      brokerName: data.brokerName.trim(),
      balance: Number(data.balance) || 0,
      lastVerifiedAt: new Date().toISOString()
    };

    this.state.accounts.push(newAccount);
    this.saveState(this.state);
    return newAccount;
  }

  public async updateAccount(id: string, updates: Partial<Omit<Account, 'id'>>): Promise<Account> {
    try {
      await fetch(`${API_URL}/ipo/accounts/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updates)
      });
    } catch (err) {
      console.warn('Backend update failed, updating local state', err);
    }

    const index = this.state.accounts.findIndex((a) => a.id === id);
    if (index === -1) {
      throw new Error('Account not found');
    }

    this.state.accounts[index] = {
      ...this.state.accounts[index],
      ...updates
    };
    this.saveState(this.state);
    return this.state.accounts[index];
  }

  public async deleteAccount(id: string): Promise<boolean> {
    // Check if active applications exist
    const hasActive = this.state.applications.some(
      (app) => app.accountId === id && app.status === 'applied'
    );
    if (hasActive) {
      throw new Error('Cannot delete account with active IPO applications');
    }

    try {
      await fetch(`${API_URL}/ipo/accounts/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
    } catch (err) {
      console.warn('Backend delete failed, removing from local state', err);
    }

    this.state.accounts = this.state.accounts.filter((a) => a.id !== id);
    this.state.applications = this.state.applications.filter((a) => a.accountId !== id);
    this.saveState(this.state);
    return true;
  }

  // --- UPCOMING IPOS ---

  public async getMarketUpcomingIpos(options?: { refresh?: boolean }): Promise<MarketUpcomingIposResponse> {
    const qs = options?.refresh ? '?refresh=true' : '';
    const response = await fetch(`${API_URL}/ipo/upcoming/market${qs}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load upcoming IPOs from market feed');
    }
    return json.data;
  }

  public async getUpcomingIpos(): Promise<UpcomingIpo[]> {
    try {
      const response = await fetch(`${API_URL}/ipo/upcoming`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (Array.isArray(json.data)) {
          const serverIpos: UpcomingIpo[] = json.data.map((item: any) => ({
            id: item._id || item.id,
            companyName: item.companyName,
            priceBand: item.priceBand,
            shares: Number(item.shares) || 1,
            openingDate: item.openingDate,
            closingDate: item.closingDate,
            resultDate: item.resultDate,
            listingDate: item.listingDate,
            status: item.status || 'upcoming'
          }));
          this.state.upcomingIpos = serverIpos;
          this.saveState(this.state);
          return serverIpos;
        }
      }
    } catch (err) {
      // Local fallback
    }

    return (this.state.upcomingIpos || []).filter((item) => {
      const todayIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date());
      return item.status !== 'closed' && item.closingDate >= todayIst;
    });
  }

  public async updateUpcomingIpo(id: string, data: AddUpcomingIpoPayload): Promise<UpcomingIpo> {
    const response = await fetch(`${API_URL}/ipo/upcoming/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to update upcoming IPO');
    }
    const serverIpo = json.data;
    const updated: UpcomingIpo = {
      id: serverIpo._id || serverIpo.id,
      companyName: serverIpo.companyName,
      priceBand: serverIpo.priceBand,
      shares: Number(serverIpo.shares) || 1,
      openingDate: serverIpo.openingDate,
      closingDate: serverIpo.closingDate,
      resultDate: serverIpo.resultDate,
      listingDate: serverIpo.listingDate,
      status: serverIpo.status || 'upcoming'
    };
    if (this.state.upcomingIpos) {
      this.state.upcomingIpos = this.state.upcomingIpos.map((item) =>
        item.id === id ? updated : item
      );
      this.saveState(this.state);
    }
    return updated;
  }

  public async addUpcomingIpo(data: AddUpcomingIpoPayload): Promise<UpcomingIpo> {
    const response = await fetch(`${API_URL}/ipo/upcoming`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to add upcoming IPO');
    }
    const serverIpo = json.data;
    const newIpo: UpcomingIpo = {
      id: serverIpo._id || serverIpo.id,
      companyName: serverIpo.companyName,
      priceBand: serverIpo.priceBand,
      shares: Number(serverIpo.shares) || 1,
      openingDate: serverIpo.openingDate,
      closingDate: serverIpo.closingDate,
      resultDate: serverIpo.resultDate,
      listingDate: serverIpo.listingDate,
      status: serverIpo.status || 'upcoming'
    };
    if (!this.state.upcomingIpos) this.state.upcomingIpos = [];
    this.state.upcomingIpos.unshift(newIpo);
    this.saveState(this.state);
    return newIpo;
  }

  public async deleteUpcomingIpo(id: string): Promise<boolean> {
    try {
      await fetch(`${API_URL}/ipo/upcoming/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
    } catch (err) {
      console.warn('Backend delete upcoming IPO failed', err);
    }

    if (this.state.upcomingIpos) {
      this.state.upcomingIpos = this.state.upcomingIpos.filter((item) => item.id !== id);
      this.saveState(this.state);
    }
    return true;
  }

  // --- IPO APPLICATIONS ---

  public async getApplications(filter: IpoStatus | 'all' = 'all'): Promise<IpoApplication[]> {
    try {
      const response = await fetch(`${API_URL}/ipo/applications`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (Array.isArray(json.data)) {
          this.state.applications = json.data.map((item: any) => ({
            id: item._id || item.id,
            ipoName: item.ipoName,
            accountId: String(item.accountId?._id || item.accountId),
            amountBlocked: Number(item.amountBlocked) || 0,
            lots: Number(item.appliedLots ?? item.lots) || 1,
            appliedLots: Number(item.appliedLots ?? item.lots) || 1,
            sharesPerLot: Number(item.sharesPerLot) || 1,
            pricePerShare: Number(item.pricePerShare) || 0,
            appliedAmount:
              Number(item.appliedAmount) > 0
                ? Number(item.appliedAmount)
                : Number(item.amountBlocked) || 0,
            allottedLots:
              item.allottedLots !== null && item.allottedLots !== undefined
                ? Number(item.allottedLots)
                : null,
            allottedAmount: Number(item.allottedAmount) || 0,
            releasedAmount: Number(item.releasedAmount) || 0,
            appliedDate: item.appliedDate,
            resultDate: item.resultDate || item.allotmentDate,
            allotmentDate: item.allotmentDate,
            refundDate: item.refundDate,
            status: item.status,
            listingDate: item.listingDate,
            notes: item.notes
          }));
          this.saveState(this.state);
        }
      }
    } catch (err) {
      // Local fallback
    }

    if (filter === 'all') {
      return [...this.state.applications];
    }
    if (filter === 'allotted') {
      return this.state.applications.filter(
        (app) => app.status === 'allotted' || app.status === 'partly_allotted'
      );
    }
    return this.state.applications.filter((app) => app.status === filter);
  }

  public async getGroupedApplications(filter: IpoStatus | 'all' = 'all'): Promise<IpoGroup[]> {
    const accountsMap = new Map(this.state.accounts.map((a) => [a.id, a]));
    const apps = await this.getApplications(filter);

    // Group by ipoName
    const groupsMap = new Map<string, IpoApplication[]>();
    for (const app of apps) {
      const list = groupsMap.get(app.ipoName) || [];
      list.push(app);
      groupsMap.set(app.ipoName, list);
    }

    const groups: IpoGroup[] = [];

    for (const [ipoName, appList] of groupsMap.entries()) {
      const enrichedApps = appList.map((app) => ({
        ...app,
        accountNickname: accountsMap.get(app.accountId)?.nickname || 'Unknown Account',
        brokerName: accountsMap.get(app.accountId)?.brokerName || 'Broker'
      }));

      const totalBlocked = appList.reduce(
        (sum, app) => (app.status === 'applied' ? sum + app.amountBlocked : sum),
        0
      );
      const totalLots = appList.reduce((sum, app) => sum + app.lots, 0);

      const statusBreakdown: Record<IpoStatus, number> = {
        applied: 0,
        allotted: 0,
        partly_allotted: 0,
        not_allotted: 0,
        listed: 0,
        sold: 0
      };

      for (const app of appList) {
        statusBreakdown[app.status] = (statusBreakdown[app.status] || 0) + 1;
      }

      // Determine primary status for badge
      let primaryStatus: IpoStatus = 'applied';
      if (statusBreakdown.applied > 0) primaryStatus = 'applied';
      else if (statusBreakdown.allotted > 0) primaryStatus = 'allotted';
      else if (statusBreakdown.partly_allotted > 0) primaryStatus = 'partly_allotted';
      else if (statusBreakdown.listed > 0) primaryStatus = 'listed';
      else if (statusBreakdown.sold > 0) primaryStatus = 'sold';
      else if (statusBreakdown.not_allotted > 0) primaryStatus = 'not_allotted';

      groups.push({
        ipoName,
        totalBlocked,
        totalLots,
        applicationCount: appList.length,
        statusBreakdown,
        applications: enrichedApps,
        allotmentDate: appList[0]?.allotmentDate || today,
        refundDate: appList[0]?.refundDate || today,
        primaryStatus
      });
    }

    // Sort by recent appliedDate desc
    return groups.sort((a, b) => {
      const aDate = a.applications[0]?.appliedDate || '';
      const bDate = b.applications[0]?.appliedDate || '';
      return bDate.localeCompare(aDate);
    });
  }

  /**
   * Apply for an IPO across multiple accounts in one go.
   * Arithmetic:
   * - Creates one application per selected account
   * - Keeps amountBlocked on the application
   * - Account freeAmount will reflect: balance - amountBlocked
   */
  public async applyIpo(payload: ApplyIpoPayload): Promise<IpoApplication[]> {
    if (!payload.ipoName.trim()) {
      throw new Error('IPO name is required');
    }
    const hasEntries = Array.isArray(payload.entries) && payload.entries.length > 0;
    if (!hasEntries && (!payload.accountIds || payload.accountIds.length === 0)) {
      throw new Error('Select at least one account');
    }

    const response = await fetch(`${API_URL}/ipo/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to submit IPO application');
    }

    const savedList: IpoApplication[] = Array.isArray(json.data)
      ? json.data.map((a: any) => ({
        ...a,
        id: a._id || a.id
      }))
      : [];

    for (const app of savedList) {
      this.state.applications.unshift(app);
    }
    this.saveState(this.state);
    this.notifyBalancesUpdated();
    return savedList;
  }

  public async updateApplicationLots(applicationId: string, lots: number): Promise<IpoApplication> {
    const response = await fetch(`${API_URL}/ipo/applications/${applicationId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ lots })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to update application lots');
    }
    const srv = json.data;
    this.notifyBalancesUpdated();
    return { ...srv, id: srv._id || srv.id };
  }

  public async deleteApplication(applicationId: string): Promise<void> {
    const response = await fetch(`${API_URL}/ipo/applications/${applicationId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to delete application');
    }
    this.state.applications = this.state.applications.filter((a) => a.id !== applicationId);
    this.saveState(this.state);
    this.notifyBalancesUpdated();
  }

  /**
   * Update IPO application status.
   * Arithmetic:
   * - Applied: amount remains in amountBlocked.
   * - Not Allotted: amount moves from Blocked back to Free (amountBlocked becomes 0, account balance untouched).
   * - Allotted: amount is deducted from account total (money is spent on shares) and removed from Blocked (amountBlocked becomes 0).
   * - Listed / Sold: status updated, amountBlocked remains 0.
   */
  public async updateApplicationStatus(id: string, newStatus: IpoStatus): Promise<IpoApplication> {
    const appIndex = this.state.applications.findIndex((a) => a.id === id);
    if (appIndex === -1) {
      throw new Error('IPO Application not found');
    }

    const app = this.state.applications[appIndex];
    const prevStatus = app.status;
    const accountIndex = this.state.accounts.findIndex((acc) => acc.id === app.accountId);

    if (accountIndex === -1) {
      throw new Error('Associated account not found');
    }

    const account = this.state.accounts[accountIndex];

    // Status transition arithmetic
    if (prevStatus === 'applied' && newStatus === 'allotted') {
      // Money is spent on shares: deduct from account balance, unblock
      account.balance = Math.max(0, account.balance - app.amountBlocked);
      app.amountBlocked = 0;
      app.status = 'allotted';
    } else if (prevStatus === 'applied' && newStatus === 'not_allotted') {
      // Refund: money is unblocked, remains in account balance
      app.amountBlocked = 0;
      app.status = 'not_allotted';
    } else if (newStatus === 'listed') {
      app.status = 'listed';
      if (!app.listingDate) {
        app.listingDate = today;
      }
    } else if (newStatus === 'sold') {
      app.status = 'sold';
    } else if (newStatus === 'applied' && (prevStatus === 'not_allotted' || prevStatus === 'allotted')) {
      // Reverting to applied (if user misclicked)
      const standardAmount = this.state.lastParams.amount || 15000;
      app.amountBlocked = standardAmount;
      app.status = 'applied';
      if (prevStatus === 'allotted') {
        account.balance += standardAmount;
      }
    } else {
      app.status = newStatus;
    }

    this.state.applications[appIndex] = app;
    this.state.accounts[accountIndex] = account;
    this.saveState(this.state);
    return app;
  }

  /**
   * Bulk update results for multiple accounts under an IPO
   */
  public async updateResult(
    updates: { applicationId: string; allottedLots?: number; status?: 'allotted' | 'not_allotted' }[]
  ): Promise<{
    results: any[];
    summary: { updated: number; skipped: number; totalDeducted: number; totalReleased: number };
  }> {
    const response = await fetch(`${API_URL}/ipo/applications/update-results`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ updates })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to update IPO results');
    }

    const data = json.data;
    this.notifyBalancesUpdated();
    if (Array.isArray(data)) {
      return {
        results: data,
        summary: {
          updated: data.length,
          skipped: 0,
          totalDeducted: 0,
          totalReleased: 0
        }
      };
    }

    return data;
  }

  // --- RECONCILIATION & BALANCE VERIFICATION ---

  /**
   * Verify an account balance:
   * Returns difference between actual & expected.
   * If adjustToActual is true, updates the account balance to match actual.
   */
  public async verifyAccount(
    accountId: string,
    actualBalance: number,
    adjustToActual: boolean = false
  ): Promise<{ account: Account; difference: number; adjusted: boolean }> {
    const response = await fetch(`${API_URL}/ipo/accounts/${accountId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ actualBalance, adjustToActual })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json.data?.account) {
      throw new Error(json.message || 'Failed to verify account balance');
    }

    const srv = json.data.account;
    const updatedAcc: Account = {
      id: srv._id || srv.id,
      nickname: srv.nickname,
      brokerName: srv.brokerName,
      balance: Number(srv.balance) || 0,
      lastVerifiedAt: srv.lastVerifiedAt || new Date().toISOString()
    };

    const accIndex = this.state.accounts.findIndex((a) => a.id === accountId);
    if (accIndex !== -1) {
      this.state.accounts[accIndex] = updatedAcc;
    } else {
      this.state.accounts.push(updatedAcc);
    }
    this.saveState(this.state);
    this.notifyBalancesUpdated();

    return {
      account: updatedAcc,
      difference: Number(json.data.difference) || 0,
      adjusted: Boolean(json.data.adjusted)
    };
  }

  // --- DASHBOARD & SUMMARY HELPERS ---

  public async getSummaryStats(): Promise<IpoSummaryStats> {
    const response = await fetch(`${API_URL}/ipo/accounts/summary`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });
    if (!response.ok) {
      throw new Error('Failed to load account summary');
    }
    const json = await response.json();
    const s = json.data || {};
    return {
      totalBalance: Number(s.totalBalance) || 0,
      totalBlocked: Number(s.totalBlocked) || 0,
      totalFree: Number(s.totalFree) || 0,
      activeApplicationsCount: Number(s.activeApplicationsCount) || 0,
      needsActionCount: Number(s.needsActionCount) || 0,
      totalAccounts: Number(s.totalAccounts) || 0,
      verifiedTodayCount: Number(s.verifiedTodayCount) || 0
    };
  }

  /**
   * "Needs Action" list: IPO applications where result date (allotment date) or refund date
   * is today or has passed and status is still 'applied'.
   */
  public async getApplicationSections(): Promise<{
    applied: ApplicationSectionGroup[];
    allotted: ApplicationSectionGroup[];
    notAllotted: ApplicationSectionGroup[];
  }> {
    try {
      const response = await fetch(`${API_URL}/ipo/applications/sections`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (
          json.data &&
          Array.isArray(json.data.applied) &&
          Array.isArray(json.data.notAllotted)
        ) {
          return {
            applied: json.data.applied,
            allotted: Array.isArray(json.data.allotted) ? json.data.allotted : [],
            notAllotted: json.data.notAllotted
          };
        }
      }
    } catch (err) {
      console.warn('Failed to fetch application sections from backend', err);
    }

    const allApps = await this.getApplications('all');
    const accountsMap = new Map(this.state.accounts.map((a) => [a.id, a]));
    const groupByCompany = (list: IpoApplication[]): ApplicationSectionGroup[] => {
      const map = new Map<string, ApplicationSectionGroup>();
      for (const app of list) {
        const companyName = app.ipoName || 'IPO';
        if (!map.has(companyName)) {
          map.set(companyName, {
            companyName,
            date: app.appliedDate || app.resultDate || app.allotmentDate || '',
            totalLots: 0,
            accounts: []
          });
        }
        const g = map.get(companyName)!;
        const acc = accountsMap.get(app.accountId);
        g.totalLots += Number(app.lots) || 0;
        g.accounts.push({
          id: app.id,
          accountNickname: (app as any).accountNickname || acc?.nickname || 'Account',
          brokerName: (app as any).brokerName || acc?.brokerName || 'Broker',
          lots: Number(app.lots) || 1,
          amountBlocked: Number(app.amountBlocked) || 0,
          status: app.status
        });
      }
      return Array.from(map.values());
    };

    return {
      applied: groupByCompany(allApps.filter((a) => a.status === 'applied')),
      allotted: groupByCompany(allApps.filter((a) => a.status === 'allotted' || a.status === 'partly_allotted')),
      notAllotted: groupByCompany(allApps.filter((a) => a.status === 'not_allotted'))
    };
  }

  public async getNeedsActionApplications(): Promise<(IpoApplication & { accountNickname: string; brokerName: string })[]> {
    try {
      const response = await fetch(`${API_URL}/ipo/applications/needs-action`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (Array.isArray(json.data) && json.data.length > 0) {
          return json.data.map((app: any) => ({
            ...app,
            id: app._id || app.id,
            resultDate: app.resultDate || app.allotmentDate,
            accountNickname: app.accountNickname || app.accountId?.nickname || 'Account',
            brokerName: app.brokerName || app.accountId?.brokerName || 'Broker'
          }));
        }
      }
    } catch (err) {
      // Local fallback
    }

    const accountsMap = new Map(this.state.accounts.map((a) => [a.id, a]));
    const todayStr = getTodayDateString();

    const needsAction = this.state.applications.filter((app) => {
      if (app.status !== 'applied') return false;
      const resDate = app.resultDate || app.allotmentDate;
      // All applications from every account where today is the result date (or past)
      return (
        resDate === todayStr ||
        isDateTodayOrPassed(resDate) ||
        isDateTodayOrPassed(app.refundDate)
      );
    });

    return needsAction.map((app) => ({
      ...app,
      resultDate: app.resultDate || app.allotmentDate,
      accountNickname: accountsMap.get(app.accountId)?.nickname || 'Account',
      brokerName: accountsMap.get(app.accountId)?.brokerName || 'Broker'
    }));
  }

  /**
   * Next 7 days timeline of allotment and refund dates
   */
  public async getUpcomingDates(days: number = 7): Promise<
    {
      date: string;
      type: 'allotment' | 'refund';
      ipoName: string;
      accountsCount: number;
      totalBlocked: number;
      relativeLabel: string;
    }[]
  > {
    const activeApps = this.state.applications.filter((a) => a.status === 'applied');
    const timelineMap = new Map<string, {
      date: string;
      type: 'allotment' | 'refund';
      ipoName: string;
      accountsCount: number;
      totalBlocked: number;
      relativeLabel: string;
    }>();

    for (const app of activeApps) {
      const diffAllot = getDaysDifferenceFromToday(app.allotmentDate);
      if (diffAllot >= 0 && diffAllot <= days) {
        const key = `${app.ipoName}-allotment-${app.allotmentDate}`;
        const existing = timelineMap.get(key);
        if (existing) {
          existing.accountsCount += 1;
          existing.totalBlocked += app.amountBlocked;
        } else {
          timelineMap.set(key, {
            date: app.allotmentDate,
            type: 'allotment',
            ipoName: app.ipoName,
            accountsCount: 1,
            totalBlocked: app.amountBlocked,
            relativeLabel: diffAllot === 0 ? 'Today' : diffAllot === 1 ? 'Tomorrow' : `In ${diffAllot} days`
          });
        }
      }

      const diffRefund = getDaysDifferenceFromToday(app.refundDate);
      if (diffRefund >= 0 && diffRefund <= days) {
        const key = `${app.ipoName}-refund-${app.refundDate}`;
        const existing = timelineMap.get(key);
        if (existing) {
          existing.accountsCount += 1;
          existing.totalBlocked += app.amountBlocked;
        } else {
          timelineMap.set(key, {
            date: app.refundDate,
            type: 'refund',
            ipoName: app.ipoName,
            accountsCount: 1,
            totalBlocked: app.amountBlocked,
            relativeLabel: diffRefund === 0 ? 'Today' : diffRefund === 1 ? 'Tomorrow' : `In ${diffRefund} days`
          });
        }
      }
    }

    return Array.from(timelineMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  // --- STOCK ACCOUNTS ---

  public async getStockAccounts(): Promise<StockAccountSummary[]> {
    try {
      const response = await fetch(`${API_URL}/ipo/stock-accounts`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (Array.isArray(json.data)) {
          return json.data;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch stock accounts from backend, falling back to local accounts', err);
    }

    const accounts = await this.getAccounts();
    return accounts.map((acc) => ({
      ...acc,
      totalInvested: 0,
      totalReturns: 0,
      netProfit: 0,
      profitPct: 0,
      holdingsCount: 0,
      holdings: []
    }));
  }

  public async addStockHolding(payload: AddStockHoldingPayload): Promise<StockHolding> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/holdings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to add stock holding');
    }
    const item = json.data;
    return { ...item, id: item._id || item.id, accountId: String(item.accountId) };
  }

  public async updateStockHolding(
    holdingId: string,
    updates: Partial<Omit<AddStockHoldingPayload, 'accountId'>>
  ): Promise<StockHolding> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/holdings/${holdingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates)
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to update stock holding');
    }
    const item = json.data;
    return { ...item, id: item._id || item.id, accountId: String(item.accountId) };
  }

  public async deleteStockHolding(holdingId: string): Promise<void> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/holdings/${holdingId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to delete stock holding');
    }
  }

  public async recordStockTransaction(payload: StockTransactionPayload): Promise<{ warnings?: string[] }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/transaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to process account transaction');
    }
    return { warnings: json.data?.warnings || [] };
  }

  public async emailStockReport(options?: { fromDate?: string; toDate?: string }): Promise<{ message: string }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/email-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(options || {})
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to send stock report');
    }
    return { message: json.message || 'Stock report emailed successfully!' };
  }

  // --- DAILY RETURNS ---

  public async getTodayDailyReturns(): Promise<{
    date: string;
    entries: DailyReturnEntry[];
    accountDefaults?: Array<{ accountId: string; totalInvested: number }>;
  }> {
    const response = await fetch(`${API_URL}/ipo/daily-returns/today`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load today daily returns');
    }
    return json.data;
  }

  public async saveTodayDailyReturns(
    entries: DailyReturnEntryInput[]
  ): Promise<{ date: string; entries: DailyReturnEntry[]; weekData?: DailyReturnsWeekData }> {
    const response = await fetch(`${API_URL}/ipo/daily-returns/today`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ entries })
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to save daily returns');
    }
    return json.data;
  }

  public async getCurrentWeekDailyReturns(): Promise<DailyReturnsWeekData> {
    const response = await fetch(`${API_URL}/ipo/daily-returns/current-week`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load current week daily returns');
    }
    return json.data;
  }

  public async getDailyReturnsHistory(accountId?: string): Promise<DailyReturnsHistoryData> {
    const query = accountId && accountId !== 'all' ? `?accountId=${encodeURIComponent(accountId)}` : '';
    const response = await fetch(`${API_URL}/ipo/daily-returns/history${query}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load daily returns history');
    }
    return json.data;
  }

  // --- MONTHLY REPORT ---

  public async getMonthlyReport(params?: {
    fromMonth?: string;
    toMonth?: string;
    accountId?: string;
  }): Promise<MonthlyReportData> {
    const qs = new URLSearchParams();
    if (params?.fromMonth) qs.set('fromMonth', params.fromMonth);
    if (params?.toMonth) qs.set('toMonth', params.toMonth);
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';

    const response = await fetch(`${API_URL}/ipo/monthly-report${queryStr}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load monthly report');
    }
    return json.data;
  }

  public async downloadMonthlyReportPdf(params?: {
    fromMonth?: string;
    toMonth?: string;
    accountId?: string;
  }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.fromMonth) qs.set('fromMonth', params.fromMonth);
    if (params?.toMonth) qs.set('toMonth', params.toMonth);
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';

    const response = await fetch(`${API_URL}/ipo/monthly-report/pdf${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Monthly_Report_${params?.fromMonth || 'all'}_to_${params?.toMonth || 'now'}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  public async emailMonthlyReport(params?: {
    fromMonth?: string;
    toMonth?: string;
    accountId?: string;
  }): Promise<{ message: string }> {
    const response = await fetch(`${API_URL}/ipo/monthly-report/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params || {})
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to email monthly report');
    }
    return { message: json.message || 'Monthly report emailed!' };
  }

  // --- FINAL STATEMENT OF ACCOUNT ---

  public async getFinalStatement(params?: {
    asOn?: string;
    includeCash?: boolean;
  }): Promise<FinalStatementData> {
    const qs = new URLSearchParams();
    if (params?.asOn) qs.set('asOn', params.asOn);
    if (params?.includeCash !== undefined) qs.set('includeCash', String(params.includeCash));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';

    const response = await fetch(`${API_URL}/ipo/final-statement${queryStr}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load final statement');
    }
    return json.data;
  }

  public async downloadFinalStatementPdf(params?: {
    asOn?: string;
    includeCash?: boolean;
  }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.asOn) qs.set('asOn', params.asOn);
    if (params?.includeCash !== undefined) qs.set('includeCash', String(params.includeCash));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';

    const response = await fetch(`${API_URL}/ipo/final-statement/pdf${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download Final Statement PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Final_Statement_${params?.asOn || 'today'}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  public async saveFinalStatementSnapshot(payload: {
    date: string;
    includeCash: boolean;
  }): Promise<any> {
    const response = await fetch(`${API_URL}/ipo/final-statement/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to save Final Statement snapshot');
    }
    return json.data;
  }

  public async getFinalStatementSnapshots(params?: {
    from?: string;
    to?: string;
  }): Promise<{ from: string; to: string; snapshots: any[] }> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/final-statement/snapshots${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load Final Statement history');
    }
    return json.data;
  }

  public async downloadFinalStatementHistoryPdf(params: {
    mode: 'current_month' | 'custom';
    fromDate?: string;
    toDate?: string;
  }): Promise<void> {
    const qs = new URLSearchParams({ mode: params.mode });
    if (params.mode === 'custom') {
      if (params.fromDate) qs.set('from', params.fromDate);
      if (params.toDate) qs.set('to', params.toDate);
    }
    const response = await fetch(`${API_URL}/ipo/final-statement/history-pdf?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download date-wise Final Statement PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const disp = response.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    link.download = match ? match[1] : `Final_Statement_History_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  // --- COMPANY REPORT & PRICE HISTORY ---

  public async upsertCompanyPrice(payload: {
    company: string;
    date: string;
    price: number;
  }): Promise<any> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/prices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to save closing price');
    }
    return json.data;
  }

  public async getCompaniesSummaryReport(params?: {
    accountId?: string;
    combine?: boolean;
  }): Promise<any[]> {
    const qs = new URLSearchParams();
    if (params?.accountId) qs.set('accountId', params.accountId);
    if (params?.combine) qs.set('combine', 'true');
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/stock-accounts/company-report/summary${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load companies summary');
    }
    return json.data?.companies || [];
  }

  public async getCompanyMonthReport(params: {
    company: string;
    accountIds?: string[];
    from?: string;
    to?: string;
  }): Promise<any> {
    const qs = new URLSearchParams({ company: params.company });
    if (params.accountIds?.length) qs.set('accountIds', params.accountIds.join(','));
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    const response = await fetch(`${API_URL}/ipo/stock-accounts/company-report/monthly?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load company month-wise report');
    }
    return json.data;
  }

  public async getCompanyDateReport(params: {
    company: string;
    accountIds?: string[];
    from?: string;
    to?: string;
    onlyWithPrice?: boolean;
    page?: number;
    limit?: number;
    includeAll?: boolean;
  }): Promise<any> {
    const qs = new URLSearchParams({ company: params.company });
    if (params.accountIds?.length) qs.set('accountIds', params.accountIds.join(','));
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.onlyWithPrice) qs.set('onlyWithPrice', 'true');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.includeAll) qs.set('includeAll', 'true');
    const response = await fetch(`${API_URL}/ipo/stock-accounts/company-report/daily?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load company date-wise report');
    }
    return json.data;
  }

  public async downloadCompanyReportPdf(params: {
    company: string;
    accountIds?: string[];
    monthFrom?: string;
    monthTo?: string;
    dateFrom?: string;
    dateTo?: string;
    onlyWithPrice?: boolean;
  }): Promise<void> {
    const qs = new URLSearchParams({ company: params.company });
    if (params.accountIds?.length) qs.set('accountIds', params.accountIds.join(','));
    if (params.monthFrom) qs.set('monthFrom', params.monthFrom);
    if (params.monthTo) qs.set('monthTo', params.monthTo);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    if (params.onlyWithPrice) qs.set('onlyWithPrice', 'true');
    const response = await fetch(`${API_URL}/ipo/stock-accounts/company-report/pdf?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download Company Report PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const disp = response.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const safeName = params.company.replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = match ? match[1] : `Company_Report_${safeName}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  public async emailCompanyReport(payload: {
    company: string;
    accountIds?: string[];
    monthFrom?: string;
    monthTo?: string;
    dateFrom?: string;
    dateTo?: string;
    onlyWithPrice?: boolean;
    recipients: string[];
    message?: string;
  }): Promise<{ message: string }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/company-report/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to email Company Report');
    }
    return { message: json.message || 'Company Report sent!' };
  }

  // --- STOCK SALES & PENDING PROCEEDS ---

  public async getStockSales(params?: {
    accountId?: string;
    company?: string;
    status?: string;
    period?: string;
    from?: string;
    to?: string;
  }): Promise<StockSaleListResponse> {
    const qs = new URLSearchParams();
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    if (params?.company && params.company !== 'all') qs.set('company', params.company);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.period && params.period !== 'all') qs.set('period', params.period);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to load sold shares');
    return json.data;
  }

  public async createStockSale(payload: CreateStockSalePayload): Promise<{
    sale: StockSale;
    warnings: string[];
  }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to sell shares');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async editStockSale(
    saleId: string,
    payload: Partial<CreateStockSalePayload>
  ): Promise<{ sale: StockSale; warnings: string[] }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/${saleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to update sale');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async deleteStockSale(saleId: string): Promise<void> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/${saleId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to undo sale');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
  }

  public async withdrawSaleProceeds(
    saleId: string,
    payload: { amount?: number; date: string; notes?: string; idempotencyKey?: string }
  ): Promise<{ sale: StockSale }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/${saleId}/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to withdraw proceeds');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async bulkWithdrawSaleProceeds(payload: {
    saleIds: string[];
    date: string;
    notes?: string;
  }): Promise<{ withdrawnCount: number }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/bulk-withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to withdraw selected proceeds');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async reverseSaleWithdrawal(
    saleId: string,
    payload?: { withdrawalId?: string; note?: string }
  ): Promise<{ sale: StockSale }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/${saleId}/reverse-withdrawal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload || {})
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to reverse withdrawal');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async downloadSoldSharesPdf(params?: {
    accountId?: string;
    company?: string;
    status?: string;
    period?: string;
    from?: string;
    to?: string;
  }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    if (params?.company && params.company !== 'all') qs.set('company', params.company);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.period && params.period !== 'all') qs.set('period', params.period);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/pdf${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download Sold Shares PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sold_Shares_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  public async emailSoldSharesReport(payload: {
    recipients: string[];
    message?: string;
    filters?: Record<string, string>;
  }): Promise<{ fileName: string }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/sales/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to email Sold Shares Report');
    return json.data;
  }

  public async getAccountLedger(accountId: string): Promise<AccountLedgerEntry[]> {
    const response = await fetch(`${API_URL}/ipo/accounts/${accountId}/ledger`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to load account ledger');
    return json.data || [];
  }

  // --- PROFIT & LOSS SUMMARY ---

  public async getProfitLossSummary(params?: {
    period?: string;
    from?: string;
    to?: string;
    accountId?: string;
    company?: string;
    mode?: 'A' | 'B';
  }): Promise<ProfitLossSummaryData> {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    if (params?.company && params.company !== 'all') qs.set('company', params.company);
    if (params?.mode) qs.set('mode', params.mode);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/profit-loss-summary${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to load Profit & Loss Summary');
    return json.data;
  }

  public async downloadProfitLossPdf(params?: {
    period?: string;
    from?: string;
    to?: string;
    accountId?: string;
    company?: string;
    mode?: 'A' | 'B';
  }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.period) qs.set('period', params.period);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
    if (params?.company && params.company !== 'all') qs.set('company', params.company);
    if (params?.mode) qs.set('mode', params.mode);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const response = await fetch(`${API_URL}/ipo/profit-loss-summary/pdf${queryStr}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to download Profit & Loss PDF');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Profit_Loss_Summary_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  public async emailProfitLossReport(payload: {
    recipients: string[];
    message?: string;
    filters?: Record<string, string>;
  }): Promise<{ fileName: string }> {
    const response = await fetch(`${API_URL}/ipo/profit-loss-summary/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to email Profit & Loss Summary');
    return json.data;
  }

  // --- AI SCREENSHOT IMPORT & DIAGNOSTICS ---

  public async warmupHealth(): Promise<void> {
    await fetch(`${API_URL}/health`, { method: 'GET' }).catch(() => { });
  }

  public async getAiUsage(): Promise<{
    date: string;
    todayUsedByUser: number;
    dailyLimitPerUser: number;
    totalAppToday: number;
    byModel: Record<string, number>;
    models: { chain?: string[]; primary: string; fallback: string };
    circuitBreaker?: Record<string, { consecutiveFailures: number; coolingDown: boolean; cooldownRemainingSec: number }>;
    lastError: { message: string; model: string; quotaName: string; retryAfter: string; at: string } | null;
  }> {
    const response = await fetch(`${API_URL}/ipo/ai/usage`, {
      method: 'GET',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to load AI usage');
    return json.data;
  }

  public async getAiExtractionStatus(requestId: string): Promise<{
    message: string;
    model: string;
    attempt: number;
    maxAttempts: number;
  } | null> {
    const response = await fetch(`${API_URL}/ipo/ai/status/${encodeURIComponent(requestId)}`, {
      method: 'GET',
      credentials: 'include'
    }).catch(() => null);
    if (!response || !response.ok) return null;
    const json = await response.json().catch(() => ({}));
    return json.data || null;
  }

  public async testAiConnection(): Promise<{
    results: { model: string; ok: boolean; timeMs: number; message: string }[];
  }> {
    const response = await fetch(`${API_URL}/ipo/ai/test-connection`, {
      method: 'POST',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to test AI connection');
    return json.data;
  }

  private sanitizeAiError(json: any, fallback: string): Error {
    const rawMsg = String(json?.message || fallback || 'Failed to read screenshot');
    const cleanMsg = rawMsg.trim().startsWith('{')
      ? "Google's AI is busy right now. Please try again in a minute, or enter the details manually."
      : rawMsg;
    const err: any = new Error(cleanMsg);
    err.errorCode = json?.data?.errorCode || 'AI_ERROR';
    return err;
  }

  public async extractUpcomingIpoScreenshots(
    files: File[],
    signal?: AbortSignal,
    requestId?: string
  ): Promise<{ rows: any[]; modelUsed: string; attemptsUsed?: number; cached: boolean }> {
    const form = new FormData();
    files.forEach((f) => form.append('images', f));
    const response = await fetch(`${API_URL}/ipo/extract/upcoming-ipo`, {
      method: 'POST',
      credentials: 'include',
      headers: requestId ? { 'x-ai-request-id': requestId } : undefined,
      body: form,
      signal
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw this.sanitizeAiError(json, 'Failed to read screenshot');
    return json.data;
  }

  public async saveUpcomingIposBulk(items: any[]): Promise<any[]> {
    const response = await fetch(`${API_URL}/ipo/upcoming/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ items })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to add selected IPOs');
    return json.data || [];
  }

  public async extractDailyReturnsScreenshots(
    files: File[],
    meta?: { accountIds?: string[]; dates?: string[] },
    signal?: AbortSignal,
    requestId?: string
  ): Promise<{
    summaryRows: any[];
    companyRows: any[];
    marketHoursWarning: string | null;
    modelUsed: string;
    attemptsUsed?: number;
    cached: boolean;
  }> {
    const form = new FormData();
    files.forEach((f) => form.append('images', f));
    if (meta?.accountIds) form.append('accountIds', JSON.stringify(meta.accountIds));
    if (meta?.dates) form.append('dates', JSON.stringify(meta.dates));
    const response = await fetch(`${API_URL}/ipo/extract/daily-returns`, {
      method: 'POST',
      credentials: 'include',
      headers: requestId ? { 'x-ai-request-id': requestId } : undefined,
      body: form,
      signal
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw this.sanitizeAiError(json, 'Failed to read screenshots');
    return json.data;
  }

  public async saveDailyReturnsImport(payload: {
    entries: { accountId: string; date: string; totalInvested: number; totalReturns: number; oneDayReturns: number }[];
    companyPrices: { accountId: string; company: string; date: string; price: number }[];
    savePrices: boolean;
    learnedAliases: { readName: string; targetCompany: string }[];
  }): Promise<any> {
    const response = await fetch(`${API_URL}/ipo/daily-returns/import-save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to save imported daily returns');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async extractStockPricesScreenshot(
    files: File[],
    meta: { accountId: string; date?: string },
    signal?: AbortSignal,
    requestId?: string
  ): Promise<{
    accountId: string;
    accountName: string;
    date: string;
    availableCompanies: string[];
    rows: any[];
    marketHoursWarning: string | null;
    modelUsed: string;
    attemptsUsed?: number;
    cached: boolean;
  }> {
    const form = new FormData();
    files.forEach((f) => form.append('images', f));
    form.append('accountId', meta.accountId);
    if (meta.date) form.append('date', meta.date);
    const response = await fetch(`${API_URL}/ipo/extract/stock-prices`, {
      method: 'POST',
      credentials: 'include',
      headers: requestId ? { 'x-ai-request-id': requestId } : undefined,
      body: form,
      signal
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw this.sanitizeAiError(json, 'Failed to read screenshot');
    return json.data;
  }

  public async saveStockPricesBulk(payload: {
    accountId: string;
    prices: { company: string; date: string; price: number }[];
    learnedAliases: { readName: string; targetCompany: string }[];
  }): Promise<{ savedCount: number }> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/prices/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || 'Failed to save share prices');
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async updateAccountTodayPrices(
    accountId: string,
    options?: { usePreviousDay?: boolean }
  ): Promise<UpdateTodayPricesResult> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/${accountId}/update-today-prices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ usePreviousDay: Boolean(options?.usePreviousDay) })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || "Failed to update today's stock data");
    }
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }

  public async addPreviousTradingData(
    accountId: string,
    payload: {
      stockName: string;
      symbol: string;
      exchange: 'NSE' | 'BSE';
      buyDate: string;
      buyQty: number;
      buyPrice: number;
      status?: 'holding' | 'sold';
      sells: { quantity: number; saleDate: string; sellPrice: number }[];
      currentPrice?: number;
      notes?: string;
    }
  ): Promise<any> {
    const response = await fetch(`${API_URL}/ipo/stock-accounts/${accountId}/previous-trading-data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to save previous trading data');
    }
    window.dispatchEvent(new CustomEvent('ipo-balances-updated'));
    return json.data;
  }
}

export const ipoService = new IpoService();

