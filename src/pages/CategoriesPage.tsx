import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { Button } from '../components/common/Button';
import { Loader } from '../components/common/Loader';
import { Section } from '../components/layout/Section';
import { MAIN_NAV_ITEMS } from '../constants/navigation';
import { ROUTES } from '../constants/routes';
import { useAuth } from '../hooks/useAuth';
import { formatAmountWithCurrency } from '../utils/formatCurrency';
import { categoryService } from '../services/categoryService';
import type { CategoryItem, StarterPack, SubcategoryItem } from '../types/category.types';
import { CategoryModal } from '../components/categories/CategoryModal';
import { DeleteCategoryModal } from '../components/categories/DeleteCategoryModal';
import { SpendingReportSection } from '../components/categories/SpendingReportSection';
import toast from 'react-hot-toast';

export const CategoriesPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currency = user?.defaultCurrency || 'INR';

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [starters, setStarters] = useState<StarterPack[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'category' | 'subcategory'>('category');
  const [modalParent, setModalParent] = useState<CategoryItem | null>(null);
  const [modalEditItem, setModalEditItem] = useState<CategoryItem | SubcategoryItem | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'category' | 'subcategory'>('category');
  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | SubcategoryItem | null>(null);

  const loadData = async (archived = showArchived) => {
    setIsLoading(true);
    try {
      const [cats, starterList] = await Promise.all([
        categoryService.getCategories({ includeArchived: archived }),
        categoryService.getStarters()
      ]);
      setCategories(cats);
      setStarters(starterList);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load categories');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData(showArchived);
  }, [showArchived]);

  const filteredCategories = categories
    .map((cat) => {
      const q = search.trim().toLowerCase();
      if (!q) return cat;
      const catMatch = cat.name.toLowerCase().includes(q);
      const subMatches = cat.subcategories.filter((s) => s.name.toLowerCase().includes(q));
      if (catMatch) return cat;
      if (subMatches.length > 0) return { ...cat, subcategories: subMatches };
      return null;
    })
    .filter((c): c is CategoryItem => Boolean(c));

  const toggleExpand = (id: string) => {
    setExpandedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMoveCategory = async (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= categories.length) return;
    const copy = [...categories];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setCategories(copy);
    try {
      await categoryService.reorderCategories(copy.map((c) => c.id));
    } catch (err: any) {
      toast.error(err.message || 'Failed to reorder');
      loadData(showArchived);
    }
  };

  const handleDeleteCategoryClick = async (cat: CategoryItem) => {
    if (cat.expenseCount === 0) {
      try {
        await categoryService.deleteOrArchiveCategory(cat.id);
        toast.success(`Deleted "${cat.name}"`);
        loadData(showArchived);
        return;
      } catch (err: any) {
        if (!err.data?.requiresAction) {
          toast.error(err.message || 'Failed to delete category');
          return;
        }
      }
    }
    setDeleteMode('category');
    setDeleteTarget(cat);
    setDeleteModalOpen(true);
  };

  const handleDeleteSubcategoryClick = async (sub: SubcategoryItem) => {
    if (sub.expenseCount === 0) {
      try {
        await categoryService.deleteOrArchiveSubcategory(sub.id);
        toast.success(`Deleted "${sub.name}"`);
        loadData(showArchived);
        return;
      } catch (err: any) {
        if (!err.data?.requiresAction) {
          toast.error(err.message || 'Failed to delete subcategory');
          return;
        }
      }
    }
    setDeleteMode('subcategory');
    setDeleteTarget(sub);
    setDeleteModalOpen(true);
  };

  const handleRestoreCategory = async (cat: CategoryItem) => {
    try {
      await categoryService.restoreCategory(cat.id);
      toast.success(`Restored "${cat.name}"`);
      loadData(showArchived);
    } catch (err: any) {
      toast.error(err.message || 'Failed to restore');
    }
  };

  const handleRestoreSubcategory = async (sub: SubcategoryItem) => {
    try {
      await categoryService.restoreSubcategory(sub.id);
      toast.success(`Restored "${sub.name}"`);
      loadData(showArchived);
    } catch (err: any) {
      toast.error(err.message || 'Failed to restore');
    }
  };

  const handleAddStarter = async (key: string) => {
    try {
      await categoryService.addStarter(key);
      toast.success('Starter category added');
      loadData(showArchived);
    } catch (err: any) {
      toast.error(err.message || 'Failed to add starter');
    }
  };

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '5rem', overflowX: 'hidden' }}>
      <Header title="Spendly" navItems={MAIN_NAV_ITEMS} />

      <Section variant="gradient">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Categories & Subcategories</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--color-on-surface-variant)', fontSize: '0.9rem' }}>
              Create, organize, and track spending across your custom categories.
            </p>
          </div>
          <Button
            variant="primary"
            icon="add"
            onClick={() => {
              setModalMode('category');
              setModalParent(null);
              setModalEditItem(null);
              setModalOpen(true);
            }}
            style={{ minHeight: '44px' }}
          >
            Add Category
          </Button>
        </div>
      </Section>

      <Section variant="plain">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <input
            type="search"
            className="sheet-input"
            placeholder="Search categories or subcategories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: '1 1 220px', minHeight: '44px', maxWidth: '420px' }}
          />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem', minHeight: '44px' }}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
            />
            <span>Show archived</span>
          </label>
        </div>

        {isLoading ? (
          <Loader text="Loading categories..." />
        ) : filteredCategories.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', border: '1px dashed var(--color-outline-variant)', borderRadius: '16px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--color-on-surface-muted)' }}>
              category
            </span>
            <h2 style={{ margin: '0.5rem 0 0.25rem', fontSize: '1.1rem' }}>
              {search ? 'No matching categories' : 'No categories yet'}
            </h2>
            <p style={{ margin: '0 0 1rem', color: 'var(--color-on-surface-variant)', fontSize: '0.9rem' }}>
              {search ? 'Try another search term.' : 'Add your first category or tap a suggested starter below.'}
            </p>
            <Button
              variant="primary"
              icon="add"
              onClick={() => {
                setModalMode('category');
                setModalParent(null);
                setModalEditItem(null);
                setModalOpen(true);
              }}
            >
              Add your first category
            </Button>

            {!search && starters.length > 0 && (
              <div style={{ marginTop: '1.5rem', textAlign: 'left', maxWidth: '640px', marginInline: 'auto' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '0.5rem' }}>
                  Suggested starters (one-tap add)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                  {starters.map((st) => (
                    <div
                      key={st.key}
                      style={{
                        padding: '0.9rem',
                        borderRadius: '12px',
                        border: '1px solid var(--color-outline-variant)',
                        background: 'var(--color-surface)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                        <span className="material-symbols-outlined" style={{ color: st.color }}>{st.icon}</span>
                        <span>{st.name}</span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                        {st.subcategories.join(' • ')}
                      </div>
                      <Button variant="outline" onClick={() => handleAddStarter(st.key)} style={{ minHeight: '40px' }}>
                        + Add {st.name}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {filteredCategories.map((cat, idx) => {
              const isExpanded = Boolean(expandedMap[cat.id] || search.trim());
              return (
                <div
                  key={cat.id}
                  style={{
                    border: '1px solid var(--color-outline-variant)',
                    borderRadius: '14px',
                    background: 'var(--color-surface)',
                    opacity: cat.isArchived ? 0.68 : 1,
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.9rem 1rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
                      <button
                        type="button"
                        onClick={() => toggleExpand(cat.id)}
                        aria-label={isExpanded ? 'Collapse' : 'Expand'}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '8px',
                          border: '1px solid var(--color-outline-variant)',
                          background: 'transparent',
                          color: 'var(--color-on-surface)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                          {isExpanded ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>

                      <span
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: cat.color || '#64748b',
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '19px' }}>
                          {cat.icon || 'category'}
                        </span>
                      </span>

                      <div style={{ minWidth: 0 }}>
                        <button
                          type="button"
                          onClick={() => navigate(`${ROUTES.HISTORY}?categoryId=${cat.id}`)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: 700,
                            fontSize: '0.98rem',
                            color: 'var(--color-on-surface)',
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {cat.name}
                          {cat.isArchived && (
                            <span style={{ marginLeft: '6px', fontSize: '0.75rem', color: 'var(--color-warning)' }}>
                              (archived)
                            </span>
                          )}
                        </button>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
                          {cat.subcategoryCount} subcategories • {cat.expenseCount} expenses •{' '}
                          <strong>{formatAmountWithCurrency(cat.currentMonthSpent, currency)}</strong> this month
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      {!search && !cat.isArchived && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMoveCategory(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move up"
                            style={{ minWidth: '36px', minHeight: '36px', borderRadius: '8px', border: '1px solid var(--color-outline-variant)', background: 'transparent', cursor: 'pointer' }}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveCategory(idx, 1)}
                            disabled={idx === filteredCategories.length - 1}
                            aria-label="Move down"
                            style={{ minWidth: '36px', minHeight: '36px', borderRadius: '8px', border: '1px solid var(--color-outline-variant)', background: 'transparent', cursor: 'pointer' }}
                          >
                            ↓
                          </button>
                        </>
                      )}
                      {!cat.isArchived ? (
                        <>
                          <Button
                            variant="outline"
                            onClick={() => {
                              setModalMode('subcategory');
                              setModalParent(cat);
                              setModalEditItem(null);
                              setModalOpen(true);
                            }}
                            style={{ minHeight: '38px', fontSize: '0.8rem', padding: '0 10px' }}
                          >
                            + Subcategory
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => {
                              setModalMode('category');
                              setModalParent(null);
                              setModalEditItem(cat);
                              setModalOpen(true);
                            }}
                            style={{ minHeight: '38px', fontSize: '0.8rem', padding: '0 10px' }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => handleDeleteCategoryClick(cat)}
                            style={{ minHeight: '38px', fontSize: '0.8rem', padding: '0 10px', color: 'var(--color-error)' }}
                          >
                            Delete
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          onClick={() => handleRestoreCategory(cat)}
                          style={{ minHeight: '38px', fontSize: '0.8rem', padding: '0 10px' }}
                        >
                          Restore
                        </Button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      style={{
                        borderTop: '1px solid var(--color-outline-variant)',
                        background: 'var(--color-surface-container-low)',
                        padding: '0.75rem 1rem'
                      }}
                    >
                      {cat.subcategories.length === 0 ? (
                        <div style={{ fontSize: '0.84rem', color: 'var(--color-on-surface-variant)' }}>
                          No subcategories yet.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {cat.subcategories.map((sub) => (
                            <div
                              key={sub.id}
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.5rem',
                                padding: '0.55rem 0.75rem',
                                borderRadius: '10px',
                                background: 'var(--color-surface)',
                                border: '1px solid var(--color-outline-variant)'
                              }}
                            >
                              <div>
                                <button
                                  type="button"
                                  onClick={() => navigate(`${ROUTES.HISTORY}?categoryId=${cat.id}&subcategoryId=${sub.id}`)}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    padding: 0,
                                    font: 'inherit',
                                    fontWeight: 600,
                                    fontSize: '0.9rem',
                                    color: 'var(--color-on-surface)',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {sub.name}
                                  {sub.isArchived && (
                                    <span style={{ marginLeft: '6px', fontSize: '0.75rem', color: 'var(--color-warning)' }}>
                                      (archived)
                                    </span>
                                  )}
                                </button>
                                <div style={{ fontSize: '0.78rem', color: 'var(--color-on-surface-variant)' }}>
                                  {sub.expenseCount} expenses • {formatAmountWithCurrency(sub.currentMonthSpent, currency)} this month
                                </div>
                              </div>

                              <div style={{ display: 'flex', gap: '6px' }}>
                                {!sub.isArchived ? (
                                  <>
                                    <Button
                                      variant="outline"
                                      onClick={() => {
                                        setModalMode('subcategory');
                                        setModalParent(cat);
                                        setModalEditItem(sub);
                                        setModalOpen(true);
                                      }}
                                      style={{ minHeight: '36px', fontSize: '0.78rem', padding: '0 10px' }}
                                    >
                                      Edit
                                    </Button>
                                    <Button
                                      variant="outline"
                                      onClick={() => handleDeleteSubcategoryClick(sub)}
                                      style={{ minHeight: '36px', fontSize: '0.78rem', padding: '0 10px', color: 'var(--color-error)' }}
                                    >
                                      Delete
                                    </Button>
                                  </>
                                ) : (
                                  <Button
                                    variant="outline"
                                    onClick={() => handleRestoreSubcategory(sub)}
                                    style={{ minHeight: '36px', fontSize: '0.78rem', padding: '0 10px' }}
                                  >
                                    Restore
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <SpendingReportSection categories={categories} />

      <CategoryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        mode={modalMode}
        parentCategory={modalParent}
        itemToEdit={modalEditItem}
        onSaved={() => loadData(showArchived)}
      />

      <DeleteCategoryModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        mode={deleteMode}
        targetItem={deleteTarget}
        allCategories={categories}
        onDone={() => loadData(showArchived)}
      />

      <BottomNav navItems={MAIN_NAV_ITEMS} />
    </div>
  );
};
