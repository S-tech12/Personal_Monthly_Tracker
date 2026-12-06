import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import type { Expense, WithdrawalReturn } from '../../types/expense.types';
import { formatAmountWithCurrency } from '../../utils/formatCurrency';

interface ReturnUnusedMoneyModalProps {
  isOpen: boolean;
  withdrawal: Expense | null;
  editingReturn?: WithdrawalReturn | null;
  onClose: () => void;
  onSubmit: (payload: { amount: number; date: string; note?: string }) => Promise<void>;
  isSaving?: boolean;
}

export const ReturnUnusedMoneyModal: React.FC<ReturnUnusedMoneyModalProps> = ({
  isOpen,
  withdrawal,
  editingReturn = null,
  onClose,
  onSubmit,
  isSaving = false
}) => {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingReturn) {
      setAmount(String(editingReturn.amount));
      setDate(
        editingReturn.date
          ? new Date(editingReturn.date).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setNote(editingReturn.note || '');
    } else {
      setAmount('');
      setDate(new Date().toISOString().slice(0, 10));
      setNote('');
    }
    setError(null);
  }, [isOpen, editingReturn]);

  if (!withdrawal) return null;

  const summary = withdrawal.withdrawalSummary;
  const withdrawnAmount = summary?.withdrawnAmount ?? withdrawal.amount;
  const returnedAmount = summary?.returnedAmount ?? 0;
  const returnableAmount = summary?.returnableAmount ?? withdrawnAmount;
  const purposeBalance = summary?.purposeAccountBalance ?? 0;
  const purposeName = summary?.purposeAccountName || 'Cupboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }
    if (!date) {
      setError('Please select a date.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        amount: numAmount,
        date,
        note: note.trim() || undefined
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save return');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingReturn ? 'Edit Return Adjustment' : 'Return Unused Money'}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Withdrawal summary at top */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.65rem',
            padding: '0.85rem',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--color-surface-container)',
            border: '1px solid var(--color-outline-variant)',
            fontSize: '0.85rem'
          }}
        >
          <div>
            <div style={{ color: 'var(--color-on-surface-variant)', fontSize: '0.75rem' }}>Withdrawn Amount</div>
            <div style={{ fontWeight: 700 }}>{formatAmountWithCurrency(withdrawnAmount, withdrawal.currency)}</div>
          </div>
          <div>
            <div style={{ color: 'var(--color-on-surface-variant)', fontSize: '0.75rem' }}>Already Returned</div>
            <div style={{ fontWeight: 700 }}>{formatAmountWithCurrency(returnedAmount, withdrawal.currency)}</div>
          </div>
          <div>
            <div style={{ color: 'var(--color-on-surface-variant)', fontSize: '0.75rem' }}>Returnable Amount</div>
            <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
              {formatAmountWithCurrency(returnableAmount, withdrawal.currency)}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--color-on-surface-variant)', fontSize: '0.75rem' }}>
              {purposeName} Balance
            </div>
            <div style={{ fontWeight: 700, color: 'var(--color-secondary)' }}>
              {formatAmountWithCurrency(purposeBalance, withdrawal.currency)}
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--color-error) 14%, transparent)',
              color: 'var(--color-error)',
              fontSize: '0.85rem',
              fontWeight: 600
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-group-field">
            <label htmlFor="return-amount" className="form-field-label">
              Amount *
            </label>
            <input
              id="return-amount"
              type="number"
              min="0.01"
              step="any"
              className="form-field-input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>

          <div className="form-group-field">
            <label htmlFor="return-date" className="form-field-label">
              Date *
            </label>
            <input
              id="return-date"
              type="date"
              className="form-field-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div className="form-group-field">
            <label htmlFor="return-note" className="form-field-label">
              Note (Optional)
            </label>
            <input
              id="return-note"
              type="text"
              className="form-field-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Deposited remaining cash back to bank"
              maxLength={200}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.25rem' }}>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : editingReturn ? 'Update Return' : 'Save Return'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
