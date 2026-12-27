import React, { useState, useEffect } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { UpcomingIpo } from '../types/ipo.types';
import { getTodayDateString, addDaysToDate } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface AddUpcomingIpoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  ipoToEdit?: UpcomingIpo | null;
  initialValues?: {
    companyName?: string;
    priceBand?: string;
    shares?: number | string;
    openingDate?: string;
    closingDate?: string;
    resultDate?: string;
    listingDate?: string;
  } | null;
}

export const AddUpcomingIpoModal: React.FC<AddUpcomingIpoModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  ipoToEdit = null,
  initialValues = null
}) => {
  const today = getTodayDateString();

  const [companyName, setCompanyName] = useState('');
  const [priceBand, setPriceBand] = useState('');
  const [shares, setShares] = useState('');
  const [openingDate, setOpeningDate] = useState(addDaysToDate(today, 1));
  const [closingDate, setClosingDate] = useState(addDaysToDate(today, 3));
  const [resultDate, setResultDate] = useState(addDaysToDate(today, 5));
  const [listingDate, setListingDate] = useState(addDaysToDate(today, 7));
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (ipoToEdit) {
      setCompanyName(ipoToEdit.companyName);
      setPriceBand(ipoToEdit.priceBand);
      setShares(String(ipoToEdit.shares));
      setOpeningDate(ipoToEdit.openingDate);
      setClosingDate(ipoToEdit.closingDate);
      setResultDate(ipoToEdit.resultDate);
      setListingDate(ipoToEdit.listingDate);
    } else if (initialValues) {
      setCompanyName(initialValues.companyName || '');
      setPriceBand(initialValues.priceBand || '');
      setShares(initialValues.shares ? String(initialValues.shares) : '');
      setOpeningDate(initialValues.openingDate || addDaysToDate(today, 1));
      setClosingDate(initialValues.closingDate || addDaysToDate(today, 3));
      setResultDate(initialValues.resultDate || addDaysToDate(today, 5));
      setListingDate(initialValues.listingDate || addDaysToDate(today, 7));
    } else {
      setCompanyName('');
      setPriceBand('');
      setShares('');
      setOpeningDate(addDaysToDate(today, 1));
      setClosingDate(addDaysToDate(today, 3));
      setResultDate(addDaysToDate(today, 5));
      setListingDate(addDaysToDate(today, 7));
    }
  }, [isOpen, ipoToEdit, today]);

  const handleReset = () => {
    setCompanyName('');
    setPriceBand('');
    setShares('');
    setOpeningDate(addDaysToDate(today, 1));
    setClosingDate(addDaysToDate(today, 3));
    setResultDate(addDaysToDate(today, 5));
    setListingDate(addDaysToDate(today, 7));
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!companyName.trim()) {
      toast.error('Company Name is required');
      return;
    }

    if (!priceBand.trim()) {
      toast.error('Price Band is required (e.g. ₹371 - ₹390)');
      return;
    }

    const numShares = parseInt(shares, 10);
    if (!shares || isNaN(numShares) || numShares < 1) {
      toast.error('Shares must be at least 1');
      return;
    }

    if (!openingDate) {
      toast.error('Opening Date is required');
      return;
    }

    if (!closingDate) {
      toast.error('Closing Date is required');
      return;
    }

    if (!resultDate) {
      toast.error('Result Date is required');
      return;
    }

    if (!listingDate) {
      toast.error('Listing Date is required');
      return;
    }

    if (new Date(closingDate) < new Date(openingDate)) {
      toast.error('Closing Date cannot be before Opening Date');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        companyName: companyName.trim(),
        priceBand: priceBand.trim(),
        shares: numShares,
        openingDate,
        closingDate,
        resultDate,
        listingDate
      };

      if (ipoToEdit) {
        await ipoService.updateUpcomingIpo(ipoToEdit.id, payload);
        toast.success(`${companyName.trim()} updated`);
      } else {
        await ipoService.addUpcomingIpo(payload);
        if (closingDate < today) {
          toast(
            `${companyName.trim()} was saved, but its closing date (${closingDate}) has already passed — it is automatically marked closed and hidden from active Upcoming IPOs.`,
            { icon: '⚠️', duration: 6000 }
          );
        } else {
          toast.success(`${companyName.trim()} added to Upcoming IPOs`);
        }
      }

      handleReset();
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || `Failed to ${ipoToEdit ? 'update' : 'add'} upcoming IPO`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={ipoToEdit ? 'Edit Upcoming IPO' : 'Add Upcoming IPO'}
      size="wide"
    >
      <form onSubmit={handleSubmit} className="sheet-form">
        <div className="modal-scroll-content">
          {/* Company Name */}
          <div className="sheet-field">
            <label className="sheet-label">Company Name *</label>
            <input
              type="text"
              className="sheet-input"
              placeholder="e.g. Swiggy Limited, NTPC Green Energy"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
              autoFocus
            />
          </div>

          {/* Price Band & Shares */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Price Band *</label>
              <input
                type="text"
                className="sheet-input"
                placeholder="e.g. ₹371 - ₹390"
                value={priceBand}
                onChange={(e) => setPriceBand(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Shares (Lot Size) *</label>
              <input
                type="number"
                min="1"
                step="1"
                className="sheet-input"
                placeholder="e.g. 38"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Issue Dates */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Opening Date *</label>
              <input
                type="date"
                className="sheet-input"
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Closing Date *</label>
              <input
                type="date"
                className="sheet-input"
                value={closingDate}
                onChange={(e) => setClosingDate(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Result & Listing Dates */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="sheet-field">
              <label className="sheet-label">Result Date (Allotment) *</label>
              <input
                type="date"
                className="sheet-input"
                value={resultDate}
                onChange={(e) => setResultDate(e.target.value)}
                required
              />
            </div>

            <div className="sheet-field">
              <label className="sheet-label">Listing Date *</label>
              <input
                type="date"
                className="sheet-input"
                value={listingDate}
                onChange={(e) => setListingDate(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        {/* Sticky footer action buttons */}
        <div className="modal-sticky-footer">
          <Button
            type="button"
            variant="outline"
            style={{ minWidth: '100px' }}
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            icon="add"
            style={{ minWidth: '160px' }}
          >
            {isSubmitting ? 'Adding...' : 'Add Upcoming IPO'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

