import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine
} from 'recharts';
import { Table } from '../../../components/common/Table';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { ipoService } from '../services/ipoService';
import type {
  AccountWithDerived,
  ProfitLossSummaryData,
  ProfitLossSoldRow,
  ProfitLossHoldingRow
} from '../types/ipo.types';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

const formatINR = (val: number, signed = false): string => {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-₹${abs}`;
  if (signed && num > 0) return `+₹${abs}`;
  return `₹${abs}`;
};

const getTodayIstStr = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

export const ProfitLossSummarySection: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [period, setPeriod] = useState(() => searchParams.get('plPeriod') || 'all');
  const [fromDate, setFromDate] = useState(() => searchParams.get('plFrom') || '');
  const [toDate, setToDate] = useState(() => searchParams.get('plTo') || '');
  const [accountId, setAccountId] = useState(() => searchParams.get('plAcc') || 'all');
  const [company, setCompany] = useState(() => searchParams.get('plComp') || 'all');
  const [mode, setMode] = useState<'A' | 'B'>(() =>
    searchParams.get('plMode') === 'B' ? 'B' : 'A'
  );

  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [data, setData] = useState<ProfitLossSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search, sort & expand states
  const [soldSearch, setSoldSearch] = useState('');
  const [soldSortKey, setSoldSortKey] = useState<'company' | 'realisedPL' | 'netReceived' | 'sharesSold'>('realisedPL');
  const [soldSortDir, setSoldSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedSoldKey, setExpandedSoldKey] = useState<string | null>(null);

  const [holdSearch, setHoldSearch] = useState('');
  const [holdSortKey, setHoldSortKey] = useState<'company' | 'unrealisedPL' | 'currentValue' | 'invested'>('unrealisedPL');
  const [holdSortDir, setHoldSortDir] = useState<'asc' | 'desc'>('desc');

  // Email modal
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState('');
  const [emailMsg, setEmailMsg] = useState('');
  const [isEmailing, setIsEmailing] = useState(false);

  // Download Date-Wise Final Statement PDF modal
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfSection, setPdfSection] = useState<'none' | 'custom'>('none');
  const [pdfFromDate, setPdfFromDate] = useState('');
  const [pdfToDate, setPdfToDate] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const syncUrl = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || v === 'all' || (k === 'plPeriod' && v === 'all') || (k === 'plMode' && v === 'A')) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    });
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    ipoService.getAccounts().then(setAccounts).catch(() => {});
  }, []);

  const loadSummary = async () => {
    if (period === 'custom' && (!fromDate || !toDate)) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await ipoService.getProfitLossSummary({
        period,
        from: period === 'custom' ? fromDate : undefined,
        to: period === 'custom' ? toDate : undefined,
        accountId,
        company,
        mode
      });
      setData(res);
      if (
        company !== 'all' &&
        !res.availableCompanies.some((c) => c.toLowerCase() === company.toLowerCase())
      ) {
        setCompany('all');
        syncUrl({ plComp: 'all' });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Profit & Loss Summary');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, [period, fromDate, toDate, accountId, company, mode]);

  useEffect(() => {
    const handler = () => loadSummary();
    window.addEventListener('ipo-balances-updated', handler);
    return () => window.removeEventListener('ipo-balances-updated', handler);
  }, [period, fromDate, toDate, accountId, company, mode]);

  const filteredSoldRows = useMemo(() => {
    const q = soldSearch.trim().toLowerCase();
    const list = (data?.soldShares.rows || []).filter(
      (r) =>
        !q ||
        r.company.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      const av = a[soldSortKey];
      const bv = b[soldSortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return soldSortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return soldSortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [data, soldSearch, soldSortKey, soldSortDir]);

  const filteredHoldRows = useMemo(() => {
    const q = holdSearch.trim().toLowerCase();
    const list = (data?.currentHoldings.rows || []).filter(
      (r) =>
        !q ||
        r.company.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      const av = a[holdSortKey];
      const bv = b[holdSortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return holdSortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return holdSortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [data, holdSearch, holdSortKey, holdSortDir]);

  const toggleSoldSort = (key: typeof soldSortKey) => {
    if (soldSortKey === key) setSoldSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSoldSortKey(key);
      setSoldSortDir(key === 'company' ? 'asc' : 'desc');
    }
  };

  const toggleHoldSort = (key: typeof holdSortKey) => {
    if (holdSortKey === key) setHoldSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setHoldSortKey(key);
      setHoldSortDir(key === 'company' ? 'asc' : 'desc');
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const lines: string[] = [];
    lines.push('PROFIT & LOSS SUMMARY');
    lines.push(`Period,${data.filters.from} to ${data.filters.to}`);
    lines.push(`Account,${data.filters.accountLabel}`);
    lines.push(`Company,${data.filters.companyLabel}`);
    lines.push(`Mode,${data.filters.mode === 'B' ? 'Earned only during period' : 'Total as of end date'}`);
    lines.push(`Overall Result,${data.banner.result},${data.banner.overallPL},${data.banner.returnPct ?? '-'}%`);
    lines.push('');
    lines.push('SOLD SHARES (REALISED)');
    lines.push('Company,Account,Shares Sold,Cost,Net Received,Charges,Realised P/L,%,Holding Days');
    data.soldShares.rows.forEach((r) => {
      lines.push(
        [
          `"${r.company}"`,
          `"${r.accountName}"`,
          r.sharesSold,
          r.cost,
          r.netReceived,
          r.charges,
          r.realisedPL,
          r.realisedPLPct,
          r.holdingDays
        ].join(',')
      );
    });
    lines.push('');
    lines.push('CURRENT HOLDINGS (UNREALISED)');
    lines.push('Company,Account,Qty,Avg Buy,Price,Price As Of,Invested,Current Value,Unrealised P/L,%');
    data.currentHoldings.rows.forEach((r) => {
      lines.push(
        [
          `"${r.company}"`,
          `"${r.accountName}"`,
          r.quantity,
          r.avgBuyPrice,
          r.currentPrice,
          r.priceAsOf || 'Buy cost used',
          r.invested,
          r.currentValue,
          r.unrealisedPL,
          r.unrealisedPLPct
        ].join(',')
      );
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Profit_Loss_Summary_${data.filters.from}_to_${data.filters.to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const openPdfModal = () => {
    setPdfSection('none');
    setPdfFromDate('');
    setPdfToDate('');
    setPdfError(null);
    setIsPdfModalOpen(true);
  };

  const handleDownloadCurrentMonthPdf = async () => {
    setPdfError(null);
    setIsDownloadingPdf(true);
    try {
      await ipoService.downloadFinalStatementHistoryPdf({ mode: 'current_month' });
      toast.success('Current month date-wise PDF downloaded');
      setIsPdfModalOpen(false);
    } catch (err: any) {
      const msg = err.message || 'Failed to download PDF';
      setPdfError(msg);
      toast.error(msg);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadCustomPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFromDate || !pdfToDate) {
      setPdfError('Please select both From Date and To Date.');
      return;
    }
    if (pdfFromDate > pdfToDate) {
      setPdfError('From Date cannot be after To Date.');
      return;
    }
    setPdfError(null);
    setIsDownloadingPdf(true);
    try {
      await ipoService.downloadFinalStatementHistoryPdf({
        mode: 'custom',
        fromDate: pdfFromDate,
        toDate: pdfToDate
      });
      toast.success('Selected dates PDF downloaded');
      setIsPdfModalOpen(false);
    } catch (err: any) {
      const msg = err.message || 'Failed to download PDF';
      setPdfError(msg);
      toast.error(msg);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const recips = emailRecipients
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setIsEmailing(true);
    try {
      await ipoService.emailProfitLossReport({
        recipients: recips,
        message: emailMsg,
        filters: {
          period,
          ...(period === 'custom' ? { from: fromDate, to: toDate } : {}),
          accountId,
          company,
          mode
        }
      });
      toast.success('Profit & Loss Summary emailed!');
      setIsEmailOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to email summary');
    } finally {
      setIsEmailing(false);
    }
  };

  const isEmpty =
    data &&
    data.soldShares.rows.length === 0 &&
    data.currentHoldings.rows.length === 0 &&
    data.cards.currentPL === 0;

  return (
    <section
      aria-label="Profit and Loss Summary"
      style={{
        marginTop: '1.75rem',
        background: 'var(--color-surface)',
        border: '1px solid var(--color-outline-variant)',
        borderRadius: 'var(--radius-xl)',
        padding: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.1rem'
      }}
    >
      {/* Header + Export buttons */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800 }}>
            Profit and Loss Summary
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--color-on-surface-variant)' }}>
            Realised gains from sold shares combined with unrealised holdings performance
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button
            variant="outline"
            icon="picture_as_pdf"
            onClick={openPdfModal}
          >
            Download PDF
          </Button>
          <Button variant="outline" icon="mail" onClick={() => setIsEmailOpen(true)}>
            Email PDF
          </Button>
          <Button variant="outline" icon="download" onClick={handleExportCsv}>
            Excel / CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
        <select
          className="sheet-input"
          value={period}
          onChange={(e) => {
            setPeriod(e.target.value);
            syncUrl({ plPeriod: e.target.value });
          }}
        >
          <option value="all">All time (from first purchase)</option>
          <option value="this_month">This month</option>
          <option value="last_month">Last month</option>
          <option value="last_3_months">Last 3 months</option>
          <option value="this_fy">This financial year (Apr-Mar)</option>
          <option value="last_fy">Last financial year</option>
          <option value="custom">Custom range</option>
        </select>

        <select
          className="sheet-input"
          value={accountId}
          onChange={(e) => {
            setAccountId(e.target.value);
            syncUrl({ plAcc: e.target.value });
          }}
        >
          <option value="all">All accounts</option>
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
            syncUrl({ plComp: e.target.value });
          }}
        >
          <option value="all">All companies</option>
          {(data?.availableCompanies || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {period === 'custom' && (
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="date"
            max={getTodayIstStr()}
            className="sheet-input"
            style={{ maxWidth: '175px' }}
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              syncUrl({ plFrom: e.target.value });
            }}
          />
          <span style={{ fontSize: '0.85rem', color: 'var(--color-on-surface-muted)' }}>to</span>
          <input
            type="date"
            max={getTodayIstStr()}
            className="sheet-input"
            style={{ maxWidth: '175px' }}
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              syncUrl({ plTo: e.target.value });
            }}
          />
        </div>
      )}

      {/* Mode Switch */}
      <div
        style={{
          padding: '0.75rem 0.9rem',
          borderRadius: '10px',
          background: 'var(--color-surface-container-low)',
          border: '1px solid var(--color-outline-variant)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>How to count current profit:</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input
              type="radio"
              name="plMode"
              checked={mode === 'A'}
              onChange={() => {
                setMode('A');
                syncUrl({ plMode: 'A' });
              }}
            />
            Total as of end date
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input
              type="radio"
              name="plMode"
              checked={mode === 'B'}
              onChange={() => {
                setMode('B');
                syncUrl({ plMode: 'B' });
              }}
            />
            Earned only during this period
          </label>
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-muted)', marginTop: '4px' }}>
          {mode === 'A'
            ? 'Counts unrealised profit/loss of shares held at the end date measured from their buy price.'
            : 'Counts only the change in unrealised profit/loss between the day before the start date and the end date.'}
        </div>
      </div>

      {/* Loading / Error / Content */}
      {isLoading ? (
        <Loader text="Calculating Profit & Loss Summary..." />
      ) : error ? (
        <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-error)' }}>
          <p style={{ marginBottom: '0.65rem' }}>{error}</p>
          <Button variant="outline" onClick={loadSummary}>
            Retry
          </Button>
        </div>
      ) : !data ? null : (
        <>
          {/* Warnings */}
          {data.warnings.missingPriceCompanies.length > 0 && (
            <div
              style={{
                padding: '0.65rem 0.9rem',
                borderRadius: '8px',
                background: 'rgba(245, 158, 11, 0.14)',
                color: '#b45309',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              ⚠️ Prices missing for {data.warnings.missingPriceCompanies.length} compan
              {data.warnings.missingPriceCompanies.length === 1 ? 'y' : 'ies'} (buy cost used, profit ₹0):{' '}
              {data.warnings.missingPriceCompanies.join(', ')}
            </div>
          )}

          {data.warnings.salesWithoutDate.length > 0 && (
            <div
              style={{
                padding: '0.65rem 0.9rem',
                borderRadius: '8px',
                background: 'rgba(220, 38, 38, 0.1)',
                color: 'var(--color-error)',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              ⚠️ Sales without a date ({data.warnings.salesWithoutDate.length}, excluded from period filters):{' '}
              {data.warnings.salesWithoutDate
                .map((s) => `${s.company} (${s.accountName}, ${s.sharesSold} sh)`)
                .join('; ')}
            </div>
          )}

          {/* Result Banner */}
          <div
            style={{
              padding: '1.1rem 1.25rem',
              borderRadius: '14px',
              background:
                data.banner.result === 'PROFIT'
                  ? 'rgba(22, 163, 74, 0.1)'
                  : data.banner.result === 'LOSS'
                    ? 'rgba(220, 38, 38, 0.1)'
                    : 'var(--color-surface-container-low)',
              border: `1px solid ${
                data.banner.result === 'PROFIT'
                  ? 'rgba(22, 163, 74, 0.35)'
                  : data.banner.result === 'LOSS'
                    ? 'rgba(220, 38, 38, 0.35)'
                    : 'var(--color-outline-variant)'
              }`
            }}
          >
            <div
              style={{
                fontSize: 'clamp(1.2rem, 3vw, 1.65rem)',
                fontWeight: 900,
                color:
                  data.banner.result === 'PROFIT'
                    ? 'var(--color-secondary)'
                    : data.banner.result === 'LOSS'
                      ? 'var(--color-error)'
                      : 'var(--color-on-surface)'
              }}
            >
              {data.banner.result === 'PROFIT'
                ? `You are in PROFIT of ${formatINR(data.banner.overallPL, true)}`
                : data.banner.result === 'LOSS'
                  ? `You are in LOSS of ${formatINR(data.banner.overallPL, true)}`
                  : 'Break-even (₹0.00)'}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--color-on-surface-variant)', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              <span>
                Return:{' '}
                <strong>
                  {data.banner.returnPct !== null
                    ? `${data.banner.returnPct >= 0 ? '+' : ''}${data.banner.returnPct.toFixed(2)}%`
                    : '-'}
                </strong>
              </span>
              <span>• Period: {data.filters.from} to {data.filters.to}</span>
              <span>• {data.filters.accountLabel}</span>
              <span>• {data.filters.companyLabel}</span>
            </div>
          </div>

          {isEmpty ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--color-on-surface-muted)' }}>
              No sales or holdings in this period
            </div>
          ) : (
            <>
              {/* 3 Main Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
                <div className="ipo-panel" style={{ padding: '0.95rem 1.1rem' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
                    Realised Profit / Loss (Sold)
                  </div>
                  <div
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      marginTop: '4px',
                      color: data.cards.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                    }}
                  >
                    {formatINR(data.cards.realisedPL, true)}
                  </div>
                </div>

                <div className="ipo-panel" style={{ padding: '0.95rem 1.1rem' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
                    Current Profit / Loss (Holdings)
                  </div>
                  <div
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      marginTop: '4px',
                      color: data.cards.currentPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                    }}
                  >
                    {formatINR(data.cards.currentPL, true)}
                  </div>
                </div>

                <div className="ipo-panel" style={{ padding: '0.95rem 1.1rem' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-on-surface-muted)', textTransform: 'uppercase' }}>
                    Overall Profit / Loss
                  </div>
                  <div
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      marginTop: '4px',
                      color: data.cards.overallPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                    }}
                  >
                    {formatINR(data.cards.overallPL, true)}
                  </div>
                </div>
              </div>

              {/* 4 Small Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.65rem' }}>
                <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', background: 'var(--color-surface-container-low)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>SALES COUNT</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>{data.cards.numberOfSales}</div>
                </div>
                <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', background: 'var(--color-surface-container-low)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>COMPANIES HELD</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>{data.cards.companiesHeldCount}</div>
                </div>
                <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', background: 'var(--color-surface-container-low)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>CHARGES &amp; TAX</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>{formatRupees(data.cards.totalCharges)}</div>
                </div>
                <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', background: 'var(--color-surface-container-low)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>WINNERS / LOSERS</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                    <span style={{ color: 'var(--color-secondary)' }}>{data.cards.winnersCount}</span> /{' '}
                    <span style={{ color: 'var(--color-error)' }}>{data.cards.losersCount}</span>
                  </div>
                </div>
              </div>

              {/* Best & Worst */}
              {(data.highlights.bestCompany || data.highlights.bestSale) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
                  {data.highlights.bestCompany && (
                    <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--color-outline-variant)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-on-surface-muted)' }}>BEST COMPANY</div>
                      <div style={{ fontWeight: 700, marginTop: '2px' }}>
                        {data.highlights.bestCompany.company}:{' '}
                        <span style={{ color: data.highlights.bestCompany.overallPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                          {formatINR(data.highlights.bestCompany.overallPL, true)}
                        </span>
                      </div>
                    </div>
                  )}
                  {data.highlights.worstCompany && (
                    <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--color-outline-variant)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-on-surface-muted)' }}>WORST COMPANY</div>
                      <div style={{ fontWeight: 700, marginTop: '2px' }}>
                        {data.highlights.worstCompany.company}:{' '}
                        <span style={{ color: data.highlights.worstCompany.overallPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                          {formatINR(data.highlights.worstCompany.overallPL, true)}
                        </span>
                      </div>
                    </div>
                  )}
                  {data.highlights.bestSale && (
                    <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--color-outline-variant)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-on-surface-muted)' }}>BEST SINGLE SALE</div>
                      <div style={{ fontWeight: 700, marginTop: '2px' }}>
                        {data.highlights.bestSale.company} ({data.highlights.bestSale.saleDate}):{' '}
                        <span style={{ color: 'var(--color-secondary)' }}>{formatINR(data.highlights.bestSale.realisedPL, true)}</span>
                      </div>
                    </div>
                  )}
                  {data.highlights.worstSale && (
                    <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--color-outline-variant)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-on-surface-muted)' }}>WORST SINGLE SALE</div>
                      <div style={{ fontWeight: 700, marginTop: '2px' }}>
                        {data.highlights.worstSale.company} ({data.highlights.worstSale.saleDate}):{' '}
                        <span style={{ color: data.highlights.worstSale.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                          {formatINR(data.highlights.worstSale.realisedPL, true)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Monthly Realised P/L Bar Chart */}
              {data.monthlyRealisedChart.length > 0 && (
                <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid var(--color-outline-variant)' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                    Realised Profit / Loss by Month
                  </div>
                  <div style={{ width: '100%', height: 210 }}>
                    <ResponsiveContainer>
                      <BarChart data={data.monthlyRealisedChart}>
                        <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <ReferenceLine y={0} stroke="#94a3b8" />
                        <Tooltip formatter={(val: any) => formatINR(Number(val), true)} />
                        <Bar dataKey="realisedPL" radius={[4, 4, 0, 0]}>
                          {data.monthlyRealisedChart.map((entry) => (
                            <Cell
                              key={entry.month}
                              fill={entry.realisedPL >= 0 ? '#16a34a' : '#dc2626'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Table 1: Sold Shares */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                    Sold Shares (Realised)
                  </h3>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="sheet-input"
                      placeholder="Search sold..."
                      style={{ maxWidth: '180px', padding: '5px 10px', fontSize: '0.82rem' }}
                      value={soldSearch}
                      onChange={(e) => setSoldSearch(e.target.value)}
                    />
                    <Button variant="outline" style={{ padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => toggleSoldSort('company')}>
                      Company {soldSortKey === 'company' ? (soldSortDir === 'asc' ? '↑' : '↓') : ''}
                    </Button>
                    <Button variant="outline" style={{ padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => toggleSoldSort('realisedPL')}>
                      P/L {soldSortKey === 'realisedPL' ? (soldSortDir === 'asc' ? '↑' : '↓') : ''}
                    </Button>
                  </div>
                </div>

                {filteredSoldRows.length === 0 ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--color-on-surface-muted)', fontSize: '0.85rem' }}>
                    No sold shares in this period.
                  </div>
                ) : (
                  <>
                    <Table<ProfitLossSoldRow>
                      data={filteredSoldRows}
                      keyExtractor={(r) => r.rowKey}
                      mobileMode="cards"
                      columns={[
                        {
                          key: 'company',
                          header: 'Company',
                          priority: 'primary',
                          render: (r) => (
                            <div>
                              <button
                                type="button"
                                onClick={() => setExpandedSoldKey((k) => (k === r.rowKey ? null : r.rowKey))}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                  color: 'var(--color-primary)',
                                  textAlign: 'left'
                                }}
                              >
                                {expandedSoldKey === r.rowKey ? '▼' : '▶'} {r.company} ({r.sales.length})
                              </button>
                              {expandedSoldKey === r.rowKey && (
                                <div style={{ marginTop: '6px', paddingLeft: '8px', borderLeft: '2px solid var(--color-outline-variant)', fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  {r.sales.map((s) => (
                                    <div key={s.id}>
                                      {s.saleDate}: {s.sharesSold} @ {formatRupees(s.sellPrice)} → Net {formatRupees(s.netReceivable)}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        },
                        { key: 'accountName', header: 'Account' },
                        { key: 'sharesSold', header: 'Shares Sold', align: 'right', numeric: true },
                        { key: 'cost', header: 'Cost', align: 'right', numeric: true, render: (r) => formatINR(r.cost) },
                        { key: 'netReceived', header: 'Net Received', align: 'right', numeric: true, render: (r) => formatINR(r.netReceived) },
                        { key: 'charges', header: 'Charges & Tax', align: 'right', numeric: true, render: (r) => formatINR(r.charges) },
                        {
                          key: 'realisedPL',
                          header: 'Realised P/L',
                          align: 'right',
                          numeric: true,
                          priority: 'primary',
                          render: (r) => (
                            <span style={{ fontWeight: 700, color: r.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                              {formatINR(r.realisedPL, true)}
                            </span>
                          )
                        },
                        {
                          key: 'realisedPLPct',
                          header: '%',
                          align: 'right',
                          numeric: true,
                          render: (r) => `${r.realisedPLPct >= 0 ? '+' : ''}${r.realisedPLPct.toFixed(1)}%`
                        },
                        { key: 'holdingDays', header: 'Holding Days', align: 'right', numeric: true, render: (r) => `${r.holdingDays}d` }
                      ]}
                      footerRow={{
                        company: 'TOTAL',
                        accountName: `${data.soldShares.rows.length} group(s)`,
                        sharesSold: data.soldShares.totals.sharesSold,
                        cost: formatINR(data.soldShares.totals.cost),
                        netReceived: formatINR(data.soldShares.totals.netReceived),
                        charges: formatINR(data.soldShares.totals.charges),
                        realisedPL: (
                          <span style={{ color: data.soldShares.totals.realisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                            {formatINR(data.soldShares.totals.realisedPL, true)}
                          </span>
                        ),
                        realisedPLPct: `${data.soldShares.totals.realisedPLPct >= 0 ? '+' : ''}${data.soldShares.totals.realisedPLPct.toFixed(1)}%`,
                        holdingDays: ''
                      }}
                    />
                  </>
                )}
              </div>

              {/* Table 2: Current Holdings */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                    Current Holdings (Unrealised)
                  </h3>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="sheet-input"
                      placeholder="Search holdings..."
                      style={{ maxWidth: '180px', padding: '5px 10px', fontSize: '0.82rem' }}
                      value={holdSearch}
                      onChange={(e) => setHoldSearch(e.target.value)}
                    />
                    <Button variant="outline" style={{ padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => toggleHoldSort('company')}>
                      Company {holdSortKey === 'company' ? (holdSortDir === 'asc' ? '↑' : '↓') : ''}
                    </Button>
                    <Button variant="outline" style={{ padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => toggleHoldSort('unrealisedPL')}>
                      P/L {holdSortKey === 'unrealisedPL' ? (holdSortDir === 'asc' ? '↑' : '↓') : ''}
                    </Button>
                  </div>
                </div>

                {filteredHoldRows.length === 0 ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--color-on-surface-muted)', fontSize: '0.85rem' }}>
                    No shares held as of {data.filters.to}.
                  </div>
                ) : (
                  <Table<ProfitLossHoldingRow>
                    data={filteredHoldRows}
                    keyExtractor={(r) => r.rowKey}
                    mobileMode="cards"
                    columns={[
                      {
                        key: 'company',
                        header: 'Company',
                        priority: 'primary',
                        render: (r) => (
                          <span style={{ fontWeight: 700 }}>
                            {r.company}
                            {r.priceMissing && (
                              <span title="Price missing — buy cost used" style={{ marginLeft: '6px' }}>
                                ⚠️
                              </span>
                            )}
                          </span>
                        )
                      },
                      { key: 'accountName', header: 'Account' },
                      { key: 'quantity', header: 'Quantity', align: 'right', numeric: true },
                      { key: 'avgBuyPrice', header: 'Avg Buy Price', align: 'right', numeric: true, render: (r) => formatINR(r.avgBuyPrice) },
                      {
                        key: 'currentPrice',
                        header: 'Price (As of)',
                        align: 'right',
                        numeric: true,
                        render: (r) =>
                          r.priceMissing ? (
                            <span style={{ color: '#b45309' }}>{formatINR(r.currentPrice)} (buy)</span>
                          ) : (
                            <span>
                              {formatINR(r.currentPrice)}{' '}
                              <span style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)' }}>
                                ({r.priceAsOf})
                              </span>
                            </span>
                          )
                      },
                      { key: 'invested', header: 'Invested', align: 'right', numeric: true, render: (r) => formatINR(r.invested) },
                      { key: 'currentValue', header: 'Current Value', align: 'right', numeric: true, render: (r) => formatINR(r.currentValue) },
                      {
                        key: 'unrealisedPL',
                        header: 'Unrealised P/L',
                        align: 'right',
                        numeric: true,
                        priority: 'primary',
                        render: (r) => (
                          <span style={{ fontWeight: 700, color: r.unrealisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                            {formatINR(r.unrealisedPL, true)}
                          </span>
                        )
                      },
                      {
                        key: 'unrealisedPLPct',
                        header: '%',
                        align: 'right',
                        numeric: true,
                        render: (r) => `${r.unrealisedPLPct >= 0 ? '+' : ''}${r.unrealisedPLPct.toFixed(1)}%`
                      }
                    ]}
                    footerRow={{
                      company: 'TOTAL',
                      accountName: `${data.currentHoldings.rows.length} holding(s)`,
                      quantity: data.currentHoldings.totals.quantity,
                      avgBuyPrice: '',
                      currentPrice: '',
                      invested: formatINR(data.currentHoldings.totals.invested),
                      currentValue: formatINR(data.currentHoldings.totals.currentValue),
                      unrealisedPL: (
                        <span style={{ color: data.currentHoldings.totals.unrealisedPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                          {formatINR(data.currentHoldings.totals.unrealisedPL, true)}
                        </span>
                      ),
                      unrealisedPLPct: `${data.currentHoldings.totals.unrealisedPLPct >= 0 ? '+' : ''}${data.currentHoldings.totals.unrealisedPLPct.toFixed(1)}%`
                    }}
                  />
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* Download Date-Wise Final Statement PDF Modal (same layout as EmailReportModal) */}
      <Modal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        title="Download PDF — Final Statement History"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {pdfError && (
            <div
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-md)',
                background: 'color-mix(in srgb, var(--color-error) 14%, transparent)',
                color: 'var(--color-error)',
                fontSize: '0.85rem',
                fontWeight: 600
              }}
            >
              {pdfError}
            </div>
          )}

          {/* Box 1: Current Month Report */}
          <div
            style={{
              padding: '1rem',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--color-outline-variant)',
              background: 'var(--color-surface-container)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap'
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>Current Month Report</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)', marginTop: '2px' }}>
                Downloads all saved Final Statement dates for this month
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              icon="download"
              onClick={handleDownloadCurrentMonthPdf}
              disabled={isDownloadingPdf}
            >
              {isDownloadingPdf && pdfSection === 'none' ? 'Downloading...' : 'Download Current Month'}
            </Button>
          </div>

          {/* Box 2: Choose Custom Date */}
          <div
            style={{
              padding: '1rem',
              borderRadius: 'var(--radius-lg)',
              border:
                pdfSection === 'custom'
                  ? '1px solid var(--color-primary)'
                  : '1px solid var(--color-outline-variant)',
              background: 'var(--color-surface-container)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>Choose Custom Date</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)', marginTop: '2px' }}>
                  Pick a From Date and To Date for date-wise Final Statement data
                </div>
              </div>
              {pdfSection !== 'custom' && (
                <Button
                  type="button"
                  variant="outline"
                  icon="date_range"
                  onClick={() => setPdfSection('custom')}
                  disabled={isDownloadingPdf}
                >
                  Select Dates
                </Button>
              )}
            </div>

            {pdfSection === 'custom' && (
              <form
                onSubmit={handleDownloadCustomPdf}
                style={{
                  marginTop: '1rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--color-outline-variant)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem'
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="sheet-field">
                    <label className="sheet-label">From Date *</label>
                    <input
                      type="date"
                      className="sheet-input"
                      value={pdfFromDate}
                      onChange={(e) => setPdfFromDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="sheet-field">
                    <label className="sheet-label">To Date *</label>
                    <input
                      type="date"
                      className="sheet-input"
                      value={pdfToDate}
                      onChange={(e) => setPdfToDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPdfSection('none')}
                    disabled={isDownloadingPdf}
                  >
                    Back
                  </Button>
                  <Button type="submit" variant="primary" icon="download" disabled={isDownloadingPdf}>
                    {isDownloadingPdf ? 'Downloading...' : 'Download Custom PDF'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </Modal>

      {/* Email Modal */}
      <Modal isOpen={isEmailOpen} onClose={() => setIsEmailOpen(false)} title="Email Profit & Loss Summary">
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
    </section>
  );
};
