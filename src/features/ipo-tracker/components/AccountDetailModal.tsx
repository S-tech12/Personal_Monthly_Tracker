import React, { useEffect, useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { IpoStatusBadge } from './IpoStatusBadge';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, IpoApplication, AccountLedgerEntry } from '../types/ipo.types';
import { formatRupees, formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface AccountDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: AccountWithDerived | null;
  onEdit: (account: AccountWithDerived) => void;
  onRefresh: () => void;
}

export const AccountDetailModal: React.FC<AccountDetailModalProps> = ({
  isOpen,
  onClose,
  account,
  onEdit,
  onRefresh
}) => {
  const [applications, setApplications] = useState<IpoApplication[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<AccountLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (account && isOpen) {
      loadHistory();
    }
  }, [account, isOpen]);

  const loadHistory = async () => {
    if (!account) return;
    setIsLoading(true);
    try {
      const [allApps, ledger] = await Promise.all([
        ipoService.getApplications('all'),
        ipoService.getAccountLedger(account.id).catch(() => [])
      ]);
      const accountApps = allApps.filter((a) => a.accountId === account.id);
      setApplications(accountApps);
      setLedgerEntries(ledger);
    } finally {
      setIsLoading(false);
    }
  };

  if (!account) return null;

  const blockedPct = account.balance > 0
    ? Math.min(100, (account.blockedAmount / account.balance) * 100)
    : 0;

  const activeApps = applications.filter((a) => a.status === 'applied');
  const pastApps = applications.filter((a) => a.status !== 'applied');

  const handleQuickVerify = async () => {
    try {
      await ipoService.verifyAccount(account.id, account.balance, true);
      toast.success(`${account.nickname} verified`);
      onRefresh();
      onClose();
    } catch (e: any) {
      toast.error('Failed to verify account');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={account.nickname}
      size="wide"
    >
      <div className="sheet-form">
        {/* Header summary banner */}
        <div
          style={{
            background: 'var(--color-surface-container-low)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem',
            border: '1px solid var(--color-outline-variant)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span className="owner-pill">{account.brokerName}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="quick-link-btn"
                onClick={() => {
                  onClose();
                  onEdit(account);
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '15px', verticalAlign: 'middle' }}>
                  edit
                </span>
                Edit Account
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginTop: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>Total Balance</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-on-surface)', fontFamily: 'var(--font-family-display)' }}>
                {formatRupees(account.balance)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--color-warning)', fontWeight: 600 }}>Blocked in IPOs</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)' }}>
                {formatRupees(account.blockedAmount)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--color-secondary)', fontWeight: 600 }}>Free Balance</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-secondary)', fontFamily: 'var(--font-family-display)' }}>
                {formatRupees(account.freeAmount)}
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div style={{ marginTop: '12px' }}>
            <div className="account-split-bar" style={{ height: '8px' }}>
              <div className="split-blocked" style={{ width: `${blockedPct}%` }} />
              <div className="split-free" style={{ width: `${100 - blockedPct}%` }} />
            </div>
            <div className="account-split-labels">
              <span className="label-blocked">{blockedPct.toFixed(0)}% Blocked</span>
              <span className="label-free">{(100 - blockedPct).toFixed(0)}% Free</span>
            </div>
          </div>

          {/* Last verified bar */}
          <div
            style={{
              marginTop: '12px',
              paddingTop: '10px',
              borderTop: '1px dashed var(--color-outline-variant)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px'
            }}
          >
            <span style={{ color: 'var(--color-on-surface-variant)' }}>
              Last Verified: <strong>{account.lastVerifiedAt ? getRelativeDateLabel(account.lastVerifiedAt) : 'Never'}</strong>
            </span>
            <Button
              variant="outline"
              onClick={handleQuickVerify}
              style={{ padding: '4px 10px', fontSize: '11px', height: 'auto' }}
              icon="verified"
            >
              Verify Now
            </Button>
          </div>
        </div>

        {/* Active IPO Blocks Section */}
        <div>
          <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--color-on-surface)' }}>
            Active IPO Blocks ({activeApps.length})
          </h4>
          {activeApps.length === 0 ? (
            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--color-on-surface-muted)', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--color-outline-variant)' }}>
              No active IPO blocks in this account.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {activeApps.map((app) => (
                <div
                  key={app.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-outline-variant)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{app.ipoName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                      Allotment: {formatShortDate(app.allotmentDate)} • Refund: {formatShortDate(app.refundDate)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-warning)' }}>
                      {formatRupees(app.amountBlocked)}
                    </div>
                    <IpoStatusBadge status={app.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* History of Past IPO Applications */}
        <div>
          <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--color-on-surface)' }}>
            Application History ({pastApps.length})
          </h4>
          {pastApps.length === 0 ? (
            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--color-on-surface-muted)', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--color-outline-variant)' }}>
              No past IPO applications found for this account.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
              {pastApps.map((app) => (
                <div
                  key={app.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-outline-variant)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{app.ipoName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                      Applied: {formatShortDate(app.appliedDate)} • {app.lots} Lot{app.lots > 1 ? 's' : ''}
                    </div>
                  </div>
                  <IpoStatusBadge status={app.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Account Ledger / Transaction History */}
        <div>
          <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--color-on-surface)' }}>
            Account Ledger ({ledgerEntries.length})
          </h4>
          {ledgerEntries.length === 0 ? (
            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--color-on-surface-muted)', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--color-outline-variant)' }}>
              No ledger entries recorded for this account yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
              {ledgerEntries.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-outline-variant)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>
                      {entry.type} — {entry.ipoName}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                      {formatShortDate(entry.entryDate)} {entry.note ? `• ${entry.note}` : ''}
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '13px', whiteSpace: 'nowrap' }}>
                    {formatRupees(entry.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

