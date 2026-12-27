import React from 'react';
import { useSettings } from '../hooks/useSettings';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { Select } from '../components/common/Select';
import { Toggle } from '../components/common/Toggle';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { useBudget } from '../hooks/useBudget';
import { formatAmountWithCurrency } from '../utils/formatCurrency';
import { MAIN_NAV_ITEMS } from '../constants/navigation';
import { Loader } from '../components/common/Loader';
import { Section } from '../components/layout/Section';
import { BackToTop } from '../components/layout/BackToTop';
import { AiUsageDiagnosticsCard } from '../components/settings/AiUsageDiagnosticsCard';
import { webauthnService } from '../services/webauthnService';
import type { RegisteredDevice } from '../services/webauthnService';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import '../styles/pages/SettingsPage.css';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    isLoading,
    isSaving,
    handleSettingChange,
    handleToggleChange,
    handleSaveChanges
  } = useSettings();

  const {
    categoryBudgets,
    isLoading: isBudgetsLoading,
    handleUpsertCategoryBudget
  } = useBudget();

  const [isCategoryModalOpen, setIsCategoryModalOpen] = React.useState(false);
  const [editingCategory, setEditingCategory] = React.useState<string>('');
  const [categoryLimit, setCategoryLimit] = React.useState('');

  // Fingerprint / WebAuthn devices state
  const { user } = useAuth();
  const webAuthnSupported = webauthnService.isSupported();
  const [devices, setDevices] = React.useState<RegisteredDevice[]>([]);
  const [isDevicesLoading, setIsDevicesLoading] = React.useState(false);
  const [deviceName, setDeviceName] = React.useState(() => webauthnService.getDefaultDeviceName());
  const [isRegisteringDevice, setIsRegisteringDevice] = React.useState(false);
  const [isTestingFingerprint, setIsTestingFingerprint] = React.useState(false);
  const [fingerprintStatus, setFingerprintStatus] = React.useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [passwordModalAction, setPasswordModalAction] = React.useState<
    | { type: 'enable' }
    | { type: 'remove'; id: string; name: string }
    | null
  >(null);
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [passwordModalError, setPasswordModalError] = React.useState<string | null>(null);

  const loadDevices = async () => {
    setIsDevicesLoading(true);
    try {
      const list = await webauthnService.listDevices();
      setDevices(list);
    } catch {
      // ignore if unavailable
    } finally {
      setIsDevicesLoading(false);
    }
  };

  React.useEffect(() => {
    loadDevices();
  }, []);

  const openPasswordConfirmModal = (action: { type: 'enable' } | { type: 'remove'; id: string; name: string }) => {
    setFingerprintStatus(null);
    setPasswordModalError(null);
    setConfirmPassword('');
    setPasswordModalAction(action);
  };

  const handleConfirmPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalAction) return;
    if (!confirmPassword) {
      setPasswordModalError('Please enter your current password.');
      return;
    }

    setPasswordModalError(null);

    if (passwordModalAction.type === 'enable') {
      setIsRegisteringDevice(true);
      try {
        await webauthnService.registerDevice(
          deviceName.trim() || webauthnService.getDefaultDeviceName(),
          confirmPassword,
          user?.email
        );
        setPasswordModalAction(null);
        setConfirmPassword('');
        setFingerprintStatus({ type: 'success', text: 'Fingerprint enabled on this device!' });
        toast.success('Fingerprint enabled on this device!');
        await loadDevices();
      } catch (err: any) {
        const msg = err?.message || 'Failed to enable fingerprint login';
        setPasswordModalError(msg);
        setFingerprintStatus({ type: 'error', text: msg });
        toast.error(msg);
      } finally {
        setIsRegisteringDevice(false);
      }
      return;
    }

    if (passwordModalAction.type === 'remove') {
      setIsRegisteringDevice(true);
      try {
        await webauthnService.removeDevice(passwordModalAction.id, confirmPassword);
        setPasswordModalAction(null);
        setConfirmPassword('');
        setFingerprintStatus({ type: 'success', text: 'Device removed successfully.' });
        toast.success('Device removed');
        await loadDevices();
      } catch (err: any) {
        const msg = err?.message || 'Failed to remove device';
        setPasswordModalError(msg);
        toast.error(msg);
      } finally {
        setIsRegisteringDevice(false);
      }
    }
  };

  const handleTestFingerprint = async () => {
    setFingerprintStatus(null);
    setIsTestingFingerprint(true);
    try {
      await webauthnService.authenticateWithFingerprint(user?.email);
      const msg = 'Fingerprint verified! This device is ready for login.';
      setFingerprintStatus({ type: 'success', text: msg });
      toast.success(msg);
      await loadDevices();
    } catch (err: any) {
      const msg = err?.message || 'Fingerprint test failed.';
      setFingerprintStatus({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setIsTestingFingerprint(false);
    }
  };

  const openCategoryModal = (budget: any) => {
    setEditingCategory(budget.category);
    setCategoryLimit(budget.monthlyLimit.toString());
    setIsCategoryModalOpen(true);
  };

  const onSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || !categoryLimit) return;
    try {
      const budget = categoryBudgets.find(b => b.category === editingCategory);
      if (budget) {
        await handleUpsertCategoryBudget(editingCategory, parseFloat(categoryLimit), budget.currency);
      }
      setIsCategoryModalOpen(false);
    } catch (err) {
      // Error handled in hook
    }
  };

  const currencyOptions = [
    { label: 'INR - Indian Rupee (₹)', value: 'INR' },
    { label: 'USD - US Dollar ($)', value: 'USD' },
    { label: 'EUR - Euro (€)', value: 'EUR' },
    { label: 'GBP - British Pound (£)', value: 'GBP' }
  ];

  if (isLoading || !settings) {
    return (
      <div className="settings-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading account settings..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  return (
    <div className="settings-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      {/* Hero Header */}
      <Section variant="gradient" className="settings-hero-section">
        <div className="settings-hero-header">
          <div>
            <div className="settings-hero-badge">
              <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>tune</span>
              <span>Preferences</span>
            </div>
            <h1 className="settings-page-title">Account Settings</h1>
            <p className="settings-page-subhead">
              Customize your default currency, notification frequencies, and automated spend reports.
            </p>
          </div>

          <button 
            type="button" 
            className="save-changes-hero-btn"
            onClick={handleSaveChanges}
            disabled={isSaving}
          >
            <span className="material-symbols-outlined">save</span>
            <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </Section>

      {/* Main Settings Sections */}
      <Section variant="plain" withDivider className="settings-content-section">
        <div className="settings-grid-layout">
          {/* Card 1: Preferences */}
          <div className="settings-card-box">
            <div className="settings-box-header">
              <span className="material-symbols-outlined text-primary">payments</span>
              <h2 className="settings-box-title">Regional & Reports</h2>
            </div>
            
            <div className="settings-box-content">
              <div className="settings-field-group">
                <Select 
                  label="Default Transaction Currency"
                  options={currencyOptions}
                  value={settings.defaultCurrency}
                  onChange={(e) => handleSettingChange('defaultCurrency', e.target.value)}
                />
              </div>
              
              <div className="settings-field-group">
                <label className="form-label">
                  Automated Report Frequency
                </label>
                <SegmentedControl 
                  options={['Weekly', 'Monthly']}
                  value={settings.reportFrequency === 'weekly' ? 'Weekly' : 'Monthly'}
                  onChange={(val) => handleSettingChange('reportFrequency', val.toLowerCase())}
                />
              </div>
            </div>
          </div>

          {/* Card 2: Notifications */}
          <div className="settings-card-box">
            <div className="settings-box-header">
              <span className="material-symbols-outlined text-primary">notifications_active</span>
              <h2 className="settings-box-title">Alerts & Notifications</h2>
            </div>
            
            <div className="settings-toggle-list">
              <div className="settings-toggle-item">
                <div>
                  <p className="settings-toggle-title">Budget threshold alerts</p>
                  <p className="settings-toggle-desc">Instant notification upon reaching 80% of limit</p>
                </div>
                <Toggle 
                  checked={settings.notificationPreferences.budgetAlerts}
                  onChange={() => handleToggleChange('budgetAlerts')}
                  aria-label="Toggle budget alerts"
                />
              </div>
              
              <div className="settings-toggle-item">
                <div>
                  <p className="settings-toggle-title">Report delivery emails</p>
                  <p className="settings-toggle-desc">Receive periodic spending breakdown to your inbox</p>
                </div>
                <Toggle 
                  checked={settings.notificationPreferences.reportEmails}
                  onChange={() => handleToggleChange('reportEmails')}
                  aria-label="Toggle report emails"
                />
              </div>
              
              <div className="settings-toggle-item">
                <div>
                  <p className="settings-toggle-title">Unusual spending spikes</p>
                  <p className="settings-toggle-desc">Anomaly detection for unexpected transactions</p>
                </div>
                <Toggle 
                  checked={settings.notificationPreferences.unusualSpendingAlerts}
                  onChange={() => handleToggleChange('unusualSpendingAlerts')}
                  aria-label="Toggle unusual spending"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Category Limits Quick Reference */}
        <div className="settings-card-box mt-6">
          <div className="settings-box-header">
            <span className="material-symbols-outlined text-primary">category</span>
            <h2 className="settings-box-title">Active Category Caps</h2>
          </div>
          
          <div className="settings-category-caps-list">
            {!isBudgetsLoading && categoryBudgets.length > 0 ? (
              categoryBudgets.map(budget => (
                <div key={budget.category} className="settings-category-cap-row">
                  <div>
                    <p className="settings-toggle-title">{budget.category}</p>
                    <p className="settings-toggle-desc">
                      Monthly ceiling: <strong style={{ color: 'var(--color-on-surface)' }}>{formatAmountWithCurrency(budget.monthlyLimit, budget.currency)}</strong>
                    </p>
                  </div>
                  <Button 
                    variant="outline" 
                    onClick={() => openCategoryModal(budget)}
                    style={{ padding: '8px 16px', minWidth: 'auto', height: '40px' }}
                  >
                    Edit Limit
                  </Button>
                </div>
              ))
            ) : (
              <div style={{ padding: '1rem', color: 'var(--color-on-surface-muted)' }}>
                No category budgets configured yet.
              </div>
            )}
          </div>
        </div>

        {/* Fingerprint Login (WebAuthn / Passkeys) */}
        <div className="settings-card-box mt-6">
          <div className="settings-box-header">
            <span className="material-symbols-outlined text-primary">fingerprint</span>
            <h2 className="settings-box-title">Fingerprint Login</h2>
          </div>

          <div className="settings-box-content">
            {!webAuthnSupported ? (
              <p className="settings-toggle-desc">
                Your current browser does not support WebAuthn / Fingerprint passkeys. Password login remains active.
              </p>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    gap: '0.75rem',
                    alignItems: 'flex-end',
                    flexWrap: 'wrap',
                    marginBottom: '1rem'
                  }}
                >
                  <div style={{ flex: '1 1 220px' }}>
                    <label className="form-field-label" htmlFor="fingerprint-device-name">
                      Device Name
                    </label>
                    <input
                      id="fingerprint-device-name"
                      type="text"
                      className="form-field-input"
                      value={deviceName}
                      onChange={(e) => setDeviceName(e.target.value)}
                      placeholder="e.g. Chrome on Windows"
                      maxLength={100}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    icon="fingerprint"
                    onClick={() => openPasswordConfirmModal({ type: 'enable' })}
                    disabled={isRegisteringDevice || devices.length >= 5}
                  >
                    {devices.length >= 5
                      ? 'Max 5 Devices Reached'
                      : isRegisteringDevice
                        ? 'Confirming...'
                        : 'Enable on this device'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    icon="verified_user"
                    onClick={handleTestFingerprint}
                    disabled={isTestingFingerprint || devices.length === 0}
                  >
                    {isTestingFingerprint ? 'Testing...' : 'Test fingerprint'}
                  </Button>
                </div>

                {fingerprintStatus && (
                  <p
                    style={{
                      color:
                        fingerprintStatus.type === 'error'
                          ? 'var(--color-error)'
                          : 'var(--color-secondary)',
                      fontSize: '0.85rem',
                      marginBottom: '1rem'
                    }}
                  >
                    {fingerprintStatus.text}
                  </p>
                )}

                <div className="settings-toggle-row" style={{ marginBottom: '1rem' }}>
                  <div>
                    <p className="settings-toggle-title">Ask for fingerprint before sensitive actions</p>
                    <p className="settings-toggle-desc">
                      Require fingerprint confirmation before withdrawing money, emailing reports, or deleting data.
                    </p>
                  </div>
                  <Toggle
                    checked={Boolean(settings.requireFingerprintForSensitiveActions)}
                    onChange={() =>
                      handleSettingChange(
                        'requireFingerprintForSensitiveActions',
                        !settings.requireFingerprintForSensitiveActions
                      )
                    }
                    aria-label="Toggle fingerprint for sensitive actions"
                  />
                </div>

                <div>
                  <p className="settings-toggle-title" style={{ marginBottom: '0.5rem' }}>
                    Registered Devices ({devices.length}/5)
                  </p>
                  {isDevicesLoading ? (
                    <p className="settings-toggle-desc">Loading devices...</p>
                  ) : devices.length === 0 ? (
                    <p className="settings-toggle-desc">No fingerprint devices registered yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      {devices.map((dev) => (
                        <div
                          key={dev.id}
                          className="settings-category-cap-row"
                          style={{ padding: '0.75rem 1rem' }}
                        >
                          <div>
                            <p className="settings-toggle-title">{dev.deviceName}</p>
                            <p className="settings-toggle-desc">
                              Transports: {(dev.transports && dev.transports.length > 0 ? dev.transports.join(', ') : 'internal')}
                              {' • '}Added: {new Date(dev.createdAt).toLocaleDateString('en-IN')}
                              {dev.lastUsedAt
                                ? ` • Last used: ${new Date(dev.lastUsedAt).toLocaleDateString('en-IN')}`
                                : ''}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => openPasswordConfirmModal({ type: 'remove', id: dev.id, name: dev.deviceName })}
                            style={{ padding: '6px 14px', minWidth: 'auto', height: '36px' }}
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </Section>

      <Section>
        <div className="settings-card">
          <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 800 }}>
            AI Screenshot Import Usage
          </h2>
          <p style={{ margin: '0 0 0.85rem', fontSize: '0.84rem', color: 'var(--color-on-surface-muted)' }}>
            Monitor daily free-tier Gemini reads and test model connectivity
          </p>
          <AiUsageDiagnosticsCard />
        </div>
      </Section>

      <BackToTop />
      <BottomNav navItems={MAIN_NAV_ITEMS} />

      <Modal isOpen={isCategoryModalOpen} onClose={() => setIsCategoryModalOpen(false)} title="Edit Category Limit">
        <form className="modal-form" onSubmit={onSaveCategory}>
          <div className="form-group">
            <label className="form-label">Category Name</label>
            <input 
              type="text" 
              className="form-input" 
              value={editingCategory}
              disabled
            />
          </div>
          <div className="form-group">
            <label className="form-label">Monthly Limit ({editingCategory && categoryBudgets.find(b => b.category === editingCategory)?.currency})</label>
            <input 
              type="number" 
              className="form-input" 
              placeholder="0.00"
              value={categoryLimit}
              onChange={(e) => setCategoryLimit(e.target.value)}
              required
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn-cancel" onClick={() => setIsCategoryModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn-submit">Save Changes</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(passwordModalAction)}
        onClose={() => {
          if (!isRegisteringDevice) {
            setPasswordModalAction(null);
            setConfirmPassword('');
            setPasswordModalError(null);
          }
        }}
        title={
          passwordModalAction?.type === 'remove'
            ? `Remove "${passwordModalAction.name}"`
            : 'Confirm Password to Enable Fingerprint'
        }
      >
        <form className="modal-form" onSubmit={handleConfirmPasswordSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="webauthn-current-password">
              Current Password
            </label>
            <input
              id="webauthn-current-password"
              type="password"
              className="form-input"
              placeholder="Enter your current password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoFocus
              required
            />
            {passwordModalError && (
              <p style={{ color: 'var(--color-error)', fontSize: '0.8rem', marginTop: '0.4rem' }}>
                {passwordModalError}
              </p>
            )}
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn-cancel"
              onClick={() => setPasswordModalAction(null)}
              disabled={isRegisteringDevice}
            >
              Cancel
            </button>
            <button type="submit" className="btn-submit" disabled={isRegisteringDevice}>
              {isRegisteringDevice
                ? 'Verifying...'
                : passwordModalAction?.type === 'remove'
                  ? 'Remove Device'
                  : 'Continue'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
