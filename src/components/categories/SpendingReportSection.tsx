import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { Button } from '../common/Button';
import { Table } from '../common/Table';
import type { Column } from '../common/Table';
import { Modal } from '../common/Modal';
import { Section } from '../layout/Section';
import { categoryService } from '../../services/categoryService';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import type { CategoryItem } from '../../types/category.types';
import type { AccountWithDerived } from '../../features/ipo-tracker/types/ipo.types';
import { useAuth } from '../../hooks/useAuth';
import { getTodayIstDateString } from '../../utils/dateIst';
import toast from 'react-hot-toast';

type PeriodPreset = 'this_month' | 'last_month' | 'last_3_months' | 'this_fy' | 'this_year' | 'custom';
type SortField = 'category' | 'expenseCount' | 'totalSpent' | 'pctOfTotal' | 'averagePerExpense' | 'lastExpenseDate' | 'changePct';

const PREFS_STORAGE_KEY = 'voicespend_spending_report_prefs_v1';

const formatINR = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getPresetDates = (preset: PeriodPreset): { from: string; to: string } => {
  const today = getTodayIstDateString();
  const [y, m] = today.split('-').map(Number);

  if (preset === 'this_month') {
    return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today };
  }
  if (preset === 'last_month') {
    const prevDate = new Date(Date.UTC(y, m - 2, 1));
    const py = prevDate.getUTCFullYear();
    const pm = prevDate.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return {
      from: `${py}-${String(pm).padStart(2, '0')}-01`,
      to: `${py}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    };
  }
  if (preset === 'last_3_months') {
    const start = new Date(Date.UTC(y, m - 3, 1));
    return {
      from: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-01`,
      to: today
    };
  }
  if (preset === 'this_fy') {
    const fyStartYear = m >= 4 ? y : y - 1;
    return { from: `${fyStartYear}-04-01`, to: today };
  }
  if (preset === 'this_year') {
    return { from: `${y}-01-01`, to: today };
  }
  return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today };
};

interface FlatRow {
  rowKey: string;
  isSubRow: boolean;
  categoryId: string | null;
  category: string;
  subcategoryId: string | null;
  subcategory: string;
  isNoSubcategory?: boolean;
  isArchived?: boolean;
  color?: string;
  expenseCount: number;
  totalSpent: number;
  pctOfTotal: number;
  averagePerExpense: number;
  lastExpenseDate: string;
  changePct: number | null;
}

interface SpendingReportSectionProps {
  categories: CategoryItem[];
}

export const SpendingReportSection: React.FC<SpendingReportSectionProps> = ({ categories }) => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);

  const loadInitialPrefs = () => {
    const urlPreset = searchParams.get('srPeriod') as PeriodPreset | null;
    if (urlPreset) {
      const presetDates = getPresetDates(urlPreset);
      return {
        preset: urlPreset,
        from: searchParams.get('srFrom') || presetDates.from,
        to: searchParams.get('srTo') || presetDates.to,
        categoryIds: (searchParams.get('srCats') || '').split(',').filter(Boolean),
        subcategoryIds: (searchParams.get('srSubs') || '').split(',').filter(Boolean),
        accountIds: (searchParams.get('srAccs') || '').split(',').filter(Boolean)
      };
    }
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const p = (parsed.preset || 'this_month') as PeriodPreset;
        const dates = p === 'custom' && parsed.from && parsed.to ? { from: parsed.from, to: parsed.to } : getPresetDates(p);
        return {
          preset: p,
          from: dates.from,
          to: dates.to,
          categoryIds: Array.isArray(parsed.categoryIds) ? parsed.categoryIds : [],
          subcategoryIds: Array.isArray(parsed.subcategoryIds) ? parsed.subcategoryIds : [],
          accountIds: Array.isArray(parsed.accountIds) ? parsed.accountIds : []
        };
      }
    } catch {
      // ignore
    }
    const def = getPresetDates('this_month');
    return { preset: 'this_month' as PeriodPreset, from: def.from, to: def.to, categoryIds: [], subcategoryIds: [], accountIds: [] };
  };

  const initial = useMemo(loadInitialPrefs, []);
  const [preset, setPreset] = useState<PeriodPreset>(initial.preset);
  const [from, setFrom] = useState<string>(initial.from);
  const [to, setTo] = useState<string>(initial.to);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(initial.categoryIds);
  const [selectedSubcategoryIds, setSelectedSubcategoryIds] = useState<string[]>(initial.subcategoryIds);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(initial.accountIds);

  const [report, setReport] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [sortField, setSortField] = useState<SortField>('totalSpent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Drill-down modal state
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillTitle, setDrillTitle] = useState('');
  const [drillParams, setDrillParams] = useState<{ categoryIds?: string[]; subcategoryIds?: string[]; noSubcategory?: boolean }>({});
  const [drillData, setDrillData] = useState<{ items: any[]; total: number; page: number; totalPages: number } | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);

  // PDF / Email modal state
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState(user?.email || '');
  const [emailMessage, setEmailMessage] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  useEffect(() => {
    ipoService.getAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.set('srPeriod', preset);
    next.set('srFrom', from);
    next.set('srTo', to);
    if (selectedCategoryIds.length) next.set('srCats', selectedCategoryIds.join(','));
    else next.delete('srCats');
    if (selectedSubcategoryIds.length) next.set('srSubs', selectedSubcategoryIds.join(','));
    else next.delete('srSubs');
    if (selectedAccountIds.length) next.set('srAccs', selectedAccountIds.join(','));
    else next.delete('srAccs');
    setSearchParams(next, { replace: true });

    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({
          preset,
          from,
          to,
          categoryIds: selectedCategoryIds,
          subcategoryIds: selectedSubcategoryIds,
          accountIds: selectedAccountIds
        })
      );
    } catch {
      // ignore
    }
  }, [preset, from, to, selectedCategoryIds, selectedSubcategoryIds, selectedAccountIds]);

  const fetchReport = async () => {
    if (from > to) {
      setError('From date cannot be after To date');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await categoryService.getCategorySpending({
        from,
        to,
        categoryIds: selectedCategoryIds,
        subcategoryIds: selectedSubcategoryIds,
        accountIds: selectedAccountIds
      });
      setReport(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load spending report');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [from, to, selectedCategoryIds, selectedSubcategoryIds, selectedAccountIds]);

  const availableSubcategories = useMemo(() => {
    const sourceCats =
      selectedCategoryIds.length > 0
        ? categories.filter((c) => selectedCategoryIds.includes(c.id))
        : categories;
    return sourceCats.flatMap((c) =>
      c.subcategories.map((s) => ({ ...s, parentName: c.name }))
    );
  }, [categories, selectedCategoryIds]);

  const toggleMulti = (list: string[], id: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handlePresetChange = (nextPreset: PeriodPreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const { from: f, to: t } = getPresetDates(nextPreset);
      setFrom(f);
      setTo(t);
    }
  };

  const handleResetFilters = () => {
    const def = getPresetDates('this_month');
    setPreset('this_month');
    setFrom(def.from);
    setTo(def.to);
    setSelectedCategoryIds([]);
    setSelectedSubcategoryIds([]);
    setSelectedAccountIds([]);
  };

  const openDrilldown = async (
    title: string,
    params: { categoryIds?: string[]; subcategoryIds?: string[]; noSubcategory?: boolean },
    page = 1
  ) => {
    setDrillTitle(title);
    setDrillParams(params);
    setDrillOpen(true);
    setDrillLoading(true);
    try {
      const res = await categoryService.getCategorySpendingExpenses({
        from,
        to,
        categoryIds: params.categoryIds ?? selectedCategoryIds,
        subcategoryIds: params.subcategoryIds ?? selectedSubcategoryIds,
        accountIds: selectedAccountIds,
        noSubcategory: params.noSubcategory,
        page,
        limit: 20
      });
      setDrillData(res);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load expenses');
    } finally {
      setDrillLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await categoryService.downloadCategorySpendingPdf({
        from,
        to,
        categoryIds: selectedCategoryIds,
        subcategoryIds: selectedSubcategoryIds,
        accountIds: selectedAccountIds
      });
      toast.success('Spending Report PDF downloaded');
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PDF');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const escapeCsv = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['Category', 'Subcategory', 'Expenses', 'Total Spent (INR)', '% of Total', 'Average (INR)', 'Last Expense Date', 'vs Prev (%)'].map(escapeCsv).join(',')
    ];
    for (const cat of report.categories || []) {
      rows.push(
        [
          `${cat.category}${cat.isArchived ? ' (archived)' : ''}`,
          'All in category',
          cat.expenseCount,
          cat.totalSpent.toFixed(2),
          `${cat.pctOfTotal.toFixed(1)}%`,
          cat.averagePerExpense.toFixed(2),
          cat.lastExpenseDate,
          cat.changePct === null ? '-' : `${cat.changePct > 0 ? '+' : ''}${cat.changePct}%`
        ]
          .map(escapeCsv)
          .join(',')
      );
      for (const sub of cat.subcategories || []) {
        rows.push(
          [
            cat.category,
            `${sub.subcategory}${sub.isArchived ? ' (archived)' : ''}`,
            sub.expenseCount,
            sub.totalSpent.toFixed(2),
            `${sub.pctOfTotal.toFixed(1)}%`,
            sub.averagePerExpense.toFixed(2),
            sub.lastExpenseDate,
            sub.changePct === null ? '-' : `${sub.changePct > 0 ? '+' : ''}${sub.changePct}%`
          ]
            .map(escapeCsv)
            .join(',')
        );
      }
    }
    rows.push(
      [
        'TOTAL',
        '',
        report.totals.expenseCount,
        report.totals.totalSpent.toFixed(2),
        `${report.totals.pctOfTotal.toFixed(1)}%`,
        report.totals.averagePerExpense.toFixed(2),
        '',
        report.totals.changePct === null ? '-' : `${report.totals.changePct > 0 ? '+' : ''}${report.totals.changePct}%`
      ]
        .map(escapeCsv)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Spending_Report_${from}_to_${to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = emailRecipients.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length === 0) {
      toast.error('Please enter at least one email address');
      return;
    }
    if (list.length > 3) {
      toast.error('Maximum 3 recipients allowed');
      return;
    }
    setIsSendingEmail(true);
    try {
      const res = await categoryService.emailCategorySpending({
        from,
        to,
        categoryIds: selectedCategoryIds,
        subcategoryIds: selectedSubcategoryIds,
        accountIds: selectedAccountIds,
        recipients: list,
        message: emailMessage
      });
      toast.success(res.message);
      setEmailModalOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to send email');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const sortedCategories = useMemo(() => {
    const list = [...(report?.categories || [])];
    list.sort((a, b) => {
      const av = a[sortField] ?? (sortDir === 'asc' ? Infinity : -Infinity);
      const bv = b[sortField] ?? (sortDir === 'asc' ? Infinity : -Infinity);
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [report, sortField, sortDir]);

  const flatRows: FlatRow[] = useMemo(() => {
    const out: FlatRow[] = [];
    for (const cat of sortedCategories) {
      const catKey = cat.categoryId || cat.category;
      out.push({
        rowKey: `cat:${catKey}`,
        isSubRow: false,
        categoryId: cat.categoryId,
        category: cat.category,
        subcategoryId: null,
        subcategory: '',
        isArchived: cat.isArchived,
        color: cat.color,
        expenseCount: cat.expenseCount,
        totalSpent: cat.totalSpent,
        pctOfTotal: cat.pctOfTotal,
        averagePerExpense: cat.averagePerExpense,
        lastExpenseDate: cat.lastExpenseDate,
        changePct: cat.changePct
      });
      if (expandedCats[catKey]) {
        for (const sub of cat.subcategories || []) {
          out.push({
            rowKey: `sub:${catKey}:${sub.subcategoryId || 'none'}`,
            isSubRow: true,
            categoryId: cat.categoryId,
            category: cat.category,
            subcategoryId: sub.subcategoryId,
            subcategory: sub.subcategory,
            isNoSubcategory: sub.isNoSubcategory,
            isArchived: sub.isArchived,
            expenseCount: sub.expenseCount,
            totalSpent: sub.totalSpent,
            pctOfTotal: sub.pctOfTotal,
            averagePerExpense: sub.averagePerExpense,
            lastExpenseDate: sub.lastExpenseDate,
            changePct: sub.changePct
          });
        }
      }
    }
    return out;
  }, [sortedCategories, expandedCats]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'category' ? 'asc' : 'desc');
    }
  };

  const renderChangeBadge = (pct: number | null | undefined) => {
    if (pct === null || pct === undefined) {
      return <span style={{ color: 'var(--color-on-surface-muted)' }}>-</span>;
    }
    const isHigher = pct > 0;
    const color = isHigher ? 'var(--color-error)' : 'var(--color-secondary)';
    return (
      <span style={{ color, fontWeight: 700, fontSize: '0.82rem' }}>
        {isHigher ? `+${pct}%` : `${pct}%`}
      </span>
    );
  };

  const columns: Column<FlatRow>[] = [
    {
      key: 'category',
      header: 'Category / Subcategory',
      priority: 'primary',
      render: (row) => {
        const catKey = row.categoryId || row.category;
        if (row.isSubRow) {
          return (
            <div style={{ paddingLeft: '1.5rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: 'var(--color-on-surface-muted)' }}>↳</span>
              <span style={{ fontWeight: 600 }}>
                {row.subcategory}
                {row.isArchived && <span style={{ marginLeft: '4px', fontSize: '0.75rem', color: 'var(--color-warning)' }}>(archived)</span>}
              </span>
            </div>
          );
        }
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedCats((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
              }}
              aria-label="Toggle subcategories"
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                border: '1px solid var(--color-outline-variant)',
                background: 'transparent',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                {expandedCats[catKey] ? 'expand_less' : 'expand_more'}
              </span>
            </button>
            <span style={{ fontWeight: 700 }}>
              {row.category}
              {row.isArchived && <span style={{ marginLeft: '4px', fontSize: '0.75rem', color: 'var(--color-warning)' }}>(archived)</span>}
            </span>
          </div>
        );
      }
    },
    {
      key: 'expenseCount',
      header: 'Expenses',
      align: 'right',
      numeric: true,
      render: (row) => row.expenseCount
    },
    {
      key: 'totalSpent',
      header: 'Total Spent',
      align: 'right',
      numeric: true,
      priority: 'primary',
      render: (row) => <strong>{formatINR(row.totalSpent)}</strong>
    },
    {
      key: 'pctOfTotal',
      header: '% of Total',
      align: 'right',
      numeric: true,
      render: (row) => `${row.pctOfTotal.toFixed(1)}%`
    },
    {
      key: 'averagePerExpense',
      header: 'Avg / Expense',
      align: 'right',
      numeric: true,
      render: (row) => formatINR(row.averagePerExpense)
    },
    {
      key: 'lastExpenseDate',
      header: 'Last Date',
      render: (row) => row.lastExpenseDate
    },
    {
      key: 'changePct',
      header: 'vs Prev',
      align: 'right',
      render: (row) => renderChangeBadge(row.changePct)
    }
  ];

  const drillColumns: Column<any>[] = [
    { key: 'date', header: 'Date', priority: 'primary' },
    { key: 'description', header: 'Description', priority: 'primary' },
    {
      key: 'category',
      header: 'Category',
      render: (r) => `${r.category}${r.categoryArchived ? ' (archived)' : ''}`
    },
    {
      key: 'subcategory',
      header: 'Subcategory',
      render: (r) => (r.subcategory ? `${r.subcategory}${r.subcategoryArchived ? ' (archived)' : ''}` : '-')
    },
    { key: 'accountName', header: 'Account' },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      numeric: true,
      render: (r) => <strong>{formatINR(r.amount)}</strong>
    }
  ];

  return (
    <Section variant="tint" withDivider>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Spending report</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.86rem', color: 'var(--color-on-surface-variant)' }}>
            Category & subcategory breakdown in IST (debits only; excludes withdrawals & IPOs)
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Button variant="outline" icon="picture_as_pdf" onClick={handleDownloadPdf} disabled={isDownloadingPdf} style={{ minHeight: '42px' }}>
            {isDownloadingPdf ? 'Generating...' : 'Download PDF'}
          </Button>
          <Button
            variant="outline"
            icon="mail"
            onClick={() => {
              setEmailRecipients(user?.email || '');
              setEmailMessage('');
              setEmailModalOpen(true);
            }}
            style={{ minHeight: '42px' }}
          >
            Email PDF
          </Button>
          <Button variant="outline" icon="table_view" onClick={handleDownloadCsv} disabled={!report} style={{ minHeight: '42px' }}>
            Download Excel/CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '14px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 180px' }}>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: 700 }}>Period</label>
            <select
              className="sheet-input"
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value as PeriodPreset)}
              style={{ width: '100%', minHeight: '42px' }}
            >
              <option value="this_month">This month</option>
              <option value="last_month">Last month</option>
              <option value="last_3_months">Last 3 months</option>
              <option value="this_fy">This financial year (Apr–Mar)</option>
              <option value="this_year">This year</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          <div style={{ flex: '1 1 140px' }}>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: 700 }}>From</label>
            <input
              type="date"
              className="sheet-input"
              value={from}
              onChange={(e) => {
                setPreset('custom');
                setFrom(e.target.value);
              }}
              style={{ width: '100%', minHeight: '42px' }}
            />
          </div>

          <div style={{ flex: '1 1 140px' }}>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '4px', fontSize: '0.78rem', fontWeight: 700 }}>To</label>
            <input
              type="date"
              className="sheet-input"
              value={to}
              onChange={(e) => {
                setPreset('custom');
                setTo(e.target.value);
              }}
              style={{ width: '100%', minHeight: '42px' }}
            />
          </div>

          <Button variant="outline" onClick={handleResetFilters} style={{ minHeight: '42px' }}>
            Reset filters
          </Button>
        </div>

        {/* Multi-select chips for Categories, Subcategories, Accounts */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ flex: '1 1 220px' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px', color: 'var(--color-on-surface-variant)' }}>
              Categories ({selectedCategoryIds.length ? selectedCategoryIds.length : 'All'})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {categories.map((c) => {
                const active = selectedCategoryIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      toggleMulti(selectedCategoryIds, c.id, setSelectedCategoryIds);
                      setSelectedSubcategoryIds([]);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: active ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
                      background: active ? 'var(--color-primary)' : 'transparent',
                      color: active ? '#fff' : 'var(--color-on-surface)'
                    }}
                  >
                    {c.name}{c.isArchived ? ' (archived)' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {availableSubcategories.length > 0 && (
            <div style={{ flex: '1 1 220px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px', color: 'var(--color-on-surface-variant)' }}>
                Subcategories ({selectedSubcategoryIds.length ? selectedSubcategoryIds.length : 'All'})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {availableSubcategories.map((s) => {
                  const active = selectedSubcategoryIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleMulti(selectedSubcategoryIds, s.id, setSelectedSubcategoryIds)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active ? '1px solid var(--color-secondary)' : '1px solid var(--color-outline-variant)',
                        background: active ? 'var(--color-secondary)' : 'transparent',
                        color: active ? '#fff' : 'var(--color-on-surface)'
                      }}
                    >
                      {s.name}{s.isArchived ? ' (archived)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ flex: '1 1 200px' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px', color: 'var(--color-on-surface-variant)' }}>
              Accounts ({selectedAccountIds.length ? selectedAccountIds.length : 'All'})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[{ id: 'cash', nickname: 'Cash' }, ...accounts].map((a) => {
                const active = selectedAccountIds.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleMulti(selectedAccountIds, a.id, setSelectedAccountIds)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: active ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
                      background: active ? 'var(--color-primary)' : 'transparent',
                      color: active ? '#fff' : 'var(--color-on-surface)'
                    }}
                  >
                    {a.nickname}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div style={{ padding: '0.85rem 1rem', borderRadius: '12px', background: 'color-mix(in srgb, var(--color-error) 14%, transparent)', color: 'var(--color-error)', fontWeight: 600, marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {/* Summary Cards */}
      {report && !isLoading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>Total Spent</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '2px' }}>{formatINR(report.summary.totalSpent)}</div>
            <div style={{ fontSize: '0.75rem', marginTop: '2px' }}>vs prev: {renderChangeBadge(report.summary.changePct)}</div>
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>Expenses</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '2px' }}>{report.summary.expenseCount}</div>
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>Highest Category</div>
            <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: '2px' }}>
              {report.summary.highestCategory ? report.summary.highestCategory.category : '-'}
            </div>
            {report.summary.highestCategory && (
              <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-variant)' }}>
                {formatINR(report.summary.highestCategory.totalSpent)}
              </div>
            )}
          </div>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '12px', padding: '0.85rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>Average / Day</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '2px' }}>{formatINR(report.summary.averagePerDay)}</div>
          </div>
        </div>
      )}

      {/* Simple Bar Chart of Top Categories */}
      {report && !isLoading && report.categories.length > 0 && (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: '14px', padding: '0.85rem', marginBottom: '1rem', height: '210px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.categories.slice(0, 6)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <XAxis dataKey="category" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={58} />
              <Tooltip formatter={(v: any) => formatINR(Number(v))} />
              <Bar dataKey="totalSpent" radius={[6, 6, 0, 0]}>
                {report.categories.slice(0, 6).map((c: any) => (
                  <Cell key={c.categoryId || c.category} fill={c.color || '#00236f'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Sort Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '0.6rem', alignItems: 'center' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-on-surface-variant)' }}>Sort by:</span>
        {(
          [
            ['totalSpent', 'Total spent'],
            ['expenseCount', 'Expenses'],
            ['category', 'Name'],
            ['lastExpenseDate', 'Last date']
          ] as [SortField, string][]
        ).map(([field, label]) => (
          <button
            key={field}
            type="button"
            onClick={() => toggleSort(field)}
            style={{
              padding: '4px 10px',
              borderRadius: '8px',
              border: sortField === field ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
              background: sortField === field ? 'var(--color-primary-container)' : 'var(--color-surface)',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {label} {sortField === field ? (sortDir === 'desc' ? '↓' : '↑') : ''}
          </button>
        ))}
      </div>

      {/* Grouped Table */}
      <Table
        data={flatRows}
        columns={columns}
        keyExtractor={(r) => r.rowKey}
        isLoading={isLoading}
        emptyMessage="No expenses in this period"
        onRowClick={(row) => {
          if (row.isSubRow) {
            openDrilldown(
              `${row.category} > ${row.subcategory}`,
              row.isNoSubcategory
                ? { categoryIds: row.categoryId ? [row.categoryId] : [], noSubcategory: true }
                : {
                    categoryIds: row.categoryId ? [row.categoryId] : [],
                    subcategoryIds: row.subcategoryId ? [row.subcategoryId] : []
                  }
            );
          } else {
            openDrilldown(row.category, {
              categoryIds: row.categoryId ? [row.categoryId] : []
            });
          }
        }}
        footerRow={
          report?.totals
            ? {
                category: <strong>TOTAL</strong>,
                expenseCount: <strong>{report.totals.expenseCount}</strong>,
                totalSpent: <strong>{formatINR(report.totals.totalSpent)}</strong>,
                pctOfTotal: <strong>{report.totals.pctOfTotal.toFixed(1)}%</strong>,
                averagePerExpense: <strong>{formatINR(report.totals.averagePerExpense)}</strong>,
                lastExpenseDate: '',
                changePct: renderChangeBadge(report.totals.changePct)
              }
            : undefined
        }
      />

      {/* Drill-down Modal */}
      <Modal isOpen={drillOpen} onClose={() => setDrillOpen(false)} title={`Expenses: ${drillTitle}`} size="lg">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <Table
            data={drillData?.items || []}
            columns={drillColumns}
            keyExtractor={(r) => r.id}
            isLoading={drillLoading}
            emptyMessage="No expenses found"
          />
          {drillData && drillData.totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button
                variant="outline"
                disabled={drillData.page <= 1 || drillLoading}
                onClick={() => openDrilldown(drillTitle, drillParams, drillData.page - 1)}
              >
                Previous
              </Button>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                Page {drillData.page} of {drillData.totalPages} ({drillData.total} items)
              </span>
              <Button
                variant="outline"
                disabled={drillData.page >= drillData.totalPages || drillLoading}
                onClick={() => openDrilldown(drillTitle, drillParams, drillData.page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </Modal>

      {/* Email PDF Modal */}
      <Modal isOpen={emailModalOpen} onClose={() => setEmailModalOpen(false)} title="Email Spending Report PDF">
        <form onSubmit={handleSendEmail} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
              To (up to 3 emails, comma-separated) *
            </label>
            <input
              type="text"
              className="sheet-input"
              value={emailRecipients}
              onChange={(e) => setEmailRecipients(e.target.value)}
              placeholder="name@example.com"
              required
              style={{ width: '100%', minHeight: '44px' }}
            />
          </div>
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
              Optional Message
            </label>
            <textarea
              className="sheet-input"
              rows={3}
              value={emailMessage}
              onChange={(e) => setEmailMessage(e.target.value)}
              placeholder="Add a short note..."
              maxLength={1000}
              style={{ width: '100%', padding: '0.6rem' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button type="button" variant="outline" onClick={() => setEmailModalOpen(false)} disabled={isSendingEmail}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSendingEmail}>
              {isSendingEmail ? 'Sending...' : 'Send Email'}
            </Button>
          </div>
        </form>
      </Modal>
    </Section>
  );
};
