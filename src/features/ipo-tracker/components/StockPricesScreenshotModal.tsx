import React, { useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Table } from '../../../components/common/Table';
import { Button } from '../../../components/common/Button';
import { ScreenshotImporter, type PreparedImage } from '../../../components/common/ScreenshotImporter';
import { ipoService } from '../services/ipoService';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface ExtractedPriceRow {
  rowId: string;
  readName: string;
  ticker: string;
  matchedCompany: string | null;
  price: number | null;
  lastSavedPrice: number | null;
  date: string;
  status: 'Ready' | 'Check' | 'Missing';
  flagReason: string;
  ticked: boolean;
}

interface StockPricesScreenshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountId: string;
  accountName: string;
  defaultCompanies: string[];
  onSuccess: () => void;
}

const getTodayIstStr = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

export const StockPricesScreenshotModal: React.FC<StockPricesScreenshotModalProps> = ({
  isOpen,
  onClose,
  accountId,
  accountName,
  defaultCompanies,
  onSuccess
}) => {
  const [priceDate, setPriceDate] = useState(getTodayIstStr);
  const [rows, setRows] = useState<ExtractedPriceRow[]>([]);
  const [availableCompanies, setAvailableCompanies] = useState<string[]>(defaultCompanies);
  const [marketHoursWarning, setMarketHoursWarning] = useState<string | null>(null);
  const [learnedAliases, setLearnedAliases] = useState<{ readName: string; targetCompany: string }[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tiny stacked edit modal state (keeps parent table modal open!)
  const [editingRow, setEditingRow] = useState<ExtractedPriceRow | null>(null);
  const [editCompany, setEditCompany] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDate, setEditDate] = useState('');

  const handleClose = () => {
    setRows([]);
    setMarketHoursWarning(null);
    setErrorMsg(null);
    setEditingRow(null);
    setLearnedAliases([]);
    onClose();
  };

  const handleRead = async (images: PreparedImage[], signal: AbortSignal, requestId: string) => {
    setIsReading(true);
    setErrorMsg(null);
    try {
      const res = await ipoService.extractStockPricesScreenshot(
        images.map((i) => i.file),
        { accountId, date: priceDate },
        signal,
        requestId
      );
      const list: ExtractedPriceRow[] = res.rows || [];
      setRows(list);
      setAvailableCompanies(
        res.availableCompanies?.length ? res.availableCompanies : defaultCompanies
      );
      setMarketHoursWarning(res.marketHoursWarning || null);
      if (res.date) setPriceDate(res.date);
      if (list.length === 0) {
        setErrorMsg('No companies or share prices detected in this screenshot. Try a clearer image.');
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setErrorMsg(err.message || 'Could not read screenshot');
    } finally {
      setIsReading(false);
    }
  };

  const openEditRow = (row: ExtractedPriceRow) => {
    setEditingRow(row);
    setEditCompany(row.matchedCompany || '');
    setEditPrice(row.price !== null ? String(row.price) : '');
    setEditDate(row.date || priceDate);
  };

  const handleSaveEditRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;

    const numPrice = editPrice === '' ? null : Number(editPrice);
    if (numPrice === null || !Number.isFinite(numPrice) || numPrice < 0) {
      toast.error('Enter a valid non-negative share price');
      return;
    }

    const nextCompany = editCompany || null;
    if (
      nextCompany &&
      editingRow.readName.trim().toLowerCase() !== nextCompany.toLowerCase()
    ) {
      setLearnedAliases((prev) => [
        ...prev.filter((a) => a.readName !== editingRow.readName),
        { readName: editingRow.readName, targetCompany: nextCompany }
      ]);
    }

    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== editingRow.rowId) return r;
        const ready = Boolean(nextCompany && numPrice !== null && numPrice >= 0);
        return {
          ...r,
          matchedCompany: nextCompany,
          price: numPrice,
          date: editDate || priceDate,
          status: ready ? 'Ready' : 'Missing',
          flagReason: ready ? '' : !nextCompany ? 'Not found in this account' : 'Share price missing',
          ticked: ready
        };
      })
    );
    // Close ONLY the tiny edit modal; main modal stays open!
    setEditingRow(null);
  };

  const tickedValidRows = rows.filter(
    (r) => r.ticked && r.matchedCompany && r.price !== null && r.price >= 0
  );

  const handleSaveSelected = async () => {
    if (tickedValidRows.length === 0) {
      toast.error('Select at least one valid company price to update');
      return;
    }
    setIsSaving(true);
    try {
      const res = await ipoService.saveStockPricesBulk({
        accountId,
        prices: tickedValidRows.map((r) => ({
          company: r.matchedCompany as string,
          date: r.date || priceDate,
          price: Number(r.price)
        })),
        learnedAliases
      });
      toast.success(`Updated ${res.savedCount} share price(s) for ${accountName}!`);
      onSuccess();
      handleClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save share prices');
    } finally {
      setIsSaving(false);
    }
  };

  const badgeStyle = (status: ExtractedPriceRow['status']): React.CSSProperties => {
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
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={`Import Share Prices — ${accountName}`}
        size="wide"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <label className="sheet-label" style={{ margin: 0 }}>
              Price Date:
            </label>
            <input
              type="date"
              className="sheet-input"
              style={{ maxWidth: '175px', padding: '6px 10px' }}
              value={priceDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                setPriceDate(nextDate);
                setRows((prev) => prev.map((r) => ({ ...r, date: nextDate })));
              }}
            />
          </div>

          <ScreenshotImporter
            maxImages={4}
            isReading={isReading}
            errorMsg={errorMsg}
            onImagesReady={() => {
              setRows([]);
              setErrorMsg(null);
            }}
            onReadClick={handleRead}
            onCancelRead={() => setIsReading(false)}
            onEnterManually={handleClose}
          >
            {rows.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {marketHoursWarning && (
                  <div
                    style={{
                      padding: '0.6rem 0.85rem',
                      borderRadius: '8px',
                      background: 'rgba(245, 158, 11, 0.14)',
                      color: '#b45309',
                      fontSize: '0.82rem',
                      fontWeight: 600
                    }}
                  >
                    ⚠️ {marketHoursWarning}
                  </div>
                )}

                <Table<ExtractedPriceRow>
                  data={rows}
                  keyExtractor={(r) => r.rowId}
                  mobileMode="cards"
                  columns={[
                    {
                      key: 'ticked',
                      header: 'Pick',
                      render: (r) => (
                        <input
                          type="checkbox"
                          disabled={!r.matchedCompany || r.price === null}
                          checked={r.ticked}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((x) =>
                                x.rowId === r.rowId ? { ...x, ticked: e.target.checked } : x
                              )
                            )
                          }
                        />
                      )
                    },
                    {
                      key: 'readName',
                      header: 'Company (Read)',
                      priority: 'primary',
                      render: (r) => (
                        <div>
                          <strong>{r.readName}</strong>
                          {r.ticker && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)' }}>
                              {r.ticker}
                            </div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'matchedCompany',
                      header: 'Matched Holding',
                      render: (r) =>
                        r.matchedCompany ? (
                          <span style={{ fontWeight: 600 }}>{r.matchedCompany}</span>
                        ) : (
                          <span style={{ color: 'var(--color-error)', fontWeight: 600 }}>Not found</span>
                        )
                    },
                    {
                      key: 'price',
                      header: "Today's Price",
                      align: 'right',
                      numeric: true,
                      priority: 'primary',
                      render: (r) => (
                        <div>
                          <strong>{r.price !== null ? formatRupees(r.price) : '-'}</strong>
                          {r.lastSavedPrice !== null && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)' }}>
                              Prev: {formatRupees(r.lastSavedPrice)}
                            </div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (r) => (
                        <div>
                          <span style={badgeStyle(r.status)}>
                            {!r.matchedCompany ? 'Not found' : r.status}
                          </span>
                          {r.flagReason && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', marginTop: '2px' }}>
                              {r.flagReason}
                            </div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'actions',
                      header: 'Edit',
                      isActions: true,
                      align: 'right',
                      render: (r) => (
                        <Button
                          type="button"
                          variant="outline"
                          style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                          onClick={() => openEditRow(r)}
                        >
                          Edit
                        </Button>
                      )
                    }
                  ]}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <Button type="button" variant="outline" onClick={handleClose} disabled={isSaving}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isSaving || tickedValidRows.length === 0}
                    onClick={handleSaveSelected}
                  >
                    {isSaving ? 'Updating...' : `Update selected (${tickedValidRows.length})`}
                  </Button>
                </div>
              </div>
            ) : null}
          </ScreenshotImporter>
        </div>
      </Modal>

      {/* Tiny stacked Edit modal — saving keeps the main table modal open */}
      <Modal
        isOpen={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title={`Edit Price: ${editingRow?.readName || ''}`}
        size="sm"
      >
        <form onSubmit={handleSaveEditRow} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Matched Holding</label>
            <select
              className="sheet-input"
              value={editCompany}
              onChange={(e) => setEditCompany(e.target.value)}
            >
              <option value="">Not found (skip)</option>
              {availableCompanies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Today&apos;s Share Price (₹) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="sheet-input"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              required
            />
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Date</label>
            <input
              type="date"
              className="sheet-input"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
            <Button type="button" variant="outline" onClick={() => setEditingRow(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
