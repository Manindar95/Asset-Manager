import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { AssetHolding, CurrencyCode } from '../types';
import {
  convertCurrency,
  formatCategoryLabel,
  formatMoney,
  formatSignedPct,
  type PortfolioSummary,
  UNIT_LABELS,
} from '../utils/finance';
import { Sparkline } from './Sparkline';

interface HoldingsViewProps {
  summary: PortfolioSummary;
  currency: CurrencyCode;
  usdInr: number;
  onAddAsset: () => void;
  onEditHolding: (holding: AssetHolding) => void;
  onDeleteHolding: (holdingId: string) => Promise<void>;
}

type CategoryFilter = string;
type SortKey = 'value' | 'pnlPct' | 'pnlAmount' | 'dayChange' | 'name';

export function HoldingsView({
  summary,
  currency,
  usdInr,
  onAddAsset,
  onEditHolding,
  onDeleteHolding,
}: HoldingsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('value');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const categoryTabs = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of summary.rows) {
      const label = formatCategoryLabel(r.holding.category);
      const key = label.toLowerCase();
      if (!map.has(key)) map.set(key, label);
    }
    return [
      { key: 'all', label: 'All' },
      ...Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([key, label]) => ({ key, label })),
    ];
  }, [summary.rows]);

  const availableSubCategories = useMemo(() => {
    const set = new Set<string>();
    for (const r of summary.rows) {
      const catKey = formatCategoryLabel(r.holding.category).toLowerCase();
      if (categoryFilter !== 'all' && catKey !== categoryFilter) continue;
      if (r.holding.subCategory) set.add(r.holding.subCategory);
    }
    return Array.from(set).sort();
  }, [summary.rows, categoryFilter]);

  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    for (const r of summary.rows) {
      const catKey = formatCategoryLabel(r.holding.category).toLowerCase();
      if (categoryFilter !== 'all' && catKey !== categoryFilter) continue;
      if (r.holding.platform) set.add(r.holding.platform);
    }
    return Array.from(set).sort();
  }, [summary.rows, categoryFilter]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.rows
      .filter((row) => {
        const catKey = formatCategoryLabel(row.holding.category).toLowerCase();
        if (categoryFilter !== 'all' && catKey !== categoryFilter) {
          return false;
        }
        if (
          subCategoryFilter !== 'all' &&
          (row.holding.subCategory ?? '') !== subCategoryFilter
        ) {
          return false;
        }
        if (
          platformFilter !== 'all' &&
          (row.holding.platform ?? '') !== platformFilter
        ) {
          return false;
        }
        if (!q) return true;
        const tagsStr = (row.holding.tags ?? []).join(' ').toLowerCase();
        return (
          row.holding.name.toLowerCase().includes(q) ||
          row.holding.symbol.toLowerCase().includes(q) ||
          (row.holding.subCategory ?? '').toLowerCase().includes(q) ||
          (row.holding.platform ?? '').toLowerCase().includes(q) ||
          (row.holding.description ?? row.holding.notes ?? '').toLowerCase().includes(q) ||
          tagsStr.includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'pnlPct') return b.pnlPct - a.pnlPct;
        if (sortBy === 'pnlAmount') return b.pnlDisplay - a.pnlDisplay;
        if (sortBy === 'dayChange') return b.dayChangePct - a.dayChangePct;
        if (sortBy === 'name') return a.holding.name.localeCompare(b.holding.name);
        return b.currentValueDisplay - a.currentValueDisplay;
      });
  }, [summary.rows, search, categoryFilter, subCategoryFilter, platformFilter, sortBy]);

  const handleCategoryChange = (next: CategoryFilter) => {
    setCategoryFilter(next);
    setSubCategoryFilter('all');
    setPlatformFilter('all');
  };

  const sanitizeCsvCell = (raw: unknown): string => {
    const str = String(raw ?? '').replace(/[\r\n]+/g, ' ');
    const safe = /^[\t ]*[=+\-@]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportCsv = () => {
    const headers = [
      'Symbol',
      'Name',
      'Category',
      'Sub-Category',
      'Platform',
      'Quantity',
      'Unit',
      'Avg Buy Price',
      'Buy Currency',
      'Purchase Date',
      `Current Value (${currency})`,
      `Net P&L (${currency})`,
      'Net P&L (%)',
      'Description',
      'Tags',
    ];
    const lines = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          sanitizeCsvCell(r.holding.symbol),
          sanitizeCsvCell(r.holding.name),
          sanitizeCsvCell(formatCategoryLabel(r.holding.category)),
          sanitizeCsvCell(r.holding.subCategory ?? ''),
          sanitizeCsvCell(r.holding.platform ?? ''),
          r.holding.quantity,
          sanitizeCsvCell(r.holding.unit),
          r.holding.buyPrice,
          sanitizeCsvCell(r.holding.buyCurrency),
          sanitizeCsvCell(r.holding.purchaseDate),
          r.currentValueDisplay.toFixed(2),
          r.pnlDisplay.toFixed(2),
          r.pnlPct.toFixed(2),
          sanitizeCsvCell(r.holding.description ?? r.holding.notes ?? ''),
          sanitizeCsvCell((r.holding.tags ?? []).join(' ')),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nidhi-kanakku-holdings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteHolding(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {categoryTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleCategoryChange(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticker, sector, app, tag..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            {availableSubCategories.length > 0 && (
              <select
                aria-label="Filter by sub-category or sector"
                value={subCategoryFilter}
                onChange={(e) => setSubCategoryFilter(e.target.value)}
                className="px-2.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="all">All Types / Sectors</option>
                {availableSubCategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            )}

            {availablePlatforms.length > 0 && (
              <select
                aria-label="Filter by brokerage or platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="px-2.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="all">All Platforms</option>
                {availablePlatforms.map((plat) => (
                  <option key={plat} value={plat}>
                    {plat}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Sort holdings"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-2.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="value">Sort: Value</option>
              <option value="pnlPct">Sort: Return %</option>
              <option value="pnlAmount">Sort: Net P&amp;L</option>
              <option value="dayChange">Sort: 24h Change</option>
              <option value="name">Sort: Name</option>
            </select>

            {filteredRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            )}
          </div>
        </div>
      </div>

      {/* High-Density Holdings Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <h3 className="text-sm font-semibold text-slate-900">
              {summary.rows.length === 0 ? 'No holdings yet' : 'No matching holdings'}
            </h3>
            {summary.rows.length === 0 && (
              <button
                type="button"
                onClick={onAddAsset}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add Asset
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-medium text-slate-500 bg-slate-50 border-b border-slate-200">
                  <th className="py-3 px-5 font-medium">Asset</th>
                  <th className="py-3 px-4 font-medium">Type / Platform</th>
                  <th className="py-3 px-4 font-medium text-right">Qty</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Buy</th>
                  <th className="py-3 px-4 font-medium text-right">Live Rate</th>
                  <th className="py-3 px-4 font-medium text-center">30D</th>
                  <th className="py-3 px-4 font-medium text-right">Value</th>
                  <th className="py-3 px-4 font-medium text-right">Profit / Loss</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRows.map((row) => {
                  const isGain = row.pnlDisplay >= 0;
                  const buyInDisplay = convertCurrency(
                    row.holding.buyPrice,
                    row.holding.buyCurrency,
                    currency,
                    usdInr
                  );
                  const isConfirming = confirmDeleteId === row.holding.id;
                  const descText = row.holding.description ?? row.holding.notes ?? '';
                  const tagsList = row.holding.tags ?? [];

                  return (
                    <tr
                      key={row.holding.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5 align-top">
                        <div className="font-medium text-slate-900">
                          {row.holding.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          {row.holding.symbol} · {row.holding.purchaseDate}
                        </div>
                        {descText && (
                          <div className="text-xs text-slate-500 mt-1 max-w-xs leading-snug">
                            {descText}
                          </div>
                        )}
                        {tagsList.length > 0 && (
                          <div className="text-[11px] font-mono text-emerald-700 mt-1">
                            {tagsList.map((t) => `#${t}`).join(' · ')}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-800">
                          {row.holding.subCategory ||
                            formatCategoryLabel(row.holding.category)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {row.holding.platform || '—'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap align-top">
                        {row.holding.quantity} {UNIT_LABELS[row.holding.unit]}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap align-top">
                        {formatMoney(buyInDisplay, currency)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        {row.liveUnitPriceDisplay !== null ? (
                          <div>
                            <div className="text-slate-900 font-medium">
                              {formatMoney(row.liveUnitPriceDisplay, currency)}
                            </div>
                            <div
                              className={`text-xs ${
                                row.dayChangePct >= 0
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {formatSignedPct(row.dayChangePct)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex justify-center pt-1">
                          <Sparkline
                            data={
                              currency === 'INR'
                                ? row.quote?.sparklineInr ?? []
                                : row.quote?.sparklineUsd ?? []
                            }
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        <div className="font-medium text-slate-900">
                          {formatMoney(row.currentValueDisplay, currency)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatMoney(row.investedDisplay, currency)} cost
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        <div
                          className={`font-medium inline-flex items-center justify-end gap-0.5 ${
                            isGain ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {isGain ? (
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {isGain && row.pnlDisplay > 0 ? '+' : ''}
                          {formatMoney(row.pnlDisplay, currency)}
                        </div>
                        <div
                          className={`text-xs ${
                            isGain ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatSignedPct(row.pnlPct)}
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap align-top">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === row.holding.id}
                              onClick={() => handleConfirmDelete(row.holding.id)}
                              className="text-xs font-medium text-red-700 hover:text-red-800 underline underline-offset-2"
                            >
                              {deletingId === row.holding.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs text-slate-500 hover:text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditHolding(row.holding)}
                              className="p-2 text-slate-400 hover:text-slate-800 rounded-md transition-colors"
                              aria-label={`Edit ${row.holding.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(row.holding.id)}
                              className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                              aria-label={`Delete ${row.holding.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
