import React, { useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Table } from '../../../components/common/Table';
import { Button } from '../../../components/common/Button';
import { ScreenshotImporter, type PreparedImage } from '../../../components/common/ScreenshotImporter';
import { AddUpcomingIpoModal } from './AddUpcomingIpoModal';
import { ipoService } from '../services/ipoService';
import toast from 'react-hot-toast';

interface ExtractedIpoRow {
  rowId: string;
  companyName: string;
  priceBandLow: number | null;
  priceBandHigh: number | null;
  priceBand: string;
  lotSizeShares: number | null;
  openDate: string;
  closeDate: string;
  allotmentDate: string;
  listingDate: string;
  notes: string;
  isDuplicate: boolean;
  status: 'Ready' | 'Check' | 'Missing';
  flagReason: string;
}

interface UpcomingIpoScreenshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onEnterManually: () => void;
}

export const UpcomingIpoScreenshotModal: React.FC<UpcomingIpoScreenshotModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onEnterManually
}) => {
  const [rows, setRows] = useState<ExtractedIpoRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<ExtractedIpoRow | null>(null);

  const handleRead = async (images: PreparedImage[], signal: AbortSignal, requestId: string) => {
    setIsReading(true);
    setErrorMsg(null);
    try {
      const res = await ipoService.extractUpcomingIpoScreenshots(
        images.map((i) => i.file),
        signal,
        requestId
      );
      const list: ExtractedIpoRow[] = res.rows || [];
      setRows(list);
      setSelectedIds(list.filter((r) => r.status === 'Ready' && !r.isDuplicate).map((r) => r.rowId));
      if (list.length === 0) {
        setErrorMsg('No upcoming IPOs detected in this screenshot. Try a clearer image or enter manually.');
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setErrorMsg(err.message || 'Could not read screenshot');
    } finally {
      setIsReading(false);
    }
  };

  const handleAddSelected = async () => {
    const readySelected = rows.filter(
      (r) => selectedIds.includes(r.rowId) && r.status === 'Ready'
    );
    if (readySelected.length === 0) {
      toast.error('Select at least one Ready IPO row');
      return;
    }
    setIsSaving(true);
    try {
      const items = readySelected.map((r) => ({
        companyName: r.companyName,
        priceBand: r.priceBand,
        shares: r.lotSizeShares || 1,
        openingDate: r.openDate,
        closingDate: r.closeDate,
        resultDate: r.allotmentDate || r.closeDate,
        listingDate: r.listingDate || r.allotmentDate || r.closeDate
      }));
      await ipoService.saveUpcomingIposBulk(items);
      toast.success(`Added ${items.length} upcoming IPO(s)`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to add selected IPOs');
    } finally {
      setIsSaving(false);
    }
  };

  const badgeStyle = (status: ExtractedIpoRow['status']): React.CSSProperties => {
    if (status === 'Ready') {
      return { background: 'rgba(22, 163, 74, 0.14)', color: 'var(--color-secondary)', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
    }
    if (status === 'Check') {
      return { background: 'rgba(245, 158, 11, 0.16)', color: '#b45309', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
    }
    return { background: 'rgba(220, 38, 38, 0.14)', color: 'var(--color-error)', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 };
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title="Import Upcoming IPO from Screenshot" size="wide">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <ScreenshotImporter
            maxImages={1}
            isReading={isReading}
            errorMsg={errorMsg}
            onImagesReady={() => {
              setRows([]);
              setSelectedIds([]);
              setErrorMsg(null);
            }}
            onReadClick={handleRead}
            onCancelRead={() => setIsReading(false)}
            onEnterManually={() => {
              onClose();
              onEnterManually();
            }}
          >
            {rows.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <Table<ExtractedIpoRow>
                  data={rows}
                  keyExtractor={(r) => r.rowId}
                  mobileMode="cards"
                  columns={[
                    {
                      key: 'select',
                      header: 'Pick',
                      render: (r) => (
                        <input
                          type="checkbox"
                          disabled={r.status !== 'Ready'}
                          checked={selectedIds.includes(r.rowId)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, r.rowId] : prev.filter((id) => id !== r.rowId)
                            )
                          }
                        />
                      )
                    },
                    { key: 'companyName', header: 'Company', priority: 'primary', render: (r) => <strong>{r.companyName || '-'}</strong> },
                    { key: 'priceBand', header: 'Price Band', render: (r) => (r.priceBand ? `₹${r.priceBand}` : '-') },
                    { key: 'lotSizeShares', header: 'Lot Size', render: (r) => r.lotSizeShares ?? '-' },
                    { key: 'openDate', header: 'Open', render: (r) => r.openDate || '-' },
                    { key: 'closeDate', header: 'Close', render: (r) => r.closeDate || '-' },
                    { key: 'allotmentDate', header: 'Result', render: (r) => r.allotmentDate || '-' },
                    { key: 'listingDate', header: 'Listing', render: (r) => r.listingDate || '-' },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (r) => (
                        <div>
                          <span style={badgeStyle(r.status)}>{r.isDuplicate ? 'Already added' : r.status}</span>
                          {r.flagReason && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--color-on-surface-muted)', marginTop: '2px' }}>
                              {r.flagReason}
                            </div>
                          )}
                        </div>
                      )
                    },
                    {
                      key: 'actions',
                      header: 'Edit',
                      isActions: true,
                      render: (r) => (
                        <Button
                          type="button"
                          variant="outline"
                          style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                          onClick={() => setEditingRow(r)}
                        >
                          Edit
                        </Button>
                      )
                    }
                  ]}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isSaving || selectedIds.length === 0}
                    onClick={handleAddSelected}
                  >
                    {isSaving ? 'Adding...' : `Add selected (${selectedIds.length})`}
                  </Button>
                </div>
              </div>
            ) : null}
          </ScreenshotImporter>
        </div>
      </Modal>

      {editingRow && (
        <AddUpcomingIpoModal
          isOpen={Boolean(editingRow)}
          onClose={() => setEditingRow(null)}
          initialValues={{
            companyName: editingRow.companyName,
            priceBand: editingRow.priceBand,
            shares: editingRow.lotSizeShares || '',
            openingDate: editingRow.openDate,
            closingDate: editingRow.closeDate,
            resultDate: editingRow.allotmentDate,
            listingDate: editingRow.listingDate
          }}
          onSuccess={() => {
            setRows([]);
            setSelectedIds([]);
            setEditingRow(null);
            onSuccess();
            onClose();
          }}
        />
      )}
    </>
  );
};
