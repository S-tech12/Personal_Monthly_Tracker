import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import { RowActionsMenu } from '../../../components/common/RowActionsMenu';
import { EmailReportModal } from '../../../components/common/EmailReportModal';
import type { EmailReportRange } from '../../../components/common/EmailReportModal';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { ROUTES } from '../../../constants/routes';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { QuickResultModal } from '../components/QuickResultModal';
import { AccountModal } from '../components/AccountModal';
import { AccountDetailModal } from '../components/AccountDetailModal';
import { VoiceCommandModal } from '../components/VoiceCommandModal';
import { MetricDetailModal } from '../components/MetricDetailModal';
import type { MetricType } from '../components/MetricDetailModal';
import { AddUpcomingIpoModal } from '../components/AddUpcomingIpoModal';
import { UpcomingIpoScreenshotModal } from '../components/UpcomingIpoScreenshotModal';
import { AddApplicationModal } from '../components/AddApplicationModal';
import { DailyReturnsPanel } from '../components/DailyReturnsPanel';
import { ipoService } from '../services/ipoService';
import type {
  AccountWithDerived,
  IpoApplication,
  IpoGroup,
  IpoSummaryStats,
  UpcomingIpo,
  MarketUpcomingIpo,
  MarketUpcomingIposResponse
} from '../types/ipo.types';
import { formatRupees, formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

type DashboardTab = 'overview' | 'upcoming' | 'my-ipos' | 'daily-returns' | 'reports';

const VALID_TABS: DashboardTab[] = ['overview', 'upcoming', 'my-ipos', 'daily-returns', 'reports'];

export const IPODashboardPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as DashboardTab | null;
  const activeTab: DashboardTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'overview';

  const setActiveTab = (tab: DashboardTab) => {
    setSearchParams({ tab }, { replace: false });
  };

  const [stats, setStats] = useState<IpoSummaryStats | null>(null);
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [needsActionApps, setNeedsActionApps] = useState<
    (IpoApplication & { accountNickname: string; brokerName: string })[]
  >([]);
  const [upcomingDates, setUpcomingDates] = useState<
    {
      date: string;
      type: 'allotment' | 'refund';
      ipoName: string;
      accountsCount: number;
      totalBlocked: number;
      relativeLabel: string;
    }[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSendingStockReport, setIsSendingStockReport] = useState(false);
  const [isStockReportModalOpen, setIsStockReportModalOpen] = useState(false);

  // Top-right Actions menu
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const segTabsRef = useRef<HTMLDivElement>(null);
  const segTabClickedRef = useRef(false);

  useLayoutEffect(() => {
    const el = segTabsRef.current;
    if (!el) return;
    const saved = sessionStorage.getItem('voicespend_ipo_seg_scroll_left');
    if (saved !== null && !segTabClickedRef.current) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed)) el.scrollLeft = parsed;
    }
    const activeBtn = el.querySelector('.ipo-seg-tab.active') as HTMLElement | null;
    if (activeBtn) {
      activeBtn.scrollIntoView({
        inline: 'center',
        block: 'nearest',
        behavior: segTabClickedRef.current ? 'smooth' : 'auto'
      });
      sessionStorage.setItem('voicespend_ipo_seg_scroll_left', String(el.scrollLeft));
    }
    segTabClickedRef.current = false;
  }, [activeTab, isLoading]);

  // Collapsible accordions state (kept while page stays open)
  const [accordions, setAccordions] = useState<Record<string, boolean>>({
    overviewActionDates: true,
    overviewAccounts: false,
    upcomingEvents: true,
    myIposNeedsAction: true,
    reportsFinalStatement: true,
    reportsOther: false
  });

  const toggleAccordion = (key: string) => {
    setAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setIsActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const handleEmailStockReport = async (range: EmailReportRange) => {
    setIsSendingStockReport(true);
    try {
      const { message } = await ipoService.emailStockReport(
        range.mode === 'custom' ? { fromDate: range.fromDate, toDate: range.toDate } : undefined
      );
      toast.success(message);
    } catch (err: any) {
      toast.error(err.message || 'Failed to send stock report');
      throw err;
    } finally {
      setIsSendingStockReport(false);
    }
  };

  // Modals state
  const [applications, setApplications] = useState<IpoApplication[]>([]);
  const [upcomingIpos, setUpcomingIpos] = useState<UpcomingIpo[]>([]);
  const [marketIposData, setMarketIposData] = useState<MarketUpcomingIposResponse | null>(null);
  const [isMarketIposLoading, setIsMarketIposLoading] = useState(false);
  const [marketIposError, setMarketIposError] = useState<string | null>(null);
  const [preselectedAppIpo, setPreselectedAppIpo] = useState<UpcomingIpo | null>(null);
  const [selectedMetricForModal, setSelectedMetricForModal] = useState<MetricType | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isQuickResultOpen, setIsQuickResultOpen] = useState(false);
  const [isAddUpcomingIpoOpen, setIsAddUpcomingIpoOpen] = useState(false);
  const [isUpcomingScreenshotOpen, setIsUpcomingScreenshotOpen] = useState(false);
  const [editingUpcomingIpo, setEditingUpcomingIpo] = useState<UpcomingIpo | null>(null);
  const [isAddApplicationOpen, setIsAddApplicationOpen] = useState(false);
  const [selectedGroupForResult, setSelectedGroupForResult] = useState<IpoGroup | null>(null);
  const [selectedAccountForDetail, setSelectedAccountForDetail] = useState<AccountWithDerived | null>(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountToEdit, setAccountToEdit] = useState<AccountWithDerived | null>(null);

  const loadMarketUpcomingIpos = async (refresh = false) => {
    setIsMarketIposLoading(true);
    setMarketIposError(null);
    try {
      const res = await ipoService.getMarketUpcomingIpos({ refresh });
      setMarketIposData(res);
    } catch (err: any) {
      setMarketIposError(err.message || 'Unable to load upcoming IPOs right now.');
    } finally {
      setIsMarketIposLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'upcoming' && !marketIposData && !isMarketIposLoading && !marketIposError) {
      loadMarketUpcomingIpos(false);
    }
  }, [activeTab]);

  const handleReferenceMarketIpo = (ipo: MarketUpcomingIpo) => {
    const mapped: UpcomingIpo = {
      id: ipo.id || ipo.slug,
      companyName: ipo.companyName,
      priceBand: ipo.priceBand || '₹0',
      shares: ipo.lotSize || 1,
      openingDate: ipo.openingDate || '',
      closingDate: ipo.closingDate || ipo.openingDate || '',
      resultDate: ipo.closingDate || ipo.openingDate || '',
      listingDate: ipo.listingDate || ipo.closingDate || ipo.openingDate || '',
      status: 'upcoming'
    };
    setPreselectedAppIpo(mapped);
    setIsAddApplicationOpen(true);
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [summaryStats, accList, needsAction, upcoming, allApps, upIpos] = await Promise.all([
        ipoService.getSummaryStats(),
        ipoService.getAccounts(),
        ipoService.getNeedsActionApplications(),
        ipoService.getUpcomingDates(7),
        ipoService.getApplications('all'),
        ipoService.getUpcomingIpos()
      ]);

      setStats(summaryStats);
      setAccounts(accList);
      setNeedsActionApps(needsAction);
      setUpcomingDates(upcoming);
      setApplications(allApps);
      setUpcomingIpos(upIpos);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteUpcomingIpo = async (id: string) => {
    try {
      await ipoService.deleteUpcomingIpo(id);
      toast.success('Upcoming IPO removed');
      loadData();
    } catch {
      toast.error('Failed to remove upcoming IPO');
    }
  };

  const handleOpenResultForApp = async (app: IpoApplication) => {
    const groups = await ipoService.getGroupedApplications('applied');
    const match = groups.find((g) => g.ipoName === app.ipoName);
    if (match) {
      setSelectedGroupForResult(match);
      setIsQuickResultOpen(true);
    } else {
      toast.error(`No pending applications found for ${app.ipoName}.`);
    }
  };

  const handleOpenBulkResults = async () => {
    if (needsActionApps.length > 0) {
      await handleOpenResultForApp(needsActionApps[0]);
      return;
    }
    const groups = await ipoService.getGroupedApplications('applied');
    if (groups.length > 0) {
      setSelectedGroupForResult(groups[0]);
      setIsQuickResultOpen(true);
    } else {
      toast.error('No pending IPO applications to update.');
    }
  };

  const appliedApps = applications.filter((a) => a.status === 'applied');

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container ipo-clean-container">
        {/* Top Header + Consolidated Actions Menu */}
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }}>
                candlestick_chart
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">IPO & Account Tracker</h1>
              <p className="ipo-page-subtitle">
                Track allocations, funds blocked, daily returns, and statements
              </p>
            </div>
          </div>

          <div className="ipo-top-actions" ref={actionsMenuRef}>
            <button
              type="button"
              className="ipo-btn-secondary"
              onClick={() => setIsActionsMenuOpen((prev) => !prev)}
              aria-expanded={isActionsMenuOpen}
              aria-haspopup="menu"
            >
              <span>Actions</span>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                expand_more
              </span>
            </button>

            {isActionsMenuOpen && (
              <div className="ipo-dropdown-menu" role="menu">
                <button
                  type="button"
                  className="ipo-dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    setIsStockReportModalOpen(true);
                  }}
                  disabled={isSendingStockReport}
                >
                  <span className="material-symbols-outlined">mail</span>
                  <span>{isSendingStockReport ? 'Sending Report...' : 'Email Stock Report'}</span>
                </button>
                <button
                  type="button"
                  className="ipo-dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    setIsVoiceModalOpen(true);
                  }}
                >
                  <span className="material-symbols-outlined">mic</span>
                  <span>Voice Command</span>
                </button>
                <button
                  type="button"
                  className="ipo-dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    setAccountToEdit(null);
                    setIsAccountModalOpen(true);
                  }}
                >
                  <span className="material-symbols-outlined">account_balance</span>
                  <span>Add Demat Account</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sub-page navigation */}
        <IpoTabsNav needsActionCount={needsActionApps.length} />

        {/* Segmented Dashboard Tabs (URL synced via ?tab=...) */}
        <div
          className="ipo-segmented-tabs"
          ref={segTabsRef}
          onScroll={() => {
            if (segTabsRef.current) {
              sessionStorage.setItem('voicespend_ipo_seg_scroll_left', String(segTabsRef.current.scrollLeft));
            }
          }}
          role="tablist"
          aria-label="IPO Dashboard Sections"
        >
          {(
            [
              { id: 'overview', label: 'Overview', icon: 'dashboard' },
              { id: 'upcoming', label: `Upcoming IPOs (${upcomingIpos.length})`, icon: 'event' },
              {
                id: 'my-ipos',
                label: `My IPOs (${appliedApps.length})`,
                icon: 'assignment_turned_in',
                badge: needsActionApps.length > 0 ? needsActionApps.length : undefined
              },
              { id: 'daily-returns', label: 'Daily Returns', icon: 'insights' },
              { id: 'reports', label: 'Reports', icon: 'description' }
            ] as { id: DashboardTab; label: string; icon: string; badge?: number }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`ipo-seg-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => {
                segTabClickedRef.current = true;
                setActiveTab(t.id);
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                {t.icon}
              </span>
              <span>{t.label}</span>
              {t.badge !== undefined && <span className="ipo-tab-badge">{t.badge}</span>}
            </button>
          ))}
        </div>

        {isLoading ? (
          <Loader text="Loading IPO portfolios and balances..." />
        ) : (
          <>

        {/* ─── TAB 1: OVERVIEW ─── */}
        {activeTab === 'overview' && (
          <div className="ipo-tab-stack">
            {/* Single unified card with at most 4 summary numbers */}
            <section className="ipo-panel" aria-label="Key Portfolio Numbers">
              <div className="ipo-unified-stats">
                <button
                  type="button"
                  className="ipo-stat-cell"
                  onClick={() => setSelectedMetricForModal('total_balance')}
                >
                  <span className="ipo-stat-label">Total Balance</span>
                  <span className="ipo-stat-value">{formatRupees(stats?.totalBalance || 0)}</span>
                  <span className="ipo-stat-hint">
                    {stats?.totalAccounts || 0} Accounts
                    {(stats?.totalPendingProceeds || 0) > 0 && (
                      <span style={{ display: 'block', color: '#b45309', fontWeight: 700 }}>
                        Pending proceeds: {formatRupees(stats?.totalPendingProceeds || 0)}
                      </span>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  className="ipo-stat-cell"
                  onClick={() => setSelectedMetricForModal('blocked_ipo')}
                >
                  <span className="ipo-stat-label">Blocked in IPOs</span>
                  <span className="ipo-stat-value" style={{ color: 'var(--color-warning)' }}>
                    {formatRupees(stats?.totalBlocked || 0)}
                  </span>
                  <span className="ipo-stat-hint">{stats?.activeApplicationsCount || 0} Active Bids</span>
                </button>

                <button
                  type="button"
                  className="ipo-stat-cell"
                  onClick={() => setSelectedMetricForModal('free_balance')}
                >
                  <span className="ipo-stat-label">Free Balance</span>
                  <span className="ipo-stat-value" style={{ color: 'var(--color-secondary)' }}>
                    {formatRupees(stats?.totalFree || 0)}
                  </span>
                  <span className="ipo-stat-hint">Liquid &amp; Ready</span>
                </button>

                <button
                  type="button"
                  className="ipo-stat-cell"
                  onClick={() => setSelectedMetricForModal('accounts_audited')}
                >
                  <span className="ipo-stat-label">Accounts Reconciled</span>
                  <span className="ipo-stat-value" style={{ color: 'var(--color-primary)' }}>
                    {stats?.verifiedTodayCount || 0} / {stats?.totalAccounts || 0}
                  </span>
                  <span className="ipo-stat-hint">Verified in last 24h</span>
                </button>
              </div>
            </section>

            {/* Collapsible Section 1 (Open by default): Upcoming Dates */}
            <section className="ipo-panel">
              <button
                type="button"
                className="ipo-accordion-trigger"
                onClick={() => toggleAccordion('overviewActionDates')}
                aria-expanded={accordions.overviewActionDates}
              >
                <div className="ipo-accordion-title-wrap">
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                    event_upcoming
                  </span>
                  <span>Upcoming Dates ({upcomingDates.length})</span>
                </div>
                <span className="material-symbols-outlined">
                  {accordions.overviewActionDates ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {accordions.overviewActionDates && (
                <div className="ipo-accordion-body">
                  <div>
                    <h3 className="ipo-sub-heading">Next 7 Days (Allotment &amp; Refund)</h3>
                    {upcomingDates.length === 0 ? (
                      <div className="ipo-empty-inline">
                        <span>No allotment or refund dates in the next 7 days.</span>
                        <button
                          type="button"
                          className="ipo-btn-secondary"
                          onClick={() => setActiveTab('upcoming')}
                        >
                          View Upcoming IPOs
                        </button>
                      </div>
                    ) : (
                      <Table
                        data={upcomingDates}
                        keyExtractor={(item) => `${item.ipoName}-${item.date}-${item.type}`}
                        mobileMode="cards"
                        columns={[
                          {
                            key: 'ipoName',
                            header: 'IPO',
                            priority: 'primary',
                            render: (item) => <span className="ipo-row-primary">{item.ipoName}</span>
                          },
                          {
                            key: 'totalBlocked',
                            header: 'Blocked',
                            align: 'right',
                            numeric: true,
                            priority: 'primary',
                            render: (item) => <span style={{ fontWeight: 700 }}>{formatRupees(item.totalBlocked)}</span>
                          },
                          {
                            key: 'type',
                            header: 'Event',
                            render: (item) => (item.type === 'allotment' ? 'Allotment' : 'Refund')
                          },
                          {
                            key: 'date',
                            header: 'Date',
                            render: (item) => `${formatShortDate(item.date)} (${item.relativeLabel})`
                          },
                          {
                            key: 'accountsCount',
                            header: 'Accounts',
                            align: 'right',
                            numeric: true
                          }
                        ]}
                      />
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Collapsible Section 2 (Closed by default): Accounts Overview */}
            <section className="ipo-panel">
              <button
                type="button"
                className="ipo-accordion-trigger"
                onClick={() => toggleAccordion('overviewAccounts')}
                aria-expanded={accordions.overviewAccounts}
              >
                <div className="ipo-accordion-title-wrap">
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                    account_balance_wallet
                  </span>
                  <span>Accounts Overview ({accounts.length})</span>
                </div>
                <span className="material-symbols-outlined">
                  {accordions.overviewAccounts ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {accordions.overviewAccounts && (
                <div className="ipo-accordion-body">
                  <div className="ipo-panel-header" style={{ marginBottom: '8px' }}>
                    <span className="ipo-panel-sub">Click any account row to inspect holdings &amp; verify.</span>
                    <button
                      type="button"
                      className="ipo-btn-secondary"
                      onClick={() => {
                        setAccountToEdit(null);
                        setIsAccountModalOpen(true);
                      }}
                    >
                      + Add Account
                    </button>
                  </div>

                  {accounts.length === 0 ? (
                    <div className="ipo-empty-inline">
                      <span>No demat accounts added yet.</span>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => {
                          setAccountToEdit(null);
                          setIsAccountModalOpen(true);
                        }}
                      >
                        Add Account
                      </Button>
                    </div>
                  ) : (
                    <Table
                      data={accounts}
                      keyExtractor={(acc) => acc.id}
                      mobileMode="cards"
                      onRowClick={(acc) => setSelectedAccountForDetail(acc)}
                      columns={[
                        {
                          key: 'nickname',
                          header: 'Account',
                          priority: 'primary',
                          render: (acc) => (
                            <div>
                              <div className="ipo-row-primary">{acc.nickname}</div>
                              <div className="ipo-row-sub">{acc.brokerName}</div>
                            </div>
                          )
                        },
                        {
                          key: 'balance',
                          header: 'Total Balance',
                          align: 'right',
                          numeric: true,
                          priority: 'primary',
                          render: (acc) => <span style={{ fontWeight: 700 }}>{formatRupees(acc.balance)}</span>
                        },
                        {
                          key: 'blockedAmount',
                          header: 'Blocked',
                          align: 'right',
                          numeric: true,
                          render: (acc) => (
                            <span style={{ color: 'var(--color-warning)' }}>{formatRupees(acc.blockedAmount)}</span>
                          )
                        },
                        {
                          key: 'freeAmount',
                          header: 'Free',
                          align: 'right',
                          numeric: true,
                          render: (acc) => (
                            <span style={{ color: 'var(--color-secondary)', fontWeight: 600 }}>
                              {formatRupees(acc.freeAmount)}
                            </span>
                          )
                        },
                        {
                          key: 'actions',
                          header: '',
                          isActions: true,
                          align: 'right',
                          render: (acc) => (
                            <RowActionsMenu
                              ariaLabel={`Actions for ${acc.nickname}`}
                              items={[
                                {
                                  label: 'View Details',
                                  icon: 'visibility',
                                  onClick: () => setSelectedAccountForDetail(acc)
                                },
                                {
                                  label: 'Edit Account',
                                  icon: 'edit',
                                  onClick: () => {
                                    setAccountToEdit(acc);
                                    setIsAccountModalOpen(true);
                                  }
                                }
                              ]}
                            />
                          )
                        }
                      ]}
                    />
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ─── TAB 2: UPCOMING IPOS ─── */}
        {activeTab === 'upcoming' && (
          <div className="ipo-tab-stack">
            <section className="ipo-panel">
              <div className="ipo-panel-header">
                <div>
                  <h2 className="ipo-panel-title">
                    Upcoming IPOs ({marketIposData?.ipos.length ?? 0})
                  </h2>
                  <p className="ipo-panel-sub">
                    {marketIposData
                      ? `Opening between ${formatShortDate(marketIposData.startDate)} – ${formatShortDate(marketIposData.endDate)} (Current & Next Week, IST)${marketIposData.cached ? ' • Cached' : ''}`
                      : 'Current week (Monday) through next week (Sunday) in IST.'}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    variant="outline"
                    icon="refresh"
                    disabled={isMarketIposLoading}
                    onClick={() => loadMarketUpcomingIpos(true)}
                  >
                    {isMarketIposLoading ? 'Refreshing...' : 'Refresh'}
                  </Button>
                </div>
              </div>

              {isMarketIposLoading ? (
                <div className="ipo-empty-inline">
                  <span>Loading upcoming IPOs...</span>
                </div>
              ) : marketIposError ? (
                <div
                  className="ipo-empty-inline"
                  style={{ flexDirection: 'column', gap: '0.6rem', color: 'var(--color-error)' }}
                >
                  <span>{marketIposError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => loadMarketUpcomingIpos(true)}
                  >
                    Try Again
                  </Button>
                </div>
              ) : !marketIposData || marketIposData.ipos.length === 0 ? (
                <div className="ipo-empty-inline">
                  <span>No upcoming IPOs scheduled for this period.</span>
                </div>
              ) : (
                <>
                  {marketIposData.planNotice && (
                    <div
                      style={{
                        marginBottom: '0.75rem',
                        padding: '0.55rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'rgba(245, 158, 11, 0.12)',
                        color: '#b45309',
                        fontSize: '0.8rem',
                        fontWeight: 600
                      }}
                    >
                      {marketIposData.planNotice}
                    </div>
                  )}
                  {marketIposData.truncatedByLimit && (
                    <div
                      style={{
                        marginBottom: '0.75rem',
                        padding: '0.55rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'rgba(245, 158, 11, 0.12)',
                        color: '#b45309',
                        fontSize: '0.8rem',
                        fontWeight: 600
                      }}
                    >
                      Showing first {marketIposData.ipos.length} IPOs (pagination limit reached).
                    </div>
                  )}
                  <Table
                    data={marketIposData.ipos}
                    keyExtractor={(ipo) => ipo.id || ipo.slug}
                    mobileMode="cards"
                    columns={[
                      {
                        key: 'companyName',
                        header: 'Company',
                        priority: 'primary',
                        render: (ipo) => (
                          <div>
                            <div className="ipo-row-primary">{ipo.companyName}</div>
                            <div className="ipo-row-sub">
                              {ipo.ipoType}
                              {ipo.symbol ? ` • ${ipo.symbol}` : ''}
                            </div>
                          </div>
                        )
                      },
                      {
                        key: 'ipoType',
                        header: 'Type',
                        render: (ipo) => (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background:
                                ipo.ipoType === 'SME'
                                  ? 'rgba(245, 158, 11, 0.14)'
                                  : 'rgba(99, 102, 241, 0.14)',
                              color:
                                ipo.ipoType === 'SME' ? '#b45309' : 'var(--color-primary)',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {ipo.ipoType}
                          </span>
                        )
                      },
                      {
                        key: 'openingDate',
                        header: 'Open Date',
                        render: (ipo) => (
                          <span style={{ whiteSpace: 'nowrap' }}>
                            {formatShortDate(ipo.openingDate || undefined)}
                          </span>
                        )
                      },
                      {
                        key: 'closingDate',
                        header: 'Close Date',
                        render: (ipo) => (
                          <span style={{ whiteSpace: 'nowrap' }}>
                            {formatShortDate(ipo.closingDate || undefined)}
                          </span>
                        )
                      },
                      {
                        key: 'listingDate',
                        header: 'Listing Date',
                        render: (ipo) => (
                          <span style={{ whiteSpace: 'nowrap' }}>
                            {ipo.listingDate ? formatShortDate(ipo.listingDate) : '—'}
                          </span>
                        )
                      },
                      {
                        key: 'priceBand',
                        header: 'Price Band',
                        priority: 'primary',
                        render: (ipo) => (
                          <span style={{ whiteSpace: 'nowrap' }}>{ipo.priceBand || '—'}</span>
                        )
                      },
                      {
                        key: 'lotSize',
                        header: 'Lot Size',
                        align: 'right',
                        numeric: true,
                        render: (ipo) =>
                          ipo.lotSize ? `${ipo.lotSize} shares` : '—'
                      },
                      {
                        key: 'issueSize',
                        header: 'Issue Size',
                        align: 'right',
                        render: (ipo) => (
                          <span style={{ whiteSpace: 'nowrap' }}>{ipo.issueSize || '—'}</span>
                        )
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (ipo) => (
                          <span
                            style={{
                              textTransform: 'capitalize',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: 'var(--color-secondary)',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {ipo.status}
                          </span>
                        )
                      },
                      {
                        key: 'actions',
                        header: '',
                        isActions: true,
                        align: 'right',
                        render: (ipo) => (
                          <Button
                            type="button"
                            variant="outline"
                            style={{ padding: '4px 10px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                            onClick={() => handleReferenceMarketIpo(ipo)}
                          >
                            Apply
                          </Button>
                        )
                      }
                    ]}
                  />
                </>
              )}
            </section>

            <section className="ipo-panel">
              <div className="ipo-panel-header">
                <div>
                  <h2 className="ipo-panel-title">Your Saved Upcoming IPOs ({upcomingIpos.length})</h2>
                  <p className="ipo-panel-sub">Manually added or imported IPO pipeline (auto-closes after closing day).</p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    variant="outline"
                    icon="screenshot_region"
                    onClick={() => setIsUpcomingScreenshotOpen(true)}
                  >
                    Import from screenshot
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    icon="add"
                    onClick={() => {
                      setEditingUpcomingIpo(null);
                      setIsAddUpcomingIpoOpen(true);
                    }}
                  >
                    Add IPO
                  </Button>
                </div>
              </div>

              {upcomingIpos.length === 0 ? (
                <div className="ipo-empty-inline">
                  <span>No upcoming IPOs yet. Click &quot;Add IPO&quot; above to add one.</span>
                </div>
              ) : (
                <Table
                  data={upcomingIpos}
                  keyExtractor={(ipo) => ipo.id}
                  mobileMode="cards"
                  columns={[
                    {
                      key: 'companyName',
                      header: 'Company',
                      priority: 'primary',
                      render: (ipo) => <span className="ipo-row-primary">{ipo.companyName}</span>
                    },
                    {
                      key: 'priceBand',
                      header: 'Price & Lot',
                      priority: 'primary',
                      render: (ipo) => (
                        <div>
                          <div>{ipo.priceBand}</div>
                          <div className="ipo-row-sub">{ipo.shares} Shares / Lot</div>
                        </div>
                      )
                    },
                    {
                      key: 'window',
                      header: 'Open – Close',
                      render: (ipo) =>
                        `${formatShortDate(ipo.openingDate)} – ${formatShortDate(ipo.closingDate)}`
                    },
                    {
                      key: 'resultDate',
                      header: 'Result',
                      render: (ipo) => formatShortDate(ipo.resultDate)
                    },
                    {
                      key: 'listingDate',
                      header: 'Listing',
                      render: (ipo) => formatShortDate(ipo.listingDate)
                    },
                    {
                      key: 'actions',
                      header: '',
                      isActions: true,
                      align: 'right',
                      render: (ipo) => (
                        <RowActionsMenu
                          ariaLabel={`Actions for ${ipo.companyName}`}
                          items={[
                            {
                              label: 'Edit',
                              icon: 'edit',
                              onClick: () => {
                                setEditingUpcomingIpo(ipo);
                                setIsAddUpcomingIpoOpen(true);
                              }
                            },
                            {
                              label: 'Delete',
                              icon: 'delete',
                              danger: true,
                              onClick: () => handleDeleteUpcomingIpo(ipo.id)
                            }
                          ]}
                        />
                      )
                    }
                  ]}
                />
              )}
            </section>

            {/* Collapsible: Allotment & Refund Events */}
            <section className="ipo-panel">
              <button
                type="button"
                className="ipo-accordion-trigger"
                onClick={() => toggleAccordion('upcomingEvents')}
                aria-expanded={accordions.upcomingEvents}
              >
                <div className="ipo-accordion-title-wrap">
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-secondary)' }}>
                    calendar_month
                  </span>
                  <span>Allotment &amp; Refund Events (Next 7 Days)</span>
                </div>
                <span className="material-symbols-outlined">
                  {accordions.upcomingEvents ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {accordions.upcomingEvents && (
                <div className="ipo-accordion-body">
                  {upcomingDates.length === 0 ? (
                    <div className="ipo-empty-inline">
                      <span>No upcoming allotment or refund dates in the next 7 days.</span>
                    </div>
                  ) : (
                    <Table
                      data={upcomingDates}
                      keyExtractor={(item) => `up-evt-${item.ipoName}-${item.date}-${item.type}`}
                      mobileMode="cards"
                      columns={[
                        {
                          key: 'ipoName',
                          header: 'IPO',
                          priority: 'primary',
                          render: (item) => <span className="ipo-row-primary">{item.ipoName}</span>
                        },
                        {
                          key: 'totalBlocked',
                          header: 'Blocked',
                          align: 'right',
                          numeric: true,
                          priority: 'primary',
                          render: (item) => <span style={{ fontWeight: 700 }}>{formatRupees(item.totalBlocked)}</span>
                        },
                        {
                          key: 'type',
                          header: 'Type',
                          render: (item) => (item.type === 'allotment' ? 'Allotment' : 'Refund')
                        },
                        {
                          key: 'date',
                          header: 'Date',
                          render: (item) => `${formatShortDate(item.date)} (${item.relativeLabel})`
                        },
                        {
                          key: 'accountsCount',
                          header: 'Accounts',
                          align: 'right',
                          numeric: true
                        }
                      ]}
                    />
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ─── TAB 3: MY IPOS (Pending Result Only) ─── */}
        {activeTab === 'my-ipos' && (
          <div className="ipo-tab-stack">
            <section className="ipo-panel">
              <div className="ipo-panel-header">
                <div>
                  <h2 className="ipo-panel-title">Pending Result IPOs ({appliedApps.length})</h2>
                  <p className="ipo-panel-sub">Currently applied IPOs awaiting allotment result.</p>
                </div>
                <div className="ipo-panel-actions">
                  {needsActionApps.length > 0 && (
                    <button
                      type="button"
                      className="ipo-btn-secondary"
                      onClick={handleOpenBulkResults}
                    >
                      Update Results
                    </button>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    icon="add"
                    onClick={() => setIsAddApplicationOpen(true)}
                  >
                    Add Application
                  </Button>
                </div>
              </div>

              {appliedApps.length === 0 ? (
                <div className="ipo-empty-inline">
                  <span>No applied IPOs with pending results.</span>
                </div>
              ) : (
                <Table
                  data={appliedApps}
                  keyExtractor={(app) => `my-pending-${app.id}`}
                  mobileMode="cards"
                  columns={[
                    {
                      key: 'ipoName',
                      header: 'Company',
                      priority: 'primary',
                      render: (app) => {
                        const acc = accounts.find((a) => a.id === app.accountId);
                        return (
                          <div>
                            <div className="ipo-row-primary">{app.ipoName}</div>
                            <div className="ipo-row-sub">
                              {acc?.nickname || 'Account'} ({acc?.brokerName || 'Broker'})
                            </div>
                          </div>
                        );
                      }
                    },
                    {
                      key: 'amountBlocked',
                      header: 'Blocked',
                      align: 'right',
                      numeric: true,
                      priority: 'primary',
                      render: (app) => <span style={{ fontWeight: 700 }}>{formatRupees(app.amountBlocked)}</span>
                    },
                    {
                      key: 'lots',
                      header: 'Lots',
                      render: (app) => `${app.lots} Lot${app.lots === 1 ? '' : 's'}`
                    },
                    {
                      key: 'resultDate',
                      header: 'Result Date',
                      render: (app) => getRelativeDateLabel(app.resultDate || app.allotmentDate)
                    },
                    {
                      key: 'actions',
                      header: '',
                      isActions: true,
                      align: 'right',
                      render: (app) => (
                        <button
                          type="button"
                          className="ipo-btn-secondary"
                          onClick={() => handleOpenResultForApp(app)}
                        >
                          Update Result
                        </button>
                      )
                    }
                  ]}
                />
              )}
            </section>
          </div>
        )}

        {/* ─── TAB 4: DAILY RETURNS ─── */}
        {activeTab === 'daily-returns' && (
          <div className="ipo-tab-stack">
            <DailyReturnsPanel />
          </div>
        )}

        {/* ─── TAB 5: REPORTS ─── */}
        {activeTab === 'reports' && (
          <div className="ipo-tab-stack">
            <section className="ipo-panel">
              <div className="ipo-panel-header">
                <div>
                  <h2 className="ipo-panel-title">Reports &amp; Exports</h2>
                  <p className="ipo-panel-sub">Open Monthly Report, Total Overview, Daily Returns History, or Email Stock Report.</p>
                </div>
              </div>
              <div className="ipo-reports-links">
                <Link to={ROUTES.IPO_MONTHLY_REPORT} className="ipo-btn-secondary">
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    calendar_month
                  </span>
                  <span>Open Monthly Report &amp; Charts</span>
                </Link>
                <Link to={ROUTES.IPO_TOTAL_OVERVIEW} className="ipo-btn-secondary">
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    summarize
                  </span>
                  <span>Open Total Overview</span>
                </Link>
                <Link to={ROUTES.IPO_DAILY_RETURNS_HISTORY} className="ipo-btn-secondary">
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    history
                  </span>
                  <span>Open Daily Returns History</span>
                </Link>
                <Button
                  type="button"
                  variant="primary"
                  icon="mail"
                  onClick={() => setIsStockReportModalOpen(true)}
                  disabled={isSendingStockReport}
                >
                  {isSendingStockReport ? 'Sending...' : 'Email Stock Report'}
                </Button>
              </div>
            </section>
          </div>
        )}
          </>
        )}
      </main>

      {/* Modals */}
      <QuickResultModal
        isOpen={isQuickResultOpen}
        onClose={() => setIsQuickResultOpen(false)}
        ipoGroup={selectedGroupForResult}
        onSuccess={loadData}
      />

      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        accountToEdit={accountToEdit}
        onSuccess={loadData}
      />

      <AddUpcomingIpoModal
        isOpen={isAddUpcomingIpoOpen}
        onClose={() => {
          setIsAddUpcomingIpoOpen(false);
          setEditingUpcomingIpo(null);
        }}
        onSuccess={loadData}
        ipoToEdit={editingUpcomingIpo}
      />

      <UpcomingIpoScreenshotModal
        isOpen={isUpcomingScreenshotOpen}
        onClose={() => setIsUpcomingScreenshotOpen(false)}
        onSuccess={loadData}
        onEnterManually={() => {
          setEditingUpcomingIpo(null);
          setIsAddUpcomingIpoOpen(true);
        }}
      />

      <AddApplicationModal
        isOpen={isAddApplicationOpen}
        onClose={() => {
          setIsAddApplicationOpen(false);
          setPreselectedAppIpo(null);
        }}
        onSuccess={loadData}
        upcomingIpos={upcomingIpos}
        accounts={accounts}
        preselectedIpo={preselectedAppIpo}
      />

      <AccountDetailModal
        isOpen={Boolean(selectedAccountForDetail)}
        onClose={() => setSelectedAccountForDetail(null)}
        account={selectedAccountForDetail}
        onEdit={(acc) => {
          setAccountToEdit(acc);
          setIsAccountModalOpen(true);
        }}
        onRefresh={loadData}
      />

      <VoiceCommandModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onActionComplete={loadData}
      />

      <MetricDetailModal
        isOpen={Boolean(selectedMetricForModal)}
        onClose={() => setSelectedMetricForModal(null)}
        metricType={selectedMetricForModal}
        accounts={accounts}
        applications={applications}
        needsActionApps={needsActionApps}
        onOpenResultForApp={handleOpenResultForApp}
        onRefresh={loadData}
        onOpenVerifyModal={(acc) => {
          setSelectedAccountForDetail(acc);
        }}
      />

      <BottomNav navItems={MAIN_NAV_ITEMS} />

      <EmailReportModal
        isOpen={isStockReportModalOpen}
        onClose={() => setIsStockReportModalOpen(false)}
        title="Email Stock Report"
        onSend={handleEmailStockReport}
        isSending={isSendingStockReport}
      />
    </div>
  );
};
