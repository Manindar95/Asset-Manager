import React, { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type {
  AssetCategory,
  AssetHolding,
  AssetUnit,
  CurrencyCode,
  LiveQuote,
  MarketSearchResult,
} from '../types';
import {
  CATEGORY_QUICK_ASSETS,
  getDefaultCurrencyForCategory,
  getDefaultUnitForAsset,
  getPurityMultiplier,
  PLATFORM_SUGGESTIONS,
  SUB_CATEGORIES_BY_CATEGORY,
  SYMBOL_SECTOR_DEFAULTS,
} from '../utils/assetCatalog';
import { CATEGORY_LABELS, formatMoney, getUnitMultiplier } from '../utils/finance';

export interface AssetModalPrefill {
  symbol: string;
  name: string;
  category: AssetCategory;
  unit: AssetUnit;
  buyCurrency: CurrencyCode;
  suggestedPrice?: number;
  subCategory?: string;
}

export interface SaveNewHoldingInput {
  symbol: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  unit: AssetUnit;
  buyPrice: number;
  buyCurrency: CurrencyCode;
  purchaseDate: string;
  subCategory?: string;
  platform?: string;
  description?: string;
  tags?: string[];
}

export interface SaveEditHoldingInput {
  quantity: number;
  unit: AssetUnit;
  buyPrice: number;
  buyCurrency: CurrencyCode;
  purchaseDate: string;
  subCategory?: string;
  platform?: string;
  description?: string;
  tags?: string[];
}

interface AssetModalProps {
  isOpen: boolean;
  editingHolding: AssetHolding | null;
  prefill: AssetModalPrefill | null;
  defaultCurrency: CurrencyCode;
  usdInr: number;
  onClose: () => void;
  onSaveNew: (input: SaveNewHoldingInput) => Promise<void>;
  onSaveEdit: (holdingId: string, updates: SaveEditHoldingInput) => Promise<void>;
}

const CATEGORIES: AssetCategory[] = [
  'gold',
  'silver',
  'crypto',
  'indian_stock',
  'global_stock',
];

function getAllowedUnits(category: AssetCategory, symbol: string): AssetUnit[] {
  const upper = symbol.toUpperCase();
  if (
    (category === 'gold' || category === 'silver') &&
    (upper === 'GOLD_24K' || upper === 'SILVER_999')
  ) {
    return ['gram', 'oz', 'kg'];
  }
  if (category === 'crypto') return ['coin'];
  return ['share'];
}

export function AssetModal({
  isOpen,
  editingHolding,
  prefill,
  defaultCurrency,
  onClose,
  onSaveNew,
  onSaveEdit,
}: AssetModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MarketSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [category, setCategory] = useState<AssetCategory>('gold');
  const [subCategory, setSubCategory] = useState<string>('24K Digital Gold');
  const [symbol, setSymbol] = useState('GOLD_24K');
  const [name, setName] = useState('24K Digital Gold');
  const [platform, setPlatform] = useState('');
  const [unit, setUnit] = useState<AssetUnit>('gram');
  const [quantity, setQuantity] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [buyCurrency, setBuyCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const [livePreview, setLivePreview] = useState<LiveQuote | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSearchQuery('');
    setSearchResults([]);
    setTagInput('');

    if (editingHolding) {
      setCategory(editingHolding.category);
      setSubCategory(
        editingHolding.subCategory ||
          SUB_CATEGORIES_BY_CATEGORY[editingHolding.category][0]?.value ||
          ''
      );
      setSymbol(editingHolding.symbol);
      setName(editingHolding.name);
      setPlatform(editingHolding.platform ?? '');
      setUnit(editingHolding.unit);
      setQuantity(String(editingHolding.quantity));
      setBuyPrice(String(editingHolding.buyPrice));
      setBuyCurrency(editingHolding.buyCurrency);
      setPurchaseDate(editingHolding.purchaseDate);
      setDescription(editingHolding.description ?? editingHolding.notes ?? '');
      setTags(editingHolding.tags ?? []);
    } else if (prefill) {
      setCategory(prefill.category);
      const defaultSub =
        prefill.subCategory ||
        SYMBOL_SECTOR_DEFAULTS[prefill.symbol.toUpperCase()] ||
        SUB_CATEGORIES_BY_CATEGORY[prefill.category][0]?.value ||
        '';
      setSubCategory(defaultSub);
      setSymbol(prefill.symbol);
      setName(prefill.name);
      setPlatform('');
      setUnit(prefill.unit);
      setQuantity('1');
      setBuyCurrency(prefill.buyCurrency);
      setBuyPrice(
        prefill.suggestedPrice ? String(Number(prefill.suggestedPrice.toFixed(2))) : ''
      );
      setPurchaseDate(new Date().toISOString().slice(0, 10));
      setDescription('');
      setTags([]);
    } else {
      setCategory('gold');
      setSubCategory('24K Digital Gold');
      setSymbol('GOLD_24K');
      setName('24K Digital Gold');
      setPlatform('Aura Gold');
      setUnit('gram');
      setQuantity('');
      setBuyPrice('');
      setBuyCurrency(defaultCurrency);
      setPurchaseDate(new Date().toISOString().slice(0, 10));
      setDescription('');
      setTags([]);
    }
  }, [isOpen, editingHolding, prefill, defaultCurrency]);

  // Fetch live preview quote whenever symbol changes
  useEffect(() => {
    if (!isOpen || !symbol) return;
    let cancelled = false;
    setLoadingPreview(true);
    fetch(`/api/market/quotes?symbols=${encodeURIComponent(symbol)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { quotes?: Record<string, LiveQuote> } | null) => {
        if (cancelled) return;
        const q = data?.quotes?.[symbol.toUpperCase()] ?? null;
        setLivePreview(q);
      })
      .catch(() => {
        if (!cancelled) setLivePreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, symbol]);

  // Debounced live symbol search
  useEffect(() => {
    if (!isOpen || editingHolding) return;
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
  }, [searchQuery, isOpen, editingHolding]);

  if (!isOpen) return null;

  const isSpotMetal =
    symbol.toUpperCase() === 'GOLD_24K' || symbol.toUpperCase() === 'SILVER_999';
  const unitMult = isSpotMetal ? getUnitMultiplier(category, unit) : 1;
  const purityMult = getPurityMultiplier(category, subCategory, symbol);

  const liveUnitPriceInCurrency = livePreview
    ? (buyCurrency === 'INR' ? livePreview.priceInr : livePreview.priceUsd) *
      unitMult *
      purityMult
    : null;

  const handleCategorySwitch = (nextCat: AssetCategory) => {
    setCategory(nextCat);
    const firstSub = SUB_CATEGORIES_BY_CATEGORY[nextCat][0];
    const firstAsset = CATEGORY_QUICK_ASSETS[nextCat][0];
    setSubCategory(firstSub?.value ?? '');
    if (firstAsset) {
      setSymbol(firstAsset.symbol);
      setName(
        nextCat === 'gold' || nextCat === 'silver'
          ? firstSub?.label ?? firstAsset.name
          : firstAsset.name
      );
      setUnit(getDefaultUnitForAsset(nextCat, firstAsset.symbol));
      setBuyCurrency(firstAsset.nativeCurrency);
    } else {
      setBuyCurrency(getDefaultCurrencyForCategory(nextCat));
    }
    setPlatform('');
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSubCategoryChange = (nextSub: string) => {
    setSubCategory(nextSub);
    if (!editingHolding && (category === 'gold' || category === 'silver')) {
      const opt = SUB_CATEGORIES_BY_CATEGORY[category].find((o) => o.value === nextSub);
      const nextSym = opt?.defaultSymbol ?? (category === 'gold' ? 'GOLD_24K' : 'SILVER_999');
      setSymbol(nextSym);
      setName(nextSub);
      setUnit(getDefaultUnitForAsset(category, nextSym));
    }
  };

  const handleSelectAsset = (
    item: MarketSearchResult & { defaultSubCategory?: string }
  ) => {
    setCategory(item.category);
    setSymbol(item.symbol);
    setName(item.name);
    setUnit(getDefaultUnitForAsset(item.category, item.symbol));
    setBuyCurrency(item.nativeCurrency);
    const inferredSub =
      item.defaultSubCategory ||
      SYMBOL_SECTOR_DEFAULTS[item.symbol.toUpperCase()] ||
      SUB_CATEGORIES_BY_CATEGORY[item.category][0]?.value ||
      '';
    setSubCategory(inferredSub);
    setSearchQuery('');
    setSearchResults([]);
  };

  const addTagFromInput = (raw: string) => {
    const pieces = raw
      .split(',')
      .map((s) => s.trim().replace(/^#+/, '').slice(0, 24))
      .filter(Boolean);
    if (pieces.length === 0) return;
    setTags((prev) => {
      const seen = new Set(prev.map((t) => t.toLowerCase()));
      const next = [...prev];
      for (const p of pieces) {
        if (!seen.has(p.toLowerCase()) && next.length < 8) {
          seen.add(p.toLowerCase());
          next.push(p);
        }
      }
      return next;
    });
    setTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTagFromInput(tagInput);
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedQty = Number(quantity);
    const parsedPrice = Number(buyPrice);

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Enter a valid positive quantity.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Enter a valid positive purchase price per unit.');
      return;
    }

    const finalTags = tagInput.trim()
      ? Array.from(
          new Set([
            ...tags,
            ...tagInput
              .split(',')
              .map((s) => s.trim().replace(/^#+/, '').slice(0, 24))
              .filter(Boolean),
          ])
        ).slice(0, 8)
      : tags;

    setSubmitting(true);
    try {
      if (editingHolding) {
        await onSaveEdit(editingHolding.id, {
          quantity: parsedQty,
          unit,
          buyPrice: parsedPrice,
          buyCurrency,
          purchaseDate,
          subCategory,
          platform,
          description,
          tags: finalTags,
        });
      } else {
        await onSaveNew({
          symbol,
          name: name.trim() || symbol,
          category,
          quantity: parsedQty,
          unit,
          buyPrice: parsedPrice,
          buyCurrency,
          purchaseDate,
          subCategory,
          platform,
          description,
          tags: finalTags,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save asset.');
    } finally {
      setSubmitting(false);
    }
  };

  const allowedUnits = getAllowedUnits(category, symbol);
  const subCategoryOptions = SUB_CATEGORIES_BY_CATEGORY[category];
  const platformSuggestions = PLATFORM_SUGGESTIONS[category];
  const quickAssets = CATEGORY_QUICK_ASSETS[category];
  const subCategoryLabel =
    category === 'indian_stock' || category === 'global_stock'
      ? 'Sector / Sub-Category'
      : 'Product Type / Variant';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2
            id="asset-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {editingHolding ? `Edit ${editingHolding.name}` : 'Add Asset'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Category Selector */}
          {!editingHolding && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategorySwitch(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      category === cat
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sub-Category / Variant + Brokerage / Platform */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="holding-subcategory"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {subCategoryLabel}
              </label>
              <select
                id="holding-subcategory"
                value={subCategory}
                onChange={(e) => handleSubCategoryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                {subCategoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="holding-platform"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Brokerage / App / Maintained At
              </label>
              <input
                id="holding-platform"
                type="text"
                maxLength={80}
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder={
                  category === 'gold'
                    ? 'e.g. Aura Gold, Tanishq, Bank Locker'
                    : category === 'crypto'
                      ? 'e.g. CoinDCX, Binance, Ledger'
                      : 'e.g. Zerodha Kite, Groww, Upstox'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {platformSuggestions.slice(0, 5).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatform(plat)}
                    className={`px-2 py-0.5 text-[11px] rounded border transition-colors whitespace-nowrap ${
                      platform.toLowerCase() === plat.toLowerCase()
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Search & Quick Picks for Asset */}
          {!editingHolding && (
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-700">
                Asset / Ticker
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search any NSE/BSE stock, crypto (BTC, ETH, SOL...), Gold/Silver ETF..."
                  className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
                {searching && (
                  <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                )}

                {searchResults.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100 shadow-lg">
                    {searchResults.map((res) => (
                      <button
                        key={res.symbol}
                        type="button"
                        onClick={() => handleSelectAsset(res)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {res.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {res.symbol} · {res.exchange}
                          </div>
                        </div>
                        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                          {CATEGORY_LABELS[res.category]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickAssets.map((pick) => {
                  const active = symbol.toUpperCase() === pick.symbol.toUpperCase();
                  return (
                    <button
                      key={pick.symbol}
                      type="button"
                      onClick={() => handleSelectAsset(pick)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {pick.name.replace(' (Spot)', '')}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected asset live banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="min-w-0 flex-1">
              {!editingHolding && (category === 'gold' || category === 'silver') ? (
                <input
                  type="text"
                  aria-label="Custom asset label"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-sm font-semibold text-slate-900 bg-transparent border-b border-slate-300 focus:border-emerald-600 focus:outline-none w-full max-w-xs"
                />
              ) : (
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {name}
                </div>
              )}
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                {symbol} · {subCategory || CATEGORY_LABELS[category]}
                {purityMult < 1 ? ` · ${(purityMult * 100).toFixed(1)}% purity` : ''}
              </div>
            </div>
            <div className="text-right shrink-0">
              {loadingPreview ? (
                <span className="text-xs text-slate-500">Fetching rate...</span>
              ) : liveUnitPriceInCurrency !== null ? (
                <div>
                  <div className="text-xs text-slate-500">
                    Live rate / {unit}
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(liveUnitPriceInCurrency, buyCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBuyPrice(String(Number(liveUnitPriceInCurrency.toFixed(2))))
                      }
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                    >
                      Use live
                    </button>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-amber-700">Rate unavailable</span>
              )}
            </div>
          </div>

          {/* Quantity, Avg Buy Price, Purchase Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="holding-qty"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Quantity
              </label>
              <div className="flex gap-1.5">
                <input
                  id="holding-qty"
                  type="number"
                  step="any"
                  min="0.000001"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={category === 'crypto' ? '0.05' : '10'}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
                <select
                  aria-label="Unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as AssetUnit)}
                  className="px-2 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                >
                  {allowedUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="holding-price"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Avg Buy Price / {unit}
              </label>
              <div className="flex gap-1.5">
                <select
                  aria-label="Buy currency"
                  value={buyCurrency}
                  onChange={(e) => setBuyCurrency(e.target.value as CurrencyCode)}
                  className="px-2 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="INR">₹</option>
                  <option value="USD">$</option>
                </select>
                <input
                  id="holding-price"
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="holding-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Purchase Date
              </label>
              <input
                id="holding-date"
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Description + Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="holding-description"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Description
              </label>
              <textarea
                id="holding-description"
                rows={2}
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Monthly Aura Gold SIP, or Large-cap IT dividend stock"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 resize-none"
              />
            </div>

            <div>
              <label
                htmlFor="holding-tags"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tags (press Enter or comma, max 8)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="holding-tags"
                  type="text"
                  maxLength={40}
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="e.g. long-term, dividend, sip"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => addTagFromInput(tagInput)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs font-mono text-slate-600">
                  {tags.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1">
                      #{t}
                      <button
                        type="button"
                        onClick={() => removeTag(t)}
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Remove tag ${t}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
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
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingHolding ? 'Save Changes' : 'Add Asset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
