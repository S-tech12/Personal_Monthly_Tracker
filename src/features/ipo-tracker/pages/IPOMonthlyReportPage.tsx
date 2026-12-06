import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import type { MonthlyReportData } from '../types/ipo.types';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

const formatINR = (value: number, signed = false): string => {
  const num = Number(value) || 0;
  const formatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `−₹${formatted}`;
  if (signed && num > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
};

export const IPOMonthlyReportPage: React.FC = () => {
  const [report, setReport] = useState<MonthlyReportData | null>(null);
  const [fromMonth, setFromMonth] = useState('');
  const [toMonth, setToMonth] = useState('');
  const [accountId, setAccountId] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isEmailing, setIsEmailing] = useState(false);

  const loadReport = async (params?: { fromMonth?: string; toMonth?: string; accountId?: string }) => {
    setIsLoading(true);
    try {
      const data = await ipoService.getMonthlyReport(params);
      setReport(data);
      if (!params?.fromMonth) setFromMonth(data.range.fromMonth);
      if (!params?.toMonth) setToMonth(data.range.toMonth);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load monthly report');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  const handleApplyFilters = (nextFrom: string, nextTo: string, nextAcc: string) => {
    if (nextFrom && nextTo && nextFrom > nextTo) {
      toast.error('From month cannot be after To month');
      return;
    }
    loadReport({ fromMonth: nextFrom, toMonth: nextTo, accountId: nextAcc });
  };

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    try {
      await ipoService.downloadMonthlyReportPdf({ fromMonth, toMonth, accountId });
      toast.success('Monthly Report PDF downloaded');
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleEmailReport = async () => {
    setIsEmailing(true);
    try {
      const { message } = await ipoService.emailMonthlyReport({ fromMonth, toMonth, accountId });
      toast.success(message);
    } catch (err: any) {
      toast.error(err.message || 'Failed to email report');
    } finally {
      setIsEmailing(false);
    }
  };

  if (isLoading && !report) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Calculating monthly report..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  const months = report?.months || [];
  const summary = report?.summary;
  const maxAbsPL = Math.max(1, ...months.map((m) => Math.abs(m.monthlyPL)));

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                calendar_month
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Monthly Report</h1>
              <p className="ipo-page-subtitle">
                Server-calculated monthly investments, realised profits, holding returns &amp; P/L
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Button
              variant="outline"
              icon="download"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
            >
              {isDownloading ? 'Generating...' : 'Download PDF'}
            </Button>
            <Button
              variant="primary"
              icon="mail"
              onClick={handleEmailReport}
              disabled={isEmailing}
            >
              {isEmailing ? 'Sending...' : 'Email Report'}
            </Button>
          </div>
        </div>

        <IpoTabsNav />

        {/* Filters: Month Range + Account */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.85rem',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1rem 1.25rem',
            marginBottom: '1.25rem',
            alignItems: 'end'
          }}
        >
          <div className="sheet-field" style={{ margin: 0 }}>
            <label className="sheet-label">From Month</label>
            <input
              type="month"
              className="sheet-input"
              value={fromMonth}
              onChange={(e) => {
                const v = e.target.value;
                setFromMonth(v);
                handleApplyFilters(v, toMonth, accountId);
              }}
            />
          </div>

          <div className="sheet-field" style={{ margin: 0 }}>
            <label className="sheet-label">To Month</label>
            <input
              type="month"
              className="sheet-input"
              value={toMonth}
              onChange={(e) => {
                const v = e.target.value;
                setToMonth(v);
                handleApplyFilters(fromMonth, v, accountId);
              }}
            />
          </div>

          <div className="sheet-field" style={{ margin: 0 }}>
            <label className="sheet-label">Account Filter</label>
            <select
              className="sheet-input"
              value={accountId}
              onChange={(e) => {
                const v = e.target.value;
                setAccountId(v);
                handleApplyFilters(fromMonth, toMonth, v);
              }}
            >
              <option value="all">All accounts</option>
              {(report?.accounts || []).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname} ({acc.brokerName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 5 Summary Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '1rem',
            marginBottom: '1.25rem'
          }}
        >
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-xl)', padding: '1rem' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Profit Months
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-family-display)' }}>
              {summary?.profitMonths || 0} / {summary?.totalMonths || 0}
            </div>
          </div>

          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-xl)', padding: '1rem' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Total Profit Till Date
            </div>
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 800,
                marginTop: '4px',
                fontFamily: 'var(--font-family-display)',
                color: (summary?.totalProfitTillDate || 0) >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {formatINR(summary?.totalProfitTillDate || 0, true)}
            </div>
          </div>

          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-xl)', padding: '1rem' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-secondary)', textTransform: 'uppercase' }}>
              Best Month
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', color: 'var(--color-secondary)', fontFamily: 'var(--font-family-display)' }}>
              {summary?.bestMonth ? formatINR(summary.bestMonth.monthlyPL, true) : '—'}
            </div>
            {summary?.bestMonth && (
              <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                {summary.bestMonth.monthLabel}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-xl)', padding: '1rem' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-error)', textTransform: 'uppercase' }}>
              Worst Month
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', color: 'var(--color-error)', fontFamily: 'var(--font-family-display)' }}>
              {summary?.worstMonth ? formatINR(summary.worstMonth.monthlyPL, true) : '—'}
            </div>
            {summary?.worstMonth && (
              <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                {summary.worstMonth.monthLabel}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-xl)', padding: '1rem' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-on-surface-variant)', textTransform: 'uppercase' }}>
              Total Withdrawn &amp; Realised P/L
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-family-display)' }}>
              {formatINR(summary?.totalWithdrawn || 0)}
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                color: (summary?.totalRealisedProfit || 0) >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              Realised: {formatINR(summary?.totalRealisedProfit || 0, true)}
            </div>
          </div>
        </div>

        {/* Monthly Profit/Loss Bar Chart */}
        {months.length > 0 && (
          <section
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-xl)',
              padding: '1.25rem',
              marginBottom: '1.25rem'
            }}
          >
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem', fontWeight: 800 }}>
              Monthly Profit / Loss Chart
            </h2>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                overflowX: 'auto',
                padding: '0.5rem 0',
                minHeight: '210px'
              }}
            >
              {months.map((m) => {
                const pct = Math.max(4, Math.round((Math.abs(m.monthlyPL) / maxAbsPL) * 80));
                const isPos = m.monthlyPL >= 0;
                const barColor = m.monthlyPL > 0 ? '#16a34a' : m.monthlyPL < 0 ? '#dc2626' : '#94a3b8';

                return (
                  <div
                    key={m.month}
                    style={{
                      flex: '1 0 64px',
                      maxWidth: '96px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      height: '185px'
                    }}
                    title={`${m.monthLabel}: ${formatINR(m.monthlyPL, true)}`}
                  >
                    {/* Upper half (positive) */}
                    <div
                      style={{
                        flex: 1,
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        alignItems: 'center',
                        borderBottom: '1px solid var(--color-outline-variant)',
                        paddingBottom: '2px'
                      }}
                    >
                      {isPos && (
                        <>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: barColor, marginBottom: '2px' }}>
                            {formatINR(m.monthlyPL, true)}
                          </span>
                          <div
                            style={{
                              width: '28px',
                              height: `${pct}%`,
                              background: barColor,
                              borderRadius: '4px 4px 0 0'
                            }}
                          />
                        </>
                      )}
                    </div>

                    {/* Lower half (negative) */}
                    <div
                      style={{
                        flex: 1,
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-start',
                        alignItems: 'center',
                        paddingTop: '2px'
                      }}
                    >
                      {!isPos && (
                        <>
                          <div
                            style={{
                              width: '28px',
                              height: `${pct}%`,
                              background: barColor,
                              borderRadius: '0 0 4px 4px'
                            }}
                          />
                          <span style={{ fontSize: '10px', fontWeight: 700, color: barColor, marginTop: '2px' }}>
                            {formatINR(m.monthlyPL, true)}
                          </span>
                        </>
                      )}
                    </div>

                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-on-surface-variant)', marginTop: '4px' }}>
                      {m.monthLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Monthly Breakdown Table */}
        <section
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem'
          }}
        >
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
              Updating report...
            </div>
          ) : months.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--color-on-surface-variant)' }}>
              No monthly data yet for the selected range and account.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-outline-variant)', textAlign: 'left' }}>
                    <th style={{ padding: '10px 8px' }}>Month</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Bought / Allotted</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Withdrawn (Rcvd)</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Realised Profit</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Holding Returns</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Total Profit Till Date</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Monthly P/L</th>
                    <th style={{ padding: '10px 8px', textAlign: 'center' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((r) => {
                    const statusColor =
                      r.status === 'PROFIT'
                        ? 'var(--color-secondary)'
                        : r.status === 'LOSS'
                          ? 'var(--color-error)'
                          : 'var(--color-on-surface-variant)';
                    return (
                      <tr key={r.month} style={{ borderBottom: '1px solid var(--color-outline-variant)' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>{r.monthLabel}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                          <div>{formatINR(r.boughtInvested)}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                            {r.boughtCompanies} {r.boughtCompanies === 1 ? 'company' : 'companies'}
                          </div>
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>{formatINR(r.withdrawnReceived)}</td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.realisedProfit >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.realisedProfit, true)}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.holdingReturns >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.holdingReturns, true)}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: r.totalProfitTillDate >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.totalProfitTillDate, true)}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: r.monthlyPL >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                          }}
                        >
                          {formatINR(r.monthlyPL, true)}
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 700,
                              color: statusColor,
                              background: `color-mix(in srgb, ${statusColor} 14%, transparent)`
                            }}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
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
