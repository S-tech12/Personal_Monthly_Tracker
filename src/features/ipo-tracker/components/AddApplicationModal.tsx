import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { UpcomingIpo, AccountWithDerived, ApplyIpoPayload } from '../types/ipo.types';
import { formatRupees, calculateIpoLotValue, getTodayDateString, addDaysToDate } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface AddApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  upcomingIpos?: UpcomingIpo[];
  accounts?: AccountWithDerived[];
  preselectedIpo?: UpcomingIpo | null;
}

export const AddApplicationModal: React.FC<AddApplicationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  upcomingIpos: initialUpcoming,
  accounts: initialAccounts,
  preselectedIpo
}) => {
  const [upcomingList, setUpcomingList] = useState<UpcomingIpo[]>(initialUpcoming || []);
  const [accountsList, setAccountsList] = useState<AccountWithDerived[]>(initialAccounts || []);
  const [selectedIpoId, setSelectedIpoId] = useState<string>('');
  const [selectedLotsByAccount, setSelectedLotsByAccount] = useState<Record<string, number>>({});
  const [bulkLots, setBulkLots] = useState<number>(1);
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

      const mergedIpos = [...ipos];
      if (preselectedIpo && !mergedIpos.some((i) => i.id === preselectedIpo.id)) {
        mergedIpos.unshift(preselectedIpo);
      }

      setUpcomingList(mergedIpos);
      setAccountsList(accs);

      if (preselectedIpo) {
        setSelectedIpoId(preselectedIpo.id);
      } else if (mergedIpos.length > 0) {
        setSelectedIpoId(mergedIpos[0].id);
      }
      setSelectedLotsByAccount({});
      setBulkLots(1);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedIpo = upcomingList.find((i) => i.id === selectedIpoId) || upcomingList[0] || null;
  const singleLotValue = selectedIpo ? calculateIpoLotValue(selectedIpo) : 0;
  const sharesPerLot = selectedIpo?.shares || 1;
  const pricePerShare = sharesPerLot > 0 ? singleLotValue / sharesPerLot : 0;

  const selectedAccountIds = useMemo(
    () => Object.keys(selectedLotsByAccount).filter((id) => (selectedLotsByAccount[id] || 0) >= 1),
    [selectedLotsByAccount]
  );

  const summary = useMemo(() => {
    let totalLots = 0;
    let totalAmount = 0;
    let hasInsufficientSelected = false;

    for (const accId of selectedAccountIds) {
      const lots = selectedLotsByAccount[accId] || 1;
      const amt = lots * singleLotValue;
      totalLots += lots;
      totalAmount += amt;
      const acc = accountsList.find((a) => a.id === accId);
      if (acc && amt > acc.freeAmount) {
        hasInsufficientSelected = true;
      }
    }

    return {
      accountCount: selectedAccountIds.length,
      totalLots,
      totalAmount,
      hasInsufficientSelected
    };
  }, [selectedAccountIds, selectedLotsByAccount, singleLotValue, accountsList]);

  const handleToggleAccount = (accId: string) => {
    setSelectedLotsByAccount((prev) => {
      if (prev[accId]) {
        const next = { ...prev };
        delete next[accId];
        return next;
      }
      return { ...prev, [accId]: 1 };
    });
  };

  const handleAccountLotsChange = (accId: string, nextLots: number) => {
    const clean = Math.max(1, Math.floor(nextLots) || 1);
    setSelectedLotsByAccount((prev) => ({
      ...prev,
      [accId]: clean
    }));
  };

  const handleSelectAll = () => {
    const next: Record<string, number> = {};
    for (const acc of accountsList) {
      if (acc.freeAmount >= singleLotValue) {
        next[acc.id] = selectedLotsByAccount[acc.id] || 1;
      }
    }
    setSelectedLotsByAccount(next);
  };

  const handleClearAll = () => {
    setSelectedLotsByAccount({});
  };

  const handleApplySameLotsToSelected = () => {
    const clean = Math.max(1, Math.floor(bulkLots) || 1);
    setSelectedLotsByAccount((prev) => {
      const next: Record<string, number> = {};
      for (const accId of Object.keys(prev)) {
        next[accId] = clean;
      }
      return next;
    });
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

    for (const accId of selectedAccountIds) {
      const acc = accountsList.find((a) => a.id === accId);
      const lots = selectedLotsByAccount[accId] || 1;
      const reqAmount = lots * singleLotValue;
      if (acc && acc.freeAmount < reqAmount) {
        toast.error(
          `Not enough free balance in ${acc.nickname}. Required: ${formatRupees(reqAmount)}, Free: ${formatRupees(acc.freeAmount)}`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const today = getTodayDateString();
      const allotmentDate = selectedIpo.resultDate || addDaysToDate(today, 3);
      const refundDate = addDaysToDate(allotmentDate, 1);

      const entries = selectedAccountIds.map((accountId) => ({
        accountId,
        lots: selectedLotsByAccount[accountId] || 1
      }));

      const payload: ApplyIpoPayload = {
        ipoId: selectedIpo.id,
        ipoName: selectedIpo.companyName,
        entries,
        sharesPerLot,
        pricePerShare,
        accountIds: selectedAccountIds,
        amountPerAccount: singleLotValue,
        lots: 1,
        appliedDate: today,
        allotmentDate,
        resultDate: allotmentDate,
        refundDate
      };

      await ipoService.applyIpo(payload);

      toast.success(
        `Applied to ${selectedIpo.companyName}! ${formatRupees(summary.totalAmount)} blocked across ${summary.accountCount} account(s) (${summary.totalLots} lots).`,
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
    <Modal isOpen={isOpen} onClose={onClose} title="Add Application in IPO" size="lg">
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
                <label className="sheet-label">Select Upcoming IPO *</label>
                {upcomingList.length === 0 ? (
                  <div style={{ padding: '0.85rem', background: 'var(--color-surface-container)', borderRadius: 'var(--radius-lg)', color: 'var(--color-error)', fontSize: '13px' }}>
                    No upcoming IPOs found. Please add an upcoming IPO first using the &quot;+ Add IPO&quot; button.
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
                        {ipo.companyName} — Price: {ipo.priceBand} ({ipo.shares} shares/lot = {formatRupees(calculateIpoLotValue(ipo))}/lot)
                      </option>
                    ))}
                  </select>
                )}
                {selectedIpo && (
                  <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)', marginTop: '4px' }}>
                    1 Lot = {sharesPerLot} shares &times; {formatRupees(pricePerShare)} = <strong>{formatRupees(singleLotValue)}</strong>
                  </div>
                )}
              </div>

              {/* Row 2: Account Selection Header + Proper Select All / Clear All + Set Same Lots */}
              <div style={{ marginTop: '0.75rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '10px'
                  }}
                >
                  <label className="sheet-label" style={{ margin: 0 }}>
                    Select Accounts &amp; Lots ({summary.accountCount} selected)
                  </label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ipo-btn-secondary"
                      style={{ minHeight: '36px', padding: '6px 12px', fontSize: '12px' }}
                      onClick={handleSelectAll}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="ipo-btn-secondary"
                      style={{ minHeight: '36px', padding: '6px 12px', fontSize: '12px', color: 'var(--color-error)' }}
                      onClick={handleClearAll}
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {summary.accountCount > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      padding: '8px 12px',
                      marginBottom: '10px',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--color-surface-container-low)',
                      border: '1px solid var(--color-outline-muted)'
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-on-surface-variant)' }}>
                      Set same lots for all selected:
                    </span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={bulkLots}
                      onChange={(e) => setBulkLots(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="sheet-input"
                      style={{ width: '72px', minHeight: '36px', height: '36px', textAlign: 'center', margin: 0, padding: '4px 8px' }}
                    />
                    <button
                      type="button"
                      className="ipo-btn-secondary"
                      style={{ minHeight: '36px', padding: '6px 12px', fontSize: '12px' }}
                      onClick={handleApplySameLotsToSelected}
                    >
                      Apply to Selected
                    </button>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {accountsList.map((acc) => {
                    const isSelected = Boolean(selectedLotsByAccount[acc.id]);
                    const accLots = selectedLotsByAccount[acc.id] || 1;
                    const accAmount = accLots * singleLotValue;
                    const hasInsufficientForOne = acc.freeAmount < singleLotValue;
                    const hasInsufficientSelected = isSelected && accAmount > acc.freeAmount;

                    return (
                      <div
                        key={acc.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          padding: '12px 14px',
                          background: hasInsufficientSelected
                            ? 'rgba(220, 38, 38, 0.08)'
                            : isSelected
                              ? 'var(--color-surface-container)'
                              : 'var(--color-surface)',
                          border: hasInsufficientSelected
                            ? '1px solid var(--color-error)'
                            : isSelected
                              ? '1px solid var(--color-primary)'
                              : '1px solid var(--color-outline-variant)',
                          borderRadius: 'var(--radius-xl)',
                          opacity: !isSelected && hasInsufficientForOne ? 0.7 : 1
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', flex: 1, minWidth: '180px' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleAccount(acc.id)}
                              style={{ width: '20px', height: '20px', accentColor: 'var(--color-primary)', cursor: 'pointer', flexShrink: 0 }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--color-on-surface)' }}>
                                {acc.nickname}
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)' }}>
                                {acc.brokerName}
                              </div>
                            </div>
                          </label>

                          <div style={{ textAlign: 'right' }}>
                            <div
                              style={{
                                fontSize: '13px',
                                fontWeight: 700,
                                color: hasInsufficientSelected || (!isSelected && hasInsufficientForOne)
                                  ? 'var(--color-error)'
                                  : 'var(--color-secondary)'
                              }}
                            >
                              Free: {formatRupees(acc.freeAmount)}
                            </div>
                            {hasInsufficientSelected && (
                              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-error)' }}>
                                Not enough free balance
                              </span>
                            )}
                          </div>
                        </div>

                        {isSelected && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '10px',
                              paddingTop: '8px',
                              borderTop: '1px solid var(--color-outline-muted)'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                className="ipo-btn-secondary"
                                style={{ width: '44px', minHeight: '44px', padding: 0, fontSize: '18px', fontWeight: 800 }}
                                onClick={() => handleAccountLotsChange(acc.id, accLots - 1)}
                                disabled={accLots <= 1}
                                aria-label={`Decrease lots for ${acc.nickname}`}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                min={1}
                                step={1}
                                inputMode="numeric"
                                className="sheet-input"
                                style={{ width: '72px', minHeight: '44px', textAlign: 'center', fontWeight: 800, fontSize: '16px', margin: 0 }}
                                value={accLots}
                                onChange={(e) => handleAccountLotsChange(acc.id, parseInt(e.target.value, 10) || 1)}
                                aria-label={`Lots for ${acc.nickname}`}
                              />
                              <button
                                type="button"
                                className="ipo-btn-secondary"
                                style={{ width: '44px', minHeight: '44px', padding: 0, fontSize: '18px', fontWeight: 800 }}
                                onClick={() => handleAccountLotsChange(acc.id, accLots + 1)}
                                aria-label={`Increase lots for ${acc.nickname}`}
                              >
                                +
                              </button>
                              <span style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)', fontWeight: 600 }}>
                                {accLots} Lot{accLots > 1 ? 's' : ''} ({accLots * sharesPerLot} sh)
                              </span>
                            </div>

                            <div style={{ fontWeight: 800, fontSize: '14px', color: hasInsufficientSelected ? 'var(--color-error)' : 'var(--color-primary)' }}>
                              Block: {formatRupees(accAmount)}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Total Blocked Live Summary Banner */}
              {summary.accountCount > 0 && (
                <div
                  style={{
                    background: summary.hasInsufficientSelected
                      ? 'rgba(220, 38, 38, 0.1)'
                      : 'linear-gradient(135deg, rgba(234, 179, 8, 0.12) 0%, rgba(234, 179, 8, 0.05) 100%)',
                    border: summary.hasInsufficientSelected
                      ? '1px solid var(--color-error)'
                      : '1px solid rgba(234, 179, 8, 0.3)',
                    borderRadius: 'var(--radius-xl)',
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginTop: '0.75rem'
                  }}
                >
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-on-surface)' }}>
                    {summary.accountCount} account{summary.accountCount > 1 ? 's' : ''} &bull; {summary.totalLots} total lot{summary.totalLots > 1 ? 's' : ''}
                  </div>
                  <div
                    style={{
                      fontSize: '15px',
                      fontWeight: 800,
                      color: summary.hasInsufficientSelected ? 'var(--color-error)' : 'var(--color-warning)',
                      fontFamily: 'var(--font-family-display)'
                    }}
                  >
                    Total to block: {formatRupees(summary.totalAmount)}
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
            disabled={
              isSubmitting ||
              upcomingList.length === 0 ||
              summary.accountCount === 0 ||
              summary.hasInsufficientSelected
            }
            icon="how_to_vote"
            style={{ minWidth: '200px' }}
          >
            {isSubmitting
              ? 'Blocking Amount...'
              : `Apply (${summary.accountCount} account${summary.accountCount === 1 ? '' : 's'}, ${summary.totalLots} lot${summary.totalLots === 1 ? '' : 's'})`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
