import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface SellRow {
  id: string;
  quantity: string;
  saleDate: string;
  sellPrice: string;
}

interface PreviousTradingDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountId: string;
  accountName: string;
  onSuccess: () => void;
}

const getTodayIst = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

const makeSellRow = (): SellRow => ({
  id: `sell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  quantity: '',
  saleDate: '',
  sellPrice: ''
});

export const PreviousTradingDataModal: React.FC<PreviousTradingDataModalProps> = ({
  isOpen,
  onClose,
  accountId,
  accountName,
  onSuccess
}) => {
  const todayIst = getTodayIst();

  const [stockName, setStockName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState<'NSE' | 'BSE' | ''>('');
  const [buyDate, setBuyDate] = useState('');
  const [buyQty, setBuyQty] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [status, setStatus] = useState<'holding' | 'sold'>('holding');
  const [sellRows, setSellRows] = useState<SellRow[]>([makeSellRow()]);
  const [currentPrice, setCurrentPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStockName('');
    setSymbol('');
    setExchange('');
    setBuyDate('');
    setBuyQty('');
    setBuyPrice('');
    setStatus('holding');
    setSellRows([makeSellRow()]);
    setCurrentPrice('');
    setNotes('');
  }, [isOpen]);

  const parsedBuyQty = Math.max(0, parseInt(buyQty, 10) || 0);

  const totalSoldQty = useMemo(
    () =>
      sellRows.reduce((sum, r) => {
        const q = parseInt(r.quantity, 10);
        return sum + (Number.isFinite(q) && q > 0 ? q : 0);
      }, 0),
    [sellRows]
  );

  const holdingQty = Math.max(0, parsedBuyQty - totalSoldQty);
  const isOversold = parsedBuyQty > 0 && totalSoldQty > parsedBuyQty;

  const filledSells = useMemo(
    () =>
      sellRows.filter(
        (r) =>
          r.quantity.trim() !== '' ||
          r.saleDate.trim() !== '' ||
          r.sellPrice.trim() !== ''
      ),
    [sellRows]
  );

  // Preview date range that TejHQ will fetch
  const previewRange = useMemo(() => {
    if (!buyDate) return null;
    if (holdingQty === 0 && filledSells.length > 0) {
      const validDates = filledSells.map((s) => s.saleDate).filter(Boolean).sort();
      if (validDates.length > 0) {
        const lastSell = validDates[validDates.length - 1];
        const [y, m, d] = lastSell.split('-').map(Number);
        const prevDay = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
        return { from: buyDate, to: prevDay, note: 'last sell date - 1 day' };
      }
    }
    return { from: buyDate, to: todayIst, note: 'today (IST)' };
  }, [buyDate, holdingQty, filledSells, todayIst]);

  const handleAddSellRow = () => {
    setSellRows((prev) => [...prev, makeSellRow()]);
  };

  const handleRemoveSellRow = (id: string) => {
    setSellRows((prev) => (prev.length === 1 ? [makeSellRow()] : prev.filter((r) => r.id !== id)));
  };

  const handleUpdateSellRow = (id: string, field: keyof Omit<SellRow, 'id'>, value: string) => {
    setSellRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanName = stockName.trim();
    const cleanSymbol = symbol.trim().toUpperCase();
    const buyQtyNum = parseInt(buyQty, 10);
    const buyPriceNum = Number(buyPrice);

    if (!cleanName) {
      toast.error('Company name is required');
      return;
    }
    if (!cleanSymbol || !/^[A-Z0-9][A-Z0-9._&-]{0,24}$/.test(cleanSymbol)) {
      toast.error('Enter a valid official Stock Symbol (e.g. AONESTEELS, RELIANCE)');
      return;
    }
    if (exchange !== 'NSE' && exchange !== 'BSE') {
      toast.error('Please select a Stock Exchange (NSE or BSE)');
      return;
    }
    if (!buyDate || buyDate > todayIst) {
      toast.error('Enter a valid Buy Date (not in the future)');
      return;
    }
    if (!Number.isInteger(buyQtyNum) || buyQtyNum < 1) {
      toast.error('Buy quantity must be a positive integer');
      return;
    }
    if (!Number.isFinite(buyPriceNum) || buyPriceNum < 0) {
      toast.error('Enter a valid non-negative Buy Price');
      return;
    }
    if (isOversold) {
      toast.error(`Total sell quantity (${totalSoldQty}) cannot exceed buy quantity (${buyQtyNum})`);
      return;
    }

    const sellsPayload: { quantity: number; saleDate: string; sellPrice: number }[] = [];
    for (let i = 0; i < filledSells.length; i += 1) {
      const s = filledSells[i];
      const sq = parseInt(s.quantity, 10);
      const sp = Number(s.sellPrice);
      if (!Number.isInteger(sq) || sq < 1) {
        toast.error(`Sell row ${i + 1}: enter a valid sell quantity`);
        return;
      }
      if (!s.saleDate || s.saleDate > todayIst) {
        toast.error(`Sell row ${i + 1}: enter a valid sell date`);
        return;
      }
      if (s.saleDate < buyDate) {
        toast.error(`Sell row ${i + 1}: sell date cannot be before buy date`);
        return;
      }
      if (!Number.isFinite(sp) || sp <= 0) {
        toast.error(`Sell row ${i + 1}: enter a valid sell price (> 0)`);
        return;
      }
      sellsPayload.push({ quantity: sq, saleDate: s.saleDate, sellPrice: sp });
    }

    if (currentPrice.trim() !== '') {
      const cp = Number(currentPrice);
      if (!Number.isFinite(cp) || cp < 0) {
        toast.error('Current price must be 0 or greater');
        return;
      }
    }

    setIsSaving(true);
    try {
      const res = await ipoService.addPreviousTradingData(accountId, {
        stockName: cleanName,
        symbol: cleanSymbol,
        exchange,
        buyDate,
        buyQty: buyQtyNum,
        buyPrice: buyPriceNum,
        status: holdingQty === 0 ? 'sold' : status,
        sells: sellsPayload,
        currentPrice: currentPrice.trim() !== '' ? Number(currentPrice) : undefined,
        notes: notes.trim()
      });

      const priceInfo =
        res.priceSync.savedCount > 0
          ? ` • ${res.priceSync.savedCount} historical price(s) synced (${res.priceSync.fromDate} → ${res.priceSync.toDate})`
          : res.priceSync.error
            ? ` • Price sync skipped: ${res.priceSync.error}`
            : '';
      toast.success(
        `Saved ${res.stockName} (${res.salesCreatedCount} sale(s), ${res.holdingQty} holding)${priceInfo}`,
        { duration: 6000 }
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save previous trading data');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Add Previous Trading Data — ${accountName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="sheet-field">
          <label className="sheet-label">Company Name *</label>
          <input
            type="text"
            className="sheet-input"
            value={stockName}
            onChange={(e) => setStockName(e.target.value)}
            placeholder="e.g. A-One Steels India Limited"
            required
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Stock Symbol *</label>
            <input
              type="text"
              className="sheet-input"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder="e.g. AONESTEELS, RELIANCE"
              required
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Stock Exchange *</label>
            <select
              className="sheet-input"
              value={exchange}
              onChange={(e) => setExchange(e.target.value as 'NSE' | 'BSE' | '')}
              required
            >
              <option value="">Select exchange</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Buy Date *</label>
            <input
              type="date"
              className="sheet-input"
              max={todayIst}
              value={buyDate}
              onChange={(e) => setBuyDate(e.target.value)}
              required
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Buy Qty *</label>
            <input
              type="number"
              min="1"
              step="1"
              className="sheet-input"
              value={buyQty}
              onChange={(e) => setBuyQty(e.target.value)}
              placeholder="e.g. 100"
              required
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Buy Price (₹) *</label>
            <input
              type="number"
              min="0"
              step="any"
              className="sheet-input"
              value={buyPrice}
              onChange={(e) => setBuyPrice(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Status</label>
            <select
              className="sheet-input"
              value={holdingQty === 0 && parsedBuyQty > 0 ? 'sold' : status}
              onChange={(e) => setStatus(e.target.value as 'holding' | 'sold')}
              disabled={holdingQty === 0 && parsedBuyQty > 0}
            >
              <option value="holding">Holding</option>
              <option value="sold">Sold</option>
            </select>
          </div>
        </div>

        {/* Multiple Sell Entries */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-outline-variant)',
            background: 'var(--color-surface-container-low)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Sell Entries (Optional — Multiple Supported)</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-variant)' }}>
                Leave blank if you haven&apos;t sold any shares yet.
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              icon="add"
              style={{ padding: '4px 10px', fontSize: '0.78rem' }}
              onClick={handleAddSellRow}
            >
              Add Sell Row
            </Button>
          </div>

          {sellRows.map((row, idx) => (
            <div
              key={row.id}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1.2fr 1fr auto',
                gap: '0.6rem',
                alignItems: 'end'
              }}
            >
              <div className="sheet-field" style={{ margin: 0 }}>
                <label className="sheet-label" style={{ fontSize: '0.72rem' }}>
                  Sell Qty #{idx + 1}
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className="sheet-input"
                  value={row.quantity}
                  onChange={(e) => handleUpdateSellRow(row.id, 'quantity', e.target.value)}
                  placeholder="Qty"
                />
              </div>
              <div className="sheet-field" style={{ margin: 0 }}>
                <label className="sheet-label" style={{ fontSize: '0.72rem' }}>
                  Sell Date
                </label>
                <input
                  type="date"
                  className="sheet-input"
                  max={todayIst}
                  value={row.saleDate}
                  onChange={(e) => handleUpdateSellRow(row.id, 'saleDate', e.target.value)}
                />
              </div>
              <div className="sheet-field" style={{ margin: 0 }}>
                <label className="sheet-label" style={{ fontSize: '0.72rem' }}>
                  Sell Price (₹)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  className="sheet-input"
                  value={row.sellPrice}
                  onChange={(e) => handleUpdateSellRow(row.id, 'sellPrice', e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <button
                type="button"
                className="header-logout-btn"
                onClick={() => handleRemoveSellRow(row.id)}
                title="Remove sell row"
                style={{ height: '42px', padding: '0 8px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-error)' }}>
                  delete
                </span>
              </button>
            </div>
          ))}

          {isOversold && (
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-error)' }}>
              Total sell quantity ({totalSoldQty}) exceeds buy quantity ({parsedBuyQty}).
            </div>
          )}
        </div>

        {/* Summary: Holding Qty & Current Price */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="sheet-field">
            <label className="sheet-label">Holding Qty (Auto)</label>
            <input
              type="text"
              className="sheet-input"
              value={parsedBuyQty > 0 ? `${holdingQty} share(s)` : '0'}
              readOnly
              style={{ opacity: 0.85, fontWeight: 700 }}
            />
          </div>
          <div className="sheet-field">
            <label className="sheet-label">Current Price (₹) — Optional</label>
            <input
              type="number"
              min="0"
              step="any"
              className="sheet-input"
              value={currentPrice}
              onChange={(e) => setCurrentPrice(e.target.value)}
              placeholder="Auto-fetched from TejHQ if blank"
            />
          </div>
        </div>

        {previewRange && (
          <div
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-surface-container)',
              fontSize: '0.78rem',
              color: 'var(--color-on-surface-variant)'
            }}
          >
            TejHQ historical closing prices will be fetched from{' '}
            <strong>{previewRange.from}</strong> to <strong>{previewRange.to}</strong> ({previewRange.note})
            {parsedBuyQty > 0 && Number(buyPrice) >= 0
              ? ` • Invested: ${formatRupees(parsedBuyQty * Number(buyPrice || 0))}`
              : ''}
          </div>
        )}

        <div className="sheet-field">
          <label className="sheet-label">Notes (Optional)</label>
          <input
            type="text"
            className="sheet-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Historical delivery trade"
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving || isOversold}>
            {isSaving ? 'Saving & Fetching Prices...' : 'Save & Fetch History'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
