import React from 'react';
import type { IpoStatus } from '../types/ipo.types';

interface IpoStatusBadgeProps {
  status: IpoStatus;
  appliedLots?: number;
  allottedLots?: number | null;
  className?: string;
}

export const IpoStatusBadge: React.FC<IpoStatusBadgeProps> = ({
  status,
  appliedLots,
  allottedLots,
  className = ''
}) => {
  const getStatusConfig = (st: IpoStatus) => {
    switch (st) {
      case 'applied':
        return { label: 'Applied', icon: 'hourglass_top', className: 'applied' };
      case 'allotted':
        return { label: 'Allotted', icon: 'check_circle', className: 'allotted' };
      case 'partly_allotted': {
        const suffix =
          allottedLots !== null && allottedLots !== undefined && appliedLots
            ? ` (${allottedLots}/${appliedLots})`
            : '';
        return { label: `Partly allotted${suffix}`, icon: 'check_circle', className: 'allotted' };
      }
      case 'not_allotted':
        return { label: 'Not Allotted', icon: 'cancel', className: 'not_allotted' };
      case 'listed':
        return { label: 'Listed', icon: 'show_chart', className: 'listed' };
      case 'sold':
        return { label: 'Sold', icon: 'currency_exchange', className: 'sold' };
      default:
        return { label: st, icon: 'info', className: 'applied' };
    }
  };

  const config = getStatusConfig(status);

  return (
    <span className={`ipo-status-badge ${config.className} ${className}`}>
      <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>
        {config.icon}
      </span>
      <span>{config.label}</span>
    </span>
  );
};
