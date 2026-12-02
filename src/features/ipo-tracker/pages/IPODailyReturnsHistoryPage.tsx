import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { ROUTES } from '../../../constants/routes';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, DailyReturnsHistoryData } from '../types/ipo.types';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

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

export const IPODailyReturnsHistoryPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [historyData, setHistoryData] = useState<DailyReturnsHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFiltering, setIsFiltering] = useState(false);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      try {
        const [accs, hist] = await Promise.all([
          ipoService.getAccounts(),
          ipoService.getDailyReturnsHistory('all')
        ]);
        setAccounts(accs);
        setHistoryData(hist);
      } catch (err: any) {
        toast.error(err.message || 'Failed to load history');
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  const handleSelectFilter = async (filterId: string) => {
    setSelectedFilter(filterId);
    setIsFiltering(true);
    try {
      const hist = await ipoService.getDailyReturnsHistory(filterId);
      setHistoryData(hist);
    } catch (err: any) {
      toast.error(err.message || 'Failed to filter history');
    } finally {
      setIsFiltering(false);
    }
  };

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading Daily Returns History..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  const summary = historyData?.summary;
  const rows = historyData?.rows || [];

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                history
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Daily Returns History</h1>
              <p className="ipo-page-subtitle">
                Complete archive of daily investment returns across your accounts
              </p>
            </div>
          </div>

          <Link
            to={ROUTES.IPO_DAILY_RETURNS}
            className="filter-chip"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>arrow_back</span>
            Back to Daily Returns
          </Link>
        </div>

        <IpoTabsNav />

        {/* Filter Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`filter-chip ${selectedFilter === 'all' ? 'active' : ''}`}
            onClick={() => handleSelectFilter('all')}
            style={{
              background: selectedFilter === 'all' ? 'var(--color-primary)' : undefined,
              color: selectedFilter === 'all' ? '#fff' : undefined,
              borderColor: selectedFilter === 'all' ? 'var(--color-primary)' : undefined
            }}
          >
            All accounts
          </button>

          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              className={`filter-chip ${selectedFilter === acc.id ? 'active' : ''}`}
              onClick={() => handleSelectFilter(acc.id)}
              style={{
                background: selectedFilter === acc.id ? 'var(--color-primary)' : undefined,
                color: selectedFilter === acc.id ? '#fff' : undefined,
                borderColor: selectedFilter === acc.id ? 'var(--color-primary)' : undefined
              }}
            >
              {acc.nickname}
            </button>
          ))}
        </div>

        {/* 3 Summary Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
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
              Latest Invested
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-family-display)' }}>
              {formatINR(summary?.latestInvested || 0)}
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
              Latest Total Return (%)
            </div>
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 800,
                marginTop: '4px',
                fontFamily: 'var(--font-family-display)',
                color: (summary?.latestTotalReturn || 0) >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatPct(summary?.latestTotalReturnPct || 0, true)}
            </div>
            <div
              style={{
                fontSize: '0.85rem',
                fontWeight: 700,
                color: (summary?.latestTotalReturn || 0) >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatINR(summary?.latestTotalReturn || 0, true)}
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
              Best Day (Highest 1D Gain)
            </div>
            {summary?.bestDay ? (
              <>
                <div
                  style={{
                    fontSize: '1.4rem',
                    fontWeight: 800,
                    marginTop: '4px',
                    fontFamily: 'var(--font-family-display)',
                    color: summary.bestDay.oneDayReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                  }}
                >
                  {formatINR(summary.bestDay.oneDayReturns, true)}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--color-on-surface-variant)' }}>
                  {formatDisplayDate(summary.bestDay.date)}
                </div>
              </>
            ) : (
              <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '4px', color: 'var(--color-on-surface-variant)' }}>
                —
              </div>
            )}
          </div>
        </div>

        {/* Full History Table */}
        <section
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem'
          }}
        >
          {isFiltering ? (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
              Loading...
            </div>
          ) : rows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
              No entries yet
            </div>
          ) : (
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
                  {rows.map((r, idx) => (
                    <tr key={r.date} style={{ borderBottom: '1px solid var(--color-outline-variant)' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                        <span>{formatDisplayDate(r.date)}</span>
                        {idx === 0 && (
                          <span
                            style={{
                              marginLeft: '8px',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '10px',
                              fontWeight: 700,
                              background: 'color-mix(in srgb, var(--color-primary) 16%, transparent)',
                              color: 'var(--color-primary)'
                            }}
                          >
                            Latest
                          </span>
                        )}
                      </td>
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
          )}
        </section>
      </main>

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};

