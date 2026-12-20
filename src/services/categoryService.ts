import { API_URL } from './apiConfig';
import type { CategoryItem, StarterPack, SubcategoryItem } from '../types/category.types';

const parseJsonError = async (res: Response, fallback: string) => {
  const json = await res.json().catch(() => ({}));
  const err: any = new Error(json.message || fallback);
  err.data = json.data;
  err.status = res.status;
  return err;
};

export const categoryService = {
  getCategories: async (params?: { includeArchived?: boolean; search?: string }): Promise<CategoryItem[]> => {
    const query = new URLSearchParams();
    if (params?.includeArchived) query.set('includeArchived', 'true');
    if (params?.search) query.set('search', params.search);
    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`${API_URL}/categories${qs}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to load categories');
    const json = await res.json();
    return json.data?.categories || [];
  },

  getStarters: async (): Promise<StarterPack[]> => {
    const res = await fetch(`${API_URL}/categories/starters`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to load starter packs');
    const json = await res.json();
    return json.data?.starters || [];
  },

  addStarter: async (key: string): Promise<CategoryItem[]> => {
    const res = await fetch(`${API_URL}/categories/starters/${encodeURIComponent(key)}`, {
      method: 'POST',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to add starter pack');
    const json = await res.json();
    return json.data?.categories || [];
  },

  createCategory: async (payload: { name: string; icon?: string; color?: string }): Promise<CategoryItem> => {
    const res = await fetch(`${API_URL}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to create category');
    const json = await res.json();
    return json.data.category;
  },

  updateCategory: async (
    id: string,
    payload: { name?: string; icon?: string; color?: string }
  ): Promise<CategoryItem> => {
    const res = await fetch(`${API_URL}/categories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to update category');
    const json = await res.json();
    return json.data.category;
  },

  restoreCategory: async (id: string): Promise<void> => {
    const res = await fetch(`${API_URL}/categories/${id}/restore`, {
      method: 'POST',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to restore category');
  },

  deleteOrArchiveCategory: async (
    id: string,
    payload?: { action?: 'archive' | 'reassign'; targetCategoryId?: string; targetSubcategoryId?: string }
  ): Promise<{ deleted: boolean; archived: boolean; movedExpenses?: number }> => {
    const res = await fetch(`${API_URL}/categories/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload || {})
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to delete category');
    const json = await res.json();
    return json.data;
  },

  reorderCategories: async (orderedIds: string[]): Promise<void> => {
    const res = await fetch(`${API_URL}/categories/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ orderedIds })
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to reorder categories');
  },

  createSubcategory: async (
    categoryId: string,
    payload: { name: string; icon?: string; color?: string }
  ): Promise<SubcategoryItem> => {
    const res = await fetch(`${API_URL}/categories/${categoryId}/subcategories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to create subcategory');
    const json = await res.json();
    return json.data.subcategory;
  },

  updateSubcategory: async (
    id: string,
    payload: { name?: string; icon?: string; color?: string }
  ): Promise<SubcategoryItem> => {
    const res = await fetch(`${API_URL}/categories/subcategories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to update subcategory');
    const json = await res.json();
    return json.data.subcategory;
  },

  restoreSubcategory: async (id: string): Promise<void> => {
    const res = await fetch(`${API_URL}/categories/subcategories/${id}/restore`, {
      method: 'POST',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to restore subcategory');
  },

  deleteOrArchiveSubcategory: async (
    id: string,
    payload?: { action?: 'archive' | 'reassign'; targetCategoryId?: string; targetSubcategoryId?: string }
  ): Promise<{ deleted: boolean; archived: boolean; movedExpenses?: number }> => {
    const res = await fetch(`${API_URL}/categories/subcategories/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload || {})
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to delete subcategory');
    const json = await res.json();
    return json.data;
  },

  reorderSubcategories: async (categoryId: string, orderedIds: string[]): Promise<void> => {
    const res = await fetch(`${API_URL}/categories/${categoryId}/subcategories/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ orderedIds })
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to reorder subcategories');
  },

  getCategorySpending: async (params: {
    from: string;
    to: string;
    categoryIds?: string[];
    subcategoryIds?: string[];
    accountIds?: string[];
    includePrevious?: boolean;
  }): Promise<any> => {
    const q = new URLSearchParams({ from: params.from, to: params.to });
    if (params.categoryIds?.length) q.set('categoryIds', params.categoryIds.join(','));
    if (params.subcategoryIds?.length) q.set('subcategoryIds', params.subcategoryIds.join(','));
    if (params.accountIds?.length) q.set('accountIds', params.accountIds.join(','));
    if (params.includePrevious === false) q.set('includePrevious', 'false');
    const res = await fetch(`${API_URL}/reports/category-spending?${q.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to load spending report');
    const json = await res.json();
    return json.data;
  },

  getCategorySpendingExpenses: async (params: {
    from: string;
    to: string;
    categoryIds?: string[];
    subcategoryIds?: string[];
    accountIds?: string[];
    noSubcategory?: boolean;
    page?: number;
    limit?: number;
  }): Promise<any> => {
    const q = new URLSearchParams({ from: params.from, to: params.to });
    if (params.categoryIds?.length) q.set('categoryIds', params.categoryIds.join(','));
    if (params.subcategoryIds?.length) q.set('subcategoryIds', params.subcategoryIds.join(','));
    if (params.accountIds?.length) q.set('accountIds', params.accountIds.join(','));
    if (params.noSubcategory) q.set('noSubcategory', 'true');
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    const res = await fetch(`${API_URL}/reports/category-spending/expenses?${q.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to load drill-down expenses');
    const json = await res.json();
    return json.data;
  },

  downloadCategorySpendingPdf: async (params: {
    from: string;
    to: string;
    categoryIds?: string[];
    subcategoryIds?: string[];
    accountIds?: string[];
  }): Promise<void> => {
    const q = new URLSearchParams({ from: params.from, to: params.to });
    if (params.categoryIds?.length) q.set('categoryIds', params.categoryIds.join(','));
    if (params.subcategoryIds?.length) q.set('subcategoryIds', params.subcategoryIds.join(','));
    if (params.accountIds?.length) q.set('accountIds', params.accountIds.join(','));
    const res = await fetch(`${API_URL}/reports/category-spending/pdf?${q.toString()}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to download PDF');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Spending_Report_${params.from}_to_${params.to}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  emailCategorySpending: async (payload: {
    from: string;
    to: string;
    categoryIds?: string[];
    subcategoryIds?: string[];
    accountIds?: string[];
    recipients: string[];
    message?: string;
  }): Promise<{ message: string }> => {
    const res = await fetch(`${API_URL}/reports/category-spending/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw await parseJsonError(res, 'Failed to email spending report');
    const json = await res.json();
    return { message: json.message || 'Spending report sent!' };
  }
};
