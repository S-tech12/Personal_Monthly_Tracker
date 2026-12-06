import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import { ROUTES } from '../../../constants/routes';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, DailyReturnsWeekData } from '../types/ipo.types';
import toast from 'react-hot-toast';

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

export const DailyReturnsPanel: React.FC = () => {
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

  const handleInputChange = (accountId: string, field: keyof AccountRowInput, value: string) => {
    setInputs((prev) => ({
      ...prev,
      [accountId]: {
        ...(prev[accountId] || { totalInvested: '', totalReturns: '', oneDayReturns: '' }),
        [field]: value
      }
    }));
  };

  const totals = useMemo(() => {
    let totalInvested = 0;
    let totalReturns = 0;
    let oneDayReturns = 0;

    for (const acc of accounts) {
      const row = inputs[acc.id];
      if (!row) continue;
      const inv = Number(row.totalInvested);
      const ret = Number(row.totalReturns);
      const d1 = Number(row.oneDayReturns);
      if (Number.isFinite(inv) && row.totalInvested.trim() !== '') totalInvested += inv;
      if (Number.isFinite(ret) && row.totalReturns.trim() !== '') totalReturns += ret;
      if (Number.isFinite(d1) && row.oneDayReturns.trim() !== '') oneDayReturns += d1;
    }

    const currentValue = totalInvested + totalReturns;
    const totalReturnsPct = totalInvested > 0 ? (totalReturns / totalInvested) * 100 : 0;
    const oneDayReturnsPct = totalInvested > 0 ? (oneDayReturns / totalInvested) * 100 : 0;

    return { totalInvested, totalReturns, totalReturnsPct, oneDayReturns, oneDayReturnsPct, currentValue };
  }, [accounts, inputs]);

  const handleSave = async () => {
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
      await ipoService.saveTodayDailyReturns(payload);
      toast.success('Daily returns saved for today!');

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

      const weekRes = await ipoService.getCurrentWeekDailyReturns();
      setWeekData(weekRes);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save daily returns');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <p style={{ padding: '16px', color: 'var(--color-on-surface-variant)' }}>Loading daily returns...</p>;
  }

  return (
    <div className="ipo-panel">
      <div className="ipo-panel-header">
        <div>
          <h2 className="ipo-panel-title">Daily Returns ({formatDisplayDate(todayDate)})</h2>
          <p className="ipo-panel-sub">Enter today&apos;s Total Returns and 1D Returns per account.</p>
        </div>
        <div className="ipo-panel-actions">
          <Link to={ROUTES.IPO_DAILY_RETURNS_HISTORY} className="ipo-btn-secondary">
            Full History
          </Link>
          <Button
            type="button"
            variant="primary"
            icon="save"
            onClick={handleSave}
            disabled={isSaving || accounts.length === 0}
          >
            {isSaving ? 'Saving...' : 'Save for today'}
          </Button>
        </div>
      </div>

      <Table
        data={accounts}
        keyExtractor={(acc) => acc.id}
        mobileMode="cards"
        emptyMessage="No accounts found."
        columns={[
          {
            key: 'account',
            header: 'Account',
            priority: 'primary',
            render: (acc) => (
              <div>
                <div className="ipo-row-primary">{acc.nickname}</div>
                <div className="ipo-row-sub">{acc.brokerName}</div>
              </div>
            )
          },
          {
            key: 'currentValue',
            header: 'Current Value',
            align: 'right',
            numeric: true,
            priority: 'primary',
            render: (acc) => {
              const row = inputs[acc.id] || { totalInvested: '', totalReturns: '', oneDayReturns: '' };
              const inv = parseFloat(row.totalInvested) || 0;
              const ret = parseFloat(row.totalReturns) || 0;
              return <span style={{ fontWeight: 700 }}>{formatINR(inv + ret)}</span>;
            }
          },
          {
            key: 'totalInvested',
            header: 'Invested (₹)',
            render: (acc) => {
              const row = inputs[acc.id] || { totalInvested: '', totalReturns: '', oneDayReturns: '' };
              return (
                <input
                  type="number"
                  step="any"
                  className="ipo-inline-input"
                  value={row.totalInvested}
                  onChange={(e) => handleInputChange(acc.id, 'totalInvested', e.target.value)}
                  placeholder="0"
                />
              );
            }
          },
          {
            key: 'totalReturns',
            header: 'Total Returns (₹)',
            render: (acc) => {
              const row = inputs[acc.id] || { totalInvested: '', totalReturns: '', oneDayReturns: '' };
              return (
                <input
                  type="number"
                  step="any"
                  className="ipo-inline-input"
                  value={row.totalReturns}
                  onChange={(e) => handleInputChange(acc.id, 'totalReturns', e.target.value)}
                  placeholder="0"
                />
              );
            }
          },
          {
            key: 'oneDayReturns',
            header: '1D Returns (₹)',
            render: (acc) => {
              const row = inputs[acc.id] || { totalInvested: '', totalReturns: '', oneDayReturns: '' };
              return (
                <input
                  type="number"
                  step="any"
                  className="ipo-inline-input"
                  value={row.oneDayReturns}
                  onChange={(e) => handleInputChange(acc.id, 'oneDayReturns', e.target.value)}
                  placeholder="0"
                />
              );
            }
          }
        ]}
        footerRow={{
          account: 'Total',
          totalInvested: formatINR(totals.totalInvested),
          totalReturns: (
            <span style={{ color: totals.totalReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
              {formatINR(totals.totalReturns, true)} ({formatPct(totals.totalReturnsPct, true)})
            </span>
          ),
          oneDayReturns: (
            <span style={{ color: totals.oneDayReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)' }}>
              {formatINR(totals.oneDayReturns, true)} ({formatPct(totals.oneDayReturnsPct, true)})
            </span>
          ),
          currentValue: formatINR(totals.currentValue)
        }}
      />

      {weekData && weekData.rows.length > 0 && (
        <div className="ipo-divider-section">
          <div className="ipo-panel-header" style={{ marginBottom: '8px' }}>
            <h3 className="ipo-sub-heading" style={{ margin: 0 }}>
              Current Week ({formatDisplayDate(weekData.weekStart)} – {formatDisplayDate(weekData.today)})
            </h3>
            <span
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: weekData.weekGainLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              Week Gain/Loss: {formatINR(weekData.weekGainLoss, true)}
            </span>
          </div>
          <Table
            data={weekData.rows}
            keyExtractor={(day) => day.date}
            mobileMode="cards"
            columns={[
              {
                key: 'date',
                header: 'Date',
                priority: 'primary',
                render: (day) => formatDisplayDate(day.date)
              },
              {
                key: 'totalReturns',
                header: 'Total Returns',
                align: 'right',
                numeric: true,
                priority: 'primary',
                render: (day) => (
                  <span
                    style={{
                      color: day.totalReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                      fontWeight: 600
                    }}
                  >
                    {formatINR(day.totalReturns, true)}
                  </span>
                )
              },
              {
                key: 'totalInvested',
                header: 'Invested',
                align: 'right',
                numeric: true,
                render: (day) => formatINR(day.totalInvested)
              },
              {
                key: 'oneDayReturns',
                header: '1D Returns',
                align: 'right',
                numeric: true,
                render: (day) => (
                  <span
                    style={{
                      color: day.oneDayReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)',
                      fontWeight: 600
                    }}
                  >
                    {formatINR(day.oneDayReturns, true)}
                  </span>
                )
              },
              {
                key: 'returnPct',
                header: 'Return %',
                align: 'right',
                numeric: true,
                render: (day) => <span style={{ fontWeight: 700 }}>{formatPct(day.returnPct, true)}</span>
              }
            ]}
          />
        </div>
      )}
    </div>
  );
};
