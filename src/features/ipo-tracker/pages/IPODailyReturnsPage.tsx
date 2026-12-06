import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { ROUTES } from '../../../constants/routes';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, DailyReturnsWeekData } from '../types/ipo.types';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

interface AccountRowInput {
  totalInvested: string;
  totalReturns: string;
  oneDayReturns: string;
}

const formatINR = (value: number, signed = false): string => {
  const num = Number(value) || 0;
  const formatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-₹${formatted}`;
  if (signed && num > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
};

const formatPct = (value: number, signed = false): string => {
  const num = Number(value) || 0;
  const formatted = Math.abs(num).toFixed(2);
  if (num < 0) return `-${formatted}%`;
  if (signed && num > 0) return `+${formatted}%`;
  return `${formatted}%`;
};

const formatDisplayDate = (isoDate: string): string => {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export const IPODailyReturnsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [todayDate, setTodayDate] = useState('');
  const [inputs, setInputs] = useState<Record<string, AccountRowInput>>({});
  const [weekData, setWeekData] = useState<DailyReturnsWeekData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadAll = async () => {
    setIsLoading(true);
    try {
      const [accs, todayRes, weekRes] = await Promise.all([
        ipoService.getAccounts(),
        ipoService.getTodayDailyReturns(),
        ipoService.getCurrentWeekDailyReturns()
      ]);

      setAccounts(accs);
      setTodayDate(todayRes.date);
      setWeekData(weekRes);

      const initialInputs: Record<string, AccountRowInput> = {};
      for (const acc of accs) {
        const defaultRow = todayRes.accountDefaults?.find((d) => d.accountId === acc.id);
        const saved = todayRes.entries.find((e) => e.accountId === acc.id);
        const resolvedInvested =
          defaultRow !== undefined
            ? String(defaultRow.totalInvested)
            : saved
              ? String(saved.totalInvested)
              : '';
        initialInputs[acc.id] = {
          totalInvested: resolvedInvested,
          totalReturns: '',
          oneDayReturns: ''
        };
      }
      setInputs(initialInputs);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load Daily Returns');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleInputChange = (
    accountId: string,
    field: keyof AccountRowInput,
    value: string
  ) => {
    setInputs((prev) => ({
      ...prev,
      [accountId]: {
        ...(prev[accountId] || { totalInvested: '', totalReturns: '', oneDayReturns: '' }),
        [field]: value
      }
    }));
  };

  // Live summary calculations from current input values
  const liveSummary = useMemo(() => {
    let totalInvestment = 0;
    let totalReturns = 0;
    let oneDayGainLoss = 0;

    for (const acc of accounts) {
      const row = inputs[acc.id];
      if (!row) continue;
      const inv = Number(row.totalInvested);
      const ret = Number(row.totalReturns);
      const day = Number(row.oneDayReturns);
      if (Number.isFinite(inv) && row.totalInvested.trim() !== '') totalInvestment += inv;
      if (Number.isFinite(ret) && row.totalReturns.trim() !== '') totalReturns += ret;
      if (Number.isFinite(day) && row.oneDayReturns.trim() !== '') oneDayGainLoss += day;
    }

    const totalReturnPct = totalInvestment > 0 ? (totalReturns / totalInvestment) * 100 : 0;
    const todayPct = totalInvestment > 0 ? (oneDayGainLoss / totalInvestment) * 100 : 0;

    return {
      totalInvestment,
      totalReturns,
      totalReturnPct,
      oneDayGainLoss,
      todayPct
    };
  }, [accounts, inputs]);

  const handleSaveToday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accounts.length === 0) {
      toast.error('No accounts found to save');
      return;
    }

    const payload = [];
    for (const acc of accounts) {
      const row = inputs[acc.id];
      if (
        !row ||
        row.totalInvested.trim() === '' ||
        row.totalReturns.trim() === '' ||
        row.oneDayReturns.trim() === ''
      ) {
        toast.error(`Please fill all 3 fields for "${acc.nickname}"`);
        return;
      }

      const totalInvested = Number(row.totalInvested);
      const totalReturns = Number(row.totalReturns);
      const oneDayReturns = Number(row.oneDayReturns);

      if (!Number.isFinite(totalInvested) || !Number.isFinite(totalReturns) || !Number.isFinite(oneDayReturns)) {
        toast.error(`Please enter valid numbers for "${acc.nickname}"`);
        return;
      }
      if (totalInvested < 0) {
        toast.error(`Total Invested cannot be negative for "${acc.nickname}"`);
        return;
      }

      payload.push({
        accountId: acc.id,
        totalInvested,
        totalReturns,
        oneDayReturns
      });
    }

    setIsSaving(true);
    try {
      const savedRes = await ipoService.saveTodayDailyReturns(payload);
      toast.success('Daily returns saved for today!');

      // Keep Total Invested as-is; clear only Total Returns and 1D Returns
      setInputs((prev) => {
        const next: Record<string, AccountRowInput> = {};
        for (const acc of accounts) {
          next[acc.id] = {
            totalInvested: prev[acc.id]?.totalInvested ?? '',
            totalReturns: '',
            oneDayReturns: ''
          };
        }
        return next;
      });

      const updatedWeek = savedRes.weekData || (await ipoService.getCurrentWeekDailyReturns());
      setWeekData(updatedWeek);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save daily returns');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading Daily Returns..." />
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
                insights
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Daily Returns</h1>
              <p className="ipo-page-subtitle">
                Today: <strong>{formatDisplayDate(todayDate)}</strong> (IST)
              </p>
            </div>
          </div>

          <Link
            to={ROUTES.IPO_DAILY_RETURNS_HISTORY}
            className="filter-chip"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>history</span>
            View full history
          </Link>
        </div>

        <IpoTabsNav />

        {/* Live Summary Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1rem',
            marginBottom: '1.25rem'
          }}
        >
          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-xl)',
              padding: '1rem 1.25rem'
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Total Investment
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-family-display)' }}>
              {formatINR(liveSummary.totalInvestment)}
            </div>
          </div>

          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-xl)',
              padding: '1rem 1.25rem'
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Total Return
            </div>
            <div
              style={{
                fontSize: '1.5rem',
                fontWeight: 800,
                marginTop: '4px',
                fontFamily: 'var(--font-family-display)',
                color: liveSummary.totalReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatPct(liveSummary.totalReturnPct, true)}
            </div>
            <div
              style={{
                fontSize: '0.88rem',
                fontWeight: 700,
                color: liveSummary.totalReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatINR(liveSummary.totalReturns, true)}
            </div>
          </div>

          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-xl)',
              padding: '1rem 1.25rem'
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Today&apos;s Gain / Loss
            </div>
            <div
              style={{
                fontSize: '1.5rem',
                fontWeight: 800,
                marginTop: '4px',
                fontFamily: 'var(--font-family-display)',
                color: liveSummary.oneDayGainLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatINR(liveSummary.oneDayGainLoss, true)}
            </div>
            <div
              style={{
                fontSize: '0.88rem',
                fontWeight: 700,
                color: liveSummary.oneDayGainLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatPct(liveSummary.todayPct, true)}
            </div>
          </div>
        </div>

        {/* Account Input Rows */}
        <form
          onSubmit={handleSaveToday}
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem',
            marginBottom: '1.5rem'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
              Enter Today&apos;s Returns by Account
            </h2>
            <Button type="submit" variant="primary" icon="save" disabled={isSaving || accounts.length === 0}>
              {isSaving ? 'Saving...' : 'Save for today'}
            </Button>
          </div>

          {accounts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
              No accounts found. Create accounts in the Overview or Accounts section first.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {accounts.map((acc) => {
                const row = inputs[acc.id] || { totalInvested: '', totalReturns: '', oneDayReturns: '' };
                return (
                  <div
                    key={acc.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(180px, 1.2fr) repeat(3, minmax(130px, 1fr))',
                      gap: '0.75rem',
                      alignItems: 'end',
                      padding: '0.9rem',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--color-surface-container)',
                      border: '1px solid var(--color-outline-variant)'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{acc.nickname}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-variant)' }}>
                        {acc.brokerName}
                      </div>
                    </div>

                    <div className="sheet-field" style={{ margin: 0 }}>
                      <label className="sheet-label">Total Invested (₹)</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        className="sheet-input"
                        value={row.totalInvested}
                        onChange={(e) => handleInputChange(acc.id, 'totalInvested', e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>

                    <div className="sheet-field" style={{ margin: 0 }}>
                      <label className="sheet-label">Total Returns (₹)</label>
                      <input
                        type="number"
                        step="any"
                        className="sheet-input"
                        value={row.totalReturns}
                        onChange={(e) => handleInputChange(acc.id, 'totalReturns', e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>

                    <div className="sheet-field" style={{ margin: 0 }}>
                      <label className="sheet-label">1D Returns (₹)</label>
                      <input
                        type="number"
                        step="any"
                        className="sheet-input"
                        value={row.oneDayReturns}
                        onChange={(e) => handleInputChange(acc.id, 'oneDayReturns', e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </form>

        {/* Current Week View */}
        <section
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Current Week</h2>
              {weekData && (
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                  Monday {formatDisplayDate(weekData.weekStart)} – {formatDisplayDate(weekData.today)}
                </p>
              )}
            </div>
            <Link
              to={ROUTES.IPO_DAILY_RETURNS_HISTORY}
              style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-primary)', textDecoration: 'none' }}
            >
              View full history →
            </Link>
          </div>

          {!weekData || weekData.rows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
              No entries yet
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-outline-variant)', textAlign: 'left' }}>
                      <th style={{ padding: '10px 8px' }}>Date</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Invested</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Total Return</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Return %</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>1D Gain/Loss</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekData.rows.map((r) => (
                      <tr key={r.date} style={{ borderBottom: '1px solid var(--color-outline-variant)' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{formatDisplayDate(r.date)}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{formatINR(r.totalInvested)}</td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.totalReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.totalReturns, true)}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.returnPct >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatPct(r.returnPct, true)}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.oneDayReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.oneDayReturns, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  marginTop: '1rem',
                  paddingTop: '0.85rem',
                  borderTop: '1px solid var(--color-outline-variant)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--color-on-surface-variant)' }}>
                  This week&apos;s gain / loss
                </span>
                <span
                  style={{
                    fontSize: '1.1rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-family-display)',
                    color: weekData.weekGainLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                  }}
                >
                  {formatINR(weekData.weekGainLoss, true)}
                </span>
              </div>
            </>
          )}
        </section>
      </main>

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};

