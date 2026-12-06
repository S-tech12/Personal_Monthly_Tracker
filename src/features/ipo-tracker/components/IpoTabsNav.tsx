import React, { useLayoutEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ROUTES } from '../../../constants/routes';

interface IpoTabsNavProps {
  needsActionCount?: number;
}

const SCROLL_STORAGE_KEY = 'voicespend_ipo_tabs_scroll_left';

export const IpoTabsNav: React.FC<IpoTabsNavProps> = ({ needsActionCount = 0 }) => {
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const userClickedRef = useRef(false);

  const tabs = [
    { label: 'Overview', path: ROUTES.IPO, icon: 'dashboard' },
    { label: 'Accounts', path: `${ROUTES.IPO}/accounts`, icon: 'account_balance' },
    { label: 'Stock Account', path: ROUTES.IPO_STOCK_ACCOUNTS, icon: 'trending_up' },
    { label: 'Daily Returns', path: ROUTES.IPO_DAILY_RETURNS, icon: 'insights' },
    { label: 'Monthly Report', path: ROUTES.IPO_MONTHLY_REPORT, icon: 'calendar_month' },
    {
      label: 'IPO Tracker',
      path: `${ROUTES.IPO}/applications`,
      icon: 'candlestick_chart',
      badge: needsActionCount > 0 ? needsActionCount : undefined
    },
    { label: 'Verify Balances', path: `${ROUTES.IPO}/verify`, icon: 'verified' },
    { label: 'Total Overview', path: ROUTES.IPO_TOTAL_OVERVIEW, icon: 'summarize' }
  ];

  useLayoutEffect(() => {
    const syncActiveTabScroll = (smooth = false) => {
      const container = containerRef.current;
      if (!container) return;

      const savedScroll = sessionStorage.getItem(SCROLL_STORAGE_KEY);
      if (savedScroll !== null && !smooth) {
        const parsed = Number(savedScroll);
        if (Number.isFinite(parsed)) {
          container.scrollLeft = parsed;
        }
      }

      const activeEl = container.querySelector('.ipo-tab-btn.active') as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({
          inline: 'center',
          block: 'nearest',
          behavior: smooth ? 'smooth' : 'auto'
        });
        sessionStorage.setItem(SCROLL_STORAGE_KEY, String(container.scrollLeft));
      }
    };

    syncActiveTabScroll(userClickedRef.current);
    userClickedRef.current = false;

    const handleModalClosed = () => syncActiveTabScroll(false);
    window.addEventListener('voicespend:modal-closed', handleModalClosed);
    return () => window.removeEventListener('voicespend:modal-closed', handleModalClosed);
  }, [location.pathname]);

  const handleScroll = () => {
    if (containerRef.current) {
      sessionStorage.setItem(SCROLL_STORAGE_KEY, String(containerRef.current.scrollLeft));
    }
  };

  return (
    <div
      className="ipo-tabs-container"
      ref={containerRef}
      onScroll={handleScroll}
      aria-label="IPO Tracker sections"
    >
      <div className="ipo-tabs-list">
        {tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            end={tab.path === ROUTES.IPO}
            onClick={() => {
              userClickedRef.current = true;
            }}
            className={({ isActive }) => `ipo-tab-btn ${isActive ? 'active' : ''}`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              {tab.icon}
            </span>
            <span>{tab.label}</span>
            {tab.badge !== undefined && <span className="ipo-tab-badge">{tab.badge}</span>}
          </NavLink>
        ))}
      </div>
    </div>
  );
};
