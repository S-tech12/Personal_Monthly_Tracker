import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { AccountModal } from '../components/AccountModal';
import { AccountDetailModal } from '../components/AccountDetailModal';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, IpoSummaryStats } from '../types/ipo.types';
import { formatRupees, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

export const IPOAccountsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [summaryStats, setSummaryStats] = useState<IpoSummaryStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [accountToEdit, setAccountToEdit] = useState<AccountWithDerived | null>(null);
  const [selectedAccountForDetail, setSelectedAccountForDetail] = useState<AccountWithDerived | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const loadAccounts = async () => {
    setIsLoading(true);
    try {
      const [list, summary] = await Promise.all([
        ipoService.getAccounts(),
        ipoService.getSummaryStats()
      ]);
      setAccounts(list);
      setSummaryStats(summary);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
    const handleBalancesUpdated = () => {
      loadAccounts();
    };
    window.addEventListener('ipo-balances-updated', handleBalancesUpdated);
    return () => window.removeEventListener('ipo-balances-updated', handleBalancesUpdated);
  }, []);

  const handleOpenAdd = () => {
    setAccountToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (acc: AccountWithDerived, e: React.MouseEvent) => {
    e.stopPropagation();
    setAccountToEdit(acc);
    setIsModalOpen(true);
  };

  const handleDelete = async (acc: AccountWithDerived, e: React.MouseEvent) => {
    e.stopPropagation();
    if (acc.blockedAmount > 0) {
      toast.error('Cannot delete account with active IPO applications!');
      return;
    }

    if (window.confirm(`Are you sure you want to remove "${acc.nickname}"?`)) {
      try {
        await ipoService.deleteAccount(acc.id);
        toast.success('Account deleted');
        loadAccounts();
      } catch (err: any) {
        toast.error(err.message || 'Failed to delete account');
      }
    }
  };

  const filteredAccounts = accounts.filter((a) => {
    const q = searchTerm.toLowerCase();
    return (
      a.nickname.toLowerCase().includes(q) ||
      a.brokerName.toLowerCase().includes(q)
    );
  });

  const totalFunds = summaryStats?.totalBalance ?? 0;
  const totalBlocked = summaryStats?.totalBlocked ?? 0;
  const totalFree = summaryStats?.totalFree ?? 0;

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                account_balance
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Accounts Management</h1>
              <p className="ipo-page-subtitle">
                Manage bank & demat accounts, monitor funds blocked & liquidity
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={handleOpenAdd}
            icon="add"
          >
            Add Account
          </Button>
        </div>

        <IpoTabsNav />

        {isLoading ? (
          <Loader text="Loading demat and bank accounts..." />
        ) : (
          <>

        {/* Aggregate Mini Header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1rem 1.25rem',
            marginBottom: '1.25rem'
          }}
        >
          <div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Total Ledger Capital
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-on-surface)', fontFamily: 'var(--font-family-display)' }}>
              {formatRupees(totalFunds)}
            </div>
          </div>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-warning)', textTransform: 'uppercase' }}>
              Currently Blocked
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)' }}>
              {formatRupees(totalBlocked)}
            </div>
          </div>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-secondary)', textTransform: 'uppercase' }}>
              Available Liquid
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-secondary)', fontFamily: 'var(--font-family-display)' }}>
              {formatRupees(totalFree)}
            </div>
          </div>
        </div>

        {/* Search bar */}
        <div style={{ marginBottom: '1.25rem' }}>
          <input
            type="text"
            className="sheet-input"
            placeholder="Search accounts by nickname, broker, or owner (e.g. Zerodha, Dad)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Accounts Card List */}
        {filteredAccounts.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon">
              <span className="material-symbols-outlined">account_balance_wallet</span>
            </div>
            <h3 className="empty-state-title">No Accounts Found</h3>
            <p className="empty-state-desc">
              {searchTerm ? 'No accounts match your search filter.' : 'Add your demat and bank accounts to start managing your IPO applications.'}
            </p>
            <Button variant="primary" onClick={handleOpenAdd} icon="add">
              Add Your First Account
            </Button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
            {filteredAccounts.map((acc) => {
              const blockedPct = acc.balance > 0 ? (acc.blockedAmount / acc.balance) * 100 : 0;

              return (
                <div
                  key={acc.id}
                  className="account-mini-card"
                  onClick={() => setSelectedAccountForDetail(acc)}
                  style={{ minWidth: 'unset', width: '100%' }}
                >
                  <div>
                    <div className="account-card-top">
                      <div>
                        <div className="account-card-nick">{acc.nickname}</div>
                        <div className="account-card-broker">
                          {acc.brokerName}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          className="header-logout-btn"
                          onClick={(e) => handleOpenEdit(acc, e)}
                          title="Edit Account"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          className="header-logout-btn"
                          onClick={(e) => handleDelete(acc, e)}
                          title="Delete Account"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-error)' }}>
                            delete
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="account-balance-row">
                      <div className="account-balance-total">{formatRupees(acc.balance)}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)' }}>
                        Verified: {acc.lastVerifiedAt ? getRelativeDateLabel(acc.lastVerifiedAt) : 'Never'}
                      </div>
                    </div>
                  </div>

                  <div>
                    {/* Blocked vs Free progress bar */}
                    <div className="account-split-bar" style={{ height: '7px' }}>
                      <div className="split-blocked" style={{ width: `${blockedPct}%` }} />
                      <div className="split-free" style={{ width: `${100 - blockedPct}%` }} />
                    </div>

                    <div className="account-split-labels">
                      <span className="label-blocked">
                        Blocked: {formatRupees(acc.blockedAmount)} ({blockedPct.toFixed(0)}%)
                      </span>
                      <span className="label-free">
                        Free: {formatRupees(acc.freeAmount)}
                      </span>
                    </div>

                    {acc.pendingProceeds > 0 && (
                      <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: 700, color: '#b45309' }}>
                        Pending proceeds: {formatRupees(acc.pendingProceeds)}
                      </div>
                    )}

                    <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--color-outline-variant)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                        {acc.activeIpoCount} active application{acc.activeIpoCount === 1 ? '' : 's'}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        Details
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                          chevron_right
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </main>

      <AccountModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        accountToEdit={accountToEdit}
        onSuccess={loadAccounts}
      />

      <AccountDetailModal
        isOpen={Boolean(selectedAccountForDetail)}
        onClose={() => setSelectedAccountForDetail(null)}
        account={selectedAccountForDetail}
        onEdit={(acc) => {
          setAccountToEdit(acc);
          setIsModalOpen(true);
        }}
        onRefresh={loadAccounts}
      />

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
