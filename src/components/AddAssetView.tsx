import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Plus, Search, X } from 'lucide-react';
import type {
  AssetCategory,
  AssetHolding,
  AssetUnit,
  CategoryItem,
  CurrencyCode,
  LiveQuote,
  MarketSearchResult,
  MarketType,
  PlatformItem,
  SubCategoryItem,
  TagItem,
} from '../types';
import {
  CATEGORY_QUICK_ASSETS,
  getDefaultCurrencyForCategory,
  getDefaultUnitForAsset,
  getPurityMultiplier,
} from '../utils/assetCatalog';
import {
  CATEGORY_LABELS,
  formatCategoryLabel,
  formatMoney,
  getUnitMultiplier,
} from '../utils/finance';

export interface AddAssetDraft {
  categoryId: string;
  categoryName: string;
  marketType: MarketType;
  subCategory: string;
  purityPct?: number;
  platform: string;
  symbol: string;
  name: string;
  unit: AssetUnit;
  quantity: string;
  buyPrice: string;
  buyCurrency: CurrencyCode;
  purchaseDate: string;
  description: string;
  tags: string[];
}

export interface SaveNewHoldingInput {
  symbol: string;
  name: string;
  category: string;
  marketType?: MarketType;
  purityPct?: number;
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
  category?: string;
  marketType?: MarketType;
  purityPct?: number;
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

interface AddAssetViewProps {
  sessionToken: string;
  onSessionExpired: () => void;
  editingHolding: AssetHolding | null;
  draft: AddAssetDraft;
  onDraftChange: (updater: (prev: AddAssetDraft) => AddAssetDraft) => void;
  categories: CategoryItem[];
  subCategories: SubCategoryItem[];
  platforms: PlatformItem[];
  tags: TagItem[];
  onGoToAddCategory: () => void;
  onGoToAddSubCategory: () => void;
  onGoToAddPlatform: () => void;
  onGoToAddTags: () => void;
  onCancel: () => void;
  onSaveNew: (input: SaveNewHoldingInput) => Promise<void>;
  onSaveEdit: (holdingId: string, updates: SaveEditHoldingInput) => Promise<void>;
}

function getAllowedUnits(marketType: MarketType, symbol: string): AssetUnit[] {
  const upper = symbol.toUpperCase();
  if (
    (marketType === 'gold' || marketType === 'silver') &&
    (upper === 'GOLD_24K' || upper === 'SILVER_999')
  ) {
    return ['gram', 'oz', 'kg'];
  }
  if (marketType === 'crypto') return ['coin'];
  if (marketType === 'custom') return ['share', 'gram', 'oz', 'kg', 'coin'];
  return ['share'];
}

function slugifySymbol(name: string): string {
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return cleaned || 'ASSET';
}

export function AddAssetView({
  sessionToken,
  onSessionExpired,
  editingHolding,
  draft,
  onDraftChange,
  categories,
  subCategories,
  platforms,
  tags,
  onGoToAddCategory,
  onGoToAddSubCategory,
  onGoToAddPlatform,
  onGoToAddTags,
  onCancel,
  onSaveNew,
  onSaveEdit,
}: AddAssetViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MarketSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [livePreview, setLivePreview] = useState<LiveQuote | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolve selected category record from DB
  const selectedCategory = useMemo(() => {
    if (draft.categoryId) {
      const byId = categories.find((c) => c.id === draft.categoryId);
      if (byId) return byId;
    }
    if (draft.categoryName) {
      const lower = draft.categoryName.toLowerCase();
      const byName = categories.find(
        (c) =>
          c.name.toLowerCase() === lower ||
          c.marketType.toLowerCase() === lower ||
          formatCategoryLabel(draft.categoryName).toLowerCase() === c.name.toLowerCase()
      );
      if (byName) return byName;
    }
    return null;
  }, [categories, draft.categoryId, draft.categoryName]);

  const activeMarketType: MarketType =
    selectedCategory?.marketType ?? draft.marketType ?? 'custom';

  // Auto-select first category if user just added categories and none selected yet
  useEffect(() => {
    if (editingHolding) return;
    if (!draft.categoryId && !draft.categoryName && categories.length > 0) {
      const first = categories[0];
      const mt = first.marketType;
      const quick =
        mt !== 'custom' ? CATEGORY_QUICK_ASSETS[mt]?.[0] ?? null : null;
      onDraftChange((prev) => ({
        ...prev,
        categoryId: first.id,
        categoryName: first.name,
        marketType: mt,
        symbol: prev.symbol || quick?.symbol || '',
        name: prev.name || quick?.name || '',
        unit:
          quick && mt !== 'custom'
            ? getDefaultUnitForAsset(mt, quick.symbol)
            : prev.unit,
        buyCurrency:
          quick?.nativeCurrency ??
          (mt !== 'custom' ? getDefaultCurrencyForCategory(mt) : prev.buyCurrency),
      }));
    }
  }, [categories, draft.categoryId, draft.categoryName, editingHolding, onDraftChange]);

  // Filter DB sub-categories & platforms by selected category (plus global "All Categories" entries)
  const filteredSubCategories = useMemo(() => {
    if (!selectedCategory) return subCategories;
    const catNameLower = selectedCategory.name.toLowerCase();
    return subCategories.filter(
      (s) =>
        !s.categoryId ||
        s.categoryId === selectedCategory.id ||
        (s.categoryName && s.categoryName.toLowerCase() === catNameLower)
    );
  }, [subCategories, selectedCategory]);

  const filteredPlatforms = useMemo(() => {
    if (!selectedCategory) return platforms;
    const catNameLower = selectedCategory.name.toLowerCase();
    return platforms.filter(
      (p) =>
        !p.categoryId ||
        p.categoryId === selectedCategory.id ||
        (p.categoryName && p.categoryName.toLowerCase() === catNameLower)
    );
  }, [platforms, selectedCategory]);

  // Fetch live preview quote whenever symbol changes (skip for custom market type without a live symbol)
  useEffect(() => {
    const sym = draft.symbol.trim().toUpperCase();
    if (!sym || activeMarketType === 'custom' || !sessionToken) {
      setLivePreview(null);
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    fetch(`/api/market/quotes?symbols=${encodeURIComponent(sym)}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    })
      .then((res) => {
        if (res.status === 401) {
          onSessionExpired();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data: { quotes?: Record<string, LiveQuote> } | null) => {
        if (cancelled) return;
        setLivePreview(data?.quotes?.[sym] ?? null);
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
  }, [draft.symbol, activeMarketType, sessionToken, onSessionExpired]);

  // Debounced live symbol search
  useEffect(() => {
    if (editingHolding || !sessionToken) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      })
        .then((res) => {
          if (res.status === 401) {
            onSessionExpired();
            return { results: [] };
          }
          return res.ok ? res.json() : { results: [] };
        })
        .then((data: { results?: MarketSearchResult[] }) => {
          setSearchResults(data.results ?? []);
        })
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery, editingHolding, sessionToken, onSessionExpired]);

  const isSpotMetal =
    draft.symbol.toUpperCase() === 'GOLD_24K' ||
    draft.symbol.toUpperCase() === 'SILVER_999';
  const unitMult = isSpotMetal
    ? getUnitMultiplier(activeMarketType, draft.unit)
    : 1;
  const purityMult = useMemo(() => {
    if (!isSpotMetal) return 1;
    if (
      typeof draft.purityPct === 'number' &&
      draft.purityPct >= 1 &&
      draft.purityPct <= 100
    ) {
      return draft.purityPct / 100;
    }
    if (activeMarketType !== 'custom') {
      return getPurityMultiplier(activeMarketType, draft.subCategory, draft.symbol);
    }
    return 1;
  }, [isSpotMetal, draft.purityPct, activeMarketType, draft.subCategory, draft.symbol]);

  const liveUnitPriceInCurrency = livePreview
    ? (draft.buyCurrency === 'INR' ? livePreview.priceInr : livePreview.priceUsd) *
      unitMult *
      purityMult
    : null;

  const handleCategorySelect = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    if (!cat) {
      onDraftChange((prev) => ({
        ...prev,
        categoryId: '',
        categoryName: '',
        marketType: 'custom',
      }));
      return;
    }
    const mt = cat.marketType;
    const quick =
      mt !== 'custom' ? CATEGORY_QUICK_ASSETS[mt]?.[0] ?? null : null;

    onDraftChange((prev) => {
      const keepSymbol = Boolean(editingHolding);
      const nextSymbol = keepSymbol
        ? prev.symbol
        : mt === 'custom'
          ? ''
          : quick?.symbol ?? '';
      const nextName = keepSymbol
        ? prev.name
        : mt === 'custom'
          ? ''
          : mt === 'gold' || mt === 'silver'
            ? cat.name
            : quick?.name ?? '';
      const nextUnit: AssetUnit = keepSymbol
        ? prev.unit
        : quick && mt !== 'custom'
          ? getDefaultUnitForAsset(mt, quick.symbol)
          : mt === 'gold' || mt === 'silver'
            ? 'gram'
            : mt === 'crypto'
              ? 'coin'
              : 'share';
      const nextCurrency: CurrencyCode = keepSymbol
        ? prev.buyCurrency
        : quick?.nativeCurrency ??
          (mt !== 'custom' ? getDefaultCurrencyForCategory(mt) : prev.buyCurrency);

      return {
        ...prev,
        categoryId: cat.id,
        categoryName: cat.name,
        marketType: mt,
        subCategory: '',
        purityPct: undefined,
        symbol: nextSymbol,
        name: nextName,
        unit: nextUnit,
        buyCurrency: nextCurrency,
      };
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSubCategorySelect = (subName: string) => {
    const matched = filteredSubCategories.find((s) => s.name === subName);
    onDraftChange((prev) => ({
      ...prev,
      subCategory: subName,
      purityPct: matched?.purityPct,
      name:
        !editingHolding &&
        (activeMarketType === 'gold' || activeMarketType === 'silver') &&
        subName
          ? subName
          : prev.name,
    }));
  };

  const handleSelectMarketAsset = (item: MarketSearchResult) => {
    onDraftChange((prev) => ({
      ...prev,
      symbol: item.symbol,
      name: item.name,
      marketType: selectedCategory?.marketType ?? item.category,
      unit: getDefaultUnitForAsset(item.category, item.symbol),
      buyCurrency: item.nativeCurrency,
    }));
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleAddTagFromSelect = (tagName: string) => {
    if (!tagName) return;
    onDraftChange((prev) => {
      if (
        prev.tags.length >= 8 ||
        prev.tags.some((t) => t.toLowerCase() === tagName.toLowerCase())
      ) {
        return prev;
      }
      return { ...prev, tags: [...prev.tags, tagName] };
    });
  };

  const handleRemoveTag = (tagName: string) => {
    onDraftChange((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t !== tagName),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const categoryValue = (
      selectedCategory?.name ||
      draft.categoryName ||
      ''
    ).trim();
    if (!categoryValue) {
      setError('Select or add a category first.');
      return;
    }

    const finalName = draft.name.trim() || draft.symbol.trim();
    const finalSymbol =
      draft.symbol.trim().toUpperCase() ||
      (activeMarketType === 'gold'
        ? 'GOLD_24K'
        : activeMarketType === 'silver'
          ? 'SILVER_999'
          : slugifySymbol(finalName));

    if (!finalName || !finalSymbol) {
      setError('Enter an asset name or select a ticker.');
      return;
    }

    const parsedQty = Number(draft.quantity);
    const parsedPrice = Number(draft.buyPrice);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Enter a valid positive quantity.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Enter a valid positive purchase price.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingHolding) {
        await onSaveEdit(editingHolding.id, {
          category: categoryValue,
          marketType: activeMarketType,
          purityPct: draft.purityPct,
          quantity: parsedQty,
          unit: draft.unit,
          buyPrice: parsedPrice,
          buyCurrency: draft.buyCurrency,
          purchaseDate: draft.purchaseDate,
          subCategory: draft.subCategory,
          platform: draft.platform,
          description: draft.description,
          tags: draft.tags,
        });
      } else {
        await onSaveNew({
          symbol: finalSymbol,
          name: finalName,
          category: categoryValue,
          marketType: activeMarketType,
          purityPct: draft.purityPct,
          quantity: parsedQty,
          unit: draft.unit,
          buyPrice: parsedPrice,
          buyCurrency: draft.buyCurrency,
          purchaseDate: draft.purchaseDate,
          subCategory: draft.subCategory || undefined,
          platform: draft.platform || undefined,
          description: draft.description || undefined,
          tags: draft.tags,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save asset.');
    } finally {
      setSubmitting(false);
    }
  };

  const allowedUnits = getAllowedUnits(activeMarketType, draft.symbol);
  const quickAssets =
    activeMarketType !== 'custom'
      ? CATEGORY_QUICK_ASSETS[activeMarketType as AssetCategory] ?? []
      : [];
  const availableUnselectedTags = tags.filter(
    (t) => !draft.tags.some((sel) => sel.toLowerCase() === t.name.toLowerCase())
  );
  const legacyCategoryMissing =
    Boolean(draft.categoryName) &&
    !selectedCategory &&
    categories.length > 0;
  const legacySubMissing =
    Boolean(draft.subCategory) &&
    !filteredSubCategories.some((s) => s.name === draft.subCategory);
  const legacyPlatformMissing =
    Boolean(draft.platform) &&
    !filteredPlatforms.some((p) => p.name === draft.platform);

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Holdings
        </button>
        {editingHolding && (
          <span className="text-xs font-mono text-slate-500">
            Editing {editingHolding.symbol}
          </span>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            {editingHolding ? `Edit ${editingHolding.name}` : 'Add Asset'}
          </h2>
        </div>

        {/* Row 1: Category + Sub-Category (DB-driven with empty-state redirect buttons) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="asset-category"
                className="text-xs font-medium text-slate-700"
              >
                Category
              </label>
              {categories.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToAddCategory}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  + Add Category
                </button>
              )}
            </div>
            {categories.length === 0 ? (
              <button
                type="button"
                onClick={onGoToAddCategory}
                className="w-full px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Category
              </button>
            ) : (
              <select
                id="asset-category"
                value={selectedCategory?.id ?? (legacyCategoryMissing ? '__legacy__' : '')}
                onChange={(e) => handleCategorySelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">Select Category</option>
                {legacyCategoryMissing && (
                  <option value="__legacy__">
                    {formatCategoryLabel(draft.categoryName)}
                  </option>
                )}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="asset-subcategory"
                className="text-xs font-medium text-slate-700"
              >
                Sub-Category
              </label>
              {filteredSubCategories.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToAddSubCategory}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  + Add Sub-Category
                </button>
              )}
            </div>
            {filteredSubCategories.length === 0 ? (
              <button
                type="button"
                onClick={onGoToAddSubCategory}
                className="w-full px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Sub-Category
              </button>
            ) : (
              <select
                id="asset-subcategory"
                value={draft.subCategory}
                onChange={(e) => handleSubCategorySelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">Select Sub-Category</option>
                {legacySubMissing && (
                  <option value={draft.subCategory}>{draft.subCategory}</option>
                )}
                {filteredSubCategories.map((sub) => (
                  <option key={sub.id} value={sub.name}>
                    {sub.name}
                    {sub.purityPct ? ` (${sub.purityPct}%)` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Row 2: Brokerage / App / Maintained At + Tags (DB-driven with empty-state redirect buttons) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="asset-platform"
                className="text-xs font-medium text-slate-700"
              >
                Brokerage / App / Maintained At
              </label>
              {filteredPlatforms.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToAddPlatform}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  + Add Brokerage / App
                </button>
              )}
            </div>
            {filteredPlatforms.length === 0 ? (
              <button
                type="button"
                onClick={onGoToAddPlatform}
                className="w-full px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Brokerage / App
              </button>
            ) : (
              <select
                id="asset-platform"
                value={draft.platform}
                onChange={(e) =>
                  onDraftChange((prev) => ({ ...prev, platform: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">Select Brokerage / App</option>
                {legacyPlatformMissing && (
                  <option value={draft.platform}>{draft.platform}</option>
                )}
                {filteredPlatforms.map((plat) => (
                  <option key={plat.id} value={plat.name}>
                    {plat.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="asset-tags-select"
                className="text-xs font-medium text-slate-700"
              >
                Tags
              </label>
              {tags.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToAddTags}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  + Add Tags
                </button>
              )}
            </div>
            {tags.length === 0 ? (
              <button
                type="button"
                onClick={onGoToAddTags}
                className="w-full px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tags
              </button>
            ) : (
              <div>
                <select
                  id="asset-tags-select"
                  value=""
                  disabled={draft.tags.length >= 8 || availableUnselectedTags.length === 0}
                  onChange={(e) => handleAddTagFromSelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-emerald-600"
                >
                  <option value="">
                    {draft.tags.length >= 8
                      ? 'Max 8 tags selected'
                      : availableUnselectedTags.length === 0
                        ? 'All saved tags selected'
                        : 'Select Tag to add'}
                  </option>
                  {availableUnselectedTags.map((t) => (
                    <option key={t.id} value={t.name}>
                      #{t.name}
                    </option>
                  ))}
                </select>
                {draft.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs font-mono text-emerald-700">
                    {draft.tags.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1">
                        #{t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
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
            )}
          </div>
        </div>

        {/* Row 3: Asset / Ticker Search & Live Feed Selection */}
        {!editingHolding && (
          <div className="space-y-3 pt-1 border-t border-slate-100">
            {activeMarketType !== 'custom' ? (
              <>
                <label className="block text-xs font-medium text-slate-700">
                  Asset / Live Ticker
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search NSE/BSE stock, crypto (BTC, ETH, SOL...), Gold/Silver ETF..."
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
                          onClick={() => handleSelectMarketAsset(res)}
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

                {quickAssets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {quickAssets.map((pick) => {
                      const active =
                        draft.symbol.toUpperCase() === pick.symbol.toUpperCase();
                      return (
                        <button
                          key={pick.symbol}
                          type="button"
                          onClick={() => handleSelectMarketAsset(pick)}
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
                )}
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="custom-asset-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Asset Name
                  </label>
                  <input
                    id="custom-asset-name"
                    type="text"
                    maxLength={100}
                    required
                    value={draft.name}
                    onChange={(e) =>
                      onDraftChange((prev) => ({
                        ...prev,
                        name: e.target.value,
                        symbol: prev.symbol || slugifySymbol(e.target.value),
                      }))
                    }
                    placeholder="e.g. PPF Account, Gold Coin, Sovereign Bond"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-asset-symbol"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Code / Symbol (Optional)
                  </label>
                  <input
                    id="custom-asset-symbol"
                    type="text"
                    maxLength={32}
                    value={draft.symbol}
                    onChange={(e) =>
                      onDraftChange((prev) => ({
                        ...prev,
                        symbol: e.target.value.toUpperCase().replace(/[^A-Z0-9._^=-]/g, ''),
                      }))
                    }
                    placeholder="Auto-generated if empty"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Selected Asset Live Preview Bar */}
        {(draft.symbol || draft.name) && activeMarketType !== 'custom' && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="min-w-0 flex-1">
              {!editingHolding &&
              (activeMarketType === 'gold' || activeMarketType === 'silver') ? (
                <input
                  type="text"
                  aria-label="Asset display name"
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) =>
                    onDraftChange((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Asset label (e.g. 24K Digital Gold)"
                  className="text-sm font-semibold text-slate-900 bg-transparent border-b border-slate-300 focus:border-emerald-600 focus:outline-none w-full max-w-xs"
                />
              ) : (
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {draft.name || draft.symbol}
                </div>
              )}
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                {draft.symbol}
                {draft.subCategory ? ` · ${draft.subCategory}` : ''}
                {purityMult < 1 ? ` · ${(purityMult * 100).toFixed(1)}% purity` : ''}
              </div>
            </div>

            <div className="text-right shrink-0">
              {loadingPreview ? (
                <span className="text-xs text-slate-500">Fetching rate...</span>
              ) : liveUnitPriceInCurrency !== null ? (
                <div>
                  <div className="text-xs text-slate-500">
                    Live rate / {draft.unit}
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(liveUnitPriceInCurrency, draft.buyCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onDraftChange((prev) => ({
                          ...prev,
                          buyPrice: String(Number(liveUnitPriceInCurrency.toFixed(2))),
                        }))
                      }
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                    >
                      Use live
                    </button>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Manual rate</span>
              )}
            </div>
          </div>
        )}

        {/* Row 4: Quantity, Avg Buy Price, Purchase Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="asset-qty"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Quantity
            </label>
            <div className="flex gap-1.5">
              <input
                id="asset-qty"
                type="number"
                step="any"
                min="0.000001"
                required
                value={draft.quantity}
                onChange={(e) =>
                  onDraftChange((prev) => ({ ...prev, quantity: e.target.value }))
                }
                placeholder={activeMarketType === 'crypto' ? '0.05' : '10'}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
              <select
                aria-label="Unit"
                value={draft.unit}
                onChange={(e) =>
                  onDraftChange((prev) => ({
                    ...prev,
                    unit: e.target.value as AssetUnit,
                  }))
                }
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
              htmlFor="asset-price"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Avg Buy Price / {draft.unit}
            </label>
            <div className="flex gap-1.5">
              <select
                aria-label="Buy currency"
                value={draft.buyCurrency}
                onChange={(e) =>
                  onDraftChange((prev) => ({
                    ...prev,
                    buyCurrency: e.target.value as CurrencyCode,
                  }))
                }
                className="px-2 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="INR">₹</option>
                <option value="USD">$</option>
              </select>
              <input
                id="asset-price"
                type="number"
                step="any"
                min="0.0001"
                required
                value={draft.buyPrice}
                onChange={(e) =>
                  onDraftChange((prev) => ({ ...prev, buyPrice: e.target.value }))
                }
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="asset-date"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Purchase Date
            </label>
            <input
              id="asset-date"
              type="date"
              required
              value={draft.purchaseDate}
              onChange={(e) =>
                onDraftChange((prev) => ({
                  ...prev,
                  purchaseDate: e.target.value,
                }))
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>
        </div>

        {/* Row 5: Description */}
        <div>
          <label
            htmlFor="asset-description"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Description
          </label>
          <textarea
            id="asset-description"
            rows={2}
            maxLength={300}
            value={draft.description}
            onChange={(e) =>
              onDraftChange((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="Optional notes (e.g. Monthly SIP, locker ornament, dividend stock)"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 resize-none"
          />
        </div>

        {error && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingHolding ? 'Save Changes' : 'Save Asset'}
          </button>
        </div>
      </form>
    </div>
  );
}
