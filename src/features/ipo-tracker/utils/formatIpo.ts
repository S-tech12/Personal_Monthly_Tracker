/**
 * Utilities for IPO Tracker formatting & Indian numbering
 */

export const formatRupees = (amount: number, prefix: 'symbol' | 'rs' = 'symbol'): string => {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return prefix === 'symbol' ? '₹0' : 'Rs. 0';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0
  }).format(absAmount);

  const sign = isNegative ? '-' : '';
  return prefix === 'symbol' ? `${sign}₹${formatted}` : `${sign}Rs. ${formatted}`;
};

export const formatShortDate = (dateString?: string): string => {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
};

export const getDaysDifferenceFromToday = (dateString?: string): number => {
  if (!dateString) return 0;
  const target = new Date(dateString);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffTime = target.getTime() - today.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
};

export const getRelativeDateLabel = (dateString?: string): string => {
  if (!dateString) return '—';
  const diff = getDaysDifferenceFromToday(dateString);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1) return `In ${diff} days`;
  return `${Math.abs(diff)} days ago`;
};

export const isDateTodayOrPassed = (dateString?: string): boolean => {
  if (!dateString) return false;
  return getDaysDifferenceFromToday(dateString) <= 0;
};

export const isWithinNextDays = (dateString: string, days: number = 7): boolean => {
  const diff = getDaysDifferenceFromToday(dateString);
  return diff >= 0 && diff <= days;
};

export const getTodayDateString = (): string => {
  return new Date().toISOString().split('T')[0];
};

export const addDaysToDate = (dateString: string, daysToAdd: number): string => {
  const d = new Date(dateString);
  d.setDate(d.getDate() + daysToAdd);
  return d.toISOString().split('T')[0];
};

/**
 * Calculates the single-lot total application value from an UpcomingIpo object.
 * Parses the cut-off price from priceBand (e.g. "₹371 - ₹390" -> 390) and multiplies by shares.
 */
export const calculateIpoLotValue = (upcomingIpo?: { priceBand: string; shares: number } | null): number => {
  if (!upcomingIpo) return 15000;

  const matches = (upcomingIpo.priceBand || '').replace(/,/g, '').match(/\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return 15000;

  const numbers = matches.map(Number);
  const cutoffPrice = Math.max(...numbers);

  // If cutoffPrice is already a full application lump sum (e.g. 14850)
  if (cutoffPrice >= 5000) {
    return cutoffPrice;
  }

  const shares = upcomingIpo.shares || 1;
  return Math.round(cutoffPrice * shares);
};

