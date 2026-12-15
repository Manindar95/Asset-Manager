import React, { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { AssetCategory, CurrencyCode, MarketSearchResult } from '../types';
import { CATEGORY_LABELS } from '../utils/finance';

export interface WatchlistPrefill {
  symbol: string;
  name: string;
  category: AssetCategory;
  targetCurrency: CurrencyCode;
  suggestedTarget?: number;
}

interface WatchlistModalProps {
  isOpen: boolean;
  prefill: WatchlistPrefill | null;
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onSave: (input: {
    symbol: string;
    name: string;
    category: AssetCategory;
    targetBuyPrice: number;
    targetCurrency: CurrencyCode;
    notes?: string;
  }) => Promise<void>;
}

export function WatchlistModal({
  isOpen,
  prefill,
  defaultCurrency,
  onClose,
  onSave,
}: WatchlistModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MarketSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [symbol, setSymbol] = useState('TCS.NS');
  const [name, setName] = useState('Tata Consultancy Services');
  const [category, setCategory] = useState<AssetCategory>('indian_stock');
  const [targetBuyPrice, setTargetBuyPrice] = useState('');
  const [targetCurrency, setTargetCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSearchQuery('');
    setSearchResults([]);
    if (prefill) {
      setSymbol(prefill.symbol);
      setName(prefill.name);
      setCategory(prefill.category);
      setTargetCurrency(prefill.targetCurrency);
      setTargetBuyPrice(
        prefill.suggestedTarget ? String(Number(prefill.suggestedTarget.toFixed(2))) : ''
      );
      setNotes('');
    } else {
      setSymbol('TCS.NS');
      setName('Tata Consultancy Services');
      setCategory('indian_stock');
      setTargetCurrency(defaultCurrency);
      setTargetBuyPrice('');
      setNotes('');
    }
  }, [isOpen, prefill, defaultCurrency]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => (res.ok ? res.json() : { results: [] }))
        .then((data: { results?: MarketSearchResult[] }) => {
          setSearchResults(data.results ?? []);
        })
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedTarget = Number(targetBuyPrice);
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setError('Enter a valid positive target buy price.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave({
        symbol,
        name,
        category,
        targetBuyPrice: parsedTarget,
        targetCurrency,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save watchlist target.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="watchlist-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2
            id="watchlist-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            Add Target Price
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="relative">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Search Asset
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search NSE stock, Gold, Silver, or Crypto..."
                className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
              {searching && (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {searchResults.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-slate-100 shadow-lg">
                {searchResults.map((res) => (
                  <button
                    key={res.symbol}
                    type="button"
                    onClick={() => {
                      setSymbol(res.symbol);
                      setName(res.name);
                      setCategory(res.category);
                      setTargetCurrency(res.nativeCurrency);
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {res.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {res.symbol} · {res.exchange}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 shrink-0">
                      {CATEGORY_LABELS[res.category]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-sm font-semibold text-slate-900">{name}</div>
            <div className="text-xs font-mono text-slate-500">
              {symbol} · {CATEGORY_LABELS[category]}
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-target"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Target Affordable Buy Price (per unit)
            </label>
            <div className="flex gap-2">
              <select
                aria-label="Target currency"
                value={targetCurrency}
                onChange={(e) => setTargetCurrency(e.target.value as CurrencyCode)}
                className="px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="INR">INR ₹</option>
                <option value="USD">USD $</option>
              </select>
              <input
                id="watch-target"
                type="number"
                step="any"
                min="0.0001"
                required
                value={targetBuyPrice}
                onChange={(e) => setTargetBuyPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-notes"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Entry Thesis (Optional)
            </label>
            <input
              id="watch-notes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Accumulate on 10% dip near 52W support"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Target
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
