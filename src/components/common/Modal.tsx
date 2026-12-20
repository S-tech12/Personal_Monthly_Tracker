import React, { useEffect, useId, useRef, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/components/Modal.css';

export type ModalSize = 'default' | 'wide' | 'sm' | 'md' | 'lg';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: ModalSize;
  hasUnsavedChanges?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const modalStack: string[] = [];
let savedBodyOverflow: string | null = null;

export const isSharedModalOpen = (): boolean => modalStack.length > 0;

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'default',
  hasUnsavedChanges = false
}) => {
  const modalId = useId();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [stackIndex, setStackIndex] = useState(0);

  const requestClose = useCallback(() => {
    if (modalStack.length > 0 && modalStack[modalStack.length - 1] !== modalId) {
      return;
    }
    if (hasUnsavedChanges) {
      if (!window.confirm('You have unsaved changes. Are you sure you want to close?')) {
        return;
      }
    }
    onClose();
  }, [hasUnsavedChanges, onClose, modalId]);

  const requestCloseRef = useRef<() => void>(() => {});
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    if (modalStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
    }
    if (!modalStack.includes(modalId)) {
      modalStack.push(modalId);
    }
    setStackIndex(modalStack.indexOf(modalId));
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (modalStack[modalStack.length - 1] !== modalId) return;
      const container = dialogRef.current;
      if (!container) return;
      const bodyEl = container.querySelector<HTMLElement>('.modal-body');
      const firstInput = bodyEl?.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
      );
      if (firstInput) {
        firstInput.focus();
      } else {
        container.focus();
      }
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only the topmost modal in the stack handles Escape and Tab focus trapping
      if (modalStack[modalStack.length - 1] !== modalId) return;

      if (e.key === 'Escape' || (e.altKey && e.key.toLowerCase() === 'x')) {
        e.preventDefault();
        e.stopPropagation();
        requestCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      const idx = modalStack.indexOf(modalId);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
      }
      if (modalStack.length === 0) {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
      previousFocusRef.current?.focus?.();
      window.dispatchEvent(new CustomEvent('voicespend:modal-closed'));
    };
  }, [isOpen, modalId]);

  if (!isOpen) return null;

  const sizeClass =
    size === 'wide'
      ? 'wide'
      : size === 'sm'
        ? 'size-sm'
        : size === 'md'
          ? 'size-md'
          : size === 'lg'
            ? 'size-lg'
            : '';

  const zIndex = 10000 + Math.max(0, stackIndex) * 20;

  return createPortal(
    <div className="modal-overlay" style={{ zIndex }} onClick={(e) => e.stopPropagation()}>
      <div className="modal-backdrop" onClick={requestClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`modal-content ${sizeClass} open`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={requestClose}
            aria-label="Close"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="modal-body">{children}</div>

        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};
