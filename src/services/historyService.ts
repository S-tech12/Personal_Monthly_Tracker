import type { DailyHistoryGroup, HistoryViewMode } from '../types/history.types';
import { API_URL } from './apiConfig';

export const getExpenseHistory = async (
  mode: HistoryViewMode,
  _date: string
): Promise<DailyHistoryGroup[]> => {
  try {
    const response = await fetch(`${API_URL}/expenses?limit=200`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      return [];
    }
    const json = await response.json();
    const expenses: any[] = Array.isArray(json.data) ? json.data : [];
    if (expenses.length === 0) {
      return [];
    }

    if (mode !== 'daily') {
      return [];
    }

    const grouped = new Map<string, DailyHistoryGroup>();
    for (const exp of expenses) {
      const iso = (exp.date || exp.createdAt || '').slice(0, 10);
      if (!iso) continue;
      const dt = new Date(`${iso}T00:00:00Z`);
      const dateHeader = dt.toLocaleDateString('en-IN', {
        timeZone: 'UTC',
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      const existing = grouped.get(iso) || {
        dateHeader,
        totalAmount: 0,
        expenses: []
      };
      const signedAmt = exp.type === 'Credit' ? Number(exp.amount) || 0 : -(Number(exp.amount) || 0);
      existing.totalAmount += signedAmt;
      existing.expenses.push({
        id: exp._id || exp.id,
        category: exp.category || 'Other',
        icon: exp.type === 'Credit' ? 'south_west' : 'receipt_long',
        amount: signedAmt,
        time: new Date(exp.createdAt || exp.date).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit'
        }),
        date: iso
      });
      grouped.set(iso, existing);
    }

    return Array.from(grouped.values());
  } catch {
    return [];
  }
};
