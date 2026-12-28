import React, { useState, useEffect } from 'react';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import { ipoService } from '../services/ipoService';
import type { FinalStatementData } from '../types/ipo.types';
import toast from 'react-hot-toast';

interface FinalStatementSectionProps {
  refreshTrigger?: any;
}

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

const getLakhTooltip = (val: number): string | undefined => {
  const abs = Math.abs(Number(val) || 0);
  if (abs < 100000) return undefined;
  const lakhs = (abs / 100000).toFixed(2).replace(/\.?0+$/, '');
  return `${val < 0 ? '-' : ''}${lakhs} L`;
};

const formatDisplayDate = (iso: string): string => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export const FinalStatementSection: React.FC<FinalStatementSectionProps> = ({ refreshTrigger }) => {
  const [asOn, setAsOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [includeCash, setIncludeCash] = useState(true);
  const [data, setData] = useState<FinalStatementData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);
  const [lastSavedDate, setLastSavedDate] = useState<string | null>(null);

  const loadStatement = async (dateVal = asOn, cashVal = includeCash) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await ipoService.getFinalStatement({ asOn: dateVal, includeCash: cashVal });
      setData(res);
    } catch (err: any) {
      const msg = err.message || 'Failed to load Final Statement';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStatement(asOn, includeCash);
  }, [asOn, includeCash, refreshTrigger]);

  useEffect(() => {
    const handleBalancesUpdated = () => {
      loadStatement(asOn, includeCash);
    };
    window.addEventListener('ipo-balances-updated', handleBalancesUpdated);
    return () => window.removeEventListener('ipo-balances-updated', handleBalancesUpdated);
  }, [asOn, includeCash]);

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    try {
      await ipoService.downloadFinalStatementPdf({ asOn, includeCash });
      toast.success('Final Statement PDF downloaded');
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSaveSnapshot = async () => {
    setIsSavingSnapshot(true);
    try {
      const saved = await ipoService.saveFinalStatementSnapshot({
        date: data?.asOn || asOn,
        includeCash
      });
      setLastSavedDate(saved?.date || data?.asOn || asOn);
      toast.success(`Saved Final Statement data for ${formatDisplayDate(saved?.date || asOn)}`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save today\'s data');
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  return (
    <section
      style={{
        marginTop: '1.5rem',
        background: 'var(--color-surface)',
        border: '1px solid var(--color-outline-variant)',
        borderRadius: 'var(--radius-xl)',
        padding: '1.25rem'
      }}
      aria-label="Final Statement of Account"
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
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
            Final Statement of Account
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--color-on-surface-variant)' }}>
            As on <strong>{formatDisplayDate(data?.asOn || asOn)}</strong>
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <input
              type="checkbox"
              checked={includeCash}
              onChange={(e) => setIncludeCash(e.target.checked)}
            />
            <span>Include cash accounts</span>
          </label>

          <input
            type="date"
            className="sheet-input"
            style={{ width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.85rem' }}
            value={asOn}
            onChange={(e) => setAsOn(e.target.value)}
            aria-label="As on date"
          />

          <Button
            variant="primary"
            icon="download"
            onClick={handleDownloadPdf}
            disabled={isDownloading}
          >
            {isDownloading ? 'Generating...' : 'Download PDF'}
          </Button>

          <Button
            variant="outline"
            icon="save"
            onClick={handleSaveSnapshot}
            disabled={isSavingSnapshot || isLoading || !data || data.rows.length === 0}
          >
            {isSavingSnapshot ? 'Saving...' : 'Save this data for today'}
          </Button>
        </div>
      </div>

      {lastSavedDate && (
        <div
          style={{
            marginBottom: '0.75rem',
            fontSize: '0.8rem',
            fontWeight: 600,
            color: 'var(--color-secondary)'
          }}
        >
          ✓ History saved for {formatDisplayDate(lastSavedDate)}
        </div>
      )}

      {isLoading && !data ? (
        <Table data={[]} columns={[]} keyExtractor={() => ''} isLoading />
      ) : error && !data ? (
        <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-error)' }}>
          <p style={{ marginBottom: '0.75rem' }}>{error}</p>
          <Button type="button" variant="outline" onClick={() => loadStatement(asOn, includeCash)}>
            Retry
          </Button>
        </div>
      ) : !data || data.rows.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-on-surface-variant)' }}>
          No accounts yet
        </div>
      ) : (
        <Table
          data={data.rows}
          keyExtractor={(row) => row.accountId}
          mobileMode="scroll"
          stickyFirstColumn
          emptyMessage="No accounts found."
          columns={[
            {
              key: 'accountName',
              header: 'Account name',
              priority: 'primary',
              render: (row) => (
                <span style={{ fontWeight: 700 }}>
                  <span>{row.accountName}</span>
                  {row.isCashAccount && (
                    <span
                      style={{
                        marginLeft: '6px',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '999px',
                        background: 'var(--color-surface-container)',
                        color: 'var(--color-on-surface-variant)'
                      }}
                    >
                      Cash
                    </span>
                  )}
                  {row.hasMissingCurrentPrice && (
                    <span
                      title="Some current prices are missing"
                      style={{ marginLeft: '6px', cursor: 'help', color: 'var(--color-warning)' }}
                      aria-label="Some current prices are missing"
                    >
                      ⚠️
                    </span>
                  )}
                </span>
              )
            },
            {
              key: 'amountInBank',
              header: 'Amount in bank',
              align: 'right',
              numeric: true,
              render: (row) => (
                <span title={getLakhTooltip(row.amountInBank)}>{formatINR(row.amountInBank)}</span>
              )
            },
            {
              key: 'investedInStock',
              header: 'Invested in stock',
              align: 'right',
              numeric: true,
              render: (row) => (
                <span title={getLakhTooltip(row.investedInStock)}>{formatINR(row.investedInStock)}</span>
              )
            },
            {
              key: 'pendingProceeds',
              header: 'Pending sale proceeds',
              align: 'right',
              numeric: true,
              render: (row) => (
                <span
                  style={{ color: (row.pendingProceeds || 0) > 0 ? '#b45309' : undefined, fontWeight: (row.pendingProceeds || 0) > 0 ? 700 : undefined }}
                  title={getLakhTooltip(row.pendingProceeds || 0)}
                >
                  {formatINR(row.pendingProceeds || 0)}
                </span>
              )
            },
            {
              key: 'profitLoss',
              header: 'Profit / Loss',
              align: 'right',
              numeric: true,
              render: (row) => (
                <span
                  style={{
                    fontWeight: 700,
                    color: row.profitLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                  }}
                  title={getLakhTooltip(row.profitLoss)}
                >
                  {formatINR(row.profitLoss, true)}
                </span>
              )
            },
            {
              key: 'finalAmount',
              header: 'Final amount',
              align: 'right',
              numeric: true,
              priority: 'primary',
              render: (row) => (
                <span style={{ fontWeight: 800 }} title={getLakhTooltip(row.finalAmount)}>
                  {formatINR(row.finalAmount)}
                </span>
              )
            }
          ]}
          footerRow={{
            accountName: 'TOTAL',
            amountInBank: (
              <span title={getLakhTooltip(data.totals.amountInBank)}>
                {formatINR(data.totals.amountInBank)}
              </span>
            ),
            investedInStock: (
              <span title={getLakhTooltip(data.totals.investedInStock)}>
                {formatINR(data.totals.investedInStock)}
              </span>
            ),
            pendingProceeds: (
              <span
                style={{ color: (data.totals.pendingProceeds || 0) > 0 ? '#b45309' : undefined }}
                title={getLakhTooltip(data.totals.pendingProceeds || 0)}
              >
                {formatINR(data.totals.pendingProceeds || 0)}
              </span>
            ),
            profitLoss: (
              <span
                style={{
                  color: data.totals.profitLoss >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
                }}
                title={getLakhTooltip(data.totals.profitLoss)}
              >
                {formatINR(data.totals.profitLoss, true)}
              </span>
            ),
            finalAmount: (
              <span style={{ color: 'var(--color-primary)' }} title={getLakhTooltip(data.totals.finalAmount)}>
                {formatINR(data.totals.finalAmount)}
              </span>
            )
          }}
        />
      )}
    </section>
  );
};
