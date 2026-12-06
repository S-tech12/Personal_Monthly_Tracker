import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { Button } from '../../../components/common/Button';
import { Table } from '../../../components/common/Table';
import { RowActionsMenu } from '../../../components/common/RowActionsMenu';
import { Loader } from '../../../components/common/Loader';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { IpoStatusBadge } from '../components/IpoStatusBadge';
import { AddApplicationModal } from '../components/AddApplicationModal';
import { QuickResultModal } from '../components/QuickResultModal';
import { ipoService } from '../services/ipoService';
import type {
  AccountWithDerived,
  ApplicationSectionGroup,
  IpoGroup,
  IpoStatus,
  UpcomingIpo
} from '../types/ipo.types';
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
  const [appliedSections, setAppliedSections] = useState<ApplicationSectionGroup[]>([]);
  const [allottedSections, setAllottedSections] = useState<ApplicationSectionGroup[]>([]);
  const [notAllottedSections, setNotAllottedSections] = useState<ApplicationSectionGroup[]>([]);
  const [upcomingIpos, setUpcomingIpos] = useState<UpcomingIpo[]>([]);
  const [accounts, setAccounts] = useState<AccountWithDerived[]>([]);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [isAddApplicationOpen, setIsAddApplicationOpen] = useState(false);
  const [isQuickResultOpen, setIsQuickResultOpen] = useState(false);
  const [selectedGroupForResult, setSelectedGroupForResult] = useState<IpoGroup | null>(null);
  const filterRowRef = useRef<HTMLDivElement>(null);
  const filterClickedRef = useRef(false);

  useLayoutEffect(() => {
    const container = filterRowRef.current;
    if (!container) return;
    const saved = sessionStorage.getItem('voicespend_ipo_filter_scroll_left');
    if (saved !== null && !filterClickedRef.current) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed)) container.scrollLeft = parsed;
    }
    const activeChip = container.querySelector('.filter-chip.active') as HTMLElement | null;
    if (activeChip) {
      activeChip.scrollIntoView({
        inline: 'center',
        block: 'nearest',
        behavior: filterClickedRef.current ? 'smooth' : 'auto'
      });
      sessionStorage.setItem('voicespend_ipo_filter_scroll_left', String(container.scrollLeft));
    }
    filterClickedRef.current = false;
  }, [activeFilter, isLoading]);

  const loadApplications = async () => {
    setIsLoading(true);
    try {
      const [groups, upIpos, accList, sections] = await Promise.all([
        ipoService.getGroupedApplications(activeFilter),
        ipoService.getUpcomingIpos(),
        ipoService.getAccounts(),
        ipoService.getApplicationSections()
      ]);
      setGroupedIpos(groups);
      setUpcomingIpos(upIpos);
      setAccounts(accList);
      setAppliedSections(sections.applied);
      setAllottedSections(sections.allotted);
      setNotAllottedSections(sections.notAllotted);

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
            onClick={() => setIsAddApplicationOpen(true)}
            icon="add"
          >
            + Add Application
          </Button>
        </div>

        <IpoTabsNav />

        {/* Filter Chips: All | Applied | Allotted | Not Allotted | Listed | Sold */}
        <div
          className="filter-chips-row"
          ref={filterRowRef}
          onScroll={() => {
            if (filterRowRef.current) {
              sessionStorage.setItem('voicespend_ipo_filter_scroll_left', String(filterRowRef.current.scrollLeft));
            }
          }}
        >
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-chip ${activeFilter === f.value ? 'active' : ''}`}
              onClick={() => {
                filterClickedRef.current = true;
                setActiveFilter(f.value);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <Loader text="Loading IPO applications & allotments..." />
        ) : (
          <div className="ipo-tab-stack">
            {(activeFilter === 'all' || activeFilter === 'applied') && (
              <section className="ipo-panel">
                <div className="ipo-panel-header">
                  <div>
                    <h2 className="ipo-panel-title">Applied ({appliedSections.length})</h2>
                    <p className="ipo-panel-sub">Companies with pending IPO applications.</p>
                  </div>
                </div>

                {appliedSections.length === 0 ? (
                  <div className="ipo-empty-inline">
                    <span>No applied IPOs yet. Click &quot;+ Add Application&quot; above to add one.</span>
                  </div>
                ) : (
                  <Table
                    data={appliedSections}
                    keyExtractor={(row) => `tracker-applied-${row.companyName}`}
                    mobileMode="cards"
                    columns={[
                      {
                        key: 'date',
                        header: 'Date',
                        render: (row) => (row.date ? formatShortDate(row.date) : '-')
                      },
                      {
                        key: 'companyName',
                        header: 'Company Name',
                        priority: 'primary',
                        render: (row) => <span className="ipo-row-primary">{row.companyName}</span>
                      },
                      {
                        key: 'accounts',
                        header: 'Accounts',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ fontSize: '13px', fontWeight: 600, minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                {a.accountNickname}
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                <IpoStatusBadge
                                  status={a.status}
                                  appliedLots={a.appliedLots || a.lots}
                                  allottedLots={a.allottedLots}
                                />
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'totalLots',
                        header: 'Lot Size',
                        align: 'right',
                        numeric: true,
                        priority: 'primary',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' }}>
                            {row.accounts.map((a) => {
                              const appliedL = a.appliedLots || a.lots;
                              const hasAllottedCount =
                                a.allottedLots !== null && a.allottedLots !== undefined && a.status !== 'applied';
                              return (
                                <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center', fontWeight: 600 }}>
                                  {hasAllottedCount
                                    ? `Applied ${appliedL} lot${appliedL === 1 ? '' : 's'}, Allotted ${a.allottedLots} lot${a.allottedLots === 1 ? '' : 's'}`
                                    : `${appliedL} Lot${appliedL === 1 ? '' : 's'}`}
                                </div>
                              );
                            })}
                            {row.accounts.length > 1 && (
                              <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)', fontWeight: 700 }}>
                                Total: {row.totalLots} Lots
                              </div>
                            )}
                          </div>
                        )
                      },
                      {
                        key: 'actions',
                        header: '',
                        isActions: true,
                        align: 'right',
                        render: (row) => (
                          <RowActionsMenu
                            ariaLabel={`Actions for ${row.companyName}`}
                            items={[
                              {
                                label: 'Update Result',
                                icon: 'how_to_reg',
                                onClick: async () => {
                                  const groups = await ipoService.getGroupedApplications('applied');
                                  const match = groups.find((g) => g.ipoName === row.companyName);
                                  if (match) {
                                    setSelectedGroupForResult(match);
                                    setIsQuickResultOpen(true);
                                  } else {
                                    toast.error(`No pending applications found for ${row.companyName}.`);
                                  }
                                }
                              }
                            ]}
                          />
                        )
                      }
                    ]}
                  />
                )}
              </section>
            )}

            {(activeFilter === 'all' || activeFilter === 'allotted') && (
              <section className="ipo-panel">
                <div className="ipo-panel-header">
                  <div>
                    <h2 className="ipo-panel-title">Allotted ({allottedSections.length})</h2>
                    <p className="ipo-panel-sub">IPOs where allotment was received.</p>
                  </div>
                </div>

                {allottedSections.length === 0 ? (
                  <div className="ipo-empty-inline">
                    <span>No allotted IPOs yet.</span>
                  </div>
                ) : (
                  <Table
                    data={allottedSections}
                    keyExtractor={(row) => `tracker-allotted-${row.companyName}`}
                    mobileMode="cards"
                    columns={[
                      {
                        key: 'date',
                        header: 'Date',
                        render: (row) => (row.date ? formatShortDate(row.date) : '-')
                      },
                      {
                        key: 'companyName',
                        header: 'Company Name',
                        priority: 'primary',
                        render: (row) => <span className="ipo-row-primary">{row.companyName}</span>
                      },
                      {
                        key: 'accounts',
                        header: 'Accounts',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ fontSize: '13px', fontWeight: 600, minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                {a.accountNickname}
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                <IpoStatusBadge
                                  status={a.status}
                                  appliedLots={a.appliedLots || a.lots}
                                  allottedLots={a.allottedLots}
                                />
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'totalLots',
                        header: 'Lot Size',
                        align: 'right',
                        numeric: true,
                        priority: 'primary',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' }}>
                            {row.accounts.map((a) => {
                              const appliedL = a.appliedLots || a.lots;
                              const hasAllottedCount =
                                a.allottedLots !== null && a.allottedLots !== undefined && a.status !== 'applied';
                              return (
                                <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center', fontWeight: 600 }}>
                                  {hasAllottedCount
                                    ? `Applied ${appliedL} lot${appliedL === 1 ? '' : 's'}, Allotted ${a.allottedLots} lot${a.allottedLots === 1 ? '' : 's'}`
                                    : `${appliedL} Lot${appliedL === 1 ? '' : 's'}`}
                                </div>
                              );
                            })}
                            {row.accounts.length > 1 && (
                              <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)', fontWeight: 700 }}>
                                Total: {row.totalLots} Lots
                              </div>
                            )}
                          </div>
                        )
                      }
                    ]}
                  />
                )}
              </section>
            )}

            {(activeFilter === 'all' || activeFilter === 'not_allotted') && (
              <section className="ipo-panel">
                <div className="ipo-panel-header">
                  <div>
                    <h2 className="ipo-panel-title">Not Allotted ({notAllottedSections.length})</h2>
                    <p className="ipo-panel-sub">Closed IPOs where allotment was not received.</p>
                  </div>
                </div>

                {notAllottedSections.length === 0 ? (
                  <div className="ipo-empty-inline">
                    <span>No not-allotted IPOs yet.</span>
                  </div>
                ) : (
                  <Table
                    data={notAllottedSections}
                    keyExtractor={(row) => `tracker-not-allotted-${row.companyName}`}
                    mobileMode="cards"
                    columns={[
                      {
                        key: 'date',
                        header: 'Date',
                        render: (row) => (row.date ? formatShortDate(row.date) : '-')
                      },
                      {
                        key: 'companyName',
                        header: 'Company Name',
                        priority: 'primary',
                        render: (row) => <span className="ipo-row-primary">{row.companyName}</span>
                      },
                      {
                        key: 'accounts',
                        header: 'Accounts',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ fontSize: '13px', fontWeight: 600, minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                {a.accountNickname}
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                            {row.accounts.map((a) => (
                              <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center' }}>
                                <IpoStatusBadge
                                  status={a.status}
                                  appliedLots={a.appliedLots || a.lots}
                                  allottedLots={a.allottedLots}
                                />
                              </div>
                            ))}
                          </div>
                        )
                      },
                      {
                        key: 'totalLots',
                        header: 'Lot Size',
                        align: 'right',
                        numeric: true,
                        priority: 'primary',
                        render: (row) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' }}>
                            {row.accounts.map((a) => {
                              const appliedL = a.appliedLots || a.lots;
                              const hasAllottedCount =
                                a.allottedLots !== null && a.allottedLots !== undefined && a.status !== 'applied';
                              return (
                                <div key={a.id} style={{ minHeight: '24px', display: 'flex', alignItems: 'center', fontWeight: 600 }}>
                                  {hasAllottedCount
                                    ? `Applied ${appliedL} lot${appliedL === 1 ? '' : 's'}, Allotted ${a.allottedLots} lot${a.allottedLots === 1 ? '' : 's'}`
                                    : `${appliedL} Lot${appliedL === 1 ? '' : 's'}`}
                                </div>
                              );
                            })}
                            {row.accounts.length > 1 && (
                              <div style={{ fontSize: '11px', color: 'var(--color-on-surface-variant)', fontWeight: 700 }}>
                                Total: {row.totalLots} Lots
                              </div>
                            )}
                          </div>
                        )
                      }
                    ]}
                  />
                )}
              </section>
            )}

            {(activeFilter === 'listed' || activeFilter === 'sold') && (
              groupedIpos.length === 0 ? (
                <div className="empty-state-card">
                  <div className="empty-state-icon">
                    <span className="material-symbols-outlined">folder_open</span>
                  </div>
                  <h3 className="empty-state-title">No Applications Found</h3>
                  <p className="empty-state-desc">
                    No IPO bids found under the &quot;{activeFilter}&quot; filter.
                  </p>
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
                      <div className="ipo-group-top-row">
                        <span className="ipo-group-title">{group.ipoName}</span>
                        <button
                          type="button"
                          className="ipo-group-chevron-btn"
                          aria-label={isOpen ? `Collapse ${group.ipoName}` : `Expand ${group.ipoName}`}
                          aria-expanded={isOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleGroupCollapse(group.ipoName);
                          }}
                        >
                          <span className="material-symbols-outlined ipo-group-chevron">
                            expand_more
                          </span>
                        </button>
                      </div>

                      <div className="ipo-group-status-row">
                        <IpoStatusBadge status={group.primaryStatus} />
                        {group.totalBlocked > 0 && (
                          <span className="ipo-blocked-amount" style={{ color: 'var(--color-warning)' }}>
                            {formatRupees(group.totalBlocked)}
                          </span>
                        )}
                      </div>

                      <div className="ipo-group-meta">
                        <span>{group.applicationCount} Account{group.applicationCount > 1 ? 's' : ''}</span>
                        <span>•</span>
                        <span>{group.totalLots} Total Lot{group.totalLots > 1 ? 's' : ''}</span>
                        <span>•</span>
                        <span>Allotment: {formatShortDate(group.allotmentDate)} ({getRelativeDateLabel(group.allotmentDate)})</span>
                      </div>
                    </div>

                    <div className="ipo-group-right">
                      {group.primaryStatus === 'applied' && (
                        <Button
                          variant="outline"
                          className="ipo-update-result-btn"
                          onClick={(e) => handleOpenResultModal(group, e)}
                          icon="rule"
                        >
                          Update Result
                        </Button>
                      )}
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
                            <div className="ipo-app-amount-status">
                              {app.status === 'applied' && (
                                <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--color-warning)' }}>
                                  {formatRupees(app.amountBlocked)}
                                </span>
                              )}

                              <IpoStatusBadge status={app.status} />
                            </div>

                            {/* Status progression quick actions */}
                            {app.status === 'applied' && (
                              <div className="ipo-quick-action-btns">
                                <button
                                  type="button"
                                  className="ipo-mini-action-btn allot"
                                  onClick={(e) => handleQuickStatusChange(app.id, 'allotted', e)}
                                >
                                  Allot
                                </button>
                                <button
                                  type="button"
                                  className="ipo-mini-action-btn unallot"
                                  onClick={(e) => handleQuickStatusChange(app.id, 'not_allotted', e)}
                                >
                                  Unallot
                                </button>
                              </div>
                            )}

                            {app.status === 'allotted' && (
                              <button
                                type="button"
                                className="ipo-mini-action-btn"
                                onClick={(e) => handleQuickStatusChange(app.id, 'listed', e)}
                              >
                                Mark Listed
                              </button>
                            )}

                            {app.status === 'listed' && (
                              <button
                                type="button"
                                className="ipo-mini-action-btn"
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
              )
            )}
          </div>
        )}
      </main>

      <AddApplicationModal
        isOpen={isAddApplicationOpen}
        onClose={() => setIsAddApplicationOpen(false)}
        onSuccess={loadApplications}
        upcomingIpos={upcomingIpos}
        accounts={accounts}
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
