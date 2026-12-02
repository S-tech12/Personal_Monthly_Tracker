import React, { useState, useEffect } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { IpoStatusBadge } from '../components/IpoStatusBadge';
import { QuickApplyModal } from '../components/QuickApplyModal';
import { QuickResultModal } from '../components/QuickResultModal';
import { ipoService } from '../services/ipoService';
import type { IpoGroup, IpoStatus } from '../types/ipo.types';
import { formatRupees, formatShortDate, getRelativeDateLabel } from '../utils/formatIpo';
import toast from 'react-hot-toast';
import '../../../styles/features/ipo-tracker.css';

const FILTER_OPTIONS: { label: string; value: IpoStatus | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Applied', value: 'applied' },
  { label: 'Allotted', value: 'allotted' },
  { label: 'Not Allotted', value: 'not_allotted' },
  { label: 'Listed', value: 'listed' },
  { label: 'Sold', value: 'sold' }
];

export const IPOApplicationsPage: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState<IpoStatus | 'all'>('all');
  const [groupedIpos, setGroupedIpos] = useState<IpoGroup[]>([]);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [isQuickApplyOpen, setIsQuickApplyOpen] = useState(false);
  const [isQuickResultOpen, setIsQuickResultOpen] = useState(false);
  const [selectedGroupForResult, setSelectedGroupForResult] = useState<IpoGroup | null>(null);

  const loadApplications = async () => {
    setIsLoading(true);
    try {
      const groups = await ipoService.getGroupedApplications(activeFilter);
      setGroupedIpos(groups);

      // By default open all groups
      const openStates: Record<string, boolean> = {};
      for (const g of groups) {
        openStates[g.ipoName] = true;
      }
      setCollapsedMap(openStates);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, [activeFilter]);

  const toggleGroupCollapse = (ipoName: string) => {
    setCollapsedMap((prev) => ({
      ...prev,
      [ipoName]: !prev[ipoName]
    }));
  };

  const handleOpenResultModal = (group: IpoGroup, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedGroupForResult(group);
    setIsQuickResultOpen(true);
  };

  const handleQuickStatusChange = async (
    applicationId: string,
    newStatus: IpoStatus,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    try {
      await ipoService.updateApplicationStatus(applicationId, newStatus);
      toast.success(`Status updated to ${newStatus}`);
      loadApplications();
    } catch (err: any) {
      toast.error('Failed to update application status');
    }
  };

  if (isLoading) {
    return (
      <div className="ipo-page">
        <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />
        <Loader text="Loading IPO applications & allotments..." />
        <BottomNav navItems={MAIN_NAV_ITEMS} />
      </div>
    );
  }

  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                candlestick_chart
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">IPO Applications Tracker</h1>
              <p className="ipo-page-subtitle">
                Track bids, allotments, listing gains & unblock refunds across all accounts
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={() => setIsQuickApplyOpen(true)}
            icon="add"
          >
            + Apply IPO
          </Button>
        </div>

        <IpoTabsNav />

        {/* Filter Chips: All | Applied | Allotted | Not Allotted | Listed | Sold */}
        <div className="filter-chips-row">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-chip ${activeFilter === f.value ? 'active' : ''}`}
              onClick={() => setActiveFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Grouped Accordion List */}
        {groupedIpos.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon">
              <span className="material-symbols-outlined">folder_open</span>
            </div>
            <h3 className="empty-state-title">No Applications Found</h3>
            <p className="empty-state-desc">
              No IPO bids found under the "{activeFilter}" filter. Click "+ Apply IPO" to submit bids.
            </p>
            <Button variant="primary" onClick={() => setIsQuickApplyOpen(true)} icon="add">
              Apply For An IPO
            </Button>
          </div>
        ) : (
          <div className="ipo-groups-list">
            {groupedIpos.map((group) => {
              const isOpen = Boolean(collapsedMap[group.ipoName]);

              return (
                <div
                  key={group.ipoName}
                  className={`ipo-group-card ${isOpen ? 'open' : ''}`}
                >
                  {/* Collapsible Group Header */}
                  <div
                    className="ipo-group-header"
                    onClick={() => toggleGroupCollapse(group.ipoName)}
                  >
                    <div className="ipo-group-left">
                      <span className="material-symbols-outlined ipo-group-chevron">
                        expand_more
                      </span>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="ipo-group-title">{group.ipoName}</span>
                          <IpoStatusBadge status={group.primaryStatus} />
                        </div>

                        <div className="ipo-group-meta">
                          <span>{group.applicationCount} Account{group.applicationCount > 1 ? 's' : ''}</span>
                          <span>•</span>
                          <span>{group.totalLots} Total Lot{group.totalLots > 1 ? 's' : ''}</span>
                          <span>•</span>
                          <span>Allotment: {formatShortDate(group.allotmentDate)} ({getRelativeDateLabel(group.allotmentDate)})</span>
                        </div>
                      </div>
                    </div>

                    <div className="ipo-group-right">
                      {group.totalBlocked > 0 && (
                        <div className="ipo-group-blocked-sum">
                          <div className="ipo-blocked-amount" style={{ color: 'var(--color-warning)' }}>
                            {formatRupees(group.totalBlocked)}
                          </div>
                          <div className="ipo-blocked-sub">Total Blocked</div>
                        </div>
                      )}

                      <Button
                        variant="outline"
                        style={{ padding: '6px 12px', fontSize: '12px', height: 'auto' }}
                        onClick={(e) => handleOpenResultModal(group, e)}
                        icon="rule"
                      >
                        Update Result
                      </Button>
                    </div>
                  </div>

                  {/* Collapsible Sublist of Accounts */}
                  {isOpen && (
                    <div className="ipo-applications-sublist">
                      {group.applications.map((app) => (
                        <div key={app.id} className="ipo-app-row">
                          <div className="ipo-app-account">
                            <span className="ipo-app-account-nick">
                              {app.accountNickname}
                            </span>
                            <span className="ipo-app-dates">
                              {app.brokerName} • Applied: {formatShortDate(app.appliedDate)} • {app.lots} Lot{app.lots > 1 ? 's' : ''}
                            </span>
                            {app.notes && (
                              <span style={{ fontSize: '11px', color: 'var(--color-on-surface-muted)', fontStyle: 'italic' }}>
                                Notes: {app.notes}
                              </span>
                            )}
                          </div>

                          <div className="ipo-app-actions">
                            {app.status === 'applied' && (
                              <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--color-warning)' }}>
                                {formatRupees(app.amountBlocked)}
                              </span>
                            )}

                            <IpoStatusBadge status={app.status} />

                            {/* Status progression quick actions */}
                            {app.status === 'applied' && (
                              <div style={{ display: 'flex', gap: '4px' }}>
                                <button
                                  type="button"
                                  className="quick-link-btn"
                                  style={{ color: 'var(--color-secondary)', fontSize: '11px' }}
                                  onClick={(e) => handleQuickStatusChange(app.id, 'allotted', e)}
                                >
                                  Allot
                                </button>
                                <span>|</span>
                                <button
                                  type="button"
                                  className="quick-link-btn"
                                  style={{ color: 'var(--color-error)', fontSize: '11px' }}
                                  onClick={(e) => handleQuickStatusChange(app.id, 'not_allotted', e)}
                                >
                                  Unallot
                                </button>
                              </div>
                            )}

                            {app.status === 'allotted' && (
                              <button
                                type="button"
                                className="quick-link-btn"
                                style={{ color: 'var(--color-warning)', fontSize: '11px' }}
                                onClick={(e) => handleQuickStatusChange(app.id, 'listed', e)}
                              >
                                Mark Listed
                              </button>
                            )}

                            {app.status === 'listed' && (
                              <button
                                type="button"
                                className="quick-link-btn"
                                style={{ color: 'var(--color-on-surface-variant)', fontSize: '11px' }}
                                onClick={(e) => handleQuickStatusChange(app.id, 'sold', e)}
                              >
                                Mark Sold
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Action Button */}
      <div className="ipo-fab-container">
        <button
          type="button"
          className="ipo-fab-btn"
          onClick={() => setIsQuickApplyOpen(true)}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
            add
          </span>
          <span>+ Apply IPO</span>
        </button>
      </div>

      <QuickApplyModal
        isOpen={isQuickApplyOpen}
        onClose={() => setIsQuickApplyOpen(false)}
        onSuccess={loadApplications}
      />

      <QuickResultModal
        isOpen={isQuickResultOpen}
        onClose={() => setIsQuickResultOpen(false)}
        ipoGroup={selectedGroupForResult}
        onSuccess={loadApplications}
      />

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
