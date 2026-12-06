import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { IpoGroup } from '../types/ipo.types';
import { formatRupees } from '../utils/formatIpo';
import { ROUTES } from '../../../constants/routes';
import toast from 'react-hot-toast';

interface QuickResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  ipoGroup: IpoGroup | null;
  onSuccess: () => void;
}

export const QuickResultModal: React.FC<QuickResultModalProps> = ({
  isOpen,
  onClose,
  ipoGroup,
  onSuccess
}) => {
  const navigate = useNavigate();

  // Mapping of applicationId -> allottedLots (0..appliedLots)
  const [allottedLotsMap, setAllottedLotsMap] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (ipoGroup) {
      const initialLots: Record<string, number> = {};
      const initialSel: Record<string, boolean> = {};
      for (const app of ipoGroup.applications) {
        const appliedLots = app.appliedLots || app.lots || 1;
        if (app.allottedLots !== null && app.allottedLots !== undefined) {
          initialLots[app.id] = Math.min(appliedLots, Math.max(0, app.allottedLots));
        } else if (app.status === 'not_allotted') {
          initialLots[app.id] = 0;
        } else {
          // Default pending row to appliedLots (user can pick 0..appliedLots)
          initialLots[app.id] = appliedLots;
        }
        initialSel[app.id] = false;
      }
      setAllottedLotsMap(initialLots);
      setSelectedIds(initialSel);
    }
  }, [ipoGroup]);

  const apps = ipoGroup?.applications || [];
  const selectedCount = apps.filter((app) => selectedIds[app.id]).length;
  const allSelected = apps.length > 0 && selectedCount === apps.length;

  const getRowAmounts = (app: typeof apps[number], allottedLots: number) => {
    const appliedLots = app.appliedLots || app.lots || 1;
    const appliedAmount = app.appliedAmount && app.appliedAmount > 0 ? app.appliedAmount : app.amountBlocked || 0;
    const appliedPaise = Math.round(appliedAmount * 100);
    const lotValuePaise = appliedLots > 0 ? Math.round(appliedPaise / appliedLots) : 0;
    const deductPaise = allottedLots * lotValuePaise;
    const releasePaise = Math.max(0, appliedPaise - deductPaise);
    return {
      appliedLots,
      appliedAmount,
      deductAmount: deductPaise / 100,
      releaseAmount: releasePaise / 100
    };
  };

  const selectedTotals = useMemo(() => {
    let totalDeduct = 0;
    let totalRelease = 0;
    for (const app of apps) {
      if (!selectedIds[app.id]) continue;
      const appliedLots = app.appliedLots || app.lots || 1;
      const allotted = allottedLotsMap[app.id] ?? appliedLots;
      const { deductAmount, releaseAmount } = getRowAmounts(app, allotted);
      totalDeduct += deductAmount;
      totalRelease += releaseAmount;
    }
    return { totalDeduct, totalRelease };
  }, [apps, selectedIds, allottedLotsMap]);

  if (!ipoGroup) return null;

  const handleToggleSelect = (appId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [appId]: !prev[appId]
    }));
  };

  const handleSelectAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    for (const app of apps) {
      next[app.id] = checked;
    }
    setSelectedIds(next);
  };

  const handleSetAllottedLots = (appId: string, maxLots: number, value: number) => {
    const clean = Math.min(maxLots, Math.max(0, Math.floor(value) || 0));
    setAllottedLotsMap((prev) => ({
      ...prev,
      [appId]: clean
    }));
  };

  const handleBulkMark = (mode: 'allotted' | 'not_allotted') => {
    const hasSelection = selectedCount > 0;
    setAllottedLotsMap((prev) => {
      const updated = { ...prev };
      for (const app of apps) {
        if (hasSelection && !selectedIds[app.id]) continue;
        const appliedLots = app.appliedLots || app.lots || 1;
        updated[app.id] = mode === 'allotted' ? appliedLots : 0;
      }
      return updated;
    });
  };

  const handleSave = async () => {
    const selectedApps = apps.filter((app) => selectedIds[app.id]);
    if (selectedApps.length === 0) return;

    setIsSubmitting(true);
    try {
      const updates = selectedApps.map((app) => {
        const appliedLots = app.appliedLots || app.lots || 1;
        const allottedLots = allottedLotsMap[app.id] ?? appliedLots;
        return {
          applicationId: app.id,
          allottedLots
        };
      });

      const res = await ipoService.updateResult(updates);
      const { summary } = res;

      toast.success(
        `Updated ${summary.updated} application(s)${summary.skipped > 0 ? `, skipped ${summary.skipped}` : ''}. Deducted ${formatRupees(summary.totalDeducted)}, Released ${formatRupees(summary.totalReleased)}.`,
        { duration: 5000 }
      );

      onSuccess();
      onClose();
      navigate(ROUTES.IPO_VERIFY);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update results');
    } finally {
      setIsSubmitting(false);
    }
  };

  const distinctCompanies = Array.from(
    new Set(apps.map((a) => a.ipoName || ipoGroup.ipoName))
  );
  const showCompanyGroupHeaders = distinctCompanies.length > 1;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Update Result: ${ipoGroup.ipoName}`} size="lg">
      <div className="sheet-form">
        <div className="modal-scroll-content">
          {/* Header: select all + count + bulk actions */}
          <div className="result-modal-header-row">
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.88rem',
                minHeight: '36px'
              }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(e) => handleSelectAll(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
              />
              <span>
                Select all ({selectedCount}/{apps.length})
              </span>
            </label>
            <div className="result-modal-bulk-btns">
              <button
                type="button"
                className="result-bulk-btn not-allotted"
                onClick={() => handleBulkMark('not_allotted')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>cancel</span>
                Mark All Not Allotted
              </button>
              <button
                type="button"
                className="result-bulk-btn allotted"
                onClick={() => handleBulkMark('allotted')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>check_circle</span>
                Mark All Allotted
              </button>
            </div>
          </div>

          {/* Account rows grouped/labelled by company name */}
          <div className="result-modal-account-list">
            {distinctCompanies.map((company) => {
              const companyApps = apps.filter((a) => (a.ipoName || ipoGroup.ipoName) === company);
              return (
                <div key={company} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {showCompanyGroupHeaders && (
                    <div
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: 'var(--color-primary)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        paddingTop: '4px',
                        overflowWrap: 'anywhere'
                      }}
                    >
                      {company}
                    </div>
                  )}

                  {companyApps.map((app) => {
                    const appliedLots = app.appliedLots || app.lots || 1;
                    const allottedLots = allottedLotsMap[app.id] ?? appliedLots;
                    const isChecked = Boolean(selectedIds[app.id]);
                    const companyTitle = app.ipoName || ipoGroup.ipoName;
                    const { appliedAmount, deductAmount, releaseAmount } = getRowAmounts(app, allottedLots);

                    const targetStatusLabel =
                      allottedLots === appliedLots
                        ? 'Allotted'
                        : allottedLots > 0
                          ? `Partly allotted (${allottedLots} of ${appliedLots} lots)`
                          : 'Not allotted';
                    const targetStatusColor =
                      allottedLots === appliedLots
                        ? 'var(--color-secondary)'
                        : allottedLots > 0
                          ? 'var(--color-primary)'
                          : 'var(--color-error)';

                    return (
                      <div
                        key={app.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-xl)',
                          background: isChecked ? 'var(--color-surface-container)' : 'var(--color-surface)',
                          border: isChecked ? '1px solid var(--color-primary)' : '1px solid var(--color-outline-variant)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSelect(app.id)}
                              aria-label={`Select ${companyTitle} - ${app.accountNickname || 'Account'}`}
                              style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: 'var(--color-primary)', flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="result-modal-account-name" style={{ overflowWrap: 'anywhere' }}>
                                {companyTitle}
                              </div>
                              <div className="result-modal-account-meta" style={{ overflowWrap: 'anywhere' }}>
                                {app.accountNickname || 'Account'}
                                {app.brokerName ? ` (${app.brokerName})` : ''} &bull; Applied: {appliedLots} lot{appliedLots > 1 ? 's' : ''} ({formatRupees(appliedAmount)})
                              </div>
                            </div>
                          </div>

                          <span
                            style={{
                              fontSize: '12px',
                              fontWeight: 700,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              color: targetStatusColor,
                              background: `color-mix(in srgb, ${targetStatusColor} 14%, transparent)`,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {targetStatusLabel}
                          </span>
                        </div>

                        {/* Allotted lots stepper + All / None + live money line */}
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-on-surface-variant)' }}>
                              Allotted lots:
                            </span>
                            <button
                              type="button"
                              className="ipo-btn-secondary"
                              style={{ width: '40px', minHeight: '40px', padding: 0, fontWeight: 800 }}
                              onClick={() => handleSetAllottedLots(app.id, appliedLots, allottedLots - 1)}
                              disabled={allottedLots <= 0}
                              aria-label="Decrease allotted lots"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={appliedLots}
                              step={1}
                              inputMode="numeric"
                              className="sheet-input"
                              style={{ width: '64px', minHeight: '40px', textAlign: 'center', fontWeight: 800, fontSize: '16px', margin: 0 }}
                              value={allottedLots}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  handleSetAllottedLots(app.id, appliedLots, 0);
                                  return;
                                }
                                handleSetAllottedLots(app.id, appliedLots, parseInt(raw, 10));
                              }}
                              aria-label={`Allotted lots for ${app.accountNickname}`}
                            />
                            <button
                              type="button"
                              className="ipo-btn-secondary"
                              style={{ width: '40px', minHeight: '40px', padding: 0, fontWeight: 800 }}
                              onClick={() => handleSetAllottedLots(app.id, appliedLots, allottedLots + 1)}
                              disabled={allottedLots >= appliedLots}
                              aria-label="Increase allotted lots"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              className="ipo-btn-secondary"
                              style={{ minHeight: '40px', padding: '6px 10px', fontSize: '12px' }}
                              onClick={() => handleSetAllottedLots(app.id, appliedLots, appliedLots)}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              className="ipo-btn-secondary"
                              style={{ minHeight: '40px', padding: '6px 10px', fontSize: '12px' }}
                              onClick={() => handleSetAllottedLots(app.id, appliedLots, 0)}
                            >
                              None
                            </button>
                          </div>

                          <div style={{ fontSize: '13px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                            <span style={{ color: 'var(--color-error)' }}>
                              Deduct {formatRupees(deductAmount)}
                            </span>
                            {' | '}
                            <span style={{ color: 'var(--color-secondary)' }}>
                              Release {formatRupees(releaseAmount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="result-modal-footnote">
            <span className="material-symbols-outlined" style={{ fontSize: '15px', color: 'var(--color-primary)' }}>info</span>
            <span>
              Deducted amounts create stock holdings automatically. Unallotted amounts are released back to free balance.
            </span>
          </div>
        </div>

        {/* Sticky Footer with Selected Totals */}
        <div
          className="modal-sticky-footer"
          style={{ flexDirection: 'column', alignItems: 'stretch', gap: '10px' }}
        >
          {selectedCount > 0 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '13px',
                fontWeight: 700,
                padding: '6px 10px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-container-low)'
              }}
            >
              <span>Selected ({selectedCount}):</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                <span style={{ color: 'var(--color-error)' }}>
                  Total Deduct: {formatRupees(selectedTotals.totalDeduct)}
                </span>
                {'  |  '}
                <span style={{ color: 'var(--color-secondary)' }}>
                  Total Release: {formatRupees(selectedTotals.totalRelease)}
                </span>
              </span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={isSubmitting || selectedCount === 0}
              icon="check"
            >
              {isSubmitting ? 'Updating...' : `Update selected (${selectedCount})`}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
