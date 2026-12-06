import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import type { AccountWithDerived } from '../../features/ipo-tracker/types/ipo.types';
import { formatRupees } from '../../features/ipo-tracker/utils/formatIpo';

interface CrDrReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (accountId: string, showAdjustments: boolean) => Promise<void>;
  isSending?: boolean;
}

export const CrDrReportModal: React.FC<CrDrReportModalProps> = ({
  isOpen,
  onClose,
  onSend,
  isSending = false
}) => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showAdjustments, setShowAdjustments] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    setShowAdjustments(false);
    ipoService
      .getAccounts()
      .then(setAccounts)
      .catch(() => setAccounts([]))
      .finally(() => setIsLoading(false));
  }, [isOpen]);

  const handleSelectAccount = async (accountId: string) => {
    await onSend(accountId, showAdjustments);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Email Cr/Dr Report — Select Account">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-on-surface-variant)' }}>
          Click an account below to email its Credit / Debit statement from the 1st of this month up to today, including opening and closing balances.
        </p>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <input
            type="checkbox"
            checked={showAdjustments}
            onChange={(e) => setShowAdjustments(e.target.checked)}
          />
          <span>Show adjustments (include individual return lines in PDF)</span>
        </label>

        {isLoading ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
            Loading accounts...
          </div>
        ) : accounts.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
            No accounts found. Create an account in the IPO Tracker section first.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {accounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={isSending}
                onClick={() => handleSelectAccount(acc.id)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  width: '100%',
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px solid var(--color-outline-variant)',
                  background: 'var(--color-surface-container)',
                  color: 'var(--color-on-surface)',
                  cursor: isSending ? 'wait' : 'pointer',
                  textAlign: 'left'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{acc.nickname}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-variant)' }}>
                    {acc.brokerName}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, fontFamily: 'var(--font-family-display)' }}>
                    {formatRupees(acc.balance)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                    {isSending ? 'Sending...' : 'Send Report →'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSending}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
};

