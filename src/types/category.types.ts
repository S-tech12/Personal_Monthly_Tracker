export interface SubcategoryItem {
  id: string;
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  isArchived: boolean;
  expenseCount: number;
  currentMonthSpent: number;
}

export interface CategoryItem {
  id: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  isArchived: boolean;
  subcategoryCount: number;
  expenseCount: number;
  currentMonthSpent: number;
  subcategories: SubcategoryItem[];
}

export interface StarterPack {
  key: string;
  name: string;
  icon: string;
  color: string;
  subcategories: string[];
}
