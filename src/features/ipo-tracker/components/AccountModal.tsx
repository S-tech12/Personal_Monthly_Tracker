import React, { useState, useEffect } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { ipoService } from '../services/ipoService';
import type { Account } from '../types/ipo.types';
import toast from 'react-hot-toast';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountToEdit?: Account | null;
  onSuccess: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  accountToEdit,
  onSuccess
}) => {
  const [nickname, setNickname] = useState('');
  const [brokerName, setBrokerName] = useState('Zerodha');
  const [balance, setBalance] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (accountToEdit) {
      setNickname(accountToEdit.nickname);
      setBrokerName(accountToEdit.brokerName);
      setBalance(accountToEdit.balance.toString());
    } else {
      setNickname('');
      setBrokerName('Zerodha');
      setBalance('');
    }
  }, [accountToEdit, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) {
      toast.error('Nickname is required');
      return;
    }

    const numBalance = parseFloat(balance) || 0;
    if (numBalance < 0) {
      toast.error('Balance cannot be negative');
      return;
    }

    setIsSubmitting(true);
    try {
      if (accountToEdit) {
        await ipoService.updateAccount(accountToEdit.id, {
          nickname: nickname.trim(),
          brokerName: brokerName.trim(),
          balance: numBalance
        });
        toast.success('Account updated successfully');
      } else {
        await ipoService.addAccount({
          nickname: nickname.trim(),
          brokerName: brokerName.trim(),
          balance: numBalance
        });
        toast.success('Account added successfully');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save account');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdit = Boolean(accountToEdit);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Account' : 'Add New Demat/Bank Account'}
    >
      <form onSubmit={handleSubmit} className="sheet-form">
        <div className="sheet-field">
          <label className="sheet-label">Account Nickname</label>
          <input
            type="text"
            className="sheet-input"
            placeholder="e.g. Zerodha - Self, Groww - Trading"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Broker / Bank</label>
          <select
            className="sheet-input"
            value={brokerName}
            onChange={(e) => setBrokerName(e.target.value)}
          >
            <option value="Zerodha">Zerodha</option>
            <option value="Groww">Groww</option>
            <option value="Angel One">Angel One</option>
            <option value="HDFC Sky">HDFC Sky</option>
            <option value="ICICI Direct">ICICI Direct</option>
            <option value="Kotak Neo">Kotak Neo</option>
            <option value="Upstox">Upstox</option>
            <option value="Dhan">Dhan</option>
            <option value="State Bank of India">SBI ASBA</option>
            <option value="HDFC Bank">HDFC Bank ASBA</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Current Account Balance (₹)</label>
          <input
            type="number"
            step="any"
            min="0"
            className="sheet-input"
            placeholder="e.g. 150000"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            required
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem' }}>
          <Button
            type="button"
            variant="outline"
            style={{ flex: 1 }}
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            style={{ flex: 1 }}
            disabled={isSubmitting}
            icon={isEdit ? 'save' : 'add'}
          >
            {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Account'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

