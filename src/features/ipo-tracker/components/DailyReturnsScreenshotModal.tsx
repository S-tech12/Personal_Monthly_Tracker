import React, { useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Table } from '../../../components/common/Table';
import { Button } from '../../../components/common/Button';
import { ScreenshotImporter, type PreparedImage } from '../../../components/common/ScreenshotImporter';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived } from '../types/ipo.types';
import toast from 'react-hot-toast';

interface SummaryRow {
  rowId: string;
  imageIndex: number;
  detectedBroker: string;
  accountId: string;
  accountName: string;
  date: string;
  totalInvested: number | null;
  totalReturns: number | null;
  totalReturnsCalculated?: boolean;
  oneDayReturns: number | null;
  currentValue: number | null;
  status: 'Ready' | 'Check' | 'Missing';
  flagReason: string;
  companySumNote?: string;
  existingEntry?: { totalInvested: number; totalReturns: number; oneDayReturns: number } | null;
  willReplace?: boolean;
}

interface CompanyRow {
  rowId: string;
  imageIndex: number;
  accountId: string;
  date: string;
  readName: string;
  ticker: string;
  matchedCompany: string | null;
  availableCompanies: string[];
  quantity: number | null;
  price: number | null;
  status: 'Ready' | 'Check' | 'Missing';
  flagReason: string;
  ticked: boolean;
}

interface DailyReturnsScreenshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: AccountWithDerived[];
  defaultDate: string;
  onSuccess: () => void;
}

export const DailyReturnsScreenshotModal: React.FC<DailyReturnsScreenshotModalProps> = ({
  isOpen,
  onClose,
  accounts,
  defaultDate,
  onSuccess
}) => {
  const [imageAccounts, setImageAccounts] = useState<Record<number, string>>({});
  const [imageDates, setImageDates] = useState<Record<number, string>>({});
  const [summaryRows, setSummaryRows] = useState<SummaryRow[]>([]);
  const [companyRows, setCompanyRows] = useState<CompanyRow[]>([]);
  const [savePrices, setSavePrices] = useState(true);
  const [marketHoursWarning, setMarketHoursWarning] = useState<string | null>(null);
  const [learnedAliases, setLearnedAliases] = useState<{ readName: string; targetCompany: string }[]>([]);
  const [editingSummary, setEditingSummary] = useState<SummaryRow | null>(null);

  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRead = async (images: PreparedImage[], signal: AbortSignal, requestId: string) => {
    setIsReading(true);
    setErrorMsg(null);
    try {
      const accountIds = images.map((_, idx) => imageAccounts[idx] || '');
      const dates = images.map((_, idx) => imageDates[idx] || defaultDate);
      const res = await ipoService.extractDailyReturnsScreenshots(
        images.map((i) => i.file),
        { accountIds, dates },
        signal,
        requestId
      );
      setSummaryRows(res.summaryRows || []);
      setCompanyRows(res.companyRows || []);
      setMarketHoursWarning(res.marketHoursWarning || null);
      // Sync suggested accountIds back
      const nextAcc: Record<number, string> = {};
      (res.summaryRows || []).forEach((r: SummaryRow) => {
        if (r.accountId) nextAcc[r.imageIndex] = r.accountId;
      });
      setImageAccounts((prev) => ({ ...nextAcc, ...prev }));
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setErrorMsg(err.message || 'Could not read screenshots');
    } finally {
      setIsReading(false);
    }
  };

  const updateSummaryField = (rowId: string, field: keyof SummaryRow, val: any) => {
    setSummaryRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const next = { ...r, [field]: val };
        if (field === 'accountId') {
          const acc = accounts.find((a) => a.id === val);
          next.accountName = acc?.nickname || '';
        }
        return next;
      })
    );
  };

  const handleConfirmSave = async () => {
    const validSummaries = summaryRows.filter(
      (r) =>
        r.accountId &&
        r.totalInvested !== null &&
        r.totalReturns !== null &&
        r.oneDayReturns !== null
    );
    if (validSummaries.length === 0) {
      toast.error('No valid account summary rows to save');
      return;
    }

    setIsSaving(true);
    try {
      const entries = validSummaries.map((r) => ({
        accountId: r.accountId,
        date: r.date || defaultDate,
        totalInvested: Number(r.totalInvested),
        totalReturns: Number(r.totalReturns),
        oneDayReturns: Number(r.oneDayReturns)
      }));

      const companyPrices = savePrices
        ? companyRows
          .filter((c) => c.ticked && c.matchedCompany && c.accountId && c.price !== null)
          .map((c) => ({
            accountId: c.accountId,
            company: c.matchedCompany as string,
            date: c.date || defaultDate,
            price: Number(c.price)
          }))
        : [];

      const res = await ipoService.saveDailyReturnsImport({
        entries,
        companyPrices,
        savePrices,
        learnedAliases
      });
      toast.success(
        `Saved ${res.savedEntriesCount} daily return(s)${savePrices && res.savedPricesCount ? ` and ${res.savedPricesCount} company price(s)` : ''}!`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save imported daily returns');
    } finally {
      setIsSaving(false);
    }
  };

  const statusBadge = (status: 'Ready' | 'Check' | 'Missing'): React.CSSProperties => {
    if (status === 'Ready') {
      return { background: 'rgba(22, 163, 74, 0.14)', color: 'var(--color-secondary)', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
    }
    if (status === 'Check') {
      return { background: 'rgba(245, 158, 11, 0.16)', color: '#b45309', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
    }
    return { background: 'rgba(220, 38, 38, 0.14)', color: 'var(--color-error)', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title="Import Daily Returns from Screenshots" size="wide">
        <ScreenshotImporter
          maxImages={4}
          isReading={isReading}
          errorMsg={errorMsg}
          onImagesReady={() => {
            setSummaryRows([]);
            setCompanyRows([]);
            setErrorMsg(null);
          }}
          onReadClick={handleRead}
          onCancelRead={() => setIsReading(false)}
          onEnterManually={onClose}
          renderImageControls={(_img, idx) => (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px', gap: '6px' }}>
              <select
                className="sheet-input"
                style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                value={imageAccounts[idx] || ''}
                onChange={(e) => setImageAccounts((prev) => ({ ...prev, [idx]: e.target.value }))}
              >
                <option value="">Auto-detect account</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nickname} ({a.brokerName})
                  </option>
                ))}
              </select>
              <input
                type="date"
                className="sheet-input"
                style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                value={imageDates[idx] || defaultDate}
                onChange={(e) => setImageDates((prev) => ({ ...prev, [idx]: e.target.value }))}
              />
            </div>
          )}
        >
          {summaryRows.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {marketHoursWarning && (
                <div style={{ padding: '0.6rem 0.85rem', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.14)', color: '#b45309', fontSize: '0.82rem', fontWeight: 600 }}>
                  ⚠️ {marketHoursWarning}
                </div>
              )}

              {/* Table A: Account Summary */}
              <div>
                <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', fontWeight: 800 }}>
                  Table A: Account Summary
                </h4>
                <Table<SummaryRow>
                  data={summaryRows}
                  keyExtractor={(r) => r.rowId}
                  mobileMode="cards"
                  columns={[
                    {
                      key: 'accountName',
                      header: 'Account & Date',
                      priority: 'primary',
                      render: (r) => (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <select
                            className="sheet-input"
                            style={{ padding: '4px 6px', fontSize: '0.78rem' }}
                            value={r.accountId}
                            onChange={(e) => updateSummaryField(r.rowId, 'accountId', e.target.value)}
                          >
                            <option value="">Select account...</option>
                            {accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.nickname} ({a.brokerName})
                              </option>
                            ))}
                          </select>
                          <span style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)' }}>{r.date}</span>
                          {r.willReplace && r.existingEntry && (
                            <span style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 600 }}>
                              Existing: ₹{r.existingEntry.totalInvested} / ₹{r.existingEntry.totalReturns} → will replace
                            </span>
                          )}
                          {r.companySumNote && (
                            <span style={{ fontSize: '0.68rem', color: 'var(--color-on-surface-muted)' }}>
                              {r.companySumNote}
                            </span>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'totalInvested',
                      header: 'Total Invested',
                      render: (r) => (
                        <input
                          type="number"
                          step="0.01"
                          className="sheet-input"
                          style={{ width: '105px', padding: '4px 6px', fontSize: '0.8rem' }}
                          value={r.totalInvested ?? ''}
                          onChange={(e) => updateSummaryField(r.rowId, 'totalInvested', e.target.value === '' ? null : Number(e.target.value))}
                        />
                      )
                    },
                    {
                      key: 'totalReturns',
                      header: 'Total Returns',
                      render: (r) => (
                        <div>
                          <input
                            type="number"
                            step="0.01"
                            className="sheet-input"
                            style={{ width: '105px', padding: '4px 6px', fontSize: '0.8rem' }}
                            value={r.totalReturns ?? ''}
                            onChange={(e) => updateSummaryField(r.rowId, 'totalReturns', e.target.value === '' ? null : Number(e.target.value))}
                          />
                          {r.totalReturnsCalculated && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--color-primary)' }}>calculated</div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'oneDayReturns',
                      header: '1D Returns',
                      render: (r) => (
                        <input
                          type="number"
                          step="0.01"
                          className="sheet-input"
                          style={{ width: '95px', padding: '4px 6px', fontSize: '0.8rem' }}
                          value={r.oneDayReturns ?? ''}
                          onChange={(e) => updateSummaryField(r.rowId, 'oneDayReturns', e.target.value === '' ? null : Number(e.target.value))}
                        />
                      )
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (r) => (
                        <div>
                          <span style={statusBadge(r.status)}>{r.status}</span>
                          {r.flagReason && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--color-on-surface-muted)' }}>{r.flagReason}</div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'actions',
                      header: 'Edit',
                      isActions: true,
                      render: (r) => (
                        <Button
                          type="button"
                          variant="outline"
                          style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                          onClick={() => setEditingSummary(r)}
                        >
                          Edit
                        </Button>
                      )
                    }
                  ]}
                />
              </div>

              {/* Table B: Companies */}
              {companyRows.length > 0 && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>Table B: Companies</h4>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={savePrices}
                        onChange={(e) => setSavePrices(e.target.checked)}
                      />
                      Also save company prices
                    </label>
                  </div>

                  {savePrices && (
                    <Table<CompanyRow>
                      data={companyRows}
                      keyExtractor={(c) => c.rowId}
                      mobileMode="cards"
                      columns={[
                        {
                          key: 'ticked',
                          header: 'Save',
                          render: (c) => (
                            <input
                              type="checkbox"
                              disabled={!c.matchedCompany}
                              checked={c.ticked}
                              onChange={(e) =>
                                setCompanyRows((prev) =>
                                  prev.map((x) => (x.rowId === c.rowId ? { ...x, ticked: e.target.checked } : x))
                                )
                              }
                            />
                          )
                        },
                        { key: 'readName', header: 'Name Read', priority: 'primary' },
                        {
                          key: 'matchedCompany',
                          header: 'Matched Company',
                          render: (c) => (
                            <select
                              className="sheet-input"
                              style={{
                                padding: '4px 6px',
                                fontSize: '0.78rem',
                                borderColor: !c.matchedCompany ? 'var(--color-error)' : undefined
                              }}
                              value={c.matchedCompany || ''}
                              onChange={(e) => {
                                const target = e.target.value || null;
                                if (target && c.readName.trim().toLowerCase() !== target.toLowerCase()) {
                                  setLearnedAliases((prev) => [
                                    ...prev.filter((a) => a.readName !== c.readName),
                                    { readName: c.readName, targetCompany: target }
                                  ]);
                                }
                                setCompanyRows((prev) =>
                                  prev.map((x) =>
                                    x.rowId === c.rowId
                                      ? {
                                        ...x,
                                        matchedCompany: target,
                                        ticked: Boolean(target && x.price !== null),
                                        status: target && x.price !== null ? 'Ready' : 'Missing'
                                      }
                                      : x
                                  )
                                );
                              }}
                            >
                              <option value="">Not found (skip)</option>
                              {c.availableCompanies.map((ac) => (
                                <option key={ac} value={ac}>
                                  {ac}
                                </option>
                              ))}
                            </select>
                          )
                        },
                        { key: 'quantity', header: 'Qty', align: 'right', numeric: true, render: (c) => c.quantity ?? '-' },
                        {
                          key: 'price',
                          header: 'Price (₹)',
                          render: (c) => (
                            <input
                              type="number"
                              step="0.01"
                              className="sheet-input"
                              style={{ width: '90px', padding: '4px 6px', fontSize: '0.8rem' }}
                              value={c.price ?? ''}
                              onChange={(e) =>
                                setCompanyRows((prev) =>
                                  prev.map((x) =>
                                    x.rowId === c.rowId
                                      ? { ...x, price: e.target.value === '' ? null : Number(e.target.value) }
                                      : x
                                  )
                                )
                              }
                            />
                          )
                        },
                        {
                          key: 'status',
                          header: 'Status',
                          render: (c) => (
                            <div>
                              <span style={statusBadge(c.status)}>{!c.matchedCompany ? 'Not found' : c.status}</span>
                              {c.flagReason && (
                                <div style={{ fontSize: '0.68rem', color: 'var(--color-on-surface-muted)' }}>{c.flagReason}</div>
                              )}
                            </div>
                          )
                        }
                      ]}
                    />
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="button" variant="primary" disabled={isSaving} onClick={handleConfirmSave}>
                  {isSaving ? 'Saving...' : `Confirm and save (${summaryRows.filter((r) => r.accountId).length})`}
                </Button>
              </div>
            </div>
          )}
        </ScreenshotImporter>
      </Modal>

      {/* Edit Summary Row Modal */}
      {editingSummary && (
        <Modal
          isOpen={Boolean(editingSummary)}
          onClose={() => setEditingSummary(null)}
          title={`Edit ${editingSummary.accountName || 'Account Summary'}`}
        >
          <div className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Total Invested (₹)</label>
              <input
                type="number"
                step="0.01"
                className="sheet-input"
                value={editingSummary.totalInvested ?? ''}
                onChange={(e) =>
                  setEditingSummary((s) => (s ? { ...s, totalInvested: Number(e.target.value) } : null))
                }
              />
            </div>
            <div className="sheet-field">
              <label className="sheet-label">Total Returns (₹)</label>
              <input
                type="number"
                step="0.01"
                className="sheet-input"
                value={editingSummary.totalReturns ?? ''}
                onChange={(e) =>
                  setEditingSummary((s) => (s ? { ...s, totalReturns: Number(e.target.value) } : null))
                }
              />
            </div>
            <div className="sheet-field">
              <label className="sheet-label">1D Returns (₹)</label>
              <input
                type="number"
                step="0.01"
                className="sheet-input"
                value={editingSummary.oneDayReturns ?? ''}
                onChange={(e) =>
                  setEditingSummary((s) => (s ? { ...s, oneDayReturns: Number(e.target.value) } : null))
                }
              />
            </div>
            <div className="sheet-actions">
              <Button type="button" variant="outline" onClick={() => setEditingSummary(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setSummaryRows((prev) =>
                    prev.map((r) => (r.rowId === editingSummary.rowId ? editingSummary : r))
                  );
                  setEditingSummary(null);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};
