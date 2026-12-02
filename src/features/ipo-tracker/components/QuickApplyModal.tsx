import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived, ApplyIpoPayload } from '../types/ipo.types';
import { formatRupees, getTodayDateString, addDaysToDate } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface QuickApplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const QuickApplyModal: React.FC<QuickApplyModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [recentIpos, setRecentIpos] = useState<string[]>([]);
  const [ipoName, setIpoName] = useState('');
  const [lots, setLots] = useState(1);
  const [amountPerAccount, setAmountPerAccount] = useState(15000);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [appliedDate, setAppliedDate] = useState(getTodayDateString());
  const [allotmentDate, setAllotmentDate] = useState(addDaysToDate(getTodayDateString(), 3));
  const [refundDate, setRefundDate] = useState(addDaysToDate(getTodayDateString(), 4));
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Load initial data
  useEffect(() => {
    if (isOpen) {
      loadInitial();
    }
  }, [isOpen]);

  const loadInitial = async () => {
    const accs = await ipoService.getAccounts();
    const suggestions = ipoService.getRecentIpoNames();
    const lastParams = ipoService.getLastAppliedParams();

    setAccounts(accs);
    setRecentIpos(suggestions);
    setLots(lastParams.lots || 1);
    setAmountPerAccount(lastParams.amount || 15000);

    const todayStr = getTodayDateString();
    setAppliedDate(todayStr);
    setAllotmentDate(addDaysToDate(todayStr, 3));
    setRefundDate(addDaysToDate(todayStr, 4));

    // Pre-select accounts that have enough free balance
    const availableAccIds = accs
      .filter((a) => a.freeAmount >= (lastParams.amount || 15000))
      .map((a) => a.id);
    setSelectedAccountIds(availableAccIds);
  };

  // Recalculate allotment & refund dates when applied date changes
  const handleAppliedDateChange = (date: string) => {
    setAppliedDate(date);
    setAllotmentDate(addDaysToDate(date, 3));
    setRefundDate(addDaysToDate(date, 4));
  };

  // Filter autocomplete suggestions
  const filteredSuggestions = useMemo(() => {
    if (!ipoName.trim()) return recentIpos.slice(0, 5);
    return recentIpos
      .filter((name) => name.toLowerCase().includes(ipoName.toLowerCase()))
      .slice(0, 5);
  }, [ipoName, recentIpos]);

  // Toggle account selection
  const toggleAccount = (id: string, freeBalance: number) => {
    if (freeBalance < amountPerAccount && !selectedAccountIds.includes(id)) {
      toast.error('Insufficient free balance in this account');
      return;
    }
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Select all eligible
  const handleSelectAll = () => {
    const eligible = accounts
      .filter((a) => a.freeAmount >= amountPerAccount)
      .map((a) => a.id);
    setSelectedAccountIds(eligible);
  };

  const handleClear = () => {
    setSelectedAccountIds([]);
  };

  const totalBlockedCalculation = selectedAccountIds.length * amountPerAccount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipoName.trim()) {
      toast.error('Please enter the IPO name');
      return;
    }
    if (selectedAccountIds.length === 0) {
      toast.error('Select at least one account');
      return;
    }
    if (amountPerAccount <= 0) {
      toast.error('Please enter a valid amount per application');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: ApplyIpoPayload = {
        ipoName: ipoName.trim(),
        accountIds: selectedAccountIds,
        amountPerAccount,
        lots,
        appliedDate,
        allotmentDate,
        refundDate,
        notes: notes.trim()
      };

      await ipoService.applyIpo(payload);
      toast.success(
        `Applied to ${selectedAccountIds.length} account(s) (${formatRupees(totalBlockedCalculation, 'rs')} blocked)`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit IPO application');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Quick Apply IPO" size="wide">
      <form onSubmit={handleSubmit} className="sheet-form">
        <div className="modal-scroll-content">
          {/* IPO Name with Autocomplete */}
          <div className="sheet-field" style={{ position: 'relative' }}>
            <label className="sheet-label">IPO Name</label>
            <input
              type="text"
              className="sheet-input"
              placeholder="e.g. Tata Capital IPO, Swiggy IPO"
              value={ipoName}
              onChange={(e) => {
                setIpoName(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              required
              autoFocus
            />

            {showSuggestions && filteredSuggestions.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 40,
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-outline-variant)',
                  borderRadius: 'var(--radius-xl)',
                  boxShadow: 'var(--shadow-lg)',
                  marginTop: '4px',
                  overflow: 'hidden'
                }}
              >
                {filteredSuggestions.map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => {
                      setIpoName(item);
                      setShowSuggestions(false);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 14px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--color-outline-muted)',
                      cursor: 'pointer',
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--color-on-surface)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--color-surface-variant)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '6px', color: 'var(--color-primary)' }}>
                      trending_up
                    </span>
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Lots & Amount per application */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Lots (per application)</label>
              <input
                type="number"
                min="1"
                max="50"
                className="sheet-input"
                value={lots}
                onChange={(e) => setLots(parseInt(e.target.value, 10) || 1)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Amount per Application (₹)</label>
              <input
                type="number"
                min="1000"
                step="50"
                className="sheet-input"
                value={amountPerAccount}
                onChange={(e) => setAmountPerAccount(parseFloat(e.target.value) || 0)}
                required
              />
            </div>
          </div>

          {/* Account Selector (Multi-select Chips) */}
          <div className="sheet-field">
            <div className="account-selector-header">
              <label className="sheet-label">Select Accounts</label>
              <div className="quick-links-group">
                <button type="button" className="quick-link-btn" onClick={handleSelectAll}>
                  Select All
                </button>
                <span>•</span>
                <button type="button" className="quick-link-btn" onClick={handleClear}>
                  Clear
                </button>
              </div>
            </div>

            <div className="account-chips-grid">
              {accounts.map((acc) => {
                const isSelected = selectedAccountIds.includes(acc.id);
                const hasInsufficient = acc.freeAmount < amountPerAccount;

                return (
                  <button
                    type="button"
                    key={acc.id}
                    disabled={hasInsufficient && !isSelected}
                    onClick={() => toggleAccount(acc.id, acc.freeAmount)}
                    className={`account-select-chip ${isSelected ? 'selected' : ''}`}
                  >
                    <div className="chip-nick">
                      <span>{acc.nickname}</span>
                      {isSelected && (
                        <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-primary)' }}>
                          check_circle
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                        {acc.brokerName}
                      </span>
                      <span className={hasInsufficient ? 'chip-warn' : 'chip-free'}>
                        Free: {formatRupees(acc.freeAmount)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Summary Callout */}
          <div className="live-summary-callout">
            <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
              info
            </span>
            <span>
              Applying from <strong>{selectedAccountIds.length} account{selectedAccountIds.length === 1 ? '' : 's'}</strong>,
              total blocked <strong>{formatRupees(totalBlockedCalculation, 'rs')}</strong>
            </span>
          </div>

          {/* Dates row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Application Date</label>
              <input
                type="date"
                className="sheet-input"
                value={appliedDate}
                onChange={(e) => handleAppliedDateChange(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Allotment Date</label>
              <input
                type="date"
                className="sheet-input"
                value={allotmentDate}
                onChange={(e) => setAllotmentDate(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Refund Date</label>
              <input
                type="date"
                className="sheet-input"
                value={refundDate}
                onChange={(e) => setRefundDate(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        {/* Permanently Visible Action Buttons */}
        <div className="modal-sticky-footer">
          <Button
            type="button"
            variant="outline"
            style={{ minWidth: '100px' }}
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || selectedAccountIds.length === 0}
            icon="send"
          >
            {isSubmitting ? 'Applying...' : `Apply to ${selectedAccountIds.length} Selected Account${selectedAccountIds.length === 1 ? '' : 's'}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

