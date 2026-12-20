import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import type { Column } from '../../../components/common/Table';
import { Modal } from '../../../components/common/Modal';
import { ipoService } from '../services/ipoService';
import type { StockAccountSummary } from '../types/ipo.types';
import { useAuth } from '../../../hooks/useAuth';
import { getTodayIstDateString } from '../../../utils/dateIst';
import toast from 'react-hot-toast';

type PeriodPreset = 'all_time' | 'this_month' | 'last_month' | 'last_3_months' | 'this_fy' | 'custom';
type LandingSort = 'company' | 'monthsInProfit' | 'monthsInLoss' | 'totalPL' | 'status';

const formatINR = (val: number, signed = false): string => {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num < 0) return `-₹${abs}`;
  if (signed && num > 0) return `+₹${abs}`;
  return `₹${abs}`;
};

const getPresetRange = (preset: PeriodPreset): { from?: string; to?: string } => {
  const today = getTodayIstDateString();
  const [y, m] = today.split('-').map(Number);
  if (preset === 'all_time') return {};
  if (preset === 'this_month') return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today };
  if (preset === 'last_month') {
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const py = prev.getUTCFullYear();
    const pm = prev.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return {
      from: `${py}-${String(pm).padStart(2, '0')}-01`,
      to: `${py}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    };
  }
  if (preset === 'last_3_months') {
    const start = new Date(Date.UTC(y, m - 3, 1));
    return { from: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-01`, to: today };
  }
  if (preset === 'this_fy') {
    const fyStart = m >= 4 ? y : y - 1;
    return { from: `${fyStart}-04-01`, to: today };
  }
  return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today };
};

interface CompanyReportViewProps {
  accounts: StockAccountSummary[];
  initialCompany?: string | null;
  initialAccountId?: string | null;
  onPriceUpdated?: () => void;
}

export const CompanyReportView: React.FC<CompanyReportViewProps> = ({
  accounts,
  initialCompany,
  initialAccountId,
  onPriceUpdated
}) => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Landing & Shared Account Filter
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => initialAccountId ?? searchParams.get('crAcc') ?? ''
  );
  const [combineAccounts, setCombineAccounts] = useState<boolean>(
    () => searchParams.get('crCombine') === 'true'
  );
  const [companiesSummary, setCompaniesSummary] = useState<any[]>([]);
  const [landingLoading, setLandingLoading] = useState(true);
  const [landingSearch, setLandingSearch] = useState('');
  const [landingSort, setLandingSort] = useState<LandingSort>('totalPL');
  const [landingDir, setLandingDir] = useState<'asc' | 'desc'>('desc');

  // Detail state
  const [selectedCompany, setSelectedCompany] = useState<string>(() => initialCompany || searchParams.get('company') || '');
  const [companyNotice, setCompanyNotice] = useState<string | null>(null);
  const [monthPreset, setMonthPreset] = useState<PeriodPreset>(() => (searchParams.get('crMP') as PeriodPreset) || 'all_time');
  const [datePreset, setDatePreset] = useState<PeriodPreset>(() => (searchParams.get('crDP') as PeriodPreset) || 'this_month');
  const [customFrom, setCustomFrom] = useState(() => searchParams.get('crFrom') || getPresetRange('this_month').from!);
  const [customTo, setCustomTo] = useState(() => searchParams.get('crTo') || getTodayIstDateString());
  const [onlyWithPrice, setOnlyWithPrice] = useState(false);
  const [datePage, setDatePage] = useState(1);

  const [monthReport, setMonthReport] = useState<any>(null);
  const [dateReport, setDateReport] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Add/Update daily price modal
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [priceDate, setPriceDate] = useState(() => getTodayIstDateString());
  const [priceValue, setPriceValue] = useState('');
  const [isSavingPrice, setIsSavingPrice] = useState(false);

  // Export / Email modal
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState(user?.email || '');
  const [emailMessage, setEmailMessage] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  useEffect(() => {
    if (initialCompany) {
      setSelectedCompany(initialCompany);
      setDatePage(1);
    }
    if (initialAccountId !== undefined && initialAccountId !== null) {
      setSelectedAccountId(initialAccountId);
    }
  }, [initialCompany, initialAccountId]);

  const loadLanding = async () => {
    setLandingLoading(true);
    try {
      const list = await ipoService.getCompaniesSummaryReport({
        accountId: selectedAccountId || undefined,
        combine: !selectedAccountId && combineAccounts
      });
      setCompaniesSummary(list);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load companies summary');
    } finally {
      setLandingLoading(false);
    }
  };

  useEffect(() => {
    loadLanding();
  }, [selectedAccountId, combineAccounts]);

  const monthRange = useMemo(
    () => (monthPreset === 'custom' ? { from: customFrom, to: customTo } : getPresetRange(monthPreset)),
    [monthPreset, customFrom, customTo]
  );
  const dateRange = useMemo(
    () => (datePreset === 'custom' ? { from: customFrom, to: customTo } : getPresetRange(datePreset)),
    [datePreset, customFrom, customTo]
  );

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (selectedCompany) next.set('company', selectedCompany);
    else next.delete('company');
    if (selectedAccountId) next.set('crAcc', selectedAccountId);
    else next.delete('crAcc');
    if (combineAccounts) next.set('crCombine', 'true');
    else next.delete('crCombine');
    next.set('crMP', monthPreset);
    next.set('crDP', datePreset);
    if (monthPreset === 'custom' || datePreset === 'custom') {
      next.set('crFrom', customFrom);
      next.set('crTo', customTo);
    }
    setSearchParams(next, { replace: true });
  }, [selectedCompany, selectedAccountId, combineAccounts, monthPreset, datePreset, customFrom, customTo]);

  const loadDetail = async () => {
    if (!selectedCompany) return;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const accIds = selectedAccountId ? [selectedAccountId] : [];
      const [mRes, dRes] = await Promise.all([
        ipoService.getCompanyMonthReport({
          company: selectedCompany,
          accountIds: accIds,
          from: monthRange.from,
          to: monthRange.to
        }),
        ipoService.getCompanyDateReport({
          company: selectedCompany,
          accountIds: accIds,
          from: dateRange.from,
          to: dateRange.to,
          onlyWithPrice,
          page: datePage,
          limit: 40
        })
      ]);
      setMonthReport(mRes);
      setDateReport(dRes);
    } catch (err: any) {
      setDetailError(err.message || 'Failed to load company report');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCompany) loadDetail();
  }, [selectedCompany, selectedAccountId, monthRange, dateRange, onlyWithPrice, datePage]);

  const handleSaveDailyPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(priceValue);
    if (!Number.isFinite(num) || num < 0) {
      toast.error('Enter a valid non-negative price');
      return;
    }
    setIsSavingPrice(true);
    try {
      await ipoService.upsertCompanyPrice({ company: selectedCompany, date: priceDate, price: num });
      toast.success(`Saved ₹${num} for ${selectedCompany} on ${priceDate}`);
      setPriceModalOpen(false);
      await Promise.all([loadLanding(), loadDetail()]);
      onPriceUpdated?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save price');
    } finally {
      setIsSavingPrice(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await ipoService.downloadCompanyReportPdf({
        company: selectedCompany,
        accountIds: selectedAccountId ? [selectedAccountId] : [],
        monthFrom: monthRange.from,
        monthTo: monthRange.to,
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
        onlyWithPrice
      });
      toast.success('Company Report PDF downloaded');
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PDF');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!monthReport) return;
    try {
      const fullDate = await ipoService.getCompanyDateReport({
        company: selectedCompany,
        accountIds: selectedAccountId ? [selectedAccountId] : [],
        from: dateRange.from,
        to: dateRange.to,
        onlyWithPrice,
        includeAll: true
      });
      const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines: string[] = [
        `Company Report,${esc(`${monthReport.company} - ${monthReport.accountLabel}`)}`,
        ''
      ];
      if (Array.isArray(monthReport.byAccount) && monthReport.byAccount.length > 1) {
        lines.push(['Account', 'Qty Held', 'Avg Buy', 'Invested', 'Realised P/L', 'Unrealised P/L', 'Total P/L', 'Profit Mos', 'Loss Mos'].map(esc).join(','));
        for (const a of monthReport.byAccount) {
          lines.push([a.accountName, a.currentQty, a.avgBuyPrice.toFixed(2), a.invested.toFixed(2), a.realisedPL.toFixed(2), a.unrealisedPL.toFixed(2), a.totalPL.toFixed(2), a.monthsInProfit, a.monthsInLoss].map(esc).join(','));
        }
        lines.push('');
      }
      lines.push(['Month', 'Qty Held', 'Month-End Price', 'As Of', 'Realised P/L', 'Unrealised P/L', 'Cumulative P/L', 'Monthly P/L', 'Result', 'Entries'].map(esc).join(','));
      for (const r of monthReport.rows) {
        lines.push(
          [
            r.monthLabel,
            r.qtyHeld,
            r.monthEndPrice ?? '',
            r.asOfDate ?? '',
            r.realisedPL.toFixed(2),
            r.unrealisedPL !== null ? r.unrealisedPL.toFixed(2) : '',
            r.cumulativePL !== null ? r.cumulativePL.toFixed(2) : '',
            r.monthlyPL !== null ? r.monthlyPL.toFixed(2) : '',
            r.result,
            r.priceEntryCount
          ].map(esc).join(',')
        );
      }
      lines.push('');
      lines.push(['Date', 'Closing Price', 'Qty Held', 'Change (Rs)', 'Change (%)', 'Day Gain/Loss', 'Total P/L', 'Total P/L (%)', 'Notes'].map(esc).join(','));
      for (const r of fullDate.allRows || fullDate.items) {
        lines.push(
          [
            r.date,
            r.closingPrice ?? '',
            r.qtyHeld,
            r.changeRs ?? '',
            r.changePct ?? '',
            r.dayGainLoss ?? '',
            r.totalPL ?? '',
            r.totalPLPct ?? '',
            r.notes || ''
          ].map(esc).join(',')
        );
      }
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeCo = monthReport.company.replace(/[^a-zA-Z0-9_-]/g, '_');
      a.download = `Company_Report_${safeCo}_${monthReport.accountFilePart}_${fullDate.range.from}_to_${fullDate.range.to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || 'Failed to export CSV');
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = emailRecipients.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length === 0 || list.length > 3) {
      toast.error('Provide 1 to 3 valid email addresses');
      return;
    }
    setIsSendingEmail(true);
    try {
      const res = await ipoService.emailCompanyReport({
        company: selectedCompany,
        accountIds: selectedAccountId ? [selectedAccountId] : [],
        monthFrom: monthRange.from,
        monthTo: monthRange.to,
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
        onlyWithPrice,
        recipients: list,
        message: emailMessage
      });
      toast.success(res.message);
      setEmailModalOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to email report');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const filteredLanding = useMemo(() => {
    const q = landingSearch.trim().toLowerCase();
    const list = companiesSummary.filter(
      (c) =>
        !q ||
        c.company.toLowerCase().includes(q) ||
        (c.accountName && c.accountName.toLowerCase().includes(q)) ||
        (c.accountLabel && c.accountLabel.toLowerCase().includes(q))
    );
    list.sort((a, b) => {
      const av = a[landingSort];
      const bv = b[landingSort];
      if (typeof av === 'string' && typeof bv === 'string') {
        return landingDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return landingDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [companiesSummary, landingSearch, landingSort, landingDir]);

  const showAccountColumn = !selectedAccountId;

  const landingColumns: Column<any>[] = [
    {
      key: 'company',
      header: 'Company',
      priority: 'primary',
      render: (r) => (
        <div>
          <strong>{r.company}</strong>
          {showAccountColumn && (
            <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)' }}>
              {r.accountName || r.accountLabel}
            </div>
          )}
        </div>
      )
    },
    ...(showAccountColumn
      ? [
          {
            key: 'accountName',
            header: 'Account',
            render: (r: any) =>
              r.isCombined ? (
                <span style={{ fontSize: '0.82rem', color: 'var(--color-on-surface-variant)' }}>
                  {r.accountName}
                </span>
              ) : (
                <span style={{ fontWeight: 600 }}>{r.accountLabel}</span>
              )
          } as Column<any>
        ]
      : []),
    { key: 'monthsInProfit', header: 'Profit Mos', align: 'right', numeric: true, render: (r) => <span style={{ color: 'var(--color-secondary)', fontWeight: 700 }}>{r.monthsInProfit}</span> },
    { key: 'monthsInLoss', header: 'Loss Mos', align: 'right', numeric: true, render: (r) => <span style={{ color: 'var(--color-error)', fontWeight: 700 }}>{r.monthsInLoss}</span> },
    { key: 'monthsNoData', header: 'No Data', align: 'right', numeric: true },
    {
      key: 'totalPL',
      header: 'Total P/L',
      align: 'right',
      numeric: true,
      priority: 'primary',
      render: (r) => (
        <span style={{ color: r.totalPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)', fontWeight: 700 }}>
          {formatINR(r.totalPL, true)} ({r.totalPLPct}%)
        </span>
      )
    },
    { key: 'bestMonth', header: 'Best Month', render: (r) => (r.bestMonth ? `${r.bestMonth.monthLabel} (${formatINR(r.bestMonth.monthlyPL, true)})` : '-') },
    { key: 'worstMonth', header: 'Worst Month', render: (r) => (r.worstMonth ? `${r.worstMonth.monthLabel} (${formatINR(r.worstMonth.monthlyPL, true)})` : '-') },
    { key: 'status', header: 'Status', render: (r) => <span>{r.status}</span> }
  ];

  // Distinct companies available for the detail Company dropdown (scoped to selectedAccountId)
  const detailCompanyOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: string[] = [];
    for (const c of companiesSummary) {
      if (!seen.has(c.normalizedCompany)) {
        seen.add(c.normalizedCompany);
        opts.push(c.company);
      }
    }
    return opts.sort((a, b) => a.localeCompare(b));
  }, [companiesSummary]);

  // Accounts dropdown in detail view: if "All accounts" is active and company has >1 account, show only its accounts
  const detailAccountOptions = useMemo(() => {
    if (!selectedAccountId && monthReport?.availableAccounts?.length > 1) {
      return monthReport.availableAccounts;
    }
    return accounts.map((a) => ({ id: a.id, nickname: a.nickname, brokerName: a.brokerName }));
  }, [accounts, monthReport, selectedAccountId]);

  if (!selectedCompany) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', flex: '1 1 280px', alignItems: 'center' }}>
            <input
              type="search"
              className="sheet-input"
              placeholder="Search company or account..."
              value={landingSearch}
              onChange={(e) => setLandingSearch(e.target.value)}
              style={{ flex: '1 1 180px', maxWidth: '280px', minHeight: '42px' }}
            />
            <select
              className="sheet-input"
              aria-label="Filter by account"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              style={{ flex: '1 1 180px', maxWidth: '260px', minHeight: '42px' }}
            >
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nickname} ({a.brokerName})
                </option>
              ))}
            </select>
            {!selectedAccountId && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.84rem', fontWeight: 600, minHeight: '40px' }}>
                <input
                  type="checkbox"
                  checked={combineAccounts}
                  onChange={(e) => setCombineAccounts(e.target.checked)}
                  style={{ width: '17px', height: '17px', accentColor: 'var(--color-primary)' }}
                />
                <span>Combine accounts</span>
              </label>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {(['totalPL', 'company', 'monthsInProfit', 'monthsInLoss'] as LandingSort[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  if (landingSort === f) setLandingDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                  else { setLandingSort(f); setLandingDir(f === 'company' ? 'asc' : 'desc'); }
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: landingSort === f ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
                  background: landingSort === f ? 'var(--color-primary-container)' : 'var(--color-surface)',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {f === 'totalPL' ? 'Total P/L' : f === 'company' ? 'Name' : f === 'monthsInProfit' ? 'Profit Mos' : 'Loss Mos'}{' '}
                {landingSort === f ? (landingDir === 'desc' ? '↓' : '↑') : ''}
              </button>
            ))}
          </div>
        </div>

        {companyNotice && (
          <div style={{ padding: '0.75rem 1rem', borderRadius: '10px', background: 'var(--color-surface-container)', fontSize: '0.86rem', fontWeight: 600 }}>
            {companyNotice}
          </div>
        )}

        <Table
          data={filteredLanding}
          columns={landingColumns}
          keyExtractor={(r) => r.rowKey || `${r.company}::${r.accountId || 'all'}`}
          isLoading={landingLoading}
          emptyMessage="No companies held yet"
          onRowClick={(r) => {
            setCompanyNotice(null);
            setSelectedCompany(r.company);
            setSelectedAccountId(r.accountId || '');
            setDatePage(1);
          }}
        />
      </div>
    );
  }

  const s = monthReport?.summary;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Title Banner with Company & Account */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
            {monthReport?.company || selectedCompany} — {monthReport?.accountLabel || 'All accounts (combined)'}
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Button variant="outline" icon="arrow_back" onClick={() => setSelectedCompany('')} style={{ minHeight: '42px' }}>
            All Companies
          </Button>
          <Button
            variant="primary"
            icon="add"
            onClick={() => {
              setPriceDate(getTodayIstDateString());
              setPriceValue('');
              setPriceModalOpen(true);
            }}
            style={{ minHeight: '42px' }}
          >
            Add / Update Price
          </Button>
          <Button variant="outline" icon="picture_as_pdf" onClick={handleDownloadPdf} disabled={isDownloadingPdf} style={{ minHeight: '42px' }}>
            {isDownloadingPdf ? 'Generating...' : 'Download PDF'}
          </Button>
          <Button variant="outline" icon="mail" onClick={() => { setEmailRecipients(user?.email || ''); setEmailModalOpen(true); }} style={{ minHeight: '42px' }}>
            Email PDF
          </Button>
          <Button variant="outline" icon="table_view" onClick={handleDownloadCsv} disabled={!monthReport} style={{ minHeight: '42px' }}>
            Excel/CSV
          </Button>
        </div>
      </div>

      {/* Filters: Account first, then Company, then Periods */}
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '14px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ flex: '1 1 200px' }}>
            <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Account</label>
            <select
              className="sheet-input"
              value={selectedAccountId}
              onChange={async (e) => {
                const nextAcc = e.target.value;
                setSelectedAccountId(nextAcc);
                setDatePage(1);
                if (nextAcc) {
                  try {
                    const accCompanies = await ipoService.getCompaniesSummaryReport({ accountId: nextAcc });
                    const stillExists = accCompanies.some(
                      (c) => c.normalizedCompany === selectedCompany.trim().toLowerCase()
                    );
                    if (!stillExists) {
                      const accName = accounts.find((a) => a.id === nextAcc)?.nickname || 'selected account';
                      setCompanyNotice(`"${selectedCompany}" has no holdings in ${accName}. Select a company from that account.`);
                      setSelectedCompany('');
                    }
                  } catch {
                    // ignore
                  }
                }
              }}
              style={{ width: '100%', minHeight: '40px' }}
            >
              <option value="">All accounts (combined)</option>
              {detailAccountOptions.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.nickname} ({a.brokerName})
                </option>
              ))}
            </select>
          </div>

          <div style={{ flex: '1 1 200px' }}>
            <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Company</label>
            <select
              className="sheet-input"
              value={selectedCompany}
              onChange={(e) => {
                setSelectedCompany(e.target.value);
                setDatePage(1);
              }}
              style={{ width: '100%', minHeight: '40px' }}
            >
              {detailCompanyOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ flex: '1 1 180px' }}>
            <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Month Table Period</label>
            <select className="sheet-input" value={monthPreset} onChange={(e) => setMonthPreset(e.target.value as PeriodPreset)} style={{ width: '100%', minHeight: '40px' }}>
              <option value="all_time">All time (from first purchase)</option>
              <option value="this_fy">This financial year (Apr–Mar)</option>
              <option value="last_3_months">Last 3 months</option>
              <option value="this_month">This month</option>
              <option value="last_month">Last month</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          <div style={{ flex: '1 1 180px' }}>
            <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Date Table Period</label>
            <select className="sheet-input" value={datePreset} onChange={(e) => { setDatePreset(e.target.value as PeriodPreset); setDatePage(1); }} style={{ width: '100%', minHeight: '40px' }}>
              <option value="this_month">This month</option>
              <option value="last_month">Last month</option>
              <option value="last_3_months">Last 3 months</option>
              <option value="this_fy">This financial year (Apr–Mar)</option>
              <option value="all_time">All time</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          {(monthPreset === 'custom' || datePreset === 'custom') && (
            <>
              <div style={{ flex: '1 1 130px' }}>
                <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>From</label>
                <input type="date" className="sheet-input" value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setDatePage(1); }} style={{ width: '100%', minHeight: '40px' }} />
              </div>
              <div style={{ flex: '1 1 130px' }}>
                <label className="sheet-label" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>To</label>
                <input type="date" className="sheet-input" value={customTo} onChange={(e) => { setCustomTo(e.target.value); setDatePage(1); }} style={{ width: '100%', minHeight: '40px' }} />
              </div>
            </>
          )}
        </div>
      </div>

      {detailError && (
        <div style={{ padding: '0.85rem', borderRadius: '12px', background: 'color-mix(in srgb, var(--color-error) 14%, transparent)', color: 'var(--color-error)', fontWeight: 600 }}>
          {detailError}
        </div>
      )}

      {/* Summary Cards */}
      {s && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-variant)' }}>Total P/L ({monthReport?.accountLabel})</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: s.totalPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
              {formatINR(s.totalPL, true)} ({s.totalPLPct}%)
            </div>
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-variant)' }}>Holding / Avg Buy</div>
            <div style={{ fontSize: '1rem', fontWeight: 800 }}>{s.currentQty} shares @ {formatINR(s.avgBuyPrice)}</div>
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-variant)' }}>Months (P / L / ND)</div>
            <div style={{ fontSize: '1rem', fontWeight: 800 }}>
              <span style={{ color: 'var(--color-secondary)' }}>{s.monthsInProfit}</span> /{' '}
              <span style={{ color: 'var(--color-error)' }}>{s.monthsInLoss}</span> / {s.monthsNoData}
            </div>
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-variant)' }}>Best / Worst Month</div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
              Best: {s.bestMonth ? `${s.bestMonth.monthLabel} (${formatINR(s.bestMonth.monthlyPL, true)})` : '-'}
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
              Worst: {s.worstMonth ? `${s.worstMonth.monthLabel} (${formatINR(s.worstMonth.monthlyPL, true)})` : '-'}
            </div>
          </div>
        </div>
      )}

      {/* By Account Breakdown (Combined view only) */}
      {Array.isArray(monthReport?.byAccount) && monthReport.byAccount.length > 1 && (
        <>
          <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.05rem', fontWeight: 800 }}>By Account</h3>
          <Table
            data={monthReport.byAccount}
            keyExtractor={(a: any) => a.accountId}
            onRowClick={(a: any) => {
              setSelectedAccountId(a.accountId);
              setDatePage(1);
            }}
            columns={[
              { key: 'accountName', header: 'Account', priority: 'primary', render: (a: any) => <strong>{a.accountName}</strong> },
              { key: 'currentQty', header: 'Qty Held', align: 'right', numeric: true },
              { key: 'avgBuyPrice', header: 'Avg Buy', align: 'right', numeric: true, render: (a: any) => formatINR(a.avgBuyPrice) },
              { key: 'invested', header: 'Invested', align: 'right', numeric: true, render: (a: any) => formatINR(a.invested) },
              { key: 'realisedPL', header: 'Realised P/L', align: 'right', numeric: true, render: (a: any) => formatINR(a.realisedPL, true) },
              { key: 'unrealisedPL', header: 'Unrealised P/L', align: 'right', numeric: true, render: (a: any) => formatINR(a.unrealisedPL, true) },
              {
                key: 'totalPL',
                header: 'Total P/L',
                align: 'right',
                numeric: true,
                priority: 'primary',
                render: (a: any) => (
                  <strong style={{ color: a.totalPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
                    {formatINR(a.totalPL, true)}
                  </strong>
                )
              },
              { key: 'monthsInProfit', header: 'Profit Mos', align: 'right', numeric: true },
              { key: 'monthsInLoss', header: 'Loss Mos', align: 'right', numeric: true }
            ]}
          />
        </>
      )}

      {/* Monthly P/L Chart */}
      {monthReport?.rows?.some((r: any) => r.monthlyPL !== null) && (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '14px', padding: '0.85rem', height: '200px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthReport.rows.filter((r: any) => r.monthlyPL !== null)}>
              <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={58} />
              <Tooltip formatter={(v: any) => formatINR(Number(v), true)} />
              <Bar dataKey="monthlyPL" radius={[4, 4, 0, 0]}>
                {monthReport.rows
                  .filter((r: any) => r.monthlyPL !== null)
                  .map((r: any) => (
                    <Cell key={r.month} fill={r.monthlyPL >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* A) Month-wise Table */}
      <h3 style={{ margin: '0.5rem 0 0', fontSize: '1.05rem', fontWeight: 800 }}>Month-wise Performance</h3>
      <Table
        data={monthReport?.rows || []}
        keyExtractor={(r: any) => r.month}
        isLoading={detailLoading}
        emptyMessage="No monthly data"
        columns={[
          { key: 'monthLabel', header: 'Month', priority: 'primary' },
          { key: 'qtyHeld', header: 'Qty Held', align: 'right', numeric: true },
          {
            key: 'monthEndPrice',
            header: 'Month-End Price',
            align: 'right',
            render: (r: any) =>
              r.monthEndPrice !== null ? (
                <span>
                  {formatINR(r.monthEndPrice)}
                  {r.isCarryForward && <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--color-on-surface-variant)' }}>as of {r.asOfDate}</span>}
                </span>
              ) : ''
          },
          { key: 'realisedPL', header: 'Realised P/L', align: 'right', numeric: true, render: (r: any) => formatINR(r.realisedPL, true) },
          { key: 'unrealisedPL', header: 'Unrealised P/L', align: 'right', numeric: true, render: (r: any) => (r.unrealisedPL !== null ? formatINR(r.unrealisedPL, true) : '') },
          { key: 'cumulativePL', header: 'Cumulative P/L', align: 'right', numeric: true, render: (r: any) => (r.cumulativePL !== null ? formatINR(r.cumulativePL, true) : '') },
          {
            key: 'monthlyPL',
            header: 'Monthly P/L',
            align: 'right',
            numeric: true,
            priority: 'primary',
            render: (r: any) =>
              r.monthlyPL !== null ? (
                <strong style={{ color: r.monthlyPL > 0 ? 'var(--color-secondary)' : r.monthlyPL < 0 ? 'var(--color-error)' : 'inherit' }}>
                  {formatINR(r.monthlyPL, true)}
                </strong>
              ) : ''
          },
          { key: 'result', header: 'Result' },
          { key: 'priceEntryCount', header: 'Entries', align: 'right', numeric: true }
        ]}
        footerRow={
          monthReport?.totals
            ? {
                monthLabel: <strong>TOTAL</strong>,
                qtyHeld: <strong>{s?.currentQty ?? 0}</strong>,
                realisedPL: <strong>{formatINR(monthReport.totals.totalRealisedPL, true)}</strong>,
                cumulativePL: <strong>{formatINR(monthReport.totals.totalPL, true)}</strong>,
                monthlyPL: <strong>{formatINR(monthReport.totals.totalPL, true)}</strong>,
                priceEntryCount: <strong>{monthReport.totals.priceEntryCount}</strong>
              }
            : undefined
        }
      />

      {/* B) Date-wise Table */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Date-wise Price & P/L</h3>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
          <input
            type="checkbox"
            checked={onlyWithPrice}
            onChange={(e) => {
              setOnlyWithPrice(e.target.checked);
              setDatePage(1);
            }}
            style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
          />
          <span>Show only dates with a price</span>
        </label>
      </div>

      <Table
        data={dateReport?.items || []}
        keyExtractor={(r: any) => r.date}
        isLoading={detailLoading}
        emptyMessage="No dates in range"
        columns={[
          {
            key: 'date',
            header: 'Date',
            priority: 'primary',
            render: (r: any) => <span style={{ opacity: r.hasPrice ? 1 : 0.6 }}>{r.date}</span>
          },
          {
            key: 'closingPrice',
            header: 'Closing Price',
            align: 'right',
            numeric: true,
            priority: 'primary',
            render: (r: any) => (r.closingPrice !== null ? formatINR(r.closingPrice) : '')
          },
          { key: 'qtyHeld', header: 'Qty Held', align: 'right', numeric: true },
          {
            key: 'changeRs',
            header: 'Change vs Prev',
            align: 'right',
            render: (r: any) =>
              r.changeRs !== null ? (
                <span style={{ color: r.changeRs > 0 ? 'var(--color-secondary)' : r.changeRs < 0 ? 'var(--color-error)' : 'inherit' }}>
                  {formatINR(r.changeRs, true)} ({r.changePct}%)
                </span>
              ) : ''
          },
          {
            key: 'dayGainLoss',
            header: 'Day Gain/Loss',
            align: 'right',
            numeric: true,
            render: (r: any) =>
              r.dayGainLoss !== null ? (
                <strong style={{ color: r.dayGainLoss > 0 ? 'var(--color-secondary)' : r.dayGainLoss < 0 ? 'var(--color-error)' : 'inherit' }}>
                  {formatINR(r.dayGainLoss, true)}
                </strong>
              ) : ''
          },
          {
            key: 'totalPL',
            header: 'Total P/L',
            align: 'right',
            render: (r: any) =>
              r.totalPL !== null ? (
                <span style={{ color: r.totalPL > 0 ? 'var(--color-secondary)' : r.totalPL < 0 ? 'var(--color-error)' : 'inherit' }}>
                  {formatINR(r.totalPL, true)} ({r.totalPLPct}%)
                </span>
              ) : ''
          },
          { key: 'notes', header: 'Notes', render: (r: any) => <span style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>{r.notes || ''}</span> }
        ]}
        footerRow={
          dateReport?.summary
            ? {
                date: <strong>TOTAL ({dateReport.summary.priceEntriesCount} entries)</strong>,
                closingPrice: dateReport.summary.highestPrice
                  ? `Hi ${formatINR(dateReport.summary.highestPrice.price)} / Lo ${formatINR(dateReport.summary.lowestPrice?.price || 0)}`
                  : '',
                dayGainLoss: <strong>{formatINR(dateReport.summary.totalDayGainLoss, true)}</strong>
              }
            : undefined
        }
      />

      {dateReport?.pagination && dateReport.pagination.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Button variant="outline" disabled={datePage <= 1} onClick={() => setDatePage((p) => p - 1)}>
            Previous
          </Button>
          <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            Page {dateReport.pagination.page} of {dateReport.pagination.totalPages}
          </span>
          <Button variant="outline" disabled={datePage >= dateReport.pagination.totalPages} onClick={() => setDatePage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      {/* Add/Update Daily Price Modal */}
      <Modal isOpen={priceModalOpen} onClose={() => setPriceModalOpen(false)} title={`Daily Closing Price — ${selectedCompany}`}>
        <form onSubmit={handleSaveDailyPrice} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>Date *</label>
            <input type="date" className="sheet-input" value={priceDate} onChange={(e) => setPriceDate(e.target.value)} required style={{ width: '100%', minHeight: '44px' }} />
          </div>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>Closing Price (₹) *</label>
            <input type="number" step="any" min="0" className="sheet-input" value={priceValue} onChange={(e) => setPriceValue(e.target.value)} placeholder="e.g. 1520" required style={{ width: '100%', minHeight: '44px' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button type="button" variant="outline" onClick={() => setPriceModalOpen(false)} disabled={isSavingPrice}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSavingPrice}>{isSavingPrice ? 'Saving...' : 'Save Price'}</Button>
          </div>
        </form>
      </Modal>

      {/* Email PDF Modal */}
      <Modal isOpen={emailModalOpen} onClose={() => setEmailModalOpen(false)} title={`Email Company Report — ${selectedCompany}`}>
        <form onSubmit={handleSendEmail} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>To (up to 3 emails, comma-separated) *</label>
            <input type="text" className="sheet-input" value={emailRecipients} onChange={(e) => setEmailRecipients(e.target.value)} required style={{ width: '100%', minHeight: '44px' }} />
          </div>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>Optional Message</label>
            <textarea className="sheet-input" rows={3} value={emailMessage} onChange={(e) => setEmailMessage(e.target.value)} maxLength={1000} style={{ width: '100%', padding: '0.6rem' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button type="button" variant="outline" onClick={() => setEmailModalOpen(false)} disabled={isSendingEmail}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSendingEmail}>{isSendingEmail ? 'Sending...' : 'Send Email'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
