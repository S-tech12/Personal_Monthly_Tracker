import type {
  Account,
  AccountWithDerived,
  IpoApplication,
  IpoGroup,
  IpoStatus,
  IpoSummaryStats,
  Reminder,
  ApplyIpoPayload,
  ReminderSettings,
  UpcomingIpo,
  AddUpcomingIpoPayload,
  StockAccountSummary,
  StockHolding,
  AddStockHoldingPayload,
  StockTransactionPayload,
  DailyReturnEntryInput,
  DailyReturnEntry,
  DailyReturnsWeekData,
  DailyReturnsHistoryData,
  MonthlyReportData,
  FinalStatementData
} from '../types/ipo.types';
import { getTodayDateString, addDaysToDate, isDateTodayOrPassed, getDaysDifferenceFromToday } from '../utils/formatIpo';
import { API_URL } from '../../../services/apiConfig';

const STORAGE_KEY = 'voicespend_ipo_tracker_state_v2';
const SETTINGS_KEY = 'voicespend_ipo_reminders_settings_v1';

// Initial 5 realistic accounts
const INITIAL_ACCOUNTS: Account[] = [
  {
    id: 'acc-1',
    nickname: 'Zerodha - Self',
    brokerName: 'Zerodha',
    balance: 250000,
    lastVerifiedAt: new Date().toISOString() // verified today
  },
  {
    id: 'acc-2',
    nickname: 'Zerodha - Dad',
    brokerName: 'Zerodha',
    balance: 180000,
    lastVerifiedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString() // 3 days ago
  },
  {
    id: 'acc-3',
    nickname: 'Groww - Mom',
    brokerName: 'Groww',
    balance: 95000,
    lastVerifiedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() // 5 days ago
  },
  {
    id: 'acc-4',
    nickname: 'Angel One - Brother',
    brokerName: 'Angel One',
    balance: 120000,
    lastVerifiedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString() // 1 day ago
  },
  {
    id: 'acc-5',
    nickname: 'HDFC Sky - Wife',
    brokerName: 'HDFC Sky',
    balance: 310000,
    lastVerifiedAt: new Date().toISOString() // verified today
  }
];

const today = getTodayDateString();

// Initial 6 IPO applications covering every status
const INITIAL_APPLICATIONS: IpoApplication[] = [
  // 1. Waaree Energies IPO (Needs Action! Allotment date is today)
  {
    id: 'app-waaree-1',
    ipoName: 'Waaree Energies IPO',
    accountId: 'acc-1',
    amountBlocked: 14850,
    lots: 1,
    appliedDate: addDaysToDate(today, -3),
    allotmentDate: today, // Today!
    refundDate: addDaysToDate(today, 1),
    status: 'applied',
    notes: 'Renewable energy player, strong GMP'
  },
  {
    id: 'app-waaree-2',
    ipoName: 'Waaree Energies IPO',
    accountId: 'acc-5',
    amountBlocked: 14850,
    lots: 1,
    appliedDate: addDaysToDate(today, -3),
    allotmentDate: today,
    refundDate: addDaysToDate(today, 1),
    status: 'applied',
    notes: 'High subscription demand'
  },
  // 2. Tata Capital IPO (Upcoming Allotment in 2 days)
  {
    id: 'app-tata-1',
    ipoName: 'Tata Capital IPO',
    accountId: 'acc-1',
    amountBlocked: 15000,
    lots: 1,
    appliedDate: addDaysToDate(today, -1),
    allotmentDate: addDaysToDate(today, 2),
    refundDate: addDaysToDate(today, 3),
    status: 'applied',
    notes: 'Tata Group NBFC'
  },
  {
    id: 'app-tata-2',
    ipoName: 'Tata Capital IPO',
    accountId: 'acc-2',
    amountBlocked: 15000,
    lots: 1,
    appliedDate: addDaysToDate(today, -1),
    allotmentDate: addDaysToDate(today, 2),
    refundDate: addDaysToDate(today, 3),
    status: 'applied',
    notes: 'Tata Group NBFC'
  },
  {
    id: 'app-tata-3',
    ipoName: 'Tata Capital IPO',
    accountId: 'acc-3',
    amountBlocked: 15000,
    lots: 1,
    appliedDate: addDaysToDate(today, -1),
    allotmentDate: addDaysToDate(today, 2),
    refundDate: addDaysToDate(today, 3),
    status: 'applied',
    notes: 'Tata Group NBFC'
  },
  // 3. Swiggy IPO (Allotted)
  {
    id: 'app-swiggy-1',
    ipoName: 'Swiggy IPO',
    accountId: 'acc-1',
    amountBlocked: 0,
    lots: 1,
    appliedDate: addDaysToDate(today, -14),
    allotmentDate: addDaysToDate(today, -10),
    refundDate: addDaysToDate(today, -9),
    status: 'allotted',
    listingDate: addDaysToDate(today, -7),
    notes: 'Holding 390 shares'
  },
  // 4. NTPC Green Energy IPO (Not Allotted - amount unblocked)
  {
    id: 'app-ntpc-1',
    ipoName: 'NTPC Green Energy IPO',
    accountId: 'acc-4',
    amountBlocked: 0,
    lots: 1,
    appliedDate: addDaysToDate(today, -20),
    allotmentDate: addDaysToDate(today, -16),
    refundDate: addDaysToDate(today, -15),
    status: 'not_allotted',
    notes: 'Refund unblocked in bank account'
  },
  // 5. Hyundai Motor India IPO (Listed)
  {
    id: 'app-hyundai-1',
    ipoName: 'Hyundai Motor India IPO',
    accountId: 'acc-5',
    amountBlocked: 0,
    lots: 1,
    appliedDate: addDaysToDate(today, -30),
    allotmentDate: addDaysToDate(today, -26),
    refundDate: addDaysToDate(today, -25),
    status: 'listed',
    listingDate: addDaysToDate(today, -24),
    notes: 'Listed on NSE & BSE'
  },
  // 6. Premier Energies IPO (Sold)
  {
    id: 'app-premier-1',
    ipoName: 'Premier Energies IPO',
    accountId: 'acc-2',
    amountBlocked: 0,
    lots: 2,
    appliedDate: addDaysToDate(today, -45),
    allotmentDate: addDaysToDate(today, -41),
    refundDate: addDaysToDate(today, -40),
    status: 'sold',
    listingDate: addDaysToDate(today, -39),
    notes: 'Sold on listing day with 110% listing gain'
  }
];

// Initial reminders
const INITIAL_REMINDERS: Reminder[] = [
  {
    id: 'rem-1',
    type: 'allotment',
    ipoApplicationId: 'app-waaree-1',
    accountId: 'acc-1',
    title: 'Check allotment for Waaree Energies IPO',
    description: 'Allotment basis scheduled for finalization today for Zerodha - Self & HDFC Sky.',
    dueDate: today,
    status: 'due'
  },
  {
    id: 'rem-2',
    type: 'allotment',
    ipoApplicationId: 'app-tata-1',
    accountId: 'acc-1',
    title: 'Tata Capital IPO Allotment Status',
    description: 'Check allotment on registrar portal (KFintech) for Dad, Mom & Self.',
    dueDate: addDaysToDate(today, 2),
    status: 'upcoming'
  },
  {
    id: 'rem-3',
    type: 'refund',
    ipoApplicationId: 'app-waaree-1',
    accountId: 'acc-1',
    title: 'Check mandate unblock / refund for Waaree Energies',
    description: 'Verify bank unblock if unallotted in HDFC / ICICI UPI.',
    dueDate: addDaysToDate(today, 1),
    status: 'upcoming'
  },
  {
    id: 'rem-4',
    type: 'verify',
    accountId: 'acc-3',
    title: 'Verify Groww - Mom account balance',
    description: 'Last verified 5 days ago. Reconcile with Groww app ledger.',
    dueDate: today,
    status: 'due'
  }
];

const INITIAL_UPCOMING_IPOS: UpcomingIpo[] = [
  {
    id: 'up-1',
    companyName: 'Swiggy Limited',
    priceBand: '₹371 - ₹390',
    shares: 38,
    openingDate: addDaysToDate(today, 1),
    closingDate: addDaysToDate(today, 3),
    resultDate: addDaysToDate(today, 5),
    listingDate: addDaysToDate(today, 7),
    status: 'upcoming'
  },
  {
    id: 'up-2',
    companyName: 'NTPC Green Energy',
    priceBand: '₹102 - ₹108',
    shares: 138,
    openingDate: addDaysToDate(today, 4),
    closingDate: addDaysToDate(today, 6),
    resultDate: addDaysToDate(today, 8),
    listingDate: addDaysToDate(today, 10),
    status: 'upcoming'
  }
];

interface StoredState {
  accounts: Account[];
  applications: IpoApplication[];
  reminders: Reminder[];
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
          reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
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
      reminders: [],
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

  public async getAccounts(): Promise<AccountWithDerived[]> {
    try {
      const response = await fetch(`${API_URL}/ipo/accounts`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        if (Array.isArray(json.data)) {
          const serverAccounts: Account[] = json.data.map((item: any) => ({
            id: item._id || item.id,
            nickname: item.nickname,
            brokerName: item.brokerName,
            balance: Number(item.balance) || 0,
            lastVerifiedAt: item.lastVerifiedAt
          }));
          this.state.accounts = serverAccounts;
          this.saveState(this.state);
        }
      }
    } catch (err) {
      // Local state fallback if backend route unavailable
    }

    // Derive blockedAmount and freeAmount for each account
    return this.state.accounts.map((acc) => {
      const activeApps = this.state.applications.filter(
        (app) => app.accountId === acc.id && app.status === 'applied'
      );
      const blockedAmount = activeApps.reduce((sum, app) => sum + (app.amountBlocked || 0), 0);
      const freeAmount = Math.max(0, acc.balance - blockedAmount);

      return {
        ...acc,
        blockedAmount,
        freeAmount,
        activeIpoCount: activeApps.length
      };
    });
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
    this.state.reminders = this.state.reminders.filter((r) => r.accountId !== id);
    this.saveState(this.state);
    return true;
  }

  // --- UPCOMING IPOS ---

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
    try {
      const response = await fetch(`${API_URL}/ipo/upcoming`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data)
      });
      if (response.ok) {
        const json = await response.json();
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
    } catch (err) {
      console.warn('Backend unavailable, saving upcoming IPO locally', err);
    }

    const newIpo: UpcomingIpo = {
      id: `up-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      companyName: data.companyName.trim(),
      priceBand: data.priceBand.trim(),
      shares: Number(data.shares) || 1,
      openingDate: data.openingDate.trim(),
      closingDate: data.closingDate.trim(),
      resultDate: data.resultDate.trim(),
      listingDate: data.listingDate.trim(),
      status: 'upcoming'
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
            lots: Number(item.lots) || 1,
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
    if (!payload.accountIds || payload.accountIds.length === 0) {
      throw new Error('Select at least one account');
    }

    const createdApps: IpoApplication[] = [];
    const accountsWithDerived = await this.getAccounts();

    for (const accId of payload.accountIds) {
      const acc = accountsWithDerived.find((a) => a.id === accId);
      if (!acc) continue;

      if (acc.freeAmount < payload.amountPerAccount) {
        throw new Error(
          `Insufficient free balance in ${acc.nickname}. Free: ₹${acc.freeAmount.toLocaleString('en-IN')}, Needed: ₹${payload.amountPerAccount.toLocaleString('en-IN')}`
        );
      }

      const newApp: IpoApplication = {
        id: `app-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        ipoName: payload.ipoName.trim(),
        accountId: accId,
        amountBlocked: payload.amountPerAccount,
        lots: payload.lots,
        appliedDate: payload.appliedDate || today,
        allotmentDate: payload.allotmentDate,
        refundDate: payload.refundDate,
        status: 'applied',
        notes: payload.notes
      };

      createdApps.push(newApp);
      this.state.applications.unshift(newApp);

      // Auto-generate reminder for allotment
      this.state.reminders.push({
        id: `rem-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type: 'allotment',
        ipoApplicationId: newApp.id,
        accountId: accId,
        title: `Check allotment for ${newApp.ipoName}`,
        description: `Allotment status due for ${acc.nickname}`,
        dueDate: payload.allotmentDate,
        status: 'upcoming'
      });
    }

    // Save last used lots & amount
    this.state.lastParams = {
      lots: payload.lots,
      amount: payload.amountPerAccount
    };

    this.saveState(this.state);

    try {
      await fetch(`${API_URL}/ipo/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
    } catch (err) {
      console.warn('Backend IPO applications save unavailable, saved to local state', err);
    }

    return createdApps;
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
    updates: { applicationId: string; status: 'allotted' | 'not_allotted' }[]
  ): Promise<IpoApplication[]> {
    try {
      await fetch(`${API_URL}/ipo/applications/update-results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ updates })
      });
    } catch (err) {
      console.warn('Backend update-results failed, running local state arithmetic', err);
    }

    const updated: IpoApplication[] = [];
    for (const item of updates) {
      const res = await this.updateApplicationStatus(item.applicationId, item.status);
      updated.push(res);
    }
    return updated;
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
    const accIndex = this.state.accounts.findIndex((a) => a.id === accountId);
    if (accIndex === -1) {
      throw new Error('Account not found');
    }

    const acc = this.state.accounts[accIndex];
    const difference = actualBalance - acc.balance;

    if (adjustToActual || Math.abs(difference) === 0) {
      acc.balance = actualBalance;
    }

    acc.lastVerifiedAt = new Date().toISOString();
    this.state.accounts[accIndex] = acc;

    // Mark any pending verify reminder for this account as done
    this.state.reminders = this.state.reminders.map((r) => {
      if (r.type === 'verify' && r.accountId === accountId) {
        return { ...r, status: 'done' };
      }
      return r;
    });

    this.saveState(this.state);
    return {
      account: acc,
      difference,
      adjusted: adjustToActual
    };
  }

  // --- REMINDERS ---

  public async getReminders(): Promise<Reminder[]> {
    return [...this.state.reminders];
  }

  public async markReminderDone(id: string): Promise<Reminder> {
    const index = this.state.reminders.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error('Reminder not found');
    }
    this.state.reminders[index].status = 'done';
    this.saveState(this.state);
    return this.state.reminders[index];
  }

  public getReminderSettings(): ReminderSettings {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse reminder settings', e);
    }
    return {
      emailReminder: true,
      inAppReminder: true,
      timeOfDay: '09:00 AM'
    };
  }

  public saveReminderSettings(settings: ReminderSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save reminder settings', e);
    }
  }

  // --- DASHBOARD & SUMMARY HELPERS ---

  public async getSummaryStats(): Promise<IpoSummaryStats> {
    const accounts = await this.getAccounts();
    const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
    const totalBlocked = accounts.reduce((sum, a) => sum + a.blockedAmount, 0);
    const totalFree = totalBalance - totalBlocked;

    const activeApplications = this.state.applications.filter((a) => a.status === 'applied');
    const needsActionApps = await this.getNeedsActionApplications();

    // Accounts verified in the last 24 hours
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const verifiedToday = accounts.filter(
      (a) => a.lastVerifiedAt && new Date(a.lastVerifiedAt).getTime() > oneDayAgo
    ).length;

    return {
      totalBalance,
      totalBlocked,
      totalFree,
      activeApplicationsCount: activeApplications.length,
      needsActionCount: needsActionApps.length,
      totalAccounts: accounts.length,
      verifiedTodayCount: verifiedToday
    };
  }

  /**
   * "Needs Action" list: IPO applications where result date (allotment date) or refund date
   * is today or has passed and status is still 'applied'.
   */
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

  public getRecentIpoNames(): string[] {
    const names = Array.from(new Set(this.state.applications.map((a) => a.ipoName)));
    // Add common upcoming/recent IPO names for great autocomplete
    const popular = [
      'Tata Capital IPO',
      'Waaree Energies IPO',
      'Swiggy IPO',
      'NTPC Green Energy IPO',
      'Hyundai Motor India IPO',
      'Premier Energies IPO',
      'Afcons Infrastructure IPO',
      'ACME Solar Holdings IPO'
    ];
    return Array.from(new Set([...names, ...popular]));
  }

  public getLastAppliedParams(): { lots: number; amount: number } {
    return this.state.lastParams || { lots: 1, amount: 15000 };
  }

  public resetDemoData(): void {
    const defaultState: StoredState = {
      accounts: INITIAL_ACCOUNTS,
      applications: INITIAL_APPLICATIONS,
      reminders: INITIAL_REMINDERS,
      lastParams: { lots: 1, amount: 15000 }
    };
    this.state = defaultState;
    this.saveState(defaultState);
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
}

export const ipoService = new IpoService();

