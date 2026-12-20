import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { StockHolding, StockSale } from '../types/ipo.types';
import { formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface SellSharesModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountId: string;
  accountName: string;
  companyName: string;
  lots: StockHolding[];
  editingSale?: StockSale | null;
  onSuccess: () => void;
}

const getTodayIstStr = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

export const SellSharesModal: React.FC<SellSharesModalProps> = ({
  isOpen,
  onClose,
  accountId,
  accountName,
  companyName,
  lots,
  editingSale = null,
  onSuccess
}) => {
  const todayIst = getTodayIstStr();
  const isEdit = Boolean(editingSale);

  const sortedLots = useMemo(() => {
    return [...lots].sort((a, b) => {
      const da = (a.purchaseDate || a.createdAt || '').slice(0, 10);
      const db = (b.purchaseDate || b.createdAt || '').slice(0, 10);
      return da.localeCompare(db);
    });
  }, [lots]);

  const maxAvailableShares = useMemo(() => {
    const activeQty = sortedLots.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
    return isEdit && editingSale ? activeQty + editingSale.sharesSold : activeQty;
  }, [sortedLots, isEdit, editingSale]);

  const [sharesSold, setSharesSold] = useState('1');
  const [sellPrice, setSellPrice] = useState('');
  const [saleDate, setSaleDate] = useState(todayIst);
  const [totalCharges, setTotalCharges] = useState('0');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [brokerage, setBrokerage] = useState('0');
  const [stt, setStt] = useState('0');
  const [dpCharges, setDpCharges] = useState('0');
  const [exchangeCharges, setExchangeCharges] = useState('0');
  const [tax, setTax] = useState('0');
  const [netMode, setNetMode] = useState(false);
  const [netAmountInput, setNetAmountInput] = useState('');
  const [allocationMethod, setAllocationMethod] = useState<'fifo' | 'specific'>('fifo');
  const [specificQtys, setSpecificQtys] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingSale) {
      setSharesSold(String(editingSale.sharesSold));
      setSellPrice(String(editingSale.sellPrice));
      setSaleDate(editingSale.saleDate || todayIst);
      setTotalCharges(String(editingSale.totalCharges ?? 0));
      const bd = editingSale.chargesBreakdown || {
        brokerage: 0,
        stt: 0,
        dpCharges: 0,
        exchangeCharges: 0,
        tax: 0
      };
      setBrokerage(String(bd.brokerage || 0));
      setStt(String(bd.stt || 0));
      setDpCharges(String(bd.dpCharges || 0));
      setExchangeCharges(String(bd.exchangeCharges || 0));
      setTax(String(bd.tax || 0));
      setShowBreakdown(
        (bd.brokerage || 0) + (bd.stt || 0) + (bd.dpCharges || 0) + (bd.exchangeCharges || 0) + (bd.tax || 0) > 0
      );
      setNetMode(false);
      setNetAmountInput(String(editingSale.netReceivable));
      setAllocationMethod(editingSale.allocationMethod || 'fifo');
      setSpecificQtys({});
      setNotes(editingSale.notes || '');
    } else {
      setSharesSold(String(Math.min(maxAvailableShares, sortedLots[0]?.quantity || 1) || 1));
      const lastPrice = sortedLots[0]?.currentPrice ? String(sortedLots[0].currentPrice) : '';
      setSellPrice(lastPrice);
      setSaleDate(todayIst);
      setTotalCharges('0');
      setBrokerage('0');
      setStt('0');
      setDpCharges('0');
      setExchangeCharges('0');
      setTax('0');
      setShowBreakdown(false);
      setNetMode(false);
      setNetAmountInput('');
      setAllocationMethod('fifo');
      setSpecificQtys({});
      setNotes('');
    }
  }, [isOpen, editingSale, maxAvailableShares, sortedLots, todayIst]);

  const breakdownSum = useMemo(() => {
    return (
      (Number(brokerage) || 0) +
      (Number(stt) || 0) +
      (Number(dpCharges) || 0) +
      (Number(exchangeCharges) || 0) +
      (Number(tax) || 0)
    );
  }, [brokerage, stt, dpCharges, exchangeCharges, tax]);

  const preview = useMemo(() => {
    const qty = Math.max(0, Math.floor(Number(sharesSold) || 0));
    const price = Math.max(0, Number(sellPrice) || 0);
    const gross = Math.round(qty * price * 100) / 100;

    let charges = 0;
    let net = gross;
    if (netMode && netAmountInput !== '') {
      net = Math.max(0, Number(netAmountInput) || 0);
      charges = Math.round((gross - net) * 100) / 100;
    } else {
      charges = showBreakdown && breakdownSum > 0 ? Math.round(breakdownSum * 100) / 100 : Math.max(0, Number(totalCharges) || 0);
      net = Math.round((gross - charges) * 100) / 100;
    }

    // Estimate cost & holding days via FIFO or specific
    let cost = 0;
    let weightedDays = 0;
    if (isEdit && editingSale && qty === editingSale.sharesSold) {
      cost = editingSale.costOfShares;
      weightedDays = editingSale.holdingDays;
    } else if (allocationMethod === 'specific' && sortedLots.length > 1) {
      let totalPicked = 0;
      for (const lot of sortedLots) {
        const take = Math.max(0, Math.floor(Number(specificQtys[lot.id]) || 0));
        if (take > 0) {
          const lotQty = Number(lot.quantity) || 1;
          const lotInv = Number(lot.investedAmount ?? lotQty * lot.buyPrice);
          cost += take === lotQty ? lotInv : Math.round(((lotInv * take) / lotQty) * 100) / 100;
          const pDate = (lot.purchaseDate || lot.createdAt || todayIst).slice(0, 10);
          const days = Math.max(0, Math.round((new Date(saleDate).getTime() - new Date(pDate).getTime()) / 86400000));
          weightedDays += days * take;
          totalPicked += take;
        }
      }
      weightedDays = totalPicked > 0 ? Math.round(weightedDays / totalPicked) : 0;
    } else {
      let rem = qty;
      for (const lot of sortedLots) {
        if (rem <= 0) break;
        const lotQty = Number(lot.quantity) || 0;
        const take = Math.min(rem, lotQty);
        if (take > 0) {
          const lotInv = Number(lot.investedAmount ?? lotQty * lot.buyPrice);
          cost += take === lotQty ? lotInv : Math.round(((lotInv * take) / lotQty) * 100) / 100;
          const pDate = (lot.purchaseDate || lot.createdAt || todayIst).slice(0, 10);
          const days = Math.max(0, Math.round((new Date(saleDate).getTime() - new Date(pDate).getTime()) / 86400000));
          weightedDays += days * take;
          rem -= take;
        }
      }
      weightedDays = qty > 0 ? Math.round(weightedDays / qty) : 0;
    }

    cost = Math.round(cost * 100) / 100;
    const profit = Math.round((net - cost) * 100) / 100;
    const profitPct = cost > 0 ? (profit / cost) * 100 : 0;

    return { gross, charges, net, cost, profit, profitPct, holdingDays: weightedDays };
  }, [
    sharesSold,
    sellPrice,
    netMode,
    netAmountInput,
    showBreakdown,
    breakdownSum,
    totalCharges,
    isEdit,
    editingSale,
    allocationMethod,
    sortedLots,
    specificQtys,
    saleDate,
    todayIst
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const qty = Number(sharesSold);
    const price = Number(sellPrice);

    if (!Number.isInteger(qty) || qty < 1 || qty > maxAvailableShares) {
      setErrorMsg(`Shares to sell must be an integer between 1 and ${maxAvailableShares}`);
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setErrorMsg('Sell price must be greater than 0');
      return;
    }
    if (preview.charges < 0 || preview.charges > preview.gross) {
      setErrorMsg('Charges must be between 0 and gross sold value');
      return;
    }
    if (saleDate > todayIst) {
      setErrorMsg('Sale date cannot be in the future');
      return;
    }

    const specificAllocations =
      allocationMethod === 'specific'
        ? sortedLots
            .map((l) => ({ holdingId: l.id, quantity: Math.floor(Number(specificQtys[l.id]) || 0) }))
            .filter((x) => x.quantity > 0)
        : undefined;

    if (allocationMethod === 'specific' && sortedLots.length > 1) {
      const sum = (specificAllocations || []).reduce((s, x) => s + x.quantity, 0);
      if (sum !== qty) {
        setErrorMsg(`Selected purchase quantities (${sum}) must equal shares to sell (${qty})`);
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload = {
        accountId,
        companyName,
        sharesSold: qty,
        sellPrice: price,
        saleDate,
        totalCharges: preview.charges,
        chargesBreakdown: showBreakdown
          ? {
              brokerage: Number(brokerage) || 0,
              stt: Number(stt) || 0,
              dpCharges: Number(dpCharges) || 0,
              exchangeCharges: Number(exchangeCharges) || 0,
              tax: Number(tax) || 0
            }
          : undefined,
        netAmountReceived: netMode && netAmountInput !== '' ? Number(netAmountInput) : undefined,
        allocationMethod,
        specificAllocations,
        notes
      };

      const res = isEdit && editingSale
        ? await ipoService.editStockSale(editingSale.id, payload)
        : await ipoService.createStockSale(payload);

      if (res.warnings?.length) {
        res.warnings.forEach((w) => toast(w, { icon: '⚠️' }));
      }
      toast.success(
        isEdit
          ? 'Sale updated!'
          : `Sold ${qty} ${companyName} shares. ₹${preview.net.toLocaleString('en-IN')} added to Pending Proceeds.`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save sale');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Sale: ${companyName}` : `Sell Shares: ${companyName}`}
      size="wide"
    >
      <form onSubmit={handleSubmit} className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            padding: '0.75rem 1rem',
            background: 'var(--color-surface-container-low)',
            borderRadius: '10px',
            border: '1px solid var(--color-outline-variant)'
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Account
            </div>
            <div style={{ fontWeight: 700 }}>{accountName}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Shares Held
            </div>
            <div style={{ fontWeight: 800, color: 'var(--color-primary)' }}>{maxAvailableShares}</div>
          </div>
        </div>

        {errorMsg && (
          <div
            style={{
              padding: '0.65rem 0.9rem',
              borderRadius: '8px',
              background: 'rgba(220, 38, 38, 0.1)',
              color: 'var(--color-error)',
              fontSize: '0.85rem',
              fontWeight: 600
            }}
          >
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
          <div className="sheet-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="sheet-label">Shares to Sell *</label>
              <button
                type="button"
                onClick={() => setSharesSold(String(maxAvailableShares))}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                Sell all ({maxAvailableShares})
              </button>
            </div>
            <input
              type="number"
              min="1"
              max={maxAvailableShares}
              step="1"
              className="sheet-input"
              value={sharesSold}
              onChange={(e) => setSharesSold(e.target.value)}
              required
            />
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Sell Price / Share (₹) *</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="sheet-input"
              placeholder="e.g. 120"
              value={sellPrice}
              onChange={(e) => setSellPrice(e.target.value)}
              required
            />
          </div>

          <div className="sheet-field">
            <label className="sheet-label">Sell Date *</label>
            <input
              type="date"
              max={todayIst}
              className="sheet-input"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Charges vs Direct Net Amount */}
        <div
          style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '10px',
            border: '1px solid var(--color-outline-variant)',
            background: 'var(--color-surface)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={netMode}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setNetMode(checked);
                  if (checked) setNetAmountInput(String(preview.net));
                }}
              />
              Enter Net Amount Received directly (broker payout)
            </label>
            {!netMode && (
              <button
                type="button"
                onClick={() => setShowBreakdown((v) => !v)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                {showBreakdown ? 'Hide charges breakdown' : '+ Charges breakdown'}
              </button>
            )}
          </div>

          {netMode ? (
            <div className="sheet-field">
              <label className="sheet-label">Net Amount Received (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="sheet-input"
                value={netAmountInput}
                onChange={(e) => setNetAmountInput(e.target.value)}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)' }}>
                Auto-calculated charges &amp; tax: {formatRupees(preview.charges)}
              </span>
            </div>
          ) : !showBreakdown ? (
            <div className="sheet-field">
              <label className="sheet-label">Total Charges &amp; Tax (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="sheet-input"
                value={totalCharges}
                onChange={(e) => setTotalCharges(e.target.value)}
              />
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.6rem' }}>
              <div className="sheet-field">
                <label className="sheet-label">Brokerage</label>
                <input type="number" min="0" step="0.01" className="sheet-input" value={brokerage} onChange={(e) => setBrokerage(e.target.value)} />
              </div>
              <div className="sheet-field">
                <label className="sheet-label">STT</label>
                <input type="number" min="0" step="0.01" className="sheet-input" value={stt} onChange={(e) => setStt(e.target.value)} />
              </div>
              <div className="sheet-field">
                <label className="sheet-label">DP Charges</label>
                <input type="number" min="0" step="0.01" className="sheet-input" value={dpCharges} onChange={(e) => setDpCharges(e.target.value)} />
              </div>
              <div className="sheet-field">
                <label className="sheet-label">Exchange/Other</label>
                <input type="number" min="0" step="0.01" className="sheet-input" value={exchangeCharges} onChange={(e) => setExchangeCharges(e.target.value)} />
              </div>
              <div className="sheet-field">
                <label className="sheet-label">Tax (GST/Stamp)</label>
                <input type="number" min="0" step="0.01" className="sheet-input" value={tax} onChange={(e) => setTax(e.target.value)} />
              </div>
            </div>
          )}
        </div>

        {/* Lot Allocation Method (if multiple active purchases) */}
        {sortedLots.length > 1 && (
          <div style={{ padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--color-outline-variant)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Purchase Lot Selection</span>
              <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="allocMethod"
                    checked={allocationMethod === 'fifo'}
                    onChange={() => setAllocationMethod('fifo')}
                  />
                  FIFO (oldest first)
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="allocMethod"
                    checked={allocationMethod === 'specific'}
                    onChange={() => setAllocationMethod('specific')}
                  />
                  Specific purchase(s)
                </label>
              </div>
            </div>
            {allocationMethod === 'specific' && (
              <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {sortedLots.map((lot) => (
                  <div
                    key={lot.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      fontSize: '0.8rem',
                      padding: '0.4rem 0.6rem',
                      background: 'var(--color-surface-container-low)',
                      borderRadius: '6px'
                    }}
                  >
                    <span>
                      {(lot.purchaseDate || lot.createdAt || '').slice(0, 10)} • {lot.quantity} sh @ {formatRupees(lot.buyPrice)}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={lot.quantity}
                      step="1"
                      className="sheet-input"
                      style={{ width: '75px', padding: '4px 8px' }}
                      value={specificQtys[lot.id] || '0'}
                      onChange={(e) => setSpecificQtys((prev) => ({ ...prev, [lot.id]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Preview */}
        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '10px',
            background: 'var(--color-surface-container-low)',
            border: '1px solid var(--color-outline-variant)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: '0.65rem'
          }}
        >
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>GROSS VALUE</div>
            <div style={{ fontWeight: 700 }}>{formatRupees(preview.gross)}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>CHARGES &amp; TAX</div>
            <div style={{ fontWeight: 700 }}>{formatRupees(preview.charges)}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>NET RECEIVABLE</div>
            <div style={{ fontWeight: 800, color: 'var(--color-primary)' }}>{formatRupees(preview.net)}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>COST OF SHARES</div>
            <div style={{ fontWeight: 700 }}>{formatRupees(preview.cost)}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>REALISED P/L</div>
            <div
              style={{
                fontWeight: 800,
                color: preview.profit >= 0 ? 'var(--color-secondary)' : 'var(--color-error)'
              }}
            >
              {preview.profit >= 0 ? '+' : ''}
              {formatRupees(preview.profit)} ({preview.profitPct >= 0 ? '+' : ''}
              {preview.profitPct.toFixed(1)}%)
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>HOLDING DAYS</div>
            <div style={{ fontWeight: 700 }}>
              {preview.holdingDays}d{' '}
              <span style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)' }}>
                ({preview.holdingDays >= 365 ? 'Long term' : 'Short term'})
              </span>
            </div>
          </div>
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Notes (Optional)</label>
          <input
            type="text"
            className="sheet-input"
            placeholder="e.g. Partial profit booking"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-muted)' }}>
          Note: Selling moves shares to <strong>Sold Shares &amp; Proceeds (Pending)</strong>. Your bank balance only updates when you click <strong>Withdraw money</strong>.
        </div>

        <div className="sheet-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving}>
            {isSaving ? 'Saving...' : isEdit ? 'Save Changes' : 'Confirm Sell'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
