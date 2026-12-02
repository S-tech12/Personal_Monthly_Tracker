import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

export interface EmailReportRange {
  mode: 'current_month' | 'custom';
  fromDate?: string;
  toDate?: string;
}

interface EmailReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  onSend: (range: EmailReportRange) => Promise<void>;
  isSending?: boolean;
}

export const EmailReportModal: React.FC<EmailReportModalProps> = ({
  isOpen,
  onClose,
  title = 'Email Report',
  onSend,
  isSending = false
}) => {
  const [selectedSection, setSelectedSection] = useState<'none' | 'custom'>('none');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedSection('none');
      setFromDate('');
      setToDate('');
      setError(null);
    }
  }, [isOpen]);

  const handleCurrentMonth = async () => {
    setError(null);
    await onSend({ mode: 'current_month' });
    onClose();
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromDate || !toDate) {
      setError('Please select both From Date and To Date.');
      return;
    }
    if (fromDate > toDate) {
      setError('From Date cannot be after To Date.');
      return;
    }
    setError(null);
    await onSend({ mode: 'custom', fromDate, toDate });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {error && (
          <div
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--color-error) 14%, transparent)',
              color: 'var(--color-error)',
              fontSize: '0.85rem',
              fontWeight: 600
            }}
          >
            {error}
          </div>
        )}

        {/* Section 1: Current Month Report */}
        <div
          style={{
            padding: '1rem',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-outline-variant)',
            background: 'var(--color-surface-container)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap'
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>Current Month Report</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)', marginTop: '2px' }}>
              Includes only this month&apos;s transactions and activity
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            icon="send"
            onClick={handleCurrentMonth}
            disabled={isSending}
          >
            {isSending && selectedSection === 'none' ? 'Sending...' : 'Send Current Month'}
          </Button>
        </div>

        {/* Section 2: Choose Custom Date */}
        <div
          style={{
            padding: '1rem',
            borderRadius: 'var(--radius-lg)',
            border:
              selectedSection === 'custom'
                ? '1px solid var(--color-primary)'
                : '1px solid var(--color-outline-variant)',
            background: 'var(--color-surface-container)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap'
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>Choose Custom Date</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)', marginTop: '2px' }}>
                Pick a From Date and To Date to filter transactions
              </div>
            </div>
            {selectedSection !== 'custom' && (
              <Button
                type="button"
                variant="outline"
                icon="date_range"
                onClick={() => setSelectedSection('custom')}
                disabled={isSending}
              >
                Select Dates
              </Button>
            )}
          </div>

          {selectedSection === 'custom' && (
            <form
              onSubmit={handleCustomSubmit}
              style={{
                marginTop: '1rem',
                paddingTop: '1rem',
                borderTop: '1px solid var(--color-outline-variant)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem'
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="sheet-field">
                  <label className="sheet-label">From Date *</label>
                  <input
                    type="date"
                    className="sheet-input"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    required
                  />
                </div>
                <div className="sheet-field">
                  <label className="sheet-label">To Date *</label>
                  <input
                    type="date"
                    className="sheet-input"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedSection('none')}
                  disabled={isSending}
                >
                  Back
                </Button>
                <Button type="submit" variant="primary" icon="send" disabled={isSending}>
                  {isSending ? 'Sending...' : 'Send Custom Report'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
};

