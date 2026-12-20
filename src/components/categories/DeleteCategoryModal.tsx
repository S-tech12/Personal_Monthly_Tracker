import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { categoryService } from '../../services/categoryService';
import type { CategoryItem, SubcategoryItem } from '../../types/category.types';
import toast from 'react-hot-toast';

interface DeleteCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'category' | 'subcategory';
  targetItem: CategoryItem | SubcategoryItem | null;
  allCategories: CategoryItem[];
  onDone: () => void;
}

export const DeleteCategoryModal: React.FC<DeleteCategoryModalProps> = ({
  isOpen,
  onClose,
  mode,
  targetItem,
  allCategories,
  onDone
}) => {
  const [action, setAction] = useState<'reassign' | 'archive'>('archive');
  const [targetCategoryId, setTargetCategoryId] = useState('');
  const [targetSubcategoryId, setTargetSubcategoryId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableTargets = allCategories.filter(
    (c) => !c.isArchived && (mode === 'subcategory' || c.id !== targetItem?.id)
  );

  useEffect(() => {
    if (!isOpen || !targetItem) return;
    const defaultCat =
      mode === 'subcategory'
        ? availableTargets.find((c) => c.id === (targetItem as SubcategoryItem).categoryId) || availableTargets[0]
        : availableTargets[0];
    setTargetCategoryId(defaultCat?.id || '');
    setTargetSubcategoryId('');
    setAction(availableTargets.length > 0 ? 'reassign' : 'archive');
  }, [isOpen, targetItem, mode]);

  if (!targetItem) return null;

  const selectedTargetCat = availableTargets.find((c) => c.id === targetCategoryId);
  const availableTargetSubs = (selectedTargetCat?.subcategories || []).filter(
    (s) => !s.isArchived && (mode === 'category' || s.id !== targetItem.id)
  );

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      const payload =
        action === 'reassign'
          ? {
              action: 'reassign' as const,
              targetCategoryId,
              targetSubcategoryId: targetSubcategoryId || undefined
            }
          : { action: 'archive' as const };

      if (mode === 'category') {
        await categoryService.deleteOrArchiveCategory(targetItem.id, payload);
      } else {
        await categoryService.deleteOrArchiveSubcategory(targetItem.id, payload);
      }

      toast.success(
        action === 'archive'
          ? `"${targetItem.name}" archived`
          : `Moved expenses and deleted "${targetItem.name}"`
      );
      onDone();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Operation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Remove "${targetItem.name}"`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-on-surface-variant)' }}>
          <strong>{targetItem.name}</strong> has <strong>{targetItem.expenseCount}</strong> expense(s). Choose how to handle existing records:
        </p>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            padding: '12px',
            borderRadius: '12px',
            border: action === 'reassign' ? '2px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
            cursor: availableTargets.length > 0 ? 'pointer' : 'not-allowed',
            opacity: availableTargets.length > 0 ? 1 : 0.5
          }}
        >
          <input
            type="radio"
            name="delete-action"
            checked={action === 'reassign'}
            disabled={availableTargets.length === 0}
            onChange={() => setAction('reassign')}
            style={{ marginTop: '4px' }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              Move expenses to another category/subcategory, then delete
            </div>
            {action === 'reassign' && availableTargets.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                <select
                  className="sheet-input"
                  value={targetCategoryId}
                  onChange={(e) => {
                    setTargetCategoryId(e.target.value);
                    setTargetSubcategoryId('');
                  }}
                  style={{ width: '100%', minHeight: '42px' }}
                >
                  {availableTargets.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {availableTargetSubs.length > 0 && (
                  <select
                    className="sheet-input"
                    value={targetSubcategoryId}
                    onChange={(e) => setTargetSubcategoryId(e.target.value)}
                    style={{ width: '100%', minHeight: '42px' }}
                  >
                    <option value="">No subcategory</option>
                    {availableTargetSubs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            padding: '12px',
            borderRadius: '12px',
            border: action === 'archive' ? '2px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
            cursor: 'pointer'
          }}
        >
          <input
            type="radio"
            name="delete-action"
            checked={action === 'archive'}
            onChange={() => setAction('archive')}
            style={{ marginTop: '4px' }}
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Archive instead</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--color-on-surface-variant)' }}>
              Hidden from new expense dropdowns, while old expenses keep showing its name. Can be restored later.
            </div>
          </div>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="button" variant="primary" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Processing...' : action === 'archive' ? 'Archive' : 'Move & Delete'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
