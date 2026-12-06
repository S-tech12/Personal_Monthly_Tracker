import React, { useState } from 'react';
import '../../styles/components/Table.css';

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  priority?: 'primary' | 'high' | 'secondary';
  isActions?: boolean;
}

export interface TableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyExtractor: (item: T) => string;
  mobileMode?: 'cards' | 'priority' | 'scroll';
  stickyFirstColumn?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
  footerRow?: Record<string, React.ReactNode>;
  selectable?: boolean;
  selectedIds?: Set<string> | string[];
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
  onRowClick?: (item: T) => void;
}

export function Table<T>({
  data,
  columns,
  keyExtractor,
  mobileMode = 'cards',
  stickyFirstColumn = false,
  isLoading = false,
  emptyMessage = 'No data yet',
  footerRow,
  selectable = false,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onRowClick
}: TableProps<T>) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const isSelected = (id: string): boolean => {
    if (!selectedIds) return false;
    return Array.isArray(selectedIds) ? selectedIds.includes(id) : selectedIds.has(id);
  };

  const allSelected = data.length > 0 && data.every((item) => isSelected(keyExtractor(item)));

  const toggleExpand = (id: string) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (isLoading) {
    return (
      <div className="rtable-skeleton" aria-busy="true" aria-label="Loading table data">
        {[1, 2, 3].map((n) => (
          <div key={n} className="rtable-skeleton-row" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return <div className="rtable-empty">{emptyMessage}</div>;
  }

  const primaryCols = columns.filter((c) => c.priority === 'primary');
  const highCols = columns.filter((c) => c.priority === 'high');
  const actionCols = columns.filter((c) => c.isActions);
  const secondaryCols = columns.filter(
    (c) => !c.isActions && c.priority !== 'primary' && (mobileMode !== 'priority' || c.priority !== 'high')
  );

  const effectivePrimary =
    primaryCols.length > 0
      ? primaryCols
      : columns.filter((c) => !c.isActions).slice(0, 2);

  const cardSecondaryCols =
    primaryCols.length > 0
      ? columns.filter((c) => !c.isActions && c.priority !== 'primary')
      : columns.filter((c) => !c.isActions).slice(2);

  return (
    <div className={`rtable-root mode-${mobileMode}`}>
      {/* Desktop / Tablet Table (and mobile when mobileMode === 'scroll') */}
      <div className={`table-container ${stickyFirstColumn ? 'sticky-first' : ''} ${mobileMode === 'scroll' ? 'scroll-hint-shadow' : 'hide-on-mobile'}`}>
        <table className="table">
          <thead className="table-header">
            <tr>
              {selectable && (
                <th className="table-header-cell" style={{ width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleSelectAll}
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {columns.map((col, idx) => (
                <th
                  key={col.key}
                  className={`table-header-cell ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''} ${stickyFirstColumn && idx === 0 ? 'sticky-col' : ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="table-body">
            {data.map((item) => {
              const id = keyExtractor(item);
              const checked = isSelected(id);
              return (
                <tr
                  key={id}
                  className={`table-row ${onRowClick ? 'clickable' : ''} ${checked ? 'selected' : ''}`}
                  onClick={() => onRowClick?.(item)}
                >
                  {selectable && (
                    <td className="table-cell" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleSelect?.(id)}
                        aria-label={`Select row ${id}`}
                      />
                    </td>
                  )}
                  {columns.map((col, idx) => (
                    <td
                      key={col.key}
                      data-label={col.header}
                      className={`table-cell ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''} ${col.numeric ? 'tabular-nums' : ''} ${stickyFirstColumn && idx === 0 ? 'sticky-col' : ''}`}
                    >
                      {col.render ? col.render(item) : (item as any)[col.key]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {footerRow && (
            <tfoot className="table-footer">
              <tr>
                {selectable && <td className="table-cell" />}
                {columns.map((col, idx) => (
                  <td
                    key={col.key}
                    className={`table-cell ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''} ${col.numeric ? 'tabular-nums' : ''} ${stickyFirstColumn && idx === 0 ? 'sticky-col' : ''}`}
                  >
                    {footerRow[col.key] ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Mobile Card / Priority View (<= 640px) */}
      {mobileMode !== 'scroll' && (
        <div className="rtable-mobile-list">
          {selectable && (
            <div className="rtable-mobile-select-all">
              <label className="rtable-select-label">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                />
                <span>Select all ({data.length})</span>
              </label>
            </div>
          )}

          {data.map((item) => {
            const id = keyExtractor(item);
            const isExpanded = Boolean(expandedRows[id]);
            const checked = isSelected(id);
            const visibleCols = mobileMode === 'priority' ? [...effectivePrimary, ...highCols] : effectivePrimary;
            const detailCols = mobileMode === 'priority' ? secondaryCols : cardSecondaryCols;

            return (
              <div
                key={id}
                className={`rtable-mobile-card ${onRowClick ? 'clickable' : ''} ${checked ? 'selected' : ''}`}
                onClick={() => onRowClick?.(item)}
              >
                <div className="rtable-card-top">
                  {selectable && (
                    <div onClick={(e) => e.stopPropagation()} style={{ paddingTop: '2px' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleSelect?.(id)}
                        aria-label={`Select row ${id}`}
                      />
                    </div>
                  )}
                  <div className="rtable-card-primary-grid">
                    {visibleCols.map((col) => (
                      <div key={col.key} className={`rtable-card-primary-item ${col.align === 'right' ? 'align-right' : ''}`}>
                        {col.header && <span className="rtable-card-label">{col.header}</span>}
                        <span className={`rtable-card-value ${col.numeric ? 'tabular-nums' : ''}`}>
                          {col.render ? col.render(item) : (item as any)[col.key]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {mobileMode === 'cards' && detailCols.length > 0 && (
                  <div className="rtable-card-details-grid">
                    {detailCols.map((col) => (
                      <div key={col.key} className="rtable-card-detail-cell">
                        <span className="rtable-card-label">{col.header}</span>
                        <span className={`rtable-card-value ${col.numeric ? 'tabular-nums' : ''}`}>
                          {col.render ? col.render(item) : (item as any)[col.key]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {mobileMode === 'priority' && detailCols.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="rtable-details-toggle"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(id);
                      }}
                      aria-expanded={isExpanded}
                    >
                      <span>{isExpanded ? 'Hide details' : 'Details'}</span>
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        {isExpanded ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                    {isExpanded && (
                      <div className="rtable-card-details-grid">
                        {detailCols.map((col) => (
                          <div key={col.key} className="rtable-card-detail-cell">
                            <span className="rtable-card-label">{col.header}</span>
                            <span className={`rtable-card-value ${col.numeric ? 'tabular-nums' : ''}`}>
                              {col.render ? col.render(item) : (item as any)[col.key]}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {actionCols.length > 0 && (
                  <div className="rtable-card-actions" onClick={(e) => e.stopPropagation()}>
                    {actionCols.map((col) => (
                      <React.Fragment key={col.key}>
                        {col.render ? col.render(item) : (item as any)[col.key]}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {footerRow && (
            <div className="rtable-mobile-summary-card">
              <div className="rtable-summary-title">Total</div>
              <div className="rtable-card-details-grid">
                {columns
                  .filter((col) => !col.isActions && footerRow[col.key] !== undefined && footerRow[col.key] !== '')
                  .map((col) => (
                    <div key={col.key} className="rtable-card-detail-cell">
                      <span className="rtable-card-label">{col.header || 'Summary'}</span>
                      <span className={`rtable-card-value ${col.numeric ? 'tabular-nums' : ''}`}>
                        {footerRow[col.key]}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
