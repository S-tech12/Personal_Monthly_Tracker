import React, { useState, useEffect } from 'react';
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

  // Mapping of applicationId -> 'allotted' | 'not_allotted'
  const [resultsMap, setResultsMap] = useState<Record<string, 'allotted' | 'not_allotted'>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (ipoGroup) {
      const initial: Record<string, 'allotted' | 'not_allotted'> = {};
      const initialSel: Record<string, boolean> = {};
      for (const app of ipoGroup.applications) {
        if (app.status === 'allotted') {
          initial[app.id] = 'allotted';
        } else {
          initial[app.id] = 'not_allotted';
        }
        initialSel[app.id] = false;
      }
      setResultsMap(initial);
      setSelectedIds(initialSel);
    }
  }, [ipoGroup]);

  if (!ipoGroup) return null;

  const selectedCount = ipoGroup.applications.filter((app) => selectedIds[app.id]).length;
  const allSelected =
    ipoGroup.applications.length > 0 && selectedCount === ipoGroup.applications.length;

  const handleToggleSelect = (appId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [appId]: !prev[appId]
    }));
  };

  const handleSelectAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    for (const app of ipoGroup.applications) {
      next[app.id] = checked;
    }
    setSelectedIds(next);
  };

  const handleToggle = (appId: string, status: 'allotted' | 'not_allotted') => {
    setResultsMap((prev) => ({
      ...prev,
      [appId]: status
    }));
  };

  const handleBulkMark = (status: 'allotted' | 'not_allotted') => {
    const updated: Record<string, 'allotted' | 'not_allotted'> = {};
    for (const app of ipoGroup.applications) {
      updated[app.id] = status;
    }
    setResultsMap(updated);
  };

  const handleSave = async () => {
    const selectedApps = ipoGroup.applications.filter((app) => selectedIds[app.id]);
    if (selectedApps.length === 0) return;

    setIsSubmitting(true);
    try {
      const updates = selectedApps.map((app) => ({
        applicationId: app.id,
        status: resultsMap[app.id] || 'not_allotted',
        accountNickname: app.accountNickname || 'Account',
        amount: app.amountBlocked || 15000
      }));

      await ipoService.updateResult(updates);

      toast.success(`Updated ${updates.length} selected application${updates.length > 1 ? 's' : ''}`);

      // Trigger top-right notification for each updated account
      updates.forEach((item) => {
        const formattedAmt = formatRupees(item.amount);
        if (item.status === 'allotted') {
          toast.success(
            `🎉 Allotted! ${formattedAmt} deducted from ${item.accountNickname}`,
            {
              duration: 6000,
              icon: '💰'
            }
          );
        } else {
          toast(
            `Funds Released: ${formattedAmt} unblocked & restored in ${item.accountNickname}`,
            {
              duration: 6000,
              icon: '🔓'
            }
          );
        }
      });

      onSuccess();
      onClose();

      // Automatically redirect to Verify Balances section to review reconciled balances
      navigate(ROUTES.IPO_VERIFY);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update results');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Update Result: ${ipoGroup.ipoName}`} size="wide">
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
                fontSize: '0.88rem'
              }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(e) => handleSelectAll(e.target.checked)}
              />
              <span>
                Select all ({selectedCount}/{ipoGroup.applications.length})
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

          {/* Account rows */}
          <div className="result-modal-account-list">
            {ipoGroup.applications.map((app) => {
              const currentSelection = resultsMap[app.id] || 'not_allotted';
              const isChecked = Boolean(selectedIds[app.id]);
              return (
                <div key={app.id} className="result-modal-account-row">
                  {/* Checkbox + Account info */}
                  <div className="result-modal-account-info" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleSelect(app.id)}
                      aria-label={`Select ${app.accountNickname || 'Account'}`}
                    />
                    <div>
                      <div className="result-modal-account-name">
                        {app.accountNickname || 'Account'}
                      </div>
                      <div className="result-modal-account-meta">
                        {formatRupees(app.amountBlocked || 15000)} &nbsp;•&nbsp; {app.lots} Lot{app.lots > 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>

                  {/* Segmented toggle — large tap targets */}
                  <div className="segmented-toggle result-toggle">
                    <button
                      type="button"
                      className={`segmented-toggle-btn${currentSelection === 'allotted' ? ' active allotted' : ''}`}
                      onClick={() => handleToggle(app.id, 'allotted')}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px', verticalAlign: 'middle' }}>check</span>
                      {' '}Allotted
                    </button>
                    <button
                      type="button"
                      className={`segmented-toggle-btn${currentSelection === 'not_allotted' ? ' active not_allotted' : ''}`}
                      onClick={() => handleToggle(app.id, 'not_allotted')}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px', verticalAlign: 'middle' }}>close</span>
                      {' '}Not Allotted
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footnote */}
          <div className="result-modal-footnote">
            <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'middle' }}>info</span>
            {' '}<strong>Allotted</strong> deducts the amount from your total balance. <strong>Not Allotted</strong> releases funds back to free balance.
          </div>
        </div>

        {/* Sticky footer */}
        <div className="modal-sticky-footer">
          <Button
            type="button"
            variant="outline"
            style={{ flex: 1, minHeight: '48px', fontSize: '15px' }}
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSave}
            disabled={isSubmitting || selectedCount === 0}
            icon="check"
            style={{ flex: 2, minHeight: '48px', fontSize: '15px' }}
          >
            {isSubmitting ? 'Saving…' : `Update selected (${selectedCount})`}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

