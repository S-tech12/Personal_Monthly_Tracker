import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { ipoService } from '../services/ipoService';
import type { Reminder, ReminderSettings } from '../types/ipo.types';
import { formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

export const IPORemindersPage: React.FC = () => {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [settings, setSettings] = useState<ReminderSettings>({
    emailReminder: true,
    inAppReminder: true,
    timeOfDay: '09:00 AM'
  });
  const [activeTab, setActiveTab] = useState<'pending' | 'done'>('pending');

  const loadData = async () => {
    const list = await ipoService.getReminders();
    setReminders(list);
    const s = ipoService.getReminderSettings();
    setSettings(s);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMarkDone = async (id: string) => {
    try {
      await ipoService.markReminderDone(id);
      toast.success('Reminder marked as completed');
      loadData();
    } catch {
      toast.error('Failed to update reminder');
    }
  };

  const handleToggleSetting = (field: keyof ReminderSettings, val: any) => {
    const updated = { ...settings, [field]: val };
    setSettings(updated);
    ipoService.saveReminderSettings(updated);
    toast.success('Reminder settings saved');
  };

  const pendingList = reminders.filter((r) => r.status !== 'done');
  const doneList = reminders.filter((r) => r.status === 'done');
  const displayedList = activeTab === 'pending' ? pendingList : doneList;

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                notifications_active
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">IPO Reminders & Alerts</h1>
              <p className="ipo-page-subtitle">
                Scheduled alerts for allotment checks, UPI mandate unblocks & balance verification
              </p>
            </div>
          </div>
        </div>

        <IpoTabsNav remindersCount={pendingList.length} />

        {/* Tab switch between Pending & Completed */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`filter-chip ${activeTab === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveTab('pending')}
          >
            Pending ({pendingList.length})
          </button>
          <button
            type="button"
            className={`filter-chip ${activeTab === 'done' ? 'active' : ''}`}
            onClick={() => setActiveTab('done')}
          >
            Completed ({doneList.length})
          </button>
        </div>

        {/* Reminders List */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem', alignItems: 'flex-start' }}>
          <div className="reminders-list">
            {displayedList.length === 0 ? (
              <div className="empty-state-card">
                <div className="empty-state-icon">
                  <span className="material-symbols-outlined">notifications_off</span>
                </div>
                <h3 className="empty-state-title">No Reminders Here</h3>
                <p className="empty-state-desc">
                  {activeTab === 'pending'
                    ? 'All pending reminders have been marked done.'
                    : 'No completed reminders yet.'}
                </p>
              </div>
            ) : (
              displayedList.map((rem) => {
                const isDue = rem.status === 'due';
                const isDone = rem.status === 'done';

                return (
                  <div
                    key={rem.id}
                    className={`reminder-card ${isDue ? 'due' : ''} ${isDone ? 'done' : ''}`}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                        <span
                          className="material-symbols-outlined"
                          style={{
                            fontSize: '16px',
                            color: rem.type === 'allotment' ? 'var(--color-primary)' : rem.type === 'refund' ? 'var(--color-secondary)' : 'var(--color-warning)'
                          }}
                        >
                          {rem.type === 'allotment' ? 'how_to_reg' : rem.type === 'refund' ? 'currency_exchange' : 'verified'}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-on-surface-variant)' }}>
                          {rem.type} • Due: {formatShortDate(rem.dueDate)} ({getRelativeDateLabel(rem.dueDate)})
                        </span>
                      </div>

                      <div className="reminder-title">{rem.title}</div>
                      <div className="reminder-desc">{rem.description}</div>
                    </div>

                    <div className="reminder-actions">
                      {!isDone ? (
                        <Button
                          variant="outline"
                          onClick={() => handleMarkDone(rem.id)}
                          style={{ padding: '6px 12px', fontSize: '12px', height: 'auto' }}
                          icon="done"
                        >
                          Mark Done
                        </Button>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--color-secondary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                            check_circle
                          </span>
                          Done
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Settings Area (UI only) */}
          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-2xl)',
              padding: '1.25rem',
              boxShadow: 'var(--shadow-xs)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem' }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                tune
              </span>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-on-surface)' }}>
                Notification Preferences
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* In-app Notification Toggle */}
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--color-on-surface)' }}>
                    In-App Alerts
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                    Show badge & banner reminders
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.inAppReminder}
                  onChange={(e) => handleToggleSetting('inAppReminder', e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
                />
              </label>

              {/* Email Notification Toggle */}
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--color-on-surface)' }}>
                    Email Summaries
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)' }}>
                    Morning email of today's IPO events
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.emailReminder}
                  onChange={(e) => handleToggleSetting('emailReminder', e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
                />
              </label>

              {/* Time of day select */}
              <div className="sheet-field">
                <label className="sheet-label">Notification Time</label>
                <select
                  className="sheet-input"
                  value={settings.timeOfDay}
                  onChange={(e) => handleToggleSetting('timeOfDay', e.target.value)}
                >
                  <option value="08:00 AM">08:00 AM (Market Opening)</option>
                  <option value="09:00 AM">09:00 AM</option>
                  <option value="12:00 PM">12:00 PM (Mid-day)</option>
                  <option value="06:00 PM">06:00 PM (Post-Market / Allotments)</option>
                  <option value="09:00 PM">09:00 PM (Late Night)</option>
                </select>
              </div>

              <div style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)', borderTop: '1px dashed var(--color-outline-variant)', paddingTop: '8px' }}>
                * Reminders are simulated via local state and will connect to Web Push / SendGrid once backend services are active.
              </div>
            </div>
          </div>
        </div>
      </main>

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};

