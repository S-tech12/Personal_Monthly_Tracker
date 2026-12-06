import React from 'react';
import { NavLink } from 'react-router-dom';
import { ROUTES } from '../../../constants/routes';

interface IpoTabsNavProps {
  needsActionCount?: number;
  remindersCount?: number;
}

export const IpoTabsNav: React.FC<IpoTabsNavProps> = ({
  needsActionCount = 0,
  remindersCount = 0
}) => {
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
    {
      label: 'Reminders',
      path: `${ROUTES.IPO}/reminders`,
      icon: 'notifications',
      badge: remindersCount > 0 ? remindersCount : undefined
    }
  ];

  return (
    <div className="ipo-tabs-container" aria-label="IPO Tracker sections">
      <div className="ipo-tabs-list">
        {tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            end={tab.path === ROUTES.IPO}
            className={({ isActive }) => `ipo-tab-btn ${isActive ? 'active' : ''}`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              {tab.icon}
            </span>
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="ipo-tab-badge">{tab.badge}</span>
            )}
          </NavLink>
        ))}
      </div>
    </div>
  );
};

