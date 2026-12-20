import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { formatAmountWithCurrency, getCurrencyIcon } from '../../utils/formatCurrency';
import { getCategoryColor } from '../../constants/categoryColors';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import type { AccountWithDerived } from '../../features/ipo-tracker/types/ipo.types';
import { categoryService } from '../../services/categoryService';
import type { CategoryItem, SubcategoryItem } from '../../types/category.types';
import { CategoryModal } from '../categories/CategoryModal';
import { isSharedModalOpen } from '../common/Modal';
import { getTodayIstDateString } from '../../utils/dateIst';
import toast from 'react-hot-toast';
import '../../styles/components/VoiceModals.css';

export interface ExtractedTransaction {
  title: string;
  category: string;
  categoryId?: string | null;
  subcategoryId?: string | null;
  subcategory?: string | null;
  amount: number;
  currency: string;
  type?: 'Debit' | 'Credit';
  person?: string | null;
  date?: string;
  ipoAccountId?: string | null;
  paymentMethod?: 'account' | 'cash';
}

interface ConfirmTransactionModalProps {
  isOpen: boolean;
  transaction: ExtractedTransaction | null;
  transactions?: ExtractedTransaction[];
  onClose: () => void;
  onBack: () => void;
  onSave: (finalTransaction: ExtractedTransaction | ExtractedTransaction[]) => Promise<void>;
  isSaving?: boolean;
  startInEditMode?: boolean;
  isManualEntry?: boolean;
}

const ALLOWED_CATEGORIES = [
  'Food', 'Transport', 'Rent', 'Shopping',
  'Entertainment', 'Bills', 'Health', 'Other'
];
const ALLOWED_INCOME_CATEGORIES = ['Salary', 'Freelancing', 'Sales', 'Gift', 'Refund', 'Other'];
const EMPTY_TRANSACTIONS: ExtractedTransaction[] = [];

export const ConfirmTransactionModal: React.FC<ConfirmTransactionModalProps> = ({
  isOpen,
  transaction,
  transactions,
  onClose,
  onBack,
  onSave,
  isSaving = false,
  startInEditMode = false,
  isManualEntry = false
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedCategory, setEditedCategory] = useState('Food');
  const [editedAmount, setEditedAmount] = useState<string>('');
  const [editedType, setEditedType] = useState<'Debit' | 'Credit'>('Debit');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showSuccessCheck, setShowSuccessCheck] = useState(false);
  const transactionList = transactions ?? EMPTY_TRANSACTIONS;
  const isMultiple = transactionList.length > 1;
  const [editedTransactions, setEditedTransactions] = useState<ExtractedTransaction[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const modalContainerRef = useRef<HTMLDivElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const debitButtonRef = useRef<HTMLButtonElement>(null);
  const creditButtonRef = useRef<HTMLButtonElement>(null);
  const categorySelectRef = useRef<HTMLSelectElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const reviewButtonRef = useRef<HTMLButtonElement>(null);

  // IPO Account linking (manual entry only)
  const [ipoAccounts, setIpoAccounts] = useState<AccountWithDerived[]>([]);
  const [selectedIpoAccountId, setSelectedIpoAccountId] = useState<string>('');
  const [editedDate, setEditedDate] = useState<string>(() => getTodayIstDateString());
  const todayIst = getTodayIstDateString();

  // User-managed Categories & Subcategories
  const [userCategories, setUserCategories] = useState<CategoryItem[]>([]);
  const [editedCategoryId, setEditedCategoryId] = useState<string>('');
  const [editedSubcategoryId, setEditedSubcategoryId] = useState<string>('');
  const [quickAddModalOpen, setQuickAddModalOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<'category' | 'subcategory'>('category');

  const loadUserCategories = async () => {
    try {
      const list = await categoryService.getCategories({ includeArchived: true });
      setUserCategories(list);
      return list;
    } catch {
      return [];
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    loadUserCategories().then((cats) => {
      if (transaction?.categoryId) {
        setEditedCategoryId(transaction.categoryId);
        setEditedSubcategoryId(transaction.subcategoryId || '');
      } else if (transaction?.category && cats.length > 0) {
        const match = cats.find(
          (c) => !c.isArchived && c.name.toLowerCase() === transaction.category.toLowerCase()
        );
        if (match) {
          setEditedCategoryId(match.id);
          if (transaction.subcategory) {
            const subMatch = match.subcategories.find(
              (s) => !s.isArchived && s.name.toLowerCase() === transaction.subcategory!.toLowerCase()
            );
            setEditedSubcategoryId(subMatch?.id || '');
          } else {
            setEditedSubcategoryId('');
          }
        }
      } else if (cats.length > 0) {
        const firstActive = cats.find((c) => !c.isArchived);
        setEditedCategoryId(firstActive?.id || '');
        setEditedSubcategoryId('');
      }
    });
  }, [isOpen, transaction]);

  useEffect(() => {
    if (!isOpen || !isManualEntry) return;
    setSelectedIpoAccountId(transaction?.ipoAccountId || '');
    ipoService.getAccounts().then(setIpoAccounts).catch(() => setIpoAccounts([]));
  }, [isOpen, isManualEntry, transaction]);

  // Initialize the editable draft only when a modal session starts or its
  // source transaction changes. Do not depend on draft state here, otherwise
  // every keystroke can reset the user's input back to the source value.
  useEffect(() => {
    if (!isOpen) return;

    if (transaction) {
      setEditedTitle(transaction.title || (isManualEntry ? '' : 'Expense'));
      setEditedCategory(transaction.category || 'Food');
      setEditedAmount(transaction.amount ? String(transaction.amount) : '');
      setEditedType(transaction.type || 'Debit');
      setEditedDate(transaction.date || getTodayIstDateString());
      setIsEditing(startInEditMode);
      setValidationError(null);
      setShowSuccessCheck(false);
    }
    if (transactionList.length) {
      setEditedTransactions(transactionList);
      setSelectedIndex(0);
    }
  }, [transaction, transactionList, isOpen, startInEditMode, isManualEntry]);

  useEffect(() => {
    const selected = editedTransactions[selectedIndex];
    if (!selected) return;
    setEditedTitle(selected.title || (isManualEntry ? '' : 'Expense'));
    setEditedCategory(selected.category || 'Food');
    setEditedAmount(selected.amount ? String(selected.amount) : '');
    setEditedType(selected.type || 'Debit');
  }, [selectedIndex, editedTransactions]);

  // Handle ESC and focus trapping
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isSharedModalOpen()) return;
      if ((e.key === 'Escape' || (e.altKey && e.key.toLowerCase() === 'x')) && !isSaving && !showSuccessCheck) {
        e.preventDefault();
        onClose();
      }
      if (e.key === 'Tab' && modalContainerRef.current) {
        const focusables = modalContainerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          last.focus();
          e.preventDefault();
        } else if (!e.shiftKey && document.activeElement === last) {
          first.focus();
          e.preventDefault();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (!isSharedModalOpen()) {
        document.body.style.overflow = '';
      }
    };
  }, [isOpen, isSaving, showSuccessCheck, onClose]);

  // Focus title field on entering edit mode
  useEffect(() => {
    if (isEditing) {
      amountInputRef.current?.focus();
    }
  }, [isEditing]);

  if (!isOpen || !transaction) return null;

  const currentCurrency = transaction.currency || 'USD';
  const categoryOptions = editedType === 'Credit' ? ALLOWED_INCOME_CATEGORIES : ALLOWED_CATEGORIES;

  const moveToNextField = (event: React.KeyboardEvent, nextField: React.RefObject<HTMLElement | null>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      nextField.current?.focus();
    }
  };

  const handleToggleEdit = () => {
    if (isEditing) {
      // Revert edits
      setEditedTitle(transaction.title || (isManualEntry ? '' : 'Expense'));
      setEditedCategory(transaction.category || 'Food');
      setEditedAmount(transaction.amount ? String(transaction.amount) : '');
      setEditedType(transaction.type || 'Debit');
      setValidationError(null);
      setIsEditing(false);
    } else {
      setIsEditing(true);
    }
  };

  const handleSaveClick = async () => {
    const numAmount = parseFloat(editedAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setValidationError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!editedTitle.trim()) {
      setValidationError('Please enter a description for the transaction.');
      return;
    }
    if (isManualEntry && !selectedIpoAccountId) {
      setValidationError('Please select Cash or an Account.');
      return;
    }
    if (!editedDate) {
      setValidationError('Please select a date.');
      return;
    }
    if (editedDate > todayIst) {
      setValidationError('Future dates are not allowed.');
      return;
    }

    setValidationError(null);
    if (isManualEntry && isEditing) {
      setIsEditing(false);
      return;
    }
    if (isMultiple && isEditing) {
      setEditedTransactions(current => current.map((item, index) => index === selectedIndex ? {
        title: editedTitle.trim(), category: editedCategory, amount: numAmount, currency: item.currency, type: editedType
      } : item));
      setIsEditing(false);
      return;
    }
    try {
      const selectedCatObj = userCategories.find((c) => c.id === editedCategoryId);
      const selectedSubObj = selectedCatObj?.subcategories.find((s) => s.id === editedSubcategoryId);
      const resolvedCategoryName =
        editedType === 'Debit' && selectedCatObj ? selectedCatObj.name : editedCategory;

      const finalTransaction = isMultiple ? editedTransactions : {
        title: editedTitle.trim(),
        category: resolvedCategoryName,
        ...(editedType === 'Debit'
          ? {
              categoryId: editedCategoryId || null,
              subcategoryId: editedSubcategoryId || null,
              subcategory: selectedSubObj ? selectedSubObj.name : null
            }
          : {}),
        amount: numAmount,
        currency: currentCurrency,
        type: editedType,
        date: editedDate,
        ...(isManualEntry
          ? selectedIpoAccountId === 'cash'
            ? { paymentMethod: 'cash' as const, ipoAccountId: null }
            : { paymentMethod: 'account' as const, ipoAccountId: selectedIpoAccountId }
          : {})
      };
      await onSave(finalTransaction);

      // The parent owns the manual modal lifecycle and closes it after the
      // save flow completes. This avoids a close/reopen transition while the
      // dashboard refreshes its data.
      if (isManualEntry) return;

      // Trigger short success checkmark before closing
      setShowSuccessCheck(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch {
      // Error handled by parent toast/error state
    }
  };

  return createPortal(
    <>
      <AnimatePresence>
      <div
        className="voice-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSaving && !showSuccessCheck) {
            onClose();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
      >
        <motion.div
          ref={modalContainerRef}
          className="voice-modal-container"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile Sheet Bar */}
          <div className="voice-modal-drag-bar" />

          {/* Header */}
          <div className="voice-modal-header">
            <div className="voice-modal-title-group">
              <h2 id="confirm-modal-title" className="voice-modal-title">Confirm Transaction</h2>
              <p className="voice-modal-subtitle">Review extracted details or make edits before saving</p>
            </div>
            <button
              type="button"
              className="voice-modal-close-btn"
              onClick={onClose}
              disabled={isSaving || showSuccessCheck}
              aria-label="Close modal"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          {/* Body */}
          <div className="voice-modal-body">
            {showSuccessCheck ? (
              <motion.div
                className="modal-success-state"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
              >
                <div className="success-check-circle">
                  <span className="material-symbols-outlined">check_circle</span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Saved Successfully!</h3>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-on-surface-variant)' }}>
                  Your ledger and budgets have been updated.
                </p>
              </motion.div>
            ) : (
              <>
                {validationError && (
                  <div className="voice-modal-notice error" role="alert">
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>error</span>
                    <span>{validationError}</span>
                  </div>
                )}

                {/* Read-Only View vs Editable Form */}
                {!isEditing ? (
                  isMultiple ? (
                    <div className="confirm-details-card" style={{ overflowX: 'auto' }}>
                      <p style={{ margin: '0 0 10px', color: 'var(--color-on-surface-variant)', fontSize: '0.8rem' }}>Select a row to edit it.</p>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead><tr><th style={{ textAlign: 'left' }}>Description</th><th>Category</th><th>Type</th><th>Amount</th></tr></thead>
                        <tbody>{editedTransactions.map((item, index) => <tr key={`${item.title}-${index}`} onClick={() => setSelectedIndex(index)} style={{ cursor: 'pointer', background: selectedIndex === index ? 'var(--color-surface-container)' : undefined }}>
                          <td style={{ padding: '10px 4px' }}>{item.title}</td><td style={{ textAlign: 'center' }}>{item.category}</td><td style={{ textAlign: 'center', color: item.type === 'Credit' ? 'var(--color-secondary)' : 'var(--color-error)' }}>{item.type || 'Debit'}</td><td style={{ textAlign: 'right' }}>{formatAmountWithCurrency(item.amount, item.currency)}</td>
                        </tr>)}</tbody>
                      </table>
                    </div>
                  ) : (
                  <div className="confirm-details-card">
                    <div className="confirm-detail-row">
                      <span className="confirm-detail-label">Amount</span>
                      <span className="confirm-detail-value confirm-amount-large">
                        {formatAmountWithCurrency(parseFloat(editedAmount) || transaction.amount, currentCurrency)}
                      </span>
                    </div>

                    <div className="confirm-detail-row">
                      <span className="confirm-detail-label">Type</span>
                      <span className={`type-badge ${editedType.toLowerCase()}`}>
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                          {editedType === 'Debit' ? 'arrow_downward' : 'arrow_upward'}
                        </span>
                        {editedType}
                      </span>
                    </div>

                    <div className="confirm-detail-row">
                      <span className="confirm-detail-label">Category</span>
                      <span className="confirm-detail-value">
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            backgroundColor: getCategoryColor(editedCategory)
                          }}
                        />
                        {editedCategory}
                      </span>
                    </div>

                    <div className="confirm-detail-row">
                      <span className="confirm-detail-label">Description</span>
                      <span className="confirm-detail-value" style={{ fontWeight: 600 }}>
                        {editedTitle}
                      </span>
                    </div>

                    <div className="confirm-detail-row">
                      <span className="confirm-detail-label">Date</span>
                      <span className="confirm-detail-value" style={{ fontWeight: 600 }}>
                        {editedDate}
                      </span>
                    </div>

                    {isManualEntry && selectedIpoAccountId && (
                      <div className="confirm-detail-row">
                        <span className="confirm-detail-label">Account / Payment</span>
                        <span className="confirm-detail-value" style={{ fontWeight: 600 }}>
                          {selectedIpoAccountId === 'cash'
                            ? 'Cash'
                            : (() => {
                                const acc = ipoAccounts.find((a) => a.id === selectedIpoAccountId);
                                return acc ? `${acc.nickname} (${acc.brokerName})` : 'Linked Account';
                              })()}
                        </span>
                      </div>
                    )}
                  </div>
                  )
                ) : (
                  <div className="confirm-edit-form">
                    {/* Amount Input */}
                    <div className="form-group-field">
                      <label htmlFor="confirm-edit-amount" className="form-field-label">
                        Amount ({getCurrencyIcon(currentCurrency)}) *
                      </label>
                      <input
                        id="confirm-edit-amount"
                        ref={amountInputRef}
                        type="number"
                        step="any"
                        min="0.01"
                        className="form-field-input"
                        value={editedAmount}
                        onChange={(e) => setEditedAmount(e.target.value)}
                        placeholder="0.00"
                        required
                        onKeyDown={(event) => moveToNextField(event, debitButtonRef)}
                      />
                    </div>

                    {/* Credit / Debit Toggle */}
                    <div className="form-group-field">
                      <label className="form-field-label">Transaction Type</label>
                      <div className="type-toggle-switch" role="group" aria-label="Transaction type toggle">
                        <button
                          type="button"
                          ref={debitButtonRef}
                          className={`type-toggle-btn ${editedType === 'Debit' ? 'active debit' : ''}`}
                          onClick={() => {
                            setEditedType('Debit');
                            if (!ALLOWED_CATEGORIES.includes(editedCategory)) setEditedCategory('Other');
                          }}
                          onKeyDown={(event) => moveToNextField(event, creditButtonRef)}
                        >
                          Debit (Expense)
                        </button>
                        <button
                          type="button"
                          ref={creditButtonRef}
                          className={`type-toggle-btn ${editedType === 'Credit' ? 'active credit' : ''}`}
                          onClick={() => {
                            setEditedType('Credit');
                            if (!ALLOWED_INCOME_CATEGORIES.includes(editedCategory)) setEditedCategory('Other');
                          }}
                          onKeyDown={(event) => moveToNextField(event, categorySelectRef)}
                        >
                          Credit (Income)
                        </button>
                      </div>
                    </div>

                    {/* Category Dropdown */}
                    {editedType === 'Credit' ? (
                      <div className="form-group-field">
                        <label htmlFor="confirm-edit-category" className="form-field-label">
                          Category *
                        </label>
                        <select
                          id="confirm-edit-category"
                          ref={categorySelectRef}
                          className="form-field-select"
                          value={editedCategory}
                          onChange={(e) => setEditedCategory(e.target.value)}
                          onKeyDown={(event) => moveToNextField(event, titleInputRef)}
                        >
                          {categoryOptions.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <>
                        <div className="form-group-field">
                          <label htmlFor="confirm-edit-category" className="form-field-label">
                            Category *
                          </label>
                          <select
                            id="confirm-edit-category"
                            ref={categorySelectRef}
                            className="form-field-select"
                            value={editedCategoryId}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__add_category__') {
                                setQuickAddMode('category');
                                setQuickAddModalOpen(true);
                                return;
                              }
                              setEditedCategoryId(val);
                              setEditedSubcategoryId('');
                              const picked = userCategories.find((c) => c.id === val);
                              if (picked) setEditedCategory(picked.name);
                            }}
                            onKeyDown={(event) => moveToNextField(event, titleInputRef)}
                          >
                            <option value="">— Select category —</option>
                            {userCategories
                              .filter((c) => !c.isArchived || c.id === transaction?.categoryId)
                              .map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}{cat.isArchived ? ' (archived)' : ''}
                                </option>
                              ))}
                            <option disabled value="__sep_cat__">──────────</option>
                            <option value="__add_category__">+ Add new category</option>
                          </select>
                        </div>

                        <div className="form-group-field">
                          <label htmlFor="confirm-edit-subcategory" className="form-field-label">
                            Subcategory (optional)
                          </label>
                          {(() => {
                            const activeParent = userCategories.find((c) => c.id === editedCategoryId);
                            const visibleSubs = (activeParent?.subcategories || []).filter(
                              (s) => !s.isArchived || s.id === transaction?.subcategoryId
                            );
                            return (
                              <>
                                <select
                                  id="confirm-edit-subcategory"
                                  className="form-field-select"
                                  value={editedSubcategoryId}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '__add_subcategory__') {
                                      if (!editedCategoryId) {
                                        toast.error('Select a category first');
                                        return;
                                      }
                                      setQuickAddMode('subcategory');
                                      setQuickAddModalOpen(true);
                                      return;
                                    }
                                    setEditedSubcategoryId(val);
                                  }}
                                >
                                  <option value="">None</option>
                                  {visibleSubs.map((sub) => (
                                    <option key={sub.id} value={sub.id}>
                                      {sub.name}{sub.isArchived ? ' (archived)' : ''}
                                    </option>
                                  ))}
                                  <option disabled value="__sep_sub__">──────────</option>
                                  <option value="__add_subcategory__">+ Add new subcategory</option>
                                </select>
                                {editedCategoryId && visibleSubs.length === 0 && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                                    <span>No subcategories yet</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setQuickAddMode('subcategory');
                                        setQuickAddModalOpen(true);
                                      }}
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        padding: 0,
                                        color: 'var(--color-primary)',
                                        fontWeight: 700,
                                        cursor: 'pointer'
                                      }}
                                    >
                                      + Add subcategory
                                    </button>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </>
                    )}

                    {/* Description Text Input */}
                    <div className="form-group-field">
                      <label htmlFor="confirm-edit-title" className="form-field-label">
                        Description *
                      </label>
                      <input
                        id="confirm-edit-title"
                        ref={titleInputRef}
                        type="text"
                        className="form-field-input"
                        value={editedTitle}
                        onChange={(e) => setEditedTitle(e.target.value)}
                        placeholder="e.g. Lunch with coworkers"
                        maxLength={100}
                        required
                        onKeyDown={(event) => moveToNextField(event, reviewButtonRef)}
                      />
                    </div>

                    {/* Date Input (IST Default Today, Editable) */}
                    <div className="form-group-field">
                      <label htmlFor="confirm-edit-date" className="form-field-label">
                        Date *
                      </label>
                      <input
                        id="confirm-edit-date"
                        type="date"
                        className="form-field-input"
                        value={editedDate}
                        max={todayIst}
                        onChange={(e) => setEditedDate(e.target.value)}
                        required
                      />
                    </div>

                    {/* Required Cash or IPO Account Linking (Manual Entry only) */}
                    {isManualEntry && (
                      <div className="form-group-field">
                        <label htmlFor="confirm-edit-ipo-account" className="form-field-label">
                          Account / Payment *
                        </label>
                        <select
                          id="confirm-edit-ipo-account"
                          className="form-field-select"
                          value={selectedIpoAccountId}
                          onChange={(e) => setSelectedIpoAccountId(e.target.value)}
                          required
                        >
                          <option value="">— Select Cash or Account —</option>
                          <option value="cash">Cash (Not from Bank Account)</option>
                          {ipoAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.nickname} ({acc.brokerName}) — Bal: ₹{acc.balance.toLocaleString('en-IN')}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          {!showSuccessCheck && (
            <div className="voice-modal-footer">
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="voice-modal-btn secondary"
                  onClick={onBack}
                  disabled={isSaving}
                  title="Return to voice/text input"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>arrow_back</span>
                  <span>Back</span>
                </button>

                {!isManualEntry && (
                  <button
                    type="button"
                    className="voice-modal-btn secondary"
                    onClick={handleToggleEdit}
                    disabled={isSaving}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                      {isEditing ? 'close' : 'edit'}
                    </span>
                    <span>{isEditing ? 'Cancel Edit' : 'Edit'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                ref={reviewButtonRef}
                className="voice-modal-btn primary"
                onClick={handleSaveClick}
                disabled={isSaving}
              >
                {isSaving ? (
                  <>
                    <span className="material-symbols-outlined spin-icon" style={{ fontSize: '18px' }}>
                      progress_activity
                    </span>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>check</span>
                    <span>{isManualEntry && isEditing ? 'Review Transaction' : isMultiple && isEditing ? 'Done Editing' : 'Save Transaction'}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </motion.div>
      </div>
      </AnimatePresence>
      <CategoryModal
        isOpen={quickAddModalOpen}
        onClose={() => setQuickAddModalOpen(false)}
        mode={quickAddMode}
        parentCategory={userCategories.find((c) => c.id === editedCategoryId) || null}
        onSaved={async (saved) => {
          await loadUserCategories();
          if (quickAddMode === 'category') {
            setEditedCategoryId(saved.id);
            setEditedSubcategoryId('');
            setEditedCategory(saved.name);
          } else {
            setEditedSubcategoryId((saved as SubcategoryItem).id);
          }
        }}
        onSelectExisting={(existingName) => {
          if (quickAddMode === 'category') {
            const match = userCategories.find(
              (c) => !c.isArchived && c.name.toLowerCase() === existingName.toLowerCase()
            );
            if (match) {
              setEditedCategoryId(match.id);
              setEditedSubcategoryId('');
              setEditedCategory(match.name);
            }
          } else {
            const parent = userCategories.find((c) => c.id === editedCategoryId);
            const subMatch = parent?.subcategories.find(
              (s) => !s.isArchived && s.name.toLowerCase() === existingName.toLowerCase()
            );
            if (subMatch) {
              setEditedSubcategoryId(subMatch.id);
            }
          }
        }}
      />
    </>,
    document.body
  );
};
