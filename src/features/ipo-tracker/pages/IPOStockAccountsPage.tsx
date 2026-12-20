import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Modal } from '../../../components/common/Modal';
import { Table } from '../../../components/common/Table';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { ROUTES } from '../../../constants/routes';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import { CompanyReportView } from '../components/CompanyReportView';
import { SellSharesModal } from '../components/SellSharesModal';
import { SoldSharesView } from '../components/SoldSharesView';
import type { StockAccountSummary, StockHolding } from '../types/ipo.types';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

export const IPOStockAccountsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeView, setActiveView] = useState<'holdings' | 'sold-shares' | 'company-report'>(() => {
    const v = searchParams.get('view');
    if (v === 'company-report') return 'company-report';
    if (v === 'sold-shares') return 'sold-shares';
    return 'holdings';
  });
  const [sellTarget, setSellTarget] = useState<{
    accountId: string;
    accountName: string;
    companyName: string;
    lots: StockHolding[];
  } | null>(null);
  const [reportCompany, setReportCompany] = useState<string | null>(() => searchParams.get('company'));
  const [reportAccountId, setReportAccountId] = useState<string | null>(() => searchParams.get('crAcc'));
  const [accounts, setAccounts] = useState<StockAccountSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // Add / Edit Stock Holding Modal State
  const [isHoldingModalOpen, setIsHoldingModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<StockHolding | null>(null);
  const [stockName, setStockName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [buyPrice, setBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [status, setStatus] = useState<'holding' | 'sold'>('holding');
  const [holdingDate, setHoldingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Withdraw / Add Money Modal State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txAccountId, setTxAccountId] = useState('');
  const [txAction, setTxAction] = useState<'withdraw' | 'add'>('withdraw');
  const [txCompanyName, setTxCompanyName] = useState('');
  const [txShares, setTxShares] = useState('1');
  const [txPrice, setTxPrice] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isTxSaving, setIsTxSaving] = useState(false);

  const loadStockAccounts = async () => {
    setIsLoading(true);
    try {
      const list = await ipoService.getStockAccounts();
      setAccounts(list);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load stock accounts');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStockAccounts();
  }, []);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || null;

  const totalInvestedAll = accounts.reduce((sum, a) => sum + a.totalInvested, 0);
  const totalReturnsAll = accounts.reduce((sum, a) => sum + a.totalReturns, 0);
  const netProfitAll = totalReturnsAll - totalInvestedAll;

  const openAddHolding = () => {
    setEditingHolding(null);
    setStockName('');
    setQuantity('1');
    setBuyPrice('');
    setCurrentPrice('');
    setStatus('holding');
    setHoldingDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setIsHoldingModalOpen(true);
  };

  const openEditHolding = (holding: StockHolding) => {
    setEditingHolding(holding);
    setStockName(holding.stockName);
    setQuantity(String(holding.quantity));
    setBuyPrice(String(holding.buyPrice));
    setCurrentPrice(String(holding.currentPrice));
    setStatus(holding.status);
    const existingDate = holding.purchaseDate || holding.createdAt;
    setHoldingDate(existingDate ? new Date(existingDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    setNotes(holding.notes || '');
    setIsHoldingModalOpen(true);
  };

  const handleSaveHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;

    const qty = Number(quantity);
    const buy = Number(buyPrice);
    const curr = Number(currentPrice === '' ? buyPrice : currentPrice);

    if (!stockName.trim()) {
      toast.error('Please enter a stock name');
      return;
    }
    if (!Number.isFinite(qty) || qty < 1) {
      toast.error('Quantity must be at least 1');
      return;
    }
    if (!Number.isFinite(buy) || buy < 0 || !Number.isFinite(curr) || curr < 0) {
      toast.error('Prices must be valid non-negative numbers');
      return;
    }

    setIsSaving(true);
    try {
      if (editingHolding) {
        await ipoService.updateStockHolding(editingHolding.id, {
          stockName: stockName.trim(),
          quantity: qty,
          buyPrice: buy,
          currentPrice: curr,
          status,
          date: holdingDate,
          notes: notes.trim()
        });
        toast.success('Stock entry updated');
      } else {
        await ipoService.addStockHolding({
          accountId: selectedAccount.id,
          stockName: stockName.trim(),
          quantity: qty,
          buyPrice: buy,
          currentPrice: curr,
          status,
          date: holdingDate,
          notes: notes.trim()
        });
        toast.success('Stock entry added');
      }
      setIsHoldingModalOpen(false);
      await loadStockAccounts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save stock entry');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteHolding = async (holding: StockHolding) => {
    if (!window.confirm(`Remove "${holding.stockName}" from this account?`)) return;
    try {
      await ipoService.deleteStockHolding(holding.id);
      toast.success('Stock entry deleted');
      await loadStockAccounts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete stock entry');
    }
  };

  const openTxModal = () => {
    setTxAccountId(selectedAccountId || accounts[0]?.id || '');
    setTxAction('withdraw');
    setTxCompanyName('');
    setTxShares('1');
    setTxPrice('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setIsTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const sharesNum = Number(txShares);
    const priceNum = Number(txPrice);

    if (!txAccountId) {
      toast.error('Please select an account');
      return;
    }
    if (!txCompanyName.trim()) {
      toast.error('Please enter a company name');
      return;
    }
    if (!Number.isFinite(sharesNum) || sharesNum < 1) {
      toast.error('Shares must be at least 1');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      toast.error('Price must be greater than 0');
      return;
    }

    setIsTxSaving(true);
    try {
      const { warnings } = await ipoService.recordStockTransaction({
        accountId: txAccountId,
        action: txAction,
        companyName: txCompanyName.trim(),
        shares: sharesNum,
        price: priceNum,
        date: txDate
      });
      toast.success(
        txAction === 'withdraw'
          ? `Withdrew ${formatRupees(sharesNum * priceNum)} for ${txCompanyName.trim()}`
          : `Added ${formatRupees(sharesNum * priceNum)} from ${txCompanyName.trim()}`
      );
      if (warnings && warnings.length > 0) {
        warnings.forEach((w) => toast(w, { icon: '⚠️' }));
      }
      setIsTxModalOpen(false);
      navigate(ROUTES.IPO_VERIFY);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update account');
    } finally {
      setIsTxSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading stock accounts..." />
        {/* Withdraw / Add Money Modal */}
      <Modal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        title="Withdraw / Add Money in Account"
      >
        <form onSubmit={handleSaveTx} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Account Name *</label>
            <select
              className="sheet-input"
              value={txAccountId}
              onChange={(e) => setTxAccountId(e.target.value)}
              required
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname} ({acc.brokerName}) — Bal: {formatRupees(acc.balance)}
                </option>
              ))}
            </select>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Withdraw / Add *</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setTxAction('withdraw')}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: txAction === 'withdraw' ? '2px solid var(--color-error)' : '1px solid var(--color-outline-variant)',
                  background: txAction === 'withdraw' ? 'color-mix(in srgb, var(--color-error) 14%, transparent)' : 'var(--color-surface-container)',
                  color: txAction === 'withdraw' ? 'var(--color-error)' : 'var(--color-on-surface)',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Withdraw
              </button>
              <button
                type="button"
                onClick={() => setTxAction('add')}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: txAction === 'add' ? '2px solid var(--color-secondary)' : '1px solid var(--color-outline-variant)',
                  background: txAction === 'add' ? 'color-mix(in srgb, var(--color-secondary) 14%, transparent)' : 'var(--color-surface-container)',
                  color: txAction === 'add' ? 'var(--color-secondary)' : 'var(--color-on-surface)',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Add
              </button>
            </div>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Company Name *</label>
            <input
              type="text"
              className="sheet-input"
              value={txCompanyName}
              onChange={(e) => setTxCompanyName(e.target.value)}
              placeholder="e.g. Tata Motors"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Shares *</label>
              <input
                type="number"
                min="1"
                step="1"
                className="sheet-input"
                value={txShares}
                onChange={(e) => setTxShares(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Price (₹) *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                className="sheet-input"
                value={txPrice}
                onChange={(e) => setTxPrice(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Date *</label>
            <input
              type="date"
              className="sheet-input"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              required
            />
          </div>

          {Number(txShares) > 0 && Number(txPrice) > 0 && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-container)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.9rem'
              }}
            >
              <span style={{ color: 'var(--color-on-surface-variant)' }}>
                Total {txAction === 'withdraw' ? 'Withdrawal' : 'Addition'}:
              </span>
              <strong style={{ fontFamily: 'var(--font-family-display)', fontSize: '1.05rem' }}>
                {formatRupees(Number(txShares) * Number(txPrice))}
              </strong>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="outline" onClick={() => setIsTxModalOpen(false)} disabled={isTxSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isTxSaving}>
              {isTxSaving ? 'Processing...' : txAction === 'withdraw' ? 'Withdraw & Save' : 'Add & Save'}
            </Button>
          </div>
        </form>
      </Modal>

      {sellTarget && (
        <SellSharesModal
          isOpen={Boolean(sellTarget)}
          onClose={() => setSellTarget(null)}
          accountId={sellTarget.accountId}
          accountName={sellTarget.accountName}
          companyName={sellTarget.companyName}
          lots={sellTarget.lots}
          onSuccess={loadStockAccounts}
        />
      )}

      <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                trending_up
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Stock Accounts</h1>
              <p className="ipo-page-subtitle">
                Select any account box below to view total invested, returns, and net profit
              </p>
            </div>
          </div>
        </div>

        <IpoTabsNav />

        <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px', background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '4px', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => {
              setActiveView('holdings');
              const next = new URLSearchParams(searchParams);
              next.delete('view');
              next.delete('company');
              setSearchParams(next, { replace: true });
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer',
              background: activeView === 'holdings' ? 'var(--color-primary)' : 'transparent',
              color: activeView === 'holdings' ? '#fff' : 'var(--color-on-surface)'
            }}
          >
            Holdings
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('sold-shares');
              const next = new URLSearchParams(searchParams);
              next.set('view', 'sold-shares');
              setSearchParams(next, { replace: true });
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer',
              background: activeView === 'sold-shares' ? 'var(--color-primary)' : 'transparent',
              color: activeView === 'sold-shares' ? '#fff' : 'var(--color-on-surface)'
            }}
          >
            Sold Shares &amp; Proceeds
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('company-report');
              const next = new URLSearchParams(searchParams);
              next.set('view', 'company-report');
              setSearchParams(next, { replace: true });
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer',
              background: activeView === 'company-report' ? 'var(--color-primary)' : 'transparent',
              color: activeView === 'company-report' ? '#fff' : 'var(--color-on-surface)'
            }}
          >
            Company Report
          </button>
        </div>

        {activeView === 'company-report' ? (
          <CompanyReportView
            accounts={accounts}
            initialCompany={reportCompany}
            initialAccountId={reportAccountId}
            onPriceUpdated={loadStockAccounts}
          />
        ) : activeView === 'sold-shares' ? (
          <SoldSharesView accounts={accounts} onDataChanged={loadStockAccounts} />
        ) : (
          <>

        {/* Overall Portfolio Strip */}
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
              Total Invested
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-on-surface)', fontFamily: 'var(--font-family-display)' }}>
              {formatRupees(totalInvestedAll)}
            </div>
          </div>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase' }}>
              Total Returns (Value)
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-primary)', fontFamily: 'var(--font-family-display)' }}>
              {formatRupees(totalReturnsAll)}
            </div>
          </div>
          <div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: netProfitAll >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                textTransform: 'uppercase'
              }}
            >
              Net Profit
            </span>
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 800,
                color: netProfitAll >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                fontFamily: 'var(--font-family-display)'
              }}
            >
              {netProfitAll >= 0 ? '+' : ''}
              {formatRupees(netProfitAll)}
            </div>
          </div>
        </div>

        {/* Account Boxes */}
        {accounts.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon">
              <span className="material-symbols-outlined">account_balance_wallet</span>
            </div>
            <h3 className="empty-state-title">No Accounts Found</h3>
            <p className="empty-state-desc">
              Create an account in the Overview or Accounts section first to track stock investments here.
            </p>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
              {accounts.map((acc) => {
                const isSelected = acc.id === selectedAccountId;
                const isPositive = acc.netProfit >= 0;

                return (
                  <div
                    key={acc.id}
                    className="account-mini-card"
                    onClick={() => setSelectedAccountId(isSelected ? null : acc.id)}
                    style={{
                      minWidth: 'unset',
                      width: '100%',
                      borderColor: isSelected ? 'var(--color-primary)' : undefined,
                      boxShadow: isSelected ? '0 0 0 2px color-mix(in srgb, var(--color-primary) 28%, transparent)' : undefined,
                      cursor: 'pointer'
                    }}
                  >
                    <div className="account-card-top">
                      <div>
                        <div className="account-card-nick">{acc.nickname}</div>
                        <div className="account-card-broker">{acc.brokerName}</div>
                      </div>
                      <span
                        className="owner-pill"
                        style={{
                          background: isSelected ? 'var(--color-primary)' : undefined,
                          color: isSelected ? '#fff' : undefined
                        }}
                      >
                        {acc.holdingsCount} {acc.holdingsCount === 1 ? 'Stock' : 'Stocks'}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.85rem' }}>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--color-on-surface-variant)', textTransform: 'uppercase', fontWeight: 600 }}>
                          Invested
                        </div>
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, fontFamily: 'var(--font-family-display)' }}>
                          {formatRupees(acc.totalInvested)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--color-on-surface-variant)', textTransform: 'uppercase', fontWeight: 600 }}>
                          Returns
                        </div>
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, fontFamily: 'var(--font-family-display)' }}>
                          {formatRupees(acc.totalReturns)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--color-on-surface-variant)', textTransform: 'uppercase', fontWeight: 600 }}>
                          Net Profit
                        </div>
                        <div
                          style={{
                            fontSize: '0.95rem',
                            fontWeight: 700,
                            fontFamily: 'var(--font-family-display)',
                            color: isPositive ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {isPositive ? '+' : ''}
                          {formatRupees(acc.netProfit)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Withdraw / Add Money Button just below the account boxes */}
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '1.25rem' }}>
              <Button variant="primary" icon="swap_vert" onClick={openTxModal}>
                Withdraw / Add Money
              </Button>
            </div>

            {/* Inline Detailed View Directly Below the Account Boxes */}
            {selectedAccount ? (
              <section
                style={{
                  marginTop: '1.5rem',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-outline-variant)',
                  borderRadius: 'var(--radius-xl)',
                  padding: '1.25rem'
                }}
                aria-label={`Detailed view for ${selectedAccount.nickname}`}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginBottom: '1rem'
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                      {selectedAccount.nickname} — Detailed View
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--color-on-surface-variant)' }}>
                      {selectedAccount.brokerName} • Ledger Balance: {formatRupees(selectedAccount.balance)}
                    </p>
                  </div>
                  <Button variant="primary" icon="add" onClick={openAddHolding}>
                    Add Stock
                  </Button>
                </div>

                {/* 3 Detailed Metric Boxes: Invested, Total Returns, Net Profit */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '1rem',
                    marginBottom: '1.25rem'
                  }}
                >
                  <div
                    style={{
                      background: 'var(--color-surface-container)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '1rem'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
                      How Much Invested
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-family-display)' }}>
                      {formatRupees(selectedAccount.totalInvested)}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'var(--color-surface-container)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '1rem'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase' }}>
                      Total Returns
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '4px', color: 'var(--color-primary)', fontFamily: 'var(--font-family-display)' }}>
                      {formatRupees(selectedAccount.totalReturns)}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'var(--color-surface-container)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '1rem'
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: selectedAccount.netProfit >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                        textTransform: 'uppercase'
                      }}
                    >
                      Net Profit
                    </div>
                    <div
                      style={{
                        fontSize: '1.5rem',
                        fontWeight: 800,
                        marginTop: '4px',
                        color: selectedAccount.netProfit >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                        fontFamily: 'var(--font-family-display)'
                      }}
                    >
                      {selectedAccount.netProfit >= 0 ? '+' : ''}
                      {formatRupees(selectedAccount.netProfit)}
                      <span style={{ fontSize: '0.85rem', marginLeft: '6px', fontWeight: 600 }}>
                        ({selectedAccount.profitPct >= 0 ? '+' : ''}
                        {selectedAccount.profitPct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Holdings Table */}
                {selectedAccount.holdings.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem 1rem', color: 'var(--color-on-surface-variant)' }}>
                    No stock entries recorded for {selectedAccount.nickname} yet. Click <strong>Add Stock</strong> to add one.
                  </div>
                ) : (
                  <Table
                    data={selectedAccount.holdings}
                    keyExtractor={(h) => h.id}
                    mobileMode="priority"
                    stickyFirstColumn
                    columns={[
                      {
                        key: 'stockName',
                        header: 'Stock',
                        priority: 'primary',
                        render: (h) => <span style={{ fontWeight: 600 }}>{h.stockName}</span>
                      },
                      {
                        key: 'netPnl',
                        header: 'Net P&L',
                        align: 'right',
                        numeric: true,
                        priority: 'primary',
                        render: (h) => {
                          const pnl = h.currentValue - h.investedAmount;
                          return (
                            <span
                              style={{
                                fontWeight: 700,
                                color: pnl >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                              }}
                            >
                              {pnl >= 0 ? '+' : ''}
                              {formatRupees(pnl)}
                            </span>
                          );
                        }
                      },
                      {
                        key: 'investedAmount',
                        header: 'Invested',
                        align: 'right',
                        numeric: true,
                        priority: 'high',
                        render: (h) => formatRupees(h.investedAmount)
                      },
                      {
                        key: 'currentValue',
                        header: 'Returns',
                        align: 'right',
                        numeric: true,
                        priority: 'high',
                        render: (h) => formatRupees(h.currentValue)
                      },
                      {
                        key: 'date',
                        header: 'Date',
                        render: (h) =>
                          h.purchaseDate || h.createdAt
                            ? new Date(h.purchaseDate || h.createdAt!).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : '-'
                      },
                      {
                        key: 'quantity',
                        header: 'Qty',
                        align: 'right',
                        numeric: true
                      },
                      {
                        key: 'buyPrice',
                        header: 'Buy Price',
                        align: 'right',
                        numeric: true,
                        render: (h) => formatRupees(h.buyPrice)
                      },
                      {
                        key: 'currentPrice',
                        header: 'Current / Sell',
                        align: 'right',
                        numeric: true,
                        render: (h) => formatRupees(h.currentPrice)
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (h) => <span style={{ textTransform: 'capitalize' }}>{h.status}</span>
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        isActions: true,
                        align: 'right',
                        render: (h) => (
                          <div style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            {h.status === 'holding' && h.quantity > 0 && selectedAccount && (
                              <Button
                                variant="primary"
                                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                                onClick={() => {
                                  const companyLots = selectedAccount.holdings.filter(
                                    (lot) =>
                                      lot.status === 'holding' &&
                                      lot.quantity > 0 &&
                                      lot.stockName.trim().toLowerCase() === h.stockName.trim().toLowerCase()
                                  );
                                  setSellTarget({
                                    accountId: selectedAccount.id,
                                    accountName: `${selectedAccount.nickname} (${selectedAccount.brokerName})`,
                                    companyName: h.stockName,
                                    lots: companyLots
                                  });
                                }}
                              >
                                Sell
                              </Button>
                            )}
                            <button
                              type="button"
                              className="header-logout-btn"
                              onClick={() => {
                                setReportCompany(h.stockName);
                                setReportAccountId(h.accountId);
                                setActiveView('company-report');
                                const next = new URLSearchParams(searchParams);
                                next.set('view', 'company-report');
                                next.set('company', h.stockName);
                                next.set('crAcc', h.accountId);
                                setSearchParams(next, { replace: true });
                              }}
                              title="View company report"
                              style={{ marginRight: '4px', display: 'inline-flex' }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-primary)' }}>analytics</span>
                            </button>
                            <button
                              type="button"
                              className="header-logout-btn"
                              onClick={() => openEditHolding(h)}
                              title="Edit stock"
                              style={{ marginRight: '4px', display: 'inline-flex' }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit</span>
                            </button>
                            <button
                              type="button"
                              className="header-logout-btn"
                              onClick={() => handleDeleteHolding(h)}
                              title="Delete stock"
                              style={{ display: 'inline-flex' }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-error)' }}>delete</span>
                            </button>
                          </div>
                        )
                      }
                    ]}
                  />
                )}
              </section>
            ) : (
              <div
                style={{
                  marginTop: '1.25rem',
                  padding: '1.25rem',
                  textAlign: 'center',
                  borderRadius: 'var(--radius-xl)',
                  border: '1px dashed var(--color-outline-variant)',
                  color: 'var(--color-on-surface-variant)'
                }}
              >
                Click any account box above to view its detailed investment, returns, and net profit breakdown.
              </div>
            )}
          </>
        )}
          </>
        )}
      </main>

      {/* Add / Edit Stock Holding Modal */}
      <Modal
        isOpen={isHoldingModalOpen}
        onClose={() => setIsHoldingModalOpen(false)}
        title={editingHolding ? `Edit Stock — ${selectedAccount?.nickname || ''}` : `Add Stock — ${selectedAccount?.nickname || ''}`}
      >
        <form onSubmit={handleSaveHolding} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Stock / Company Name *</label>
            <input
              type="text"
              className="sheet-input"
              value={stockName}
              onChange={(e) => setStockName(e.target.value)}
              placeholder="e.g. Waaree Energies"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Quantity *</label>
              <input
                type="number"
                min="1"
                step="1"
                className="sheet-input"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Status</label>
              <select
                className="sheet-input"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'holding' | 'sold')}
              >
                <option value="holding">Holding</option>
                <option value="sold">Sold</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Buy Price (₹) *</label>
              <input
                type="number"
                min="0"
                step="any"
                className="sheet-input"
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Current / Sell Price (₹) *</label>
              <input
                type="number"
                min="0"
                step="any"
                className="sheet-input"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Date *</label>
            <input
              type="date"
              className="sheet-input"
              value={holdingDate}
              onChange={(e) => setHoldingDate(e.target.value)}
              required
            />
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Notes (Optional)</label>
            <input
              type="text"
              className="sheet-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="outline" onClick={() => setIsHoldingModalOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : editingHolding ? 'Update Stock' : 'Save Stock'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Withdraw / Add Money Modal */}
      <Modal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        title="Withdraw / Add Money in Account"
      >
        <form onSubmit={handleSaveTx} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Account Name *</label>
            <select
              className="sheet-input"
              value={txAccountId}
              onChange={(e) => setTxAccountId(e.target.value)}
              required
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname} ({acc.brokerName}) — Bal: {formatRupees(acc.balance)}
                </option>
              ))}
            </select>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Withdraw / Add *</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setTxAction('withdraw')}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: txAction === 'withdraw' ? '2px solid var(--color-error)' : '1px solid var(--color-outline-variant)',
                  background: txAction === 'withdraw' ? 'color-mix(in srgb, var(--color-error) 14%, transparent)' : 'var(--color-surface-container)',
                  color: txAction === 'withdraw' ? 'var(--color-error)' : 'var(--color-on-surface)',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Withdraw
              </button>
              <button
                type="button"
                onClick={() => setTxAction('add')}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: txAction === 'add' ? '2px solid var(--color-secondary)' : '1px solid var(--color-outline-variant)',
                  background: txAction === 'add' ? 'color-mix(in srgb, var(--color-secondary) 14%, transparent)' : 'var(--color-surface-container)',
                  color: txAction === 'add' ? 'var(--color-secondary)' : 'var(--color-on-surface)',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Add
              </button>
            </div>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Company Name *</label>
            <input
              type="text"
              className="sheet-input"
              value={txCompanyName}
              onChange={(e) => setTxCompanyName(e.target.value)}
              placeholder="e.g. Tata Motors"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Shares *</label>
              <input
                type="number"
                min="1"
                step="1"
                className="sheet-input"
                value={txShares}
                onChange={(e) => setTxShares(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Price (₹) *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                className="sheet-input"
                value={txPrice}
                onChange={(e) => setTxPrice(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Date *</label>
            <input
              type="date"
              className="sheet-input"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              required
            />
          </div>

          {Number(txShares) > 0 && Number(txPrice) > 0 && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-container)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.9rem'
              }}
            >
              <span style={{ color: 'var(--color-on-surface-variant)' }}>
                Total {txAction === 'withdraw' ? 'Withdrawal' : 'Addition'}:
              </span>
              <strong style={{ fontFamily: 'var(--font-family-display)', fontSize: '1.05rem' }}>
                {formatRupees(Number(txShares) * Number(txPrice))}
              </strong>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="outline" onClick={() => setIsTxModalOpen(false)} disabled={isTxSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isTxSaving}>
              {isTxSaving ? 'Processing...' : txAction === 'withdraw' ? 'Withdraw & Save' : 'Add & Save'}
            </Button>
          </div>
        </form>
      </Modal>

      {sellTarget && (
        <SellSharesModal
          isOpen={Boolean(sellTarget)}
          onClose={() => setSellTarget(null)}
          accountId={sellTarget.accountId}
          accountName={sellTarget.accountName}
          companyName={sellTarget.companyName}
          lots={sellTarget.lots}
          onSuccess={loadStockAccounts}
        />
      )}

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
