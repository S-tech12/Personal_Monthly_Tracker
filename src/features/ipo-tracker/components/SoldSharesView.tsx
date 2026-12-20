import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Table } from '../../../components/common/Table';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { ipoService } from '../services/ipoService';
import { SellSharesModal } from './SellSharesModal';
import type { StockAccountSummary, StockSale, StockSaleListResponse } from '../types/ipo.types';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface SoldSharesViewProps {
  accounts: StockAccountSummary[];
  onDataChanged: () => void;
}

const getTodayIstStr = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

const formatStatusLabel = (status: StockSale['status']) => {
  if (status === 'withdrawn') return 'Withdrawn';
  if (status === 'partly_withdrawn') return 'Partly withdrawn';
  return 'Pending';
};

const statusBadgeStyle = (status: StockSale['status']): React.CSSProperties => {
  if (status === 'withdrawn') {
    return {
      background: 'rgba(22, 163, 74, 0.14)',
      color: 'var(--color-secondary)',
      padding: '3px 8px',
      borderRadius: '999px',
      fontSize: '0.72rem',
      fontWeight: 700,
      whiteSpace: 'nowrap'
    };
  }
  if (status === 'partly_withdrawn') {
    return {
      background: 'rgba(245, 158, 11, 0.16)',
      color: '#b45309',
      padding: '3px 8px',
      borderRadius: '999px',
      fontSize: '0.72rem',
      fontWeight: 700,
      whiteSpace: 'nowrap'
    };
  }
  return {
    background: 'rgba(99, 102, 241, 0.14)',
    color: 'var(--color-primary)',
    padding: '3px 8px',
    borderRadius: '999px',
    fontSize: '0.72rem',
    fontWeight: 700,
    whiteSpace: 'nowrap'
  };
};

export const SoldSharesView: React.FC<SoldSharesViewProps> = ({ accounts, onDataChanged }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [accountId, setAccountId] = useState(() => searchParams.get('ssAcc') || 'all');
  const [company, setCompany] = useState(() => searchParams.get('ssComp') || 'all');
  const [status, setStatus] = useState(() => searchParams.get('ssStat') || 'all');
  const [period, setPeriod] = useState(() => searchParams.get('ssPeriod') || 'all');
  const [fromDate, setFromDate] = useState(() => searchParams.get('ssFrom') || '');
  const [toDate, setToDate] = useState(() => searchParams.get('ssTo') || '');

  const [data, setData] = useState<StockSaleListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Withdraw modal
  const [withdrawSale, setWithdrawSale] = useState<StockSale | null>(null);
  const [isBulkWithdrawOpen, setIsBulkWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawDate, setWithdrawDate] = useState(getTodayIstStr);
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const [withdrawIdemKey, setWithdrawIdemKey] = useState('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  // Edit modal
  const [editingSale, setEditingSale] = useState<StockSale | null>(null);

  // Email modal
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState('');
  const [emailMsg, setEmailMsg] = useState('');
  const [isEmailing, setIsEmailing] = useState(false);

  const syncUrlParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || v === 'all') next.delete(k);
      else next.set(k, v);
    });
    setSearchParams(next, { replace: true });
  };

  const loadSales = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await ipoService.getStockSales({
        accountId,
        company,
        status,
        period,
        from: period === 'custom' ? fromDate : undefined,
        to: period === 'custom' ? toDate : undefined
      });
      setData(res);
      setSelectedIds([]);
    } catch (err: any) {
      setError(err.message || 'Failed to load sold shares');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (period === 'custom' && (!fromDate || !toDate)) return;
    loadSales();
  }, [accountId, company, status, period, fromDate, toDate]);

  const companyOptions = useMemo(() => {
    const set = new Set<string>();
    (data?.items || []).forEach((s) => set.add(s.companyName));
    accounts.forEach((a) => a.holdings.forEach((h) => set.add(h.stockName)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data, accounts]);

  const pendingItems = useMemo(
    () => (data?.items || []).filter((s) => s.status !== 'withdrawn' && s.pendingAmount > 0),
    [data]
  );

  const openSingleWithdraw = (sale: StockSale) => {
    setWithdrawSale(sale);
    setWithdrawAmount(String(sale.pendingAmount));
    setWithdrawDate(getTodayIstStr());
    setWithdrawNotes('');
    setWithdrawIdemKey(`wd-${sale.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setOpenMenuId(null);
  };

  const handleConfirmWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawSale) return;
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > withdrawSale.pendingAmount) {
      toast.error(`Amount must be between ₹1 and ${formatRupees(withdrawSale.pendingAmount)}`);
      return;
    }
    setIsWithdrawing(true);
    try {
      await ipoService.withdrawSaleProceeds(withdrawSale.id, {
        amount: amt,
        date: withdrawDate,
        notes: withdrawNotes,
        idempotencyKey: withdrawIdemKey
      });
      toast.success(`Credited ${formatRupees(amt)} to ${withdrawSale.accountName}`);
      setWithdrawSale(null);
      await loadSales();
      onDataChanged();
    } catch (err: any) {
      toast.error(err.message || 'Withdrawal failed');
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleConfirmBulkWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setIsWithdrawing(true);
    try {
      const res = await ipoService.bulkWithdrawSaleProceeds({
        saleIds: selectedIds,
        date: withdrawDate,
        notes: withdrawNotes
      });
      toast.success(`Withdrew proceeds for ${res.withdrawnCount} sale(s)`);
      setIsBulkWithdrawOpen(false);
      await loadSales();
      onDataChanged();
    } catch (err: any) {
      toast.error(err.message || 'Bulk withdrawal failed');
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleReverseWithdrawal = async (sale: StockSale) => {
    setOpenMenuId(null);
    if (!window.confirm(`Reverse withdrawn proceeds (${formatRupees(sale.withdrawnAmount)}) for ${sale.companyName} and move back to Pending?`)) {
      return;
    }
    try {
      await ipoService.reverseSaleWithdrawal(sale.id);
      toast.success('Withdrawal reversed back to Pending');
      await loadSales();
      onDataChanged();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reverse withdrawal');
    }
  };

  const handleUndoSale = async (sale: StockSale) => {
    setOpenMenuId(null);
    if (!window.confirm(`Undo sale of ${sale.sharesSold} ${sale.companyName} shares and restore them to holdings?`)) {
      return;
    }
    try {
      await ipoService.deleteStockSale(sale.id);
      toast.success('Sale undone and shares restored to holdings');
      await loadSales();
      onDataChanged();
    } catch (err: any) {
      toast.error(err.message || 'Failed to undo sale');
    }
  };

  const handleExportCsv = () => {
    const rows = data?.items || [];
    const header = [
      'Sale Date',
      'Company',
      'Account',
      'Shares Sold',
      'Sell Price',
      'Gross Value',
      'Charges & Tax',
      'Net Receivable',
      'Cost of Shares',
      'Realised P/L',
      'Holding Days',
      'Term',
      'Status',
      'Pending Amount',
      'Pending Days'
    ];
    const csvLines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.saleDate,
          `"${r.companyName.replace(/"/g, '""')}"`,
          `"${(r.accountName || '').replace(/"/g, '""')}"`,
          r.sharesSold,
          r.sellPrice,
          r.grossAmount,
          r.totalCharges,
          r.netReceivable,
          r.costOfShares,
          r.realisedPL,
          r.holdingDays,
          r.termType,
          formatStatusLabel(r.status),
          r.pendingAmount,
          r.pendingDays
        ].join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sold_Shares_${getTodayIstStr()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const recips = emailRecipients
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setIsEmailing(true);
    try {
      await ipoService.emailSoldSharesReport({
        recipients: recips,
        message: emailMsg,
        filters: {
          accountId,
          company,
          status,
          period,
          ...(period === 'custom' ? { from: fromDate, to: toDate } : {})
        }
      });
      toast.success('Sold Shares Report emailed!');
      setIsEmailOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to email report');
    } finally {
      setIsEmailing(false);
    }
  };

  const summary = data?.summary || {
    pendingProceeds: 0,
    withdrawnSoFar: 0,
    totalRealisedPL: 0,
    pendingCount: 0,
    totalCount: 0
  };

  const selectedPendingSum = useMemo(
    () =>
      (data?.items || [])
        .filter((s) => selectedIds.includes(s.id))
        .reduce((sum, s) => sum + s.pendingAmount, 0),
    [data, selectedIds]
  );

  const editAccountLots = useMemo(() => {
    if (!editingSale) return [];
    const acc = accounts.find((a) => a.id === editingSale.accountId);
    if (!acc) return [];
    return acc.holdings.filter(
      (h) => h.stockName.trim().toLowerCase() === editingSale.companyName.trim().toLowerCase()
    );
  }, [editingSale, accounts]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
        <div className="ipo-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
            Pending Proceeds
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#b45309', marginTop: '4px' }}>
            {formatRupees(summary.pendingProceeds)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>Waiting at broker</div>
        </div>

        <div className="ipo-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
            Withdrawn So Far
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-secondary)', marginTop: '4px' }}>
            {formatRupees(summary.withdrawnSoFar)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>Credited to bank</div>
        </div>

        <div className="ipo-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
            Total Realised P/L
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 800,
              color: summary.totalRealisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
              marginTop: '4px'
            }}
          >
            {summary.totalRealisedPL >= 0 ? '+' : ''}
            {formatRupees(summary.totalRealisedPL)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>Net after charges</div>
        </div>

        <div className="ipo-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
            Pending Sales
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-primary)', marginTop: '4px' }}>
            {summary.pendingCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>of {summary.totalCount} total sales</div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="ipo-panel" style={{ padding: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
          <select
            className="sheet-input"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              syncUrlParams({ ssAcc: e.target.value });
            }}
          >
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nickname} ({a.brokerName})
              </option>
            ))}
          </select>

          <select
            className="sheet-input"
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              syncUrlParams({ ssComp: e.target.value });
            }}
          >
            <option value="all">All Companies</option>
            {companyOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            className="sheet-input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              syncUrlParams({ ssStat: e.target.value });
            }}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="partly_withdrawn">Partly withdrawn</option>
            <option value="withdrawn">Withdrawn</option>
          </select>

          <select
            className="sheet-input"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              syncUrlParams({ ssPeriod: e.target.value });
            }}
          >
            <option value="all">All Time</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="last_3_months">Last 3 Months</option>
            <option value="this_fy">This FY (Apr-Mar)</option>
            <option value="custom">Custom Range</option>
          </select>
        </div>

        {period === 'custom' && (
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
            <input
              type="date"
              className="sheet-input"
              style={{ maxWidth: '170px' }}
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                syncUrlParams({ ssFrom: e.target.value });
              }}
            />
            <input
              type="date"
              className="sheet-input"
              style={{ maxWidth: '170px' }}
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                syncUrlParams({ ssTo: e.target.value });
              }}
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.85rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {pendingItems.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === pendingItems.length ? [] : pendingItems.map((p) => p.id)
                  )
                }
              >
                {selectedIds.length === pendingItems.length ? 'Clear selection' : `Select all pending (${pendingItems.length})`}
              </Button>
            )}
            {selectedIds.length > 0 && (
              <Button
                variant="primary"
                icon="account_balance_wallet"
                onClick={() => {
                  setWithdrawDate(getTodayIstStr());
                  setWithdrawNotes('');
                  setIsBulkWithdrawOpen(true);
                }}
              >
                Withdraw selected ({selectedIds.length} • {formatRupees(selectedPendingSum)})
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="outline"
              icon="picture_as_pdf"
              onClick={() =>
                ipoService.downloadSoldSharesPdf({
                  accountId,
                  company,
                  status,
                  period,
                  from: period === 'custom' ? fromDate : undefined,
                  to: period === 'custom' ? toDate : undefined
                })
              }
            >
              PDF
            </Button>
            <Button variant="outline" icon="mail" onClick={() => setIsEmailOpen(true)}>
              Email
            </Button>
            <Button variant="outline" icon="download" onClick={handleExportCsv}>
              CSV
            </Button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="ipo-panel" style={{ padding: '1rem' }}>
        {isLoading ? (
          <Loader text="Loading sold shares..." />
        ) : error ? (
          <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-error)' }}>
            {error}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--color-on-surface-muted)' }}>
            No shares sold yet. Use the <strong>Sell</strong> button on any holding to record a sale.
          </div>
        ) : (
          <>
            <Table
              data={data.items}
              keyExtractor={(s) => s.id}
              mobileMode="cards"
              columns={[
                {
                  key: 'select',
                  header: 'Select',
                  render: (s) =>
                    s.status !== 'withdrawn' && s.pendingAmount > 0 ? (
                      <input
                        type="checkbox"
                        aria-label={`Select ${s.companyName}`}
                        checked={selectedIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          )
                        }
                      />
                    ) : null
                },
                {
                  key: 'saleDate',
                  header: 'Sale Date',
                  render: (s) => s.saleDate
                },
                {
                  key: 'companyName',
                  header: 'Company',
                  priority: 'primary',
                  render: (s) => <span style={{ fontWeight: 700 }}>{s.companyName}</span>
                },
                {
                  key: 'accountName',
                  header: 'Account',
                  render: (s) => s.accountName || '-'
                },
                {
                  key: 'sharesSold',
                  header: 'Qty',
                  align: 'right',
                  numeric: true
                },
                {
                  key: 'sellPrice',
                  header: 'Sell Price',
                  align: 'right',
                  numeric: true,
                  render: (s) => formatRupees(s.sellPrice)
                },
                {
                  key: 'grossAmount',
                  header: 'Gross',
                  align: 'right',
                  numeric: true,
                  render: (s) => formatRupees(s.grossAmount)
                },
                {
                  key: 'totalCharges',
                  header: 'Charges',
                  align: 'right',
                  numeric: true,
                  render: (s) => formatRupees(s.totalCharges)
                },
                {
                  key: 'netReceivable',
                  header: 'Net Recv.',
                  align: 'right',
                  numeric: true,
                  priority: 'primary',
                  render: (s) => (
                    <span style={{ fontWeight: 700 }}>{formatRupees(s.netReceivable)}</span>
                  )
                },
                {
                  key: 'costOfShares',
                  header: 'Cost',
                  align: 'right',
                  numeric: true,
                  render: (s) => formatRupees(s.costOfShares)
                },
                {
                  key: 'realisedPL',
                  header: 'Profit / Loss',
                  align: 'right',
                  numeric: true,
                  priority: 'high',
                  render: (s) => (
                    <span
                      style={{
                        fontWeight: 700,
                        color: s.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                      }}
                    >
                      {s.realisedPL >= 0 ? '+' : ''}
                      {formatRupees(s.realisedPL)}
                    </span>
                  )
                },
                {
                  key: 'holdingDays',
                  header: 'Holding',
                  render: (s) => (
                    <span>
                      {s.holdingDays}d{' '}
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)' }}>
                        ({s.termType})
                      </span>
                    </span>
                  )
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (s) => (
                    <div>
                      <span style={statusBadgeStyle(s.status)}>{formatStatusLabel(s.status)}</span>
                      {s.status === 'partly_withdrawn' && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', marginTop: '2px' }}>
                          Pending: {formatRupees(s.pendingAmount)}
                        </div>
                      )}
                    </div>
                  )
                },
                {
                  key: 'pendingDays',
                  header: 'Pending For',
                  render: (s) => (s.status === 'withdrawn' ? '-' : `${s.pendingDays}d`)
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  isActions: true,
                  align: 'right',
                  render: (s) => (
                    <div style={{ position: 'relative', display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      {s.status !== 'withdrawn' && s.pendingAmount > 0 && (
                        <Button
                          variant="primary"
                          style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                          onClick={() => openSingleWithdraw(s)}
                        >
                          Withdraw
                        </Button>
                      )}
                      <button
                        type="button"
                        className="header-logout-btn"
                        aria-label="More actions"
                        onClick={() => setOpenMenuId((prev) => (prev === s.id ? null : s.id))}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                          more_vert
                        </span>
                      </button>
                      {openMenuId === s.id && (
                        <div
                          style={{
                            position: 'absolute',
                            right: 0,
                            top: '100%',
                            zIndex: 30,
                            minWidth: '165px',
                            background: 'var(--color-surface)',
                            border: '1px solid var(--color-outline-variant)',
                            borderRadius: '10px',
                            boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
                            padding: '4px',
                            display: 'flex',
                            flexDirection: 'column'
                          }}
                        >
                          {s.status !== 'withdrawn' && !s.isLegacyMigrated && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSale(s);
                                setOpenMenuId(null);
                              }}
                              style={{ textAlign: 'left', padding: '8px 10px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--color-on-surface)' }}
                            >
                              Edit sale
                            </button>
                          )}
                          {s.withdrawnAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleReverseWithdrawal(s)}
                              style={{ textAlign: 'left', padding: '8px 10px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', color: '#b45309' }}
                            >
                              Reverse withdrawal
                            </button>
                          )}
                          {s.withdrawnAmount === 0 && !s.isLegacyMigrated && (
                            <button
                              type="button"
                              onClick={() => handleUndoSale(s)}
                              style={{ textAlign: 'left', padding: '8px 10px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--color-error)' }}
                            >
                              Delete / Undo sale
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                }
              ]}
            />

            {/* Totals Strip */}
            <div
              style={{
                marginTop: '0.75rem',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                background: 'var(--color-surface-container-low)',
                border: '1px solid var(--color-outline-variant)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: '0.75rem',
                fontSize: '0.85rem',
                fontWeight: 700
              }}
            >
              <span>TOTAL ({data.items.length} sales, {data.totals.sharesSold} shares)</span>
              <span>Gross: {formatRupees(data.totals.grossAmount)}</span>
              <span>Charges: {formatRupees(data.totals.totalCharges)}</span>
              <span>Net: {formatRupees(data.totals.netReceivable)}</span>
              <span>Cost: {formatRupees(data.totals.costOfShares)}</span>
              <span style={{ color: data.totals.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                Realised P/L: {data.totals.realisedPL >= 0 ? '+' : ''}
                {formatRupees(data.totals.realisedPL)}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Single Withdraw Modal */}
      <Modal
        isOpen={Boolean(withdrawSale)}
        onClose={() => setWithdrawSale(null)}
        title="Withdraw Sale Proceeds"
      >
        {withdrawSale && (
          <form onSubmit={handleConfirmWithdraw} className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--color-surface-container-low)' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>Destination Account (Read-only)</div>
              <div style={{ fontWeight: 700 }}>{withdrawSale.accountName} ({withdrawSale.brokerName})</div>
              <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                Company: <strong>{withdrawSale.companyName}</strong> • Pending: <strong>{formatRupees(withdrawSale.pendingAmount)}</strong>
              </div>
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Amount to Withdraw (₹) *</label>
              <input
                type="number"
                min="0.01"
                max={withdrawSale.pendingAmount}
                step="0.01"
                className="sheet-input"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Withdrawal Date *</label>
              <input
                type="date"
                max={getTodayIstStr()}
                className="sheet-input"
                value={withdrawDate}
                onChange={(e) => setWithdrawDate(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Notes (Optional)</label>
              <input
                type="text"
                className="sheet-input"
                placeholder="e.g. Credited to bank"
                value={withdrawNotes}
                onChange={(e) => setWithdrawNotes(e.target.value)}
              />
            </div>

            <div className="sheet-actions">
              <Button type="button" variant="outline" onClick={() => setWithdrawSale(null)} disabled={isWithdrawing}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWithdrawing}>
                {isWithdrawing ? 'Processing...' : 'Confirm Withdraw'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Bulk Withdraw Modal */}
      <Modal
        isOpen={isBulkWithdrawOpen}
        onClose={() => setIsBulkWithdrawOpen(false)}
        title={`Withdraw ${selectedIds.length} Selected Sales`}
      >
        <form onSubmit={handleConfirmBulkWithdraw} className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            Each selected sale&apos;s full pending amount (total <strong>{formatRupees(selectedPendingSum)}</strong>) will be credited to its own account.
          </p>
          <div className="sheet-field">
            <label className="sheet-label">Withdrawal Date *</label>
            <input
              type="date"
              max={getTodayIstStr()}
              className="sheet-input"
              value={withdrawDate}
              onChange={(e) => setWithdrawDate(e.target.value)}
              required
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Notes (Optional)</label>
            <input
              type="text"
              className="sheet-input"
              value={withdrawNotes}
              onChange={(e) => setWithdrawNotes(e.target.value)}
            />
          </div>
          <div className="sheet-actions">
            <Button type="button" variant="outline" onClick={() => setIsBulkWithdrawOpen(false)} disabled={isWithdrawing}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isWithdrawing}>
              {isWithdrawing ? 'Processing...' : 'Confirm Bulk Withdraw'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Sale Modal */}
      {editingSale && (
        <SellSharesModal
          isOpen={Boolean(editingSale)}
          onClose={() => setEditingSale(null)}
          accountId={editingSale.accountId}
          accountName={editingSale.accountName}
          companyName={editingSale.companyName}
          lots={editAccountLots}
          editingSale={editingSale}
          onSuccess={() => {
            loadSales();
            onDataChanged();
          }}
        />
      )}

      {/* Email Modal */}
      <Modal isOpen={isEmailOpen} onClose={() => setIsEmailOpen(false)} title="Email Sold Shares Report">
        <form onSubmit={handleSendEmail} className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Recipient Email(s) (leave blank for your email, max 3)</label>
            <input
              type="text"
              className="sheet-input"
              placeholder="e.g. you@example.com"
              value={emailRecipients}
              onChange={(e) => setEmailRecipients(e.target.value)}
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Message (Optional)</label>
            <textarea
              className="sheet-input"
              rows={3}
              value={emailMsg}
              onChange={(e) => setEmailMsg(e.target.value)}
            />
          </div>
          <div className="sheet-actions">
            <Button type="button" variant="outline" onClick={() => setIsEmailOpen(false)} disabled={isEmailing}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isEmailing}>
              {isEmailing ? 'Sending...' : 'Send Email'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
