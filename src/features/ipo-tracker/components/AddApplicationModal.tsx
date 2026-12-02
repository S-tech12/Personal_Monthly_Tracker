import React, { useState, useEffect } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { UpcomingIpo, AccountWithDerived, ApplyIpoPayload } from '../types/ipo.types';
import { formatRupees, formatShortDate, calculateIpoLotValue, getTodayDateString, addDaysToDate } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface AddApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  upcomingIpos?: UpcomingIpo[];
  accounts?: AccountWithDerived[];
}

export const AddApplicationModal: React.FC<AddApplicationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  upcomingIpos: initialUpcoming,
  accounts: initialAccounts
}) => {
  const [upcomingList, setUpcomingList] = useState<UpcomingIpo[]>(initialUpcoming || []);
  const [accountsList, setAccountsList] = useState<AccountWithDerived[]>(initialAccounts || []);
  const [selectedIpoId, setSelectedIpoId] = useState<string>('');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [lots, setLots] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [ipos, accs] = await Promise.all([
        initialUpcoming && initialUpcoming.length > 0 ? Promise.resolve(initialUpcoming) : ipoService.getUpcomingIpos(),
        initialAccounts && initialAccounts.length > 0 ? Promise.resolve(initialAccounts) : ipoService.getAccounts()
      ]);

      setUpcomingList(ipos);
      setAccountsList(accs);

      if (ipos.length > 0) {
        setSelectedIpoId(ipos[0].id);
      }
      setLots(1);
      setSelectedAccountIds([]);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedIpo = upcomingList.find((i) => i.id === selectedIpoId) || upcomingList[0] || null;
  const singleLotValue = selectedIpo ? calculateIpoLotValue(selectedIpo) : 15000;
  const totalValuePerAccount = lots * singleLotValue;
  const totalValueAllAccounts = selectedAccountIds.length * totalValuePerAccount;

  // Toggle account checkbox
  const handleToggleAccount = (accId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
    );
  };

  // Select all accounts with sufficient free balance
  const handleSelectAll = () => {
    const eligible = accountsList
      .filter((acc) => acc.freeAmount >= totalValuePerAccount)
      .map((acc) => acc.id);
    setSelectedAccountIds(eligible);
  };

  const handleClearAll = () => {
    setSelectedAccountIds([]);
  };

  const handleLotsChange = (delta: number) => {
    setLots((prev) => Math.max(1, prev + delta));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedIpo) {
      toast.error('Please select an upcoming IPO');
      return;
    }

    if (selectedAccountIds.length === 0) {
      toast.error('Please select at least one account using the checkboxes');
      return;
    }

    if (lots < 1) {
      toast.error('Lot size must be at least 1');
      return;
    }

    // Verify balances
    for (const accId of selectedAccountIds) {
      const acc = accountsList.find((a) => a.id === accId);
      if (acc && acc.freeAmount < totalValuePerAccount) {
        toast.error(`Insufficient free balance in ${acc.nickname}. Required: ${formatRupees(totalValuePerAccount)}, Available: ${formatRupees(acc.freeAmount)}`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const today = getTodayDateString();
      const allotmentDate = selectedIpo.resultDate || addDaysToDate(today, 3);
      const refundDate = addDaysToDate(allotmentDate, 1);

      const payload: ApplyIpoPayload = {
        ipoName: selectedIpo.companyName,
        accountIds: selectedAccountIds,
        amountPerAccount: totalValuePerAccount,
        lots,
        appliedDate: today,
        allotmentDate,
        refundDate,
        notes: `Applied for ${selectedIpo.companyName} (${lots} lot${lots > 1 ? 's' : ''})`
      };

      await ipoService.applyIpo(payload);

      toast.success(
        `Applied to ${selectedIpo.companyName}! ${formatRupees(totalValueAllAccounts)} blocked across ${selectedAccountIds.length} account(s).`,
        { duration: 5000, icon: '🔒' }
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
    <Modal isOpen={isOpen} onClose={onClose} title="Add Application in IPO" size="wide">
      <form onSubmit={handleSubmit} className="sheet-form">
        <div className="modal-scroll-content">
          {isLoading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
              Loading upcoming IPOs and accounts...
            </div>
          ) : (
            <>
              {/* Row 1: Select Upcoming IPO */}
              <div className="sheet-field">
                <label className="sheet-label">
                  Select Upcoming IPO *
                  <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--color-primary)', marginLeft: '8px' }}>
                    (Showing active upcoming pipeline)
                  </span>
                </label>
                {upcomingList.length === 0 ? (
                  <div style={{ padding: '0.85rem', background: 'var(--color-surface-container)', borderRadius: 'var(--radius-lg)', color: 'var(--color-error)', fontSize: '13px' }}>
                    No upcoming IPOs found. Please add an upcoming IPO first using the &quot;+ Add Upcoming IPO&quot; button.
                  </div>
                ) : (
                  <select
                    className="sheet-input"
                    value={selectedIpoId}
                    onChange={(e) => setSelectedIpoId(e.target.value)}
                    required
                  >
                    {upcomingList.map((ipo) => (
                      <option key={ipo.id} value={ipo.id}>
                        {ipo.companyName} — Price: {ipo.priceBand} ({ipo.shares} shares/lot)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Row 2: Lot Size and Dynamic Total Value Breakdown (Side by Side) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', alignItems: 'start' }}>
                {/* Left: Lot Size Stepper */}
                <div className="sheet-field">
                  <label className="sheet-label">Lot Size (Default 1 Lot)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="header-logout-btn"
                      style={{ width: '42px', height: '42px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-outline-variant)', fontSize: '18px', fontWeight: 800 }}
                      onClick={() => handleLotsChange(-1)}
                      disabled={lots <= 1}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="1"
                      className="sheet-input"
                      style={{ textAlign: 'center', fontSize: '16px', fontWeight: 800, width: '100px', margin: 0 }}
                      value={lots}
                      onChange={(e) => setLots(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      required
                    />
                    <button
                      type="button"
                      className="header-logout-btn"
                      style={{ width: '42px', height: '42px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-outline-variant)', fontSize: '18px', fontWeight: 800 }}
                      onClick={() => handleLotsChange(1)}
                    >
                      +
                    </button>
                    <span style={{ fontSize: '13px', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>
                      Lot{lots > 1 ? 's' : ''} ({lots * (selectedIpo?.shares || 1)} Shares)
                    </span>
                  </div>
                </div>

                {/* Right: Total Value Calculation (Dynamic from Upcoming IPO Object) */}
                <div
                  style={{
                    background: 'var(--color-surface-container)',
                    border: '1px solid var(--color-outline-variant)',
                    borderRadius: 'var(--radius-xl)',
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 800, color: 'var(--color-on-surface-variant)' }}>
                      Total Value Per Account
                    </span>
                    <strong style={{ fontSize: '18px', fontFamily: 'var(--font-family-display)', color: 'var(--color-primary)' }}>
                      {formatRupees(totalValuePerAccount)}
                    </strong>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)' }}>
                    Calculated from cut-off price &times; {selectedIpo?.shares || 1} shares &times; {lots} lot{lots > 1 ? 's' : ''}
                  </div>
                </div>
              </div>

              {/* Row 3: Account Selection (Multiple Checkboxes) */}
              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label className="sheet-label" style={{ margin: 0 }}>
                    Select Accounts to Apply From ({selectedAccountIds.length} selected)
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="quick-link-btn"
                      onClick={handleSelectAll}
                    >
                      Select All
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      className="quick-link-btn"
                      onClick={handleClearAll}
                      style={{ color: 'var(--color-error)' }}
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    maxHeight: '35vh',
                    overflowY: 'auto',
                    paddingRight: '4px'
                  }}
                >
                  {accountsList.map((acc) => {
                    const isSelected = selectedAccountIds.includes(acc.id);
                    const hasInsufficient = acc.freeAmount < totalValuePerAccount;

                    return (
                      <label
                        key={acc.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 14px',
                          background: isSelected ? 'var(--color-surface-container)' : 'var(--color-surface)',
                          border: isSelected ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
                          borderRadius: 'var(--radius-xl)',
                          cursor: hasInsufficient ? 'not-allowed' : 'pointer',
                          opacity: hasInsufficient ? 0.65 : 1,
                          transition: 'all var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={hasInsufficient}
                            onChange={() => handleToggleAccount(acc.id)}
                            style={{
                              width: '18px',
                              height: '18px',
                              accentColor: 'var(--color-primary)',
                              cursor: hasInsufficient ? 'not-allowed' : 'pointer'
                            }}
                          />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--color-on-surface)' }}>
                              {acc.nickname}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)' }}>
                              {acc.brokerName}
                            </div>
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: hasInsufficient ? 'var(--color-error)' : 'var(--color-secondary)' }}>
                            Free: {formatRupees(acc.freeAmount)}
                          </div>
                          {hasInsufficient && (
                            <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-error)', textTransform: 'uppercase' }}>
                              Needs {formatRupees(totalValuePerAccount)}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Total Blocked Live Summary Banner */}
              {selectedAccountIds.length > 0 && (
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.12) 0%, rgba(234, 179, 8, 0.05) 100%)',
                    border: '1px solid rgba(234, 179, 8, 0.3)',
                    borderRadius: 'var(--radius-xl)',
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="material-symbols-outlined" style={{ color: 'var(--color-warning)', fontSize: '20px' }}>
                      lock
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-on-surface)' }}>
                      Applying from {selectedAccountIds.length} account{selectedAccountIds.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--color-warning)', fontFamily: 'var(--font-family-display)' }}>
                    Total to be blocked: {formatRupees(totalValueAllAccounts)}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Sticky Footer */}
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
            disabled={isSubmitting || upcomingList.length === 0 || selectedAccountIds.length === 0}
            icon="how_to_vote"
            style={{ minWidth: '180px' }}
          >
            {isSubmitting ? 'Blocking Amount...' : `Apply (${selectedAccountIds.length})`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

