import React from 'react';
import { Header } from '../../../components/common/Header';
import { BottomNav } from '../../../components/common/BottomNav';
import { MAIN_NAV_ITEMS } from '../../../constants/navigation';
import { IpoTabsNav } from '../components/IpoTabsNav';
import { FinalStatementSection } from '../components/FinalStatementSection';
import { ProfitLossSummarySection } from '../components/ProfitLossSummarySection';
import '../../../styles/features/ipo-tracker.css';

export const IPOTotalOverviewPage: React.FC = () => {
  return (
    <div className="ipo-page">
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <main className="ipo-container ipo-clean-container">
        <div className="ipo-header-row">
          <div className="ipo-title-wrap">
            <div className="ipo-icon-pill">
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                summarize
              </span>
            </div>
            <div>
              <h1 className="ipo-page-title">Total Overview</h1>
              <p className="ipo-page-subtitle">
                Combined bank balance, stock investments, and net worth across accounts
              </p>
            </div>
          </div>
        </div>

        <IpoTabsNav />

        <FinalStatementSection />

        <ProfitLossSummarySection />
      </main>

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
