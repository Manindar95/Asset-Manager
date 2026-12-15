import React, { useState } from 'react';
import { ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import type {
  CategoryItem,
  MarketType,
  PlatformItem,
  SubCategoryItem,
  TagItem,
} from '../types';

const MARKET_TYPE_LABELS: Record<MarketType, string> = {
  gold: 'Gold (Live Spot)',
  silver: 'Silver (Live Spot)',
  crypto: 'Crypto (Live)',
  indian_stock: 'Indian Stocks (NSE/BSE)',
  global_stock: 'Global Stocks',
  custom: 'Custom / Manual',
};

interface BackBarProps {
  showBackToAddAsset: boolean;
  onBackToAddAsset: () => void;
}

function ReturnBar({ showBackToAddAsset, onBackToAddAsset }: BackBarProps) {
  if (!showBackToAddAsset) return null;
  return (
    <div>
      <button
        type="button"
        onClick={onBackToAddAsset}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Add Asset
      </button>
    </div>
  );
}

// ============================================================================
// 1. Categories Page
// ============================================================================
interface CategoriesViewProps extends BackBarProps {
  categories: CategoryItem[];
  onAddCategory: (name: string, marketType: MarketType) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

export function CategoriesView({
  categories,
  showBackToAddAsset,
  onBackToAddAsset,
  onAddCategory,
  onDeleteCategory,
}: CategoriesViewProps) {
  const [name, setName] = useState('');
  const [marketType, setMarketType] = useState<MarketType>('gold');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = name.trim();
    if (!clean) {
      setError('Enter a category name.');
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
      setError('Category already exists.');
      return;
    }
    setSaving(true);
    try {
      await onAddCategory(clean, marketType);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <ReturnBar
        showBackToAddAsset={showBackToAddAsset}
        onBackToAddAsset={onBackToAddAsset}
      />

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Add Category</h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label
              htmlFor="cat-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Category Name
            </label>
            <input
              id="cat-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Gold, Silver, Crypto, Indian Stocks"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor="cat-market-type"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Live Price Feed Type
            </label>
            <select
              id="cat-market-type"
              value={marketType}
              onChange={(e) => setMarketType(e.target.value as MarketType)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
            >
              {(Object.keys(MARKET_TYPE_LABELS) as MarketType[]).map((mt) => (
                <option key={mt} value={mt}>
                  {MARKET_TYPE_LABELS[mt]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add
            </button>
          </div>
        </div>
        {error && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Saved Categories</h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {categories.length}
          </span>
        </div>
        {categories.length === 0 ? (
          <div className="py-10 px-5 text-center text-sm text-slate-500">
            No categories added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {cat.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {MARKET_TYPE_LABELS[cat.marketType] ?? cat.marketType}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === cat.id}
                  onClick={async () => {
                    setDeletingId(cat.id);
                    try {
                      await onDeleteCategory(cat.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors shrink-0"
                  aria-label={`Delete ${cat.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. Sub-Categories Page
// ============================================================================
interface SubCategoriesViewProps extends BackBarProps {
  categories: CategoryItem[];
  subCategories: SubCategoryItem[];
  onGoToAddCategory: () => void;
  onAddSubCategory: (input: {
    name: string;
    categoryId?: string;
    categoryName?: string;
    purityPct?: number;
  }) => Promise<void>;
  onDeleteSubCategory: (id: string) => Promise<void>;
}

export function SubCategoriesView({
  categories,
  subCategories,
  showBackToAddAsset,
  onBackToAddAsset,
  onGoToAddCategory,
  onAddSubCategory,
  onDeleteSubCategory,
}: SubCategoriesViewProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purityPct, setPurityPct] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedCat = categories.find((c) => c.id === categoryId) ?? null;
  const isMetalCat =
    selectedCat?.marketType === 'gold' || selectedCat?.marketType === 'silver';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = name.trim();
    if (!clean) {
      setError('Enter a sub-category name.');
      return;
    }
    const parsedPurity = purityPct.trim() ? Number(purityPct) : undefined;
    if (
      parsedPurity !== undefined &&
      (!Number.isFinite(parsedPurity) || parsedPurity < 1 || parsedPurity > 100)
    ) {
      setError('Purity % must be between 1 and 100.');
      return;
    }

    setSaving(true);
    try {
      await onAddSubCategory({
        name: clean,
        categoryId: selectedCat?.id,
        categoryName: selectedCat?.name,
        purityPct: parsedPurity,
      });
      setName('');
      setPurityPct('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save sub-category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <ReturnBar
        showBackToAddAsset={showBackToAddAsset}
        onBackToAddAsset={onBackToAddAsset}
      />

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Add Sub-Category</h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label
              htmlFor="sub-cat-parent"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Category
            </label>
            {categories.length === 0 ? (
              <button
                type="button"
                onClick={onGoToAddCategory}
                className="w-full px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors text-left whitespace-nowrap"
              >
                + Add Category
              </button>
            ) : (
              <select
                id="sub-cat-parent"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className={isMetalCat ? 'sm:col-span-4' : 'sm:col-span-6'}>
            <label
              htmlFor="sub-cat-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Sub-Category Name
            </label>
            <input
              id="sub-cat-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 24K Digital Gold, 22K Jewellery, IT, Auto, Medical"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {isMetalCat && (
            <div className="sm:col-span-2">
              <label
                htmlFor="sub-cat-purity"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Purity %
              </label>
              <input
                id="sub-cat-purity"
                type="number"
                step="any"
                min="1"
                max="100"
                value={purityPct}
                onChange={(e) => setPurityPct(e.target.value)}
                placeholder="91.67"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          )}

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add
            </button>
          </div>
        </div>
        {error && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Saved Sub-Categories
          </h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {subCategories.length}
          </span>
        </div>
        {subCategories.length === 0 ? (
          <div className="py-10 px-5 text-center text-sm text-slate-500">
            No sub-categories added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {subCategories.map((sub) => (
              <div
                key={sub.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {sub.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {sub.categoryName || 'All Categories'}
                    {sub.purityPct ? ` · ${sub.purityPct}% purity` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === sub.id}
                  onClick={async () => {
                    setDeletingId(sub.id);
                    try {
                      await onDeleteSubCategory(sub.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors shrink-0"
                  aria-label={`Delete ${sub.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. Brokerage / App / Maintained At Page
// ============================================================================
interface PlatformsViewProps extends BackBarProps {
  categories: CategoryItem[];
  platforms: PlatformItem[];
  onAddPlatform: (input: {
    name: string;
    categoryId?: string;
    categoryName?: string;
  }) => Promise<void>;
  onDeletePlatform: (id: string) => Promise<void>;
}

export function PlatformsView({
  categories,
  platforms,
  showBackToAddAsset,
  onBackToAddAsset,
  onAddPlatform,
  onDeletePlatform,
}: PlatformsViewProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedCat = categories.find((c) => c.id === categoryId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = name.trim();
    if (!clean) {
      setError('Enter a brokerage, app, or vault name.');
      return;
    }
    if (
      platforms.some(
        (p) =>
          p.name.toLowerCase() === clean.toLowerCase() &&
          (p.categoryId ?? '') === (selectedCat?.id ?? '')
      )
    ) {
      setError('This brokerage/app is already added.');
      return;
    }
    setSaving(true);
    try {
      await onAddPlatform({
        name: clean,
        categoryId: selectedCat?.id,
        categoryName: selectedCat?.name,
      });
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <ReturnBar
        showBackToAddAsset={showBackToAddAsset}
        onBackToAddAsset={onBackToAddAsset}
      />

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Add Brokerage / App / Maintained At
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label
              htmlFor="plat-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Brokerage / App / Maintained At
            </label>
            <input
              id="plat-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aura Gold, Zerodha Kite, Groww, CoinDCX, Bank Locker"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="plat-cat"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Category (Optional)
            </label>
            <select
              id="plat-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add
            </button>
          </div>
        </div>
        {error && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Saved Brokerages &amp; Apps
          </h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {platforms.length}
          </span>
        </div>
        {platforms.length === 0 ? (
          <div className="py-10 px-5 text-center text-sm text-slate-500">
            No brokerages or apps added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {platforms.map((plat) => (
              <div
                key={plat.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {plat.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {plat.categoryName || 'All Categories'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === plat.id}
                  onClick={async () => {
                    setDeletingId(plat.id);
                    try {
                      await onDeletePlatform(plat.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors shrink-0"
                  aria-label={`Delete ${plat.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 4. Tags Page
// ============================================================================
interface TagsViewProps extends BackBarProps {
  tags: TagItem[];
  onAddTag: (name: string) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

export function TagsView({
  tags,
  showBackToAddAsset,
  onBackToAddAsset,
  onAddTag,
  onDeleteTag,
}: TagsViewProps) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = name.trim().replace(/^#+/, '');
    if (!clean) {
      setError('Enter a tag name.');
      return;
    }
    if (tags.some((t) => t.name.toLowerCase() === clean.toLowerCase())) {
      setError('Tag already exists.');
      return;
    }
    setSaving(true);
    try {
      await onAddTag(clean);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tag.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <ReturnBar
        showBackToAddAsset={showBackToAddAsset}
        onBackToAddAsset={onBackToAddAsset}
      />

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Add Tag</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label
              htmlFor="tag-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Tag Name
            </label>
            <input
              id="tag-name"
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. long-term, dividend, sip, hallmarked, ev"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add
            </button>
          </div>
        </div>
        {error && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Saved Tags</h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {tags.length}
          </span>
        </div>
        {tags.length === 0 ? (
          <div className="py-10 px-5 text-center text-sm text-slate-500">
            No tags added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {tags.map((tag) => (
              <div
                key={tag.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <span className="text-sm font-mono text-slate-900">
                  #{tag.name}
                </span>
                <button
                  type="button"
                  disabled={deletingId === tag.id}
                  onClick={async () => {
                    setDeletingId(tag.id);
                    try {
                      await onDeleteTag(tag.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors shrink-0"
                  aria-label={`Delete ${tag.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
