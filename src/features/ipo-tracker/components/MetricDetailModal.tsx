import React, { useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import { IpoStatusBadge } from './IpoStatusBadge';
import { ipoService } from '../services/ipoService';
import toast from 'react-hot-toast';
import type {
  AccountWithDerived,
  IpoApplication
} from '../types/ipo.types';
import { formatRupees, formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';

export type MetricType =
  | 'total_balance'
  | 'blocked_ipo'
  | 'free_balance'
  | 'active_applications'
  | 'needs_action'
  | 'accounts_audited';

interface MetricDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  metricType: MetricType | null;
  accounts: AccountWithDerived[];
  applications: IpoApplication[];
  needsActionApps: (IpoApplication & { accountNickname: string; brokerName: string })[];
  onOpenResultForApp?: (app: IpoApplication) => void;
  onOpenVerifyModal?: (acc: AccountWithDerived) => void;
  onRefresh?: () => Promise<void> | void;
}

export const MetricDetailModal: React.FC<MetricDetailModalProps> = ({
  isOpen,
  onClose,
  metricType,
  accounts,
  applications,
  needsActionApps,
  onOpenResultForApp,
  onRefresh
}) => {
  const [verifyingAccountId, setVerifyingAccountId] = useState<string | null>(null);

  if (!metricType || !isOpen) return null;

  const handleVerifyAccount = async (acc: AccountWithDerived) => {
    setVerifyingAccountId(acc.id);
    try {
      await ipoService.verifyAccount(acc.id, acc.balance, false);
      toast.success(`Verified ${acc.nickname}`);
      await onRefresh?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to verify account');
    } finally {
      setVerifyingAccountId(null);
    }
  };

  const accountsMap = new Map(accounts.map((a) => [a.id, a]));
  const activeApps = applications.filter((a) => a.status === 'applied');

  const totalBalanceSum = accounts.reduce((sum, a) => sum + a.balance, 0);
  const totalBlockedSum = accounts.reduce((sum, a) => sum + a.blockedAmount, 0);
  const totalFreeSum = totalBalanceSum - totalBlockedSum;

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

  // Title configuration
  const getModalConfig = () => {
    switch (metricType) {
      case 'total_balance':
        return {
          title: 'Total Balance Breakdown (All Accounts)',
          icon: 'account_balance',
          accentColor: 'var(--color-primary)'
        };
      case 'blocked_ipo':
        return {
          title: 'Blocked in IPOs Breakdown',
          icon: 'lock',
          accentColor: 'var(--color-warning)'
        };
      case 'free_balance':
        return {
          title: 'Free & Available Balance Breakdown',
          icon: 'check_circle',
          accentColor: 'var(--color-secondary)'
        };
      case 'active_applications':
        return {
          title: 'Active IPO Applications',
          icon: 'trending_up',
          accentColor: 'var(--color-primary)'
        };
      case 'needs_action':
        return {
          title: 'Applications Requiring Action Today',
          icon: 'notification_important',
          accentColor: '#DC2626'
        };
      case 'accounts_audited':
        return {
          title: 'Account Reconciliation & Audit Details',
          icon: 'verified',
          accentColor: 'var(--color-primary)'
        };
    }
  };

  const config = getModalConfig();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={config.title} size="wide">
      <div className="modal-scroll-content">
        {/* Metric 1: Total Balance Table */}
        {metricType === 'total_balance' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'var(--color-surface-container-low)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--color-outline-variant)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-on-surface-muted)' }}>
                  Combined Ledger Capital
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-on-surface)', fontFamily: 'var(--font-family-display)' }}>
                  {formatRupees(totalBalanceSum)}
                </div>
              </div>
              <span className="owner-pill" style={{ padding: '6px 12px', fontSize: '12px' }}>
                {accounts.length} Accounts Registered
              </span>
            </div>

            <div className="table-scroll-container">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">Account Name</th>
                    <th className="table-header-cell">Broker & Owner</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Total Balance</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Share of Portfolio</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {accounts.map((acc) => {
                    const pct = totalBalanceSum > 0 ? (acc.balance / totalBalanceSum) * 100 : 0;
                    return (
                      <tr key={acc.id} className="table-row">
                        <td className="table-cell">
                          <strong>{acc.nickname}</strong>
                        </td>
                        <td className="table-cell">
                          <span>{acc.brokerName}</span>
                        </td>
                        <td className="table-cell" style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'var(--font-family-display)', fontSize: '15px' }}>
                          {formatRupees(acc.balance)}
                        </td>
                        <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>
                          {pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--color-surface-container-low)', borderTop: '2px solid var(--color-outline-variant)', fontWeight: 800 }}>
                    <td className="table-cell" colSpan={2}>
                      <strong>Grand Total Across All Accounts</strong>
                    </td>
                    <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-primary)', fontSize: '16px', fontFamily: 'var(--font-family-display)' }}>
                      <strong>{formatRupees(totalBalanceSum)}</strong>
                    </td>
                    <td className="table-cell" style={{ textAlign: 'right' }}>
                      100.0%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Metric 2: Blocked in IPOs Table */}
        {metricType === 'blocked_ipo' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'linear-gradient(135deg, rgba(217, 119, 6, 0.1) 0%, rgba(217, 119, 6, 0.05) 100%)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid rgba(217, 119, 6, 0.25)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-warning)' }}>
                  Total Blocked in UPI / ASBA Mandates
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)' }}>
                  ({formatRupees(totalBlockedSum)})
                </div>
              </div>
              <span className="owner-pill" style={{ background: 'var(--color-warning-light)', color: 'var(--color-warning)', padding: '6px 12px', fontSize: '12px' }}>
                {activeApps.length} Active IPO Applications
              </span>
            </div>

            {activeApps.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-muted)', fontSize: '14px' }}>
                No funds currently blocked in any IPOs.
              </div>
            ) : (
              <div className="table-scroll-container">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-header-cell">Account Name</th>
                      <th className="table-header-cell">Company Name (IPO)</th>
                      <th className="table-header-cell" style={{ textAlign: 'right' }}>Money Blocked (in bracket)</th>
                      <th className="table-header-cell">Allotment Date</th>
                    </tr>
                  </thead>
                  <tbody className="table-body">
                    {activeApps.map((app) => {
                      const acc = accountsMap.get(app.accountId);
                      return (
                        <tr key={app.id} className="table-row">
                          <td className="table-cell">
                            <strong>{acc?.nickname || 'Account'}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                              {acc?.brokerName}
                            </div>
                          </td>
                          <td className="table-cell">
                            <span style={{ fontWeight: 700, color: 'var(--color-on-surface)' }}>
                              {app.ipoName}
                            </span>
                            <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)' }}>
                              {app.lots} Lot{app.lots > 1 ? 's' : ''} • Applied: {formatShortDate(app.appliedDate)}
                            </div>
                          </td>
                          <td className="table-cell" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)', fontSize: '15px' }}>
                            ({formatRupees(app.amountBlocked)})
                          </td>
                          <td className="table-cell">
                            <span style={{ fontWeight: 600 }}>{formatShortDate(app.allotmentDate)}</span>
                            <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)' }}>
                              {getRelativeDateLabel(app.allotmentDate)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'var(--color-surface-container-low)', borderTop: '2px solid var(--color-outline-variant)', fontWeight: 800 }}>
                      <td className="table-cell" colSpan={2}>
                        <strong>Total Amount Currently Blocked</strong>
                      </td>
                      <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-warning)', fontSize: '16px', fontFamily: 'var(--font-family-display)' }}>
                        <strong>({formatRupees(totalBlockedSum)})</strong>
                      </td>
                      <td className="table-cell" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Metric 3: Free / Available Balance Table */}
        {metricType === 'free_balance' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'linear-gradient(135deg, rgba(5, 150, 105, 0.1) 0%, rgba(5, 150, 105, 0.05) 100%)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-secondary)' }}>
                  Total Free & Liquid Balance
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-secondary)', fontFamily: 'var(--font-family-display)' }}>
                  {formatRupees(totalFreeSum)}
                </div>
              </div>
              <span className="owner-pill" style={{ background: 'var(--color-secondary-light)', color: 'var(--color-secondary)', padding: '6px 12px', fontSize: '12px' }}>
                Ready to Deploy in New IPOs
              </span>
            </div>

            <div className="table-scroll-container">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">Account Name</th>
                    <th className="table-header-cell">Broker & Owner</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Total Balance</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Blocked in IPOs</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Free Balance Right Now</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {accounts.map((acc) => (
                    <tr key={acc.id} className="table-row">
                      <td className="table-cell">
                        <strong>{acc.nickname}</strong>
                      </td>
                      <td className="table-cell">
                        <span>{acc.brokerName}</span>
                      </td>
                      <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-on-surface-variant)' }}>
                        {formatRupees(acc.balance)}
                      </td>
                      <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-warning)', fontWeight: 600 }}>
                        {acc.blockedAmount > 0 ? `(${formatRupees(acc.blockedAmount)})` : '₹0'}
                      </td>
                      <td className="table-cell" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--color-secondary)', fontFamily: 'var(--font-family-display)', fontSize: '15px' }}>
                        {formatRupees(acc.freeAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--color-surface-container-low)', borderTop: '2px solid var(--color-outline-variant)', fontWeight: 800 }}>
                    <td className="table-cell" colSpan={2}>
                      <strong>Total Liquid Free Funds</strong>
                    </td>
                    <td className="table-cell" style={{ textAlign: 'right' }}>
                      {formatRupees(totalBalanceSum)}
                    </td>
                    <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-warning)' }}>
                      ({formatRupees(totalBlockedSum)})
                    </td>
                    <td className="table-cell" style={{ textAlign: 'right', color: 'var(--color-secondary)', fontSize: '16px', fontFamily: 'var(--font-family-display)' }}>
                      <strong>{formatRupees(totalFreeSum)}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Metric 4: Active Applications */}
        {metricType === 'active_applications' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'var(--color-surface-container-low)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--color-outline-variant)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-on-surface-muted)' }}>
                  Active IPO Bids Placed
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-on-surface)', fontFamily: 'var(--font-family-display)' }}>
                  {activeApps.length} Applications
                </div>
              </div>
              <span className="owner-pill" style={{ padding: '6px 12px', fontSize: '12px' }}>
                Total Blocked: ({formatRupees(totalBlockedSum)})
              </span>
            </div>

            <div className="table-scroll-container">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">Company Name</th>
                    <th className="table-header-cell">Account Name</th>
                    <th className="table-header-cell">Lots</th>
                    <th className="table-header-cell" style={{ textAlign: 'right' }}>Amount Blocked</th>
                    <th className="table-header-cell">Allotment Date</th>
                    <th className="table-header-cell">Status</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {activeApps.map((app) => {
                    const acc = accountsMap.get(app.accountId);
                    return (
                      <tr key={app.id} className="table-row">
                        <td className="table-cell">
                          <strong>{app.ipoName}</strong>
                        </td>
                        <td className="table-cell">
                          <span>{acc?.nickname || 'Account'}</span>
                          <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)' }}>
                            {acc?.brokerName}
                          </div>
                        </td>
                        <td className="table-cell">
                          {app.lots} Lot{app.lots > 1 ? 's' : ''}
                        </td>
                        <td className="table-cell" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)' }}>
                          ({formatRupees(app.amountBlocked)})
                        </td>
                        <td className="table-cell">
                          {formatShortDate(app.allotmentDate)} ({getRelativeDateLabel(app.allotmentDate)})
                        </td>
                        <td className="table-cell">
                          <IpoStatusBadge status={app.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Metric 5: Needs Action Today */}
        {metricType === 'needs_action' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'linear-gradient(135deg, rgba(220, 38, 38, 0.1) 0%, rgba(220, 38, 38, 0.05) 100%)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid rgba(220, 38, 38, 0.25)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#DC2626' }}>
                  Result Date Due Today Or Past
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#DC2626', fontFamily: 'var(--font-family-display)' }}>
                  {needsActionApps.length} Application{needsActionApps.length !== 1 ? 's' : ''} Need Action
                </div>
              </div>
              <span className="action-badge-urgent" style={{ padding: '6px 12px', fontSize: '12px' }}>
                Allotment Result Awaited
              </span>
            </div>

            {needsActionApps.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-secondary)', fontSize: '14px', fontWeight: 600 }}>
                ✓ Great job! All applied IPOs from every account are up-to-date with results.
              </div>
            ) : (
              <div className="table-scroll-container">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-header-cell">Company Name</th>
                      <th className="table-header-cell">Applied Account</th>
                      <th className="table-header-cell">Result Date</th>
                      <th className="table-header-cell" style={{ textAlign: 'right' }}>Amount Blocked</th>
                      <th className="table-header-cell" style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody className="table-body">
                    {needsActionApps.map((app) => (
                      <tr key={app.id} className="table-row">
                        <td className="table-cell">
                          <strong>{app.ipoName}</strong>
                        </td>
                        <td className="table-cell">
                          <span style={{ fontWeight: 700, color: 'var(--color-on-surface)' }}>{app.accountNickname}</span>
                          <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)' }}>
                            {app.brokerName} • {app.lots} Lot{app.lots > 1 ? 's' : ''}
                          </div>
                        </td>
                        <td className="table-cell">
                          <span className="action-badge-urgent">
                            <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'middle', marginRight: '3px' }}>
                              event
                            </span>
                            Result Date: {getRelativeDateLabel(app.resultDate || app.allotmentDate)}
                          </span>
                        </td>
                        <td className="table-cell" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)', fontSize: '14px' }}>
                          ({formatRupees(app.amountBlocked)})
                        </td>
                        <td className="table-cell" style={{ textAlign: 'right' }}>
                          <Button
                            variant="primary"
                            style={{ padding: '6px 14px', fontSize: '13px', height: 'auto' }}
                            onClick={() => {
                              onClose();
                              onOpenResultForApp?.(app);
                            }}
                            icon="how_to_reg"
                          >
                            Update Result
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Metric 6: Accounts Reconciled / Audited */}
        {metricType === 'accounts_audited' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                background: 'var(--color-surface-container-low)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--color-outline-variant)',
                marginBottom: '1rem'
              }}
            >
              <div>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-primary)' }}>
                  24-Hour Balance Reconciliations
                </span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-primary)', fontFamily: 'var(--font-family-display)' }}>
                  {accounts.filter((a) => a.lastVerifiedAt && new Date(a.lastVerifiedAt).getTime() > oneDayAgo).length} of {accounts.length} Audited
                </div>
              </div>
              <span className="owner-pill" style={{ padding: '6px 12px', fontSize: '12px' }}>
                Daily Ledger Check
              </span>
            </div>

            <Table
              data={accounts}
              keyExtractor={(acc) => acc.id}
              mobileMode="cards"
              emptyMessage="No accounts yet"
              columns={[
                {
                  key: 'nickname',
                  header: 'Account Name',
                  priority: 'primary',
                  render: (acc) => <strong style={{ overflowWrap: 'anywhere' }}>{acc.nickname}</strong>
                },
                {
                  key: 'balance',
                  header: 'Recorded Balance',
                  align: 'right',
                  numeric: true,
                  priority: 'primary',
                  render: (acc) => (
                    <span style={{ fontWeight: 700, fontFamily: 'var(--font-family-display)' }}>
                      {formatRupees(acc.balance)}
                    </span>
                  )
                },
                {
                  key: 'lastVerifiedAt',
                  header: 'Last Verified',
                  render: (acc) => (acc.lastVerifiedAt ? getRelativeDateLabel(acc.lastVerifiedAt) : 'Never')
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (acc) => {
                    const isFresh = acc.lastVerifiedAt && new Date(acc.lastVerifiedAt).getTime() > oneDayAgo;
                    return (
                      <span
                        className={`verify-last-badge ${isFresh ? 'fresh' : 'stale'}`}
                        style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}
                      >
                        {isFresh ? 'Verified Today' : 'Pending Audit'}
                      </span>
                    );
                  }
                },
                {
                  key: 'action',
                  header: 'Action',
                  isActions: true,
                  align: 'right',
                  render: (acc) => {
                    const isVerifying = verifyingAccountId === acc.id;
                    return (
                      <Button
                        variant="outline"
                        style={{ padding: '6px 12px', fontSize: '12px', height: 'auto', minHeight: '36px' }}
                        onClick={() => handleVerifyAccount(acc)}
                        disabled={isVerifying}
                        icon="verified"
                      >
                        {isVerifying ? 'Verifying...' : 'Verify'}
                      </Button>
                    );
                  }
                }
              ]}
            />
          </div>
        )}
      </div>

      {/* Permanently visible Sticky Footer with Close Button */}
      <div className="modal-sticky-footer">
        <Button variant="outline" onClick={onClose} style={{ minWidth: '100px' }}>
          Close
        </Button>
      </div>
    </Modal>
  );
};

