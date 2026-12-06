import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { EmailReportModal } from '../../../components/common/EmailReportModal';
import type { EmailReportRange } from '../../../components/common/EmailReportModal';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { QuickApplyModal } from '../components/QuickApplyModal';
import { QuickResultModal } from '../components/QuickResultModal';
import { AccountModal } from '../components/AccountModal';
import { AccountDetailModal } from '../components/AccountDetailModal';
import { VoiceCommandModal } from '../components/VoiceCommandModal';
import { MetricDetailModal } from '../components/MetricDetailModal';
import type { MetricType } from '../components/MetricDetailModal';
import { AddUpcomingIpoModal } from '../components/AddUpcomingIpoModal';
import { AddApplicationModal } from '../components/AddApplicationModal';
import { FinalStatementSection } from '../components/FinalStatementSection';
import { ipoService } from '../services/ipoService';
import type {
  AccountWithDerived,
  IpoApplication,
  IpoGroup,
  IpoSummaryStats,
  UpcomingIpo
} from '../types/ipo.types';
import { formatRupees, formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

export const IPODashboardPage: React.FC = () => {
  const [stats, setStats] = useState<IpoSummaryStats | null>(null);
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [needsActionApps, setNeedsActionApps] = useState<(IpoApplication & { accountNickname: string; brokerName: string })[]>([]);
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
  const [selectedMetricForModal, setSelectedMetricForModal] = useState<MetricType | null>(null);
  const [isQuickApplyOpen, setIsQuickApplyOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isQuickResultOpen, setIsQuickResultOpen] = useState(false);
  const [isAddUpcomingIpoOpen, setIsAddUpcomingIpoOpen] = useState(false);
  const [editingUpcomingIpo, setEditingUpcomingIpo] = useState<UpcomingIpo | null>(null);
  const [isAddApplicationOpen, setIsAddApplicationOpen] = useState(false);
  const [selectedGroupForResult, setSelectedGroupForResult] = useState<IpoGroup | null>(null);
  const [selectedAccountForDetail, setSelectedAccountForDetail] = useState<AccountWithDerived | null>(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountToEdit, setAccountToEdit] = useState<AccountWithDerived | null>(null);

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

  const handleDeleteUpcomingIpo = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await ipoService.deleteUpcomingIpo(id);
      toast.success('Upcoming IPO removed');
      loadData();
    } catch (err: any) {
      toast.error('Failed to remove upcoming IPO');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenResultForApp = async (app: IpoApplication) => {
    const groups = await ipoService.getGroupedApplications();
    const match = groups.find((g) => g.ipoName === app.ipoName);
    if (match) {
      setSelectedGroupForResult(match);
      setIsQuickResultOpen(true);
    }
  };

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading IPO portfolios and balances..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        {/* Section Title & Subtitle */}
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                candlestick_chart
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">IPO & Account Tracker</h1>
              <p className="ipo-page-subtitle">
                Track allocations, funds blocked, and results across multiple demat accounts
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="filter-chip"
              onClick={() => {
                ipoService.resetDemoData();
                loadData();
              }}
              title="Reset mock data to initial demo state"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'middle', marginRight: '4px' }}>
                restart_alt
              </span>
              Reset Mock Data
            </button>
            <button
              type="button"
              className="filter-chip"
              onClick={() => setIsStockReportModalOpen(true)}
              disabled={isSendingStockReport}
              title="Generate and email PDF Stock Report for all accounts"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'middle', marginRight: '4px' }}>
                mail
              </span>
              {isSendingStockReport ? 'Sending...' : 'Email Stock Report'}
            </button>
          </div>
        </div>

        {/* Section Navigation Tabs */}
        <IpoTabsNav needsActionCount={needsActionApps.length} />

        {/* 1. Top Summary Cards: 6 Big Metric Blocks fitting the entire screen just like Financial Pulse */}
        <div className="ipo-summary-grid">
          {/* Card 1: Total Balance */}
          <div
            className="ipo-summary-card clickable"
            onClick={() => setSelectedMetricForModal('total_balance')}
            role="button"
            tabIndex={0}
            title="Click to view total balance breakdown by account"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline total">
                  account_balance
                </span>
                <span className="ipo-summary-label">Total Balance (All Accounts)</span>
              </div>
              <span className="ipo-summary-badge">{stats?.totalAccounts || 5} Accounts</span>
            </div>
            <div className="ipo-summary-value">
              {formatRupees(stats?.totalBalance || 0)}
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                Total capital across all registered demat & bank ledgers
              </div>
              <span className="ipo-summary-view-hint">
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>

          {/* Card 2: Blocked in IPOs */}
          <div
            className="ipo-summary-card highlight clickable"
            onClick={() => setSelectedMetricForModal('blocked_ipo')}
            role="button"
            tabIndex={0}
            title="Click to view blocked funds per IPO & account"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline blocked">
                  lock
                </span>
                <span className="ipo-summary-label">Blocked in IPOs</span>
              </div>
              <span className="ipo-summary-badge" style={{ color: 'var(--color-warning)' }}>
                {stats?.activeApplicationsCount || 0} Active
              </span>
            </div>
            <div className="ipo-summary-value" style={{ color: 'var(--color-warning)' }}>
              ({formatRupees(stats?.totalBlocked || 0)})
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                Funds locked in ASBA / UPI mandates awaiting allotment
              </div>
              <span className="ipo-summary-view-hint" style={{ color: 'var(--color-warning)' }}>
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>

          {/* Card 3: Free / Available Balance */}
          <div
            className="ipo-summary-card clickable"
            onClick={() => setSelectedMetricForModal('free_balance')}
            role="button"
            tabIndex={0}
            title="Click to view free & liquid balances per account"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline free">
                  check_circle
                </span>
                <span className="ipo-summary-label">Free / Available Balance</span>
              </div>
              <span className="ipo-summary-badge" style={{ color: 'var(--color-secondary)' }}>
                Liquid
              </span>
            </div>
            <div className="ipo-summary-value" style={{ color: 'var(--color-secondary)' }}>
              {formatRupees(stats?.totalFree || 0)}
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                Liquid capital available for upcoming IPO applications
              </div>
              <span className="ipo-summary-view-hint" style={{ color: 'var(--color-secondary)' }}>
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>

          {/* Card 4: Active IPO Applications */}
          <div
            className="ipo-summary-card clickable"
            onClick={() => setSelectedMetricForModal('active_applications')}
            role="button"
            tabIndex={0}
            title="Click to view all active bids"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline bids">
                  trending_up
                </span>
                <span className="ipo-summary-label">Active IPO Applications</span>
              </div>
              <span className="ipo-summary-badge">Bids Placed</span>
            </div>
            <div className="ipo-summary-value">
              {stats?.activeApplicationsCount || 0}
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                Bids active across Zerodha, Groww, Angel One & HDFC Sky
              </div>
              <span className="ipo-summary-view-hint">
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>

          {/* Card 5: Needs Action */}
          <div
            className="ipo-summary-card clickable"
            onClick={() => setSelectedMetricForModal('needs_action')}
            role="button"
            tabIndex={0}
            title="Click to view and update actions due today"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline action">
                  notification_important
                </span>
                <span className="ipo-summary-label">Needs Action Today</span>
              </div>
              {needsActionApps.length > 0 && (
                <span className="ipo-summary-badge" style={{ background: '#FEE2E2', color: '#DC2626' }}>
                  Action Due
                </span>
              )}
            </div>
            <div
              className="ipo-summary-value"
              style={{ color: needsActionApps.length > 0 ? '#EF4444' : 'var(--color-on-surface)' }}
            >
              {needsActionApps.length}
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                {needsActionApps.length > 0
                  ? 'Allotment basis or refund unblock requires your update'
                  : 'All allotments and refunds are up-to-date'}
              </div>
              <span className="ipo-summary-view-hint" style={{ color: needsActionApps.length > 0 ? '#DC2626' : 'var(--color-primary)' }}>
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>

          {/* Card 6: Accounts Reconciled */}
          <div
            className="ipo-summary-card clickable"
            onClick={() => setSelectedMetricForModal('accounts_audited')}
            role="button"
            tabIndex={0}
            title="Click to view daily audit reconciliation status"
          >
            <div className="ipo-summary-header">
              <div className="ipo-summary-title-group">
                <span className="material-symbols-outlined ipo-summary-icon-inline audit">
                  verified
                </span>
                <span className="ipo-summary-label">Accounts Reconciled</span>
              </div>
              <span className="ipo-summary-badge">Audit Progress</span>
            </div>
            <div className="ipo-summary-value" style={{ color: 'var(--color-primary)' }}>
              {stats?.verifiedTodayCount || 0} / {stats?.totalAccounts || 5}
            </div>
            <div className="ipo-summary-bottom-row">
              <div className="ipo-summary-sub">
                Accounts verified with bank/broker ledger in last 24h
              </div>
              <span className="ipo-summary-view-hint">
                View Details
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  arrow_forward
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* 2. "Needs Action" List: IPOs where allotment/refund date is today or passed */}
        {needsActionApps.length > 0 && (
          <div className="needs-action-section">
            <div className="needs-action-card">
              <div className="needs-action-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    notification_important
                  </span>
                  <span>Needs Action ({needsActionApps.length})</span>
                </div>
                <button
                  type="button"
                  className="quick-link-btn"
                  onClick={() => setSelectedMetricForModal('needs_action')}
                  style={{ color: '#F87171' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '15px', verticalAlign: 'middle', marginRight: '4px' }}>
                    open_in_new
                  </span>
                  View in Modal
                </button>
              </div>

              <div className="needs-action-list">
                {needsActionApps.map((app) => (
                  <div key={app.id} className="needs-action-item">
                    <div className="needs-action-info">
                      <div className="needs-action-title">
                        {app.ipoName}
                      </div>
                      <div className="needs-action-meta">
                        <span>{app.accountNickname} ({app.brokerName})</span>
                        <span>•</span>
                        <span className="action-badge-urgent">
                          Result Date: {getRelativeDateLabel(app.resultDate || app.allotmentDate)}
                        </span>
                        <span>•</span>
                        <strong>{formatRupees(app.amountBlocked)} blocked</strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="ipo-fab-btn"
                      style={{ padding: '8px 16px', fontSize: '12px', boxShadow: 'none' }}
                      onClick={() => handleOpenResultForApp(app)}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        how_to_reg
                      </span>
                      Update Result
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. "Upcoming Dates" Timeline: next allotment and refund dates (next 7 days) & Pipeline */}
        <div className="upcoming-section">
          <div className="section-title-row">
            <h2 className="section-heading">
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                calendar_month
              </span>
              Upcoming Dates & IPOs
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="quick-link-btn"
                onClick={() => {
                  setEditingUpcomingIpo(null);
                  setIsAddUpcomingIpoOpen(true);
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '4px' }}>
                  add
                </span>
                Add Upcoming IPO
              </button>
              <span style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)' }}>
                {upcomingDates.length} event(s)
              </span>
            </div>
          </div>

          {/* Upcoming IPO Pipeline Cards (if any) */}
          {upcomingIpos.length > 0 && (
            <div style={{ marginBottom: '1.75rem' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-on-surface-variant)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-primary)' }}>
                  new_releases
                </span>
                Upcoming IPO Pipeline ({upcomingIpos.length})
              </div>
              <div className="upcoming-ipos-grid">
                {upcomingIpos.map((ipo) => (
                  <div key={ipo.id} className="upcoming-ipo-card">
                    <div className="upcoming-ipo-card-header">
                      <div>
                        <div className="upcoming-ipo-company">{ipo.companyName}</div>
                        <div className="upcoming-ipo-sub">
                          <span className="upcoming-ipo-tag">Price: {ipo.priceBand}</span>
                          <span className="upcoming-ipo-tag">{ipo.shares} Shares / Lot</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          className="header-logout-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingUpcomingIpo(ipo);
                            setIsAddUpcomingIpoOpen(true);
                          }}
                          title="Edit upcoming IPO"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit</span>
                        </button>
                        <button
                          type="button"
                          className="header-logout-btn"
                          onClick={(e) => handleDeleteUpcomingIpo(ipo.id, e)}
                          title="Delete upcoming IPO"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>delete</span>
                        </button>
                      </div>
                    </div>

                    <div className="upcoming-ipo-dates-grid">
                      <div className="upcoming-date-box">
                        <span className="upcoming-date-label">Opens</span>
                        <span className="upcoming-date-val">{formatShortDate(ipo.openingDate)}</span>
                      </div>
                      <div className="upcoming-date-box">
                        <span className="upcoming-date-label">Closes</span>
                        <span className="upcoming-date-val">{formatShortDate(ipo.closingDate)}</span>
                      </div>
                      <div className="upcoming-date-box highlight-allotment">
                        <span className="upcoming-date-label">Result Date</span>
                        <span className="upcoming-date-val">{formatShortDate(ipo.resultDate)}</span>
                      </div>
                      <div className="upcoming-date-box highlight-listing">
                        <span className="upcoming-date-label">Listing Date</span>
                        <span className="upcoming-date-val">{formatShortDate(ipo.listingDate)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline of immediate events (Allotment / Refund next 7 days) */}
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-on-surface-variant)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-secondary)' }}>
              event_upcoming
            </span>
            Allotment & Refund Events (Next 7 Days)
          </div>

          {upcomingDates.length === 0 ? (
            <div style={{ padding: '1.75rem', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-2xl)', border: '1px dashed var(--color-outline-variant)', color: 'var(--color-on-surface-variant)', fontSize: '14px' }}>
              No upcoming allotment or refund dates in the next 7 days.
            </div>
          ) : (
            <div className="timeline-grid">
              {upcomingDates.map((item, idx) => (
                <div key={idx} className={`timeline-card ${item.type}`}>
                  <div>
                    <div className="timeline-card-header">
                      <span className={`timeline-badge ${item.type}`}>
                        {item.type === 'allotment' ? 'Allotment' : 'Refund'}
                      </span>
                      <span className="timeline-rel-date">{item.relativeLabel}</span>
                    </div>
                    <div className="timeline-ipo-name">{item.ipoName}</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)', fontWeight: 500 }}>
                      Scheduled: {formatShortDate(item.date)}
                    </div>
                  </div>

                  <div className="timeline-card-footer">
                    <span>{item.accountsCount} Account{item.accountsCount > 1 ? 's' : ''}</span>
                    <strong style={{ fontSize: '14px', fontFamily: 'var(--font-family-display)' }}>
                      ({formatRupees(item.totalBlocked)})
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Applications in IPO: active applied IPOs with Add Application button */}
        <div style={{ marginBottom: '2.5rem' }}>
          <div className="section-title-row">
            <h2 className="section-heading">
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                assignment_turned_in
              </span>
              Applications in IPO
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="quick-link-btn"
                onClick={() => setIsAddApplicationOpen(true)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '4px' }}>
                  add
                </span>
                Add Application
              </button>
              <span style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)' }}>
                {applications.filter((a) => a.status === 'applied').length} applied
              </span>
            </div>
          </div>

          {applications.filter((a) => a.status === 'applied').length === 0 ? (
            <div style={{ padding: '1.75rem', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-2xl)', border: '1px dashed var(--color-outline-variant)', color: 'var(--color-on-surface-variant)', fontSize: '14px' }}>
              No active IPO applications yet. Click <strong>&quot;+ Add Application&quot;</strong> to apply for upcoming IPOs from multiple accounts.
            </div>
          ) : (
            <div className="applied-ipos-grid">
              {applications.filter((a) => a.status === 'applied').map((app) => {
                const acc = accounts.find((a) => a.id === app.accountId);
                return (
                  <div key={app.id} className="applied-ipo-card">
                    <div className="applied-ipo-card-top">
                      <div>
                        <div className="applied-ipo-title">{app.ipoName}</div>
                        <div className="applied-ipo-acc">
                          {acc?.nickname || 'Account'} &bull; {acc?.brokerName || 'Broker'}
                        </div>
                      </div>
                      <span className="applied-status-badge">
                        Applied
                      </span>
                    </div>

                    <div className="applied-ipo-details">
                      <div className="applied-detail-item">
                        <span className="applied-detail-lbl">Lots Applied</span>
                        <span className="applied-detail-val">{app.lots} Lot{app.lots > 1 ? 's' : ''}</span>
                      </div>
                      <div className="applied-detail-item">
                        <span className="applied-detail-lbl">Blocked Amount</span>
                        <span className="applied-detail-val highlight-val">{formatRupees(app.amountBlocked)}</span>
                      </div>
                      <div className="applied-detail-item">
                        <span className="applied-detail-lbl">Applied On</span>
                        <span className="applied-detail-val">{formatShortDate(app.appliedDate)}</span>
                      </div>
                      <div className="applied-detail-item">
                        <span className="applied-detail-lbl">Result Date</span>
                        <span className="applied-detail-val">{formatShortDate(app.resultDate || app.allotmentDate)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. Accounts Overview: Full-width spacious grid matching the above boxes */}
        <div style={{ marginBottom: '3rem' }}>
          <div className="section-title-row">
            <h2 className="section-heading">
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                account_balance_wallet
              </span>
              Accounts Overview
            </h2>
            <button
              type="button"
              className="quick-link-btn"
              onClick={() => {
                setAccountToEdit(null);
                setIsAccountModalOpen(true);
              }}
              style={{ fontSize: '13px' }}
            >
              + Add Account
            </button>
          </div>

          <div className="accounts-grid">
            {accounts.map((acc) => {
              const blockedPct = acc.balance > 0 ? (acc.blockedAmount / acc.balance) * 100 : 0;

              return (
                <div
                  key={acc.id}
                  className="account-mini-card"
                  onClick={() => setSelectedAccountForDetail(acc)}
                  role="button"
                  tabIndex={0}
                  title="Click to view detailed account portfolio"
                >
                  <div>
                    <div className="account-card-top">
                      <div>
                        <div className="account-card-nick">{acc.nickname}</div>
                        <div className="account-card-broker">{acc.brokerName}</div>
                      </div>
                    </div>

                    <div className="account-balance-row">
                      <div className="account-balance-total">{formatRupees(acc.balance)}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-on-surface-muted)', fontWeight: 500, marginTop: '2px' }}>
                        Total Ledger Balance
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="account-split-bar" style={{ height: '7px', margin: '8px 0' }}>
                      <div className="split-blocked" style={{ width: `${blockedPct}%` }} />
                      <div className="split-free" style={{ width: `${100 - blockedPct}%` }} />
                    </div>

                    <div className="account-split-labels">
                      <span className="label-blocked">
                        Blocked: ({formatRupees(acc.blockedAmount)})
                      </span>
                      <span className="label-free">
                        Free: {formatRupees(acc.freeAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Final Statement of Account (Last Section) */}
        <FinalStatementSection refreshTrigger={accounts.length} />
      </main>

      {/* Floating Action Button: + Apply IPO & Mic button */}
      <div className="ipo-fab-container">
        <button
          type="button"
          className="ipo-mic-fab"
          onClick={() => setIsVoiceModalOpen(true)}
          title="Voice Command for IPO"
          aria-label="Voice Command"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }}>
            mic
          </span>
        </button>

        <button
          type="button"
          className="ipo-fab-btn"
          onClick={() => setIsQuickApplyOpen(true)}
          title="Apply for an IPO"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
            add
          </span>
          <span>+ Apply IPO</span>
        </button>
      </div>

      {/* Modals */}
      <QuickApplyModal
        isOpen={isQuickApplyOpen}
        onClose={() => setIsQuickApplyOpen(false)}
        onSuccess={loadData}
      />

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

      <AddApplicationModal
        isOpen={isAddApplicationOpen}
        onClose={() => setIsAddApplicationOpen(false)}
        onSuccess={loadData}
        upcomingIpos={upcomingIpos}
        accounts={accounts}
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
