import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import type { AccountWithDerived } from '../../features/ipo-tracker/types/ipo.types';
import { getTodayIstDateString } from '../../utils/dateIst';

interface WithdrawMoneyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    amount: number;
    accountId: string;
    purpose: string;
    description: string;
    date: string;
  }) => Promise<void>;
  isSaving?: boolean;
}

const PURPOSE_OPTIONS = [
  { value: 'cupboard', label: 'Cupboard (House Usage)' },
  { value: 'personal', label: 'Personal Expense' },
  { value: 'emergency', label: 'Emergency / Cash Reserve' },
  { value: 'other', label: 'Other' }
];

export const WithdrawMoneyModal: React.FC<WithdrawMoneyModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isSaving = false
}) => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [purpose, setPurpose] = useState('cupboard');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => getTodayIstDateString());
  const [error, setError] = useState<string | null>(null);
  const todayIst = getTodayIstDateString();

  useEffect(() => {
    if (!isOpen) return;
    setAmount('');
    setPurpose('cupboard');
    setDescription('');
    setDate(getTodayIstDateString());
    setError(null);
    ipoService
      .getAccounts()
      .then((list) => {
        setAccounts(list);
        const nonCupboard = list.find((a) => !/^cupboard$/i.test(a.nickname));
        setAccountId(nonCupboard?.id || list[0]?.id || '');
      })
      .catch(() => {
        setAccounts([]);
        setAccountId('');
      });
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!accountId) {
      setError('Please select an account.');
      return;
    }
    if (!purpose) {
      setError('Please select a purpose.');
      return;
    }
    if (!description.trim()) {
      setError('Please enter a description.');
      return;
    }

    setError(null);
    await onSubmit({
      amount: numAmount,
      accountId,
      purpose,
      description: description.trim(),
      date
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Withdraw Money">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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

        <div className="form-group-field">
          <label htmlFor="withdraw-amount" className="form-field-label">
            Amount (₹) *
          </label>
          <input
            id="withdraw-amount"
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
          <label htmlFor="withdraw-account" className="form-field-label">
            Account *
          </label>
          <select
            id="withdraw-account"
            className="form-field-select"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            required
          >
            {accounts.length === 0 ? (
              <option value="">No accounts found</option>
            ) : (
              accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname} ({acc.brokerName}) — Bal: ₹{acc.balance.toLocaleString('en-IN')}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="form-group-field">
          <label htmlFor="withdraw-purpose" className="form-field-label">
            Purpose *
          </label>
          <select
            id="withdraw-purpose"
            className="form-field-select"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            required
          >
            {PURPOSE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {purpose === 'cupboard' && (
            <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-variant)', marginTop: '4px' }}>
              Withdrawn amount will be stored in the <strong>Cupboard</strong> account and recorded as an expense.
            </div>
          )}
        </div>

        <div className="form-group-field">
          <label htmlFor="withdraw-description" className="form-field-label">
            Description *
          </label>
          <input
            id="withdraw-description"
            type="text"
            className="form-field-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. House cash withdrawal for groceries"
            maxLength={100}
            required
          />
        </div>

        <div className="form-group-field">
          <label htmlFor="withdraw-date" className="form-field-label">
            Date *
          </label>
          <input
            id="withdraw-date"
            type="date"
            className="form-field-input"
            value={date}
            max={todayIst}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving || accounts.length === 0}>
            {isSaving ? 'Withdrawing...' : 'Withdraw Money'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
