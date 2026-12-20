import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { categoryService } from '../../services/categoryService';
import type { CategoryItem, SubcategoryItem } from '../../types/category.types';
import toast from 'react-hot-toast';

const ICON_OPTIONS = [
  'category',
  'home',
  'directions_car',
  'restaurant',
  'shopping_bag',
  'receipt_long',
  'medical_services',
  'movie',
  'school',
  'flight',
  'pets',
  'bolt'
];

const COLOR_OPTIONS = [
  '#00236f',
  '#006a61',
  '#1e3a8a',
  '#8b5cf6',
  '#eab308',
  '#ba1a1a',
  '#10b981',
  '#64748b'
];

interface CategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'category' | 'subcategory';
  parentCategory?: CategoryItem | null;
  itemToEdit?: CategoryItem | SubcategoryItem | null;
  onSaved: (saved: CategoryItem | SubcategoryItem) => void;
  onSelectExisting?: (existingName: string) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  onClose,
  mode,
  parentCategory,
  itemToEdit,
  onSaved,
  onSelectExisting
}) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('category');
  const [color, setColor] = useState('#00236f');
  const [error, setError] = useState<string | null>(null);
  const [isDuplicateError, setIsDuplicateError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isEdit = Boolean(itemToEdit);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setIsDuplicateError(false);
    if (itemToEdit) {
      setName(itemToEdit.name || '');
      setIcon(itemToEdit.icon || 'category');
      setColor(itemToEdit.color || '#00236f');
    } else {
      setName('');
      setIcon(mode === 'category' ? 'category' : '');
      setColor(mode === 'category' ? '#00236f' : '');
    }
  }, [isOpen, itemToEdit, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(`${mode === 'category' ? 'Category' : 'Subcategory'} name is required`);
      return;
    }
    if (trimmed.length > 40) {
      setError('Name cannot exceed 40 characters');
      return;
    }

    setError(null);
    setIsDuplicateError(false);
    setIsSaving(true);
    try {
      let saved: CategoryItem | SubcategoryItem;
      if (mode === 'category') {
        if (isEdit && itemToEdit) {
          saved = await categoryService.updateCategory(itemToEdit.id, { name: trimmed, icon, color });
          toast.success('Category updated');
        } else {
          saved = await categoryService.createCategory({ name: trimmed, icon, color });
          toast.success(`Category "${trimmed}" created`);
        }
      } else {
        if (isEdit && itemToEdit) {
          saved = await categoryService.updateSubcategory(itemToEdit.id, { name: trimmed, icon, color });
          toast.success('Subcategory updated');
        } else {
          if (!parentCategory) throw new Error('Parent category is required');
          saved = await categoryService.createSubcategory(parentCategory.id, { name: trimmed, icon, color });
          toast.success(`Subcategory "${trimmed}" added`);
        }
      }
      onSaved(saved);
      onClose();
    } catch (err: any) {
      const msg = err.message || 'Failed to save';
      setError(msg);
      setIsDuplicateError(err.status === 409 || /already exists/i.test(msg));
    } finally {
      setIsSaving(false);
    }
  };

  const title =
    mode === 'category'
      ? isEdit
        ? 'Edit Category'
        : 'Add Category'
      : isEdit
        ? 'Edit Subcategory'
        : `Add Subcategory${parentCategory ? ` in ${parentCategory.name}` : ''}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="sheet-form" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {mode === 'subcategory' && parentCategory && (
          <div>
            <label className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
              Parent Category
            </label>
            <input
              type="text"
              className="sheet-input"
              value={parentCategory.name}
              readOnly
              disabled
              style={{ width: '100%', minHeight: '42px', opacity: 0.8, cursor: 'not-allowed' }}
            />
          </div>
        )}
        <div>
          <label className="sheet-label" htmlFor="cat-modal-name" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
            {mode === 'category' ? 'Category Name *' : 'Subcategory Name *'}
          </label>
          <input
            id="cat-modal-name"
            type="text"
            className="sheet-input"
            value={name}
            maxLength={45}
            placeholder={mode === 'category' ? 'e.g. Household, Vehicle' : 'e.g. SingTel, Oil change'}
            onChange={(e) => {
              setName(e.target.value);
              if (error) {
                setError(null);
                setIsDuplicateError(false);
              }
            }}
            autoFocus
            style={{ width: '100%', minHeight: '44px' }}
          />
          {error && (
            <div style={{ marginTop: '6px' }}>
              <p style={{ color: 'var(--color-error)', fontSize: '0.82rem', margin: 0 }}>
                {error}
              </p>
              {isDuplicateError && onSelectExisting && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectExisting(name.trim());
                    onClose();
                  }}
                  style={{
                    marginTop: '4px',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--color-primary)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  Select existing &ldquo;{name.trim()}&rdquo; instead
                </button>
              )}
            </div>
          )}
        </div>

        {mode === 'category' && (
          <>
            <div>
              <span className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Icon (optional)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {ICON_OPTIONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    aria-label={ic}
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      border: icon === ic ? '2px solid var(--color-primary)' : '1px solid var(--color-outline-variant)',
                      background: icon === ic ? 'var(--color-primary-container)' : 'var(--color-surface)',
                      color: icon === ic ? 'var(--color-primary)' : 'var(--color-on-surface)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>{ic}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="sheet-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Colour (optional)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Color ${c}`}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '999px',
                      backgroundColor: c,
                      border: color === c ? '3px solid var(--color-on-surface)' : '2px solid transparent',
                      cursor: 'pointer'
                    }}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving}>
            {isSaving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
