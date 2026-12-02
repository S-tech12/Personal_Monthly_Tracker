import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import type { AccountWithDerived } from '../types/ipo.types';
import { formatRupees, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

export const IPOVerifyPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [actualInputs, setActualInputs] = useState<Record<string, string>>({});
  const [mismatches, setMismatches] = useState<Record<string, number | null>>({});
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const list = await ipoService.getAccounts();
      setAccounts(list);

      // Prepopulate actual input with current balance
      const inputs: Record<string, string> = {};
      for (const a of list) {
        inputs[a.id] = a.balance.toString();
      }
      setActualInputs(inputs);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleInputChange = (accId: string, val: string, expected: number) => {
    setActualInputs((prev) => ({ ...prev, [accId]: val }));
    const parsed = parseFloat(val);
    if (!isNaN(parsed)) {
      const diff = parsed - expected;
      setMismatches((prev) => ({
        ...prev,
        [accId]: diff !== 0 ? diff : null
      }));
    } else {
      setMismatches((prev) => ({ ...prev, [accId]: null }));
    }
  };

  const handleVerify = async (acc: AccountWithDerived) => {
    const rawVal = actualInputs[acc.id];
    const actual = parseFloat(rawVal);
    if (isNaN(actual)) {
      toast.error('Please enter a valid actual balance number');
      return;
    }

    try {
      const result = await ipoService.verifyAccount(acc.id, actual, false);
      if (result.difference !== 0) {
        setMismatches((prev) => ({ ...prev, [acc.id]: result.difference }));
        toast(
          `Mismatch detected: ${result.difference > 0 ? '+' : ''}${formatRupees(result.difference)}`,
          { icon: '⚠️' }
        );
      } else {
        setMismatches((prev) => ({ ...prev, [acc.id]: null }));
        toast.success(`${acc.nickname} verified: Balances match perfectly!`);
      }
      loadData();
    } catch (err: any) {
      toast.error('Verification failed');
    }
  };

  const handleAdjustToActual = async (acc: AccountWithDerived) => {
    const rawVal = actualInputs[acc.id];
    const actual = parseFloat(rawVal);
    if (isNaN(actual)) return;

    try {
      await ipoService.verifyAccount(acc.id, actual, true);
      setMismatches((prev) => ({ ...prev, [acc.id]: null }));
      toast.success(`Account balance updated to ${formatRupees(actual)}`);
      loadData();
    } catch (err: any) {
      toast.error('Failed to adjust balance');
    }
  };

  // 24h verification calculation
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const verifiedCount = accounts.filter(
    (a) => a.lastVerifiedAt && new Date(a.lastVerifiedAt).getTime() > oneDayAgo
  ).length;

  const pctVerified = accounts.length > 0 ? (verifiedCount / accounts.length) * 100 : 0;

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Reconciling account balances..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                verified
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Reconciliation & Balances</h1>
              <p className="ipo-page-subtitle">
                Compare calculated balances with actual broker/bank ledgers to spot missed allotments or unblocks
              </p>
            </div>
          </div>
        </div>

        <IpoTabsNav />

        {/* Progress Card */}
        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.25rem',
            marginBottom: '1.5rem',
            boxShadow: 'var(--shadow-xs)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--color-on-surface)' }}>
              Daily Audit Progress
            </span>
            <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--color-primary)' }}>
              {verifiedCount} of {accounts.length} accounts verified today
            </span>
          </div>

          <div className="account-split-bar" style={{ height: '8px', background: 'var(--color-surface-container)' }}>
            <div
              style={{
                width: `${pctVerified}%`,
                background: 'var(--color-primary)',
                height: '100%',
                borderRadius: 'var(--radius-full)',
                transition: 'width 0.4s ease'
              }}
            />
          </div>
        </div>

        {/* Account Verification Cards */}
        <div className="verify-list">
          {accounts.map((acc) => {
            const isFresh = acc.lastVerifiedAt && new Date(acc.lastVerifiedAt).getTime() > oneDayAgo;
            const mismatchDiff = mismatches[acc.id];

            return (
              <div
                key={acc.id}
                className={`verify-card ${!isFresh ? 'needs-check' : ''}`}
              >
                <div className="verify-card-header">
                  <div>
                    <div className="verify-nick">{acc.nickname}</div>
                    <div className="verify-meta">
                      {acc.brokerName} • Blocked in IPOs: {formatRupees(acc.blockedAmount)} • Free: {formatRupees(acc.freeAmount)}
                    </div>
                  </div>

                  <span className={`verify-last-badge ${isFresh ? 'fresh' : 'stale'}`}>
                    <span className="material-symbols-outlined" style={{ fontSize: '13px', verticalAlign: 'middle', marginRight: '4px' }}>
                      {isFresh ? 'check_circle' : 'schedule'}
                    </span>
                    Last verified: {acc.lastVerifiedAt ? getRelativeDateLabel(acc.lastVerifiedAt) : 'Never'}
                  </span>
                </div>

                <div className="verify-inputs-row">
                  {/* Expected Balance */}
                  <div className="sheet-field">
                    <label className="sheet-label">Expected Balance (Calculated)</label>
                    <input
                      type="text"
                      className="sheet-input"
                      value={formatRupees(acc.balance)}
                      disabled
                    />
                  </div>

                  {/* Actual Balance Input */}
                  <div className="sheet-field">
                    <label className="sheet-label">Actual Balance (Bank / Broker app)</label>
                    <input
                      type="number"
                      step="any"
                      className="sheet-input"
                      placeholder="Enter actual ₹ balance"
                      value={actualInputs[acc.id] ?? ''}
                      onChange={(e) => handleInputChange(acc.id, e.target.value, acc.balance)}
                    />
                  </div>

                  {/* Verify Action */}
                  <Button
                    variant="primary"
                    onClick={() => handleVerify(acc)}
                    icon="done"
                    style={{ height: '46px' }}
                  >
                    Verify
                  </Button>
                </div>

                {/* Mismatch Warning & Adjust Button */}
                {mismatchDiff !== null && mismatchDiff !== undefined && (
                  <div className="mismatch-alert">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="material-symbols-outlined" style={{ color: 'var(--color-error)' }}>
                        warning
                      </span>
                      <span className="mismatch-text">
                        Difference: {mismatchDiff > 0 ? `+${formatRupees(mismatchDiff)} surplus` : `${formatRupees(mismatchDiff)} deficit`} compared to recorded balance.
                      </span>
                    </div>

                    <Button
                      variant="outline"
                      style={{
                        padding: '4px 10px',
                        fontSize: '12px',
                        height: 'auto',
                        borderColor: 'var(--color-error)',
                        color: 'var(--color-error)'
                      }}
                      onClick={() => handleAdjustToActual(acc)}
                    >
                      Adjust Balance to Actual ({formatRupees(parseFloat(actualInputs[acc.id] || '0'))})
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
