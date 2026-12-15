import type {
  AssetCategory,
  AssetHolding,
  AssetUnit,
  CurrencyCode,
  LiveQuote,
} from '../types';
import { getPurityMultiplier } from './assetCatalog';

export const TROY_OZ_TO_GRAMS = 31.1034768;

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  gold: 'Gold',
  silver: 'Silver',
  crypto: 'Crypto',
  indian_stock: 'Indian Stocks',
  global_stock: 'Global Stocks',
};

export function formatCategoryLabel(category: string): string {
  if (category in CATEGORY_LABELS) {
    return CATEGORY_LABELS[category as AssetCategory];
  }
  return category || 'Uncategorized';
}

export const CATEGORY_COLORS: Record<AssetCategory, string> = {
  gold: '#B45309',
  silver: '#64748B',
  crypto: '#0F766E',
  indian_stock: '#047857',
  global_stock: '#1E40AF',
};

export const UNIT_LABELS: Record<AssetUnit, string> = {
  gram: 'g',
  oz: 'oz',
  kg: 'kg',
  coin: 'coin',
  share: 'sh',
};

export function getUnitMultiplier(category: string, unit: AssetUnit): number {
  const lower = category.toLowerCase();
  if (lower.includes('gold') || lower.includes('silver')) {
    if (unit === 'oz') return TROY_OZ_TO_GRAMS;
    if (unit === 'kg') return 1000;
    return 1; // canonical price is per gram
  }
  return 1;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { compact?: boolean; maximumFractionDigits?: number }
): string {
  if (!Number.isFinite(amount)) return currency === 'INR' ? '₹0' : '$0';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const abs = Math.abs(amount);
  const defaultDecimals = abs >= 1000 ? 0 : abs >= 10 ? 2 : 4;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: options?.compact ? 'compact' : 'standard',
    maximumFractionDigits: options?.maximumFractionDigits ?? defaultDecimals,
  }).format(amount);
}

export function formatSignedPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0.00%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export interface ComputedHoldingMetrics {
  holding: AssetHolding;
  quote: LiveQuote | null;
  liveUnitPriceDisplay: number | null;
  investedDisplay: number;
  currentValueDisplay: number;
  pnlDisplay: number;
  pnlPct: number;
  dayChangeDisplay: number;
  dayChangePct: number;
  weightPct: number;
  hasLivePrice: boolean;
}

export interface PlatformAllocationItem {
  platform: string;
  count: number;
  valueDisplay: number;
  investedDisplay: number;
  pnlPct: number;
  weightPct: number;
}

export interface PortfolioSummary {
  totalCurrentDisplay: number;
  totalInvestedDisplay: number;
  totalPnlDisplay: number;
  totalPnlPct: number;
  totalDayChangeDisplay: number;
  totalDayChangePct: number;
  rows: ComputedHoldingMetrics[];
  allocationByCategory: Array<{
    category: string;
    label: string;
    valueDisplay: number;
    investedDisplay: number;
    pnlPct: number;
    weightPct: number;
    color: string;
  }>;
  allocationByPlatform: PlatformAllocationItem[];
  topPerformer: ComputedHoldingMetrics | null;
  worstPerformer: ComputedHoldingMetrics | null;
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdInr: number
): number {
  if (from === to) return amount;
  if (from === 'USD' && to === 'INR') return amount * usdInr;
  return usdInr > 0 ? amount / usdInr : amount;
}

export function computePortfolioSummary(
  holdings: AssetHolding[],
  quotes: Record<string, LiveQuote>,
  displayCurrency: CurrencyCode,
  usdInr: number
): PortfolioSummary {
  const prelim = holdings.map((holding) => {
    const quote = quotes[holding.symbol.toUpperCase()] ?? null;
    const isSpotBullion =
      holding.symbol.toUpperCase() === 'GOLD_24K' ||
      holding.symbol.toUpperCase() === 'SILVER_999';
    const unitMult = isSpotBullion
      ? getUnitMultiplier(holding.marketType || holding.category, holding.unit)
      : 1;
    const inferredCat = (
      holding.marketType && holding.marketType !== 'custom'
        ? holding.marketType
        : holding.category
    ) as AssetCategory;
    const purityMult =
      isSpotBullion &&
      typeof holding.purityPct === 'number' &&
      holding.purityPct > 0 &&
      holding.purityPct <= 100
        ? holding.purityPct / 100
        : isSpotBullion
          ? getPurityMultiplier(inferredCat, holding.subCategory, holding.symbol)
          : 1;

    const investedDisplay = convertCurrency(
      holding.quantity * holding.buyPrice,
      holding.buyCurrency,
      displayCurrency,
      usdInr
    );

    let liveUnitPriceDisplay: number | null = null;
    let currentValueDisplay = investedDisplay;
    let dayChangePct = 0;
    let dayChangeDisplay = 0;

    if (quote) {
      const basePrice = displayCurrency === 'INR' ? quote.priceInr : quote.priceUsd;
      liveUnitPriceDisplay = basePrice * unitMult * purityMult;
      currentValueDisplay = holding.quantity * liveUnitPriceDisplay;
      dayChangePct = quote.change24hPct;
      const prevValue =
        1 + dayChangePct / 100 > 0
          ? currentValueDisplay / (1 + dayChangePct / 100)
          : currentValueDisplay;
      dayChangeDisplay = currentValueDisplay - prevValue;
    }

    const pnlDisplay = currentValueDisplay - investedDisplay;
    const pnlPct = investedDisplay > 0 ? (pnlDisplay / investedDisplay) * 100 : 0;

    return {
      holding,
      quote,
      liveUnitPriceDisplay,
      investedDisplay,
      currentValueDisplay,
      pnlDisplay,
      pnlPct,
      dayChangeDisplay,
      dayChangePct,
      weightPct: 0,
      hasLivePrice: Boolean(quote),
    };
  });

  const totalCurrentDisplay = prelim.reduce((sum, r) => sum + r.currentValueDisplay, 0);
  const totalInvestedDisplay = prelim.reduce((sum, r) => sum + r.investedDisplay, 0);
  const totalPnlDisplay = totalCurrentDisplay - totalInvestedDisplay;
  const totalPnlPct =
    totalInvestedDisplay > 0 ? (totalPnlDisplay / totalInvestedDisplay) * 100 : 0;
  const totalDayChangeDisplay = prelim.reduce((sum, r) => sum + r.dayChangeDisplay, 0);
  const prevTotal = totalCurrentDisplay - totalDayChangeDisplay;
  const totalDayChangePct = prevTotal > 0 ? (totalDayChangeDisplay / prevTotal) * 100 : 0;

  const rows: ComputedHoldingMetrics[] = prelim
    .map((r) => ({
      ...r,
      weightPct: totalCurrentDisplay > 0 ? (r.currentValueDisplay / totalCurrentDisplay) * 100 : 0,
    }))
    .sort((a, b) => b.currentValueDisplay - a.currentValueDisplay);

  const catMap = new Map<
    string,
    { label: string; valueDisplay: number; investedDisplay: number; color: string }
  >();
  const platformMap = new Map<
    string,
    { count: number; valueDisplay: number; investedDisplay: number }
  >();

  for (const r of rows) {
    const label = formatCategoryLabel(r.holding.category);
    const key = label.toLowerCase();
    const existing = catMap.get(key) ?? {
      label,
      valueDisplay: 0,
      investedDisplay: 0,
      color:
        r.holding.category in CATEGORY_COLORS
          ? CATEGORY_COLORS[r.holding.category as AssetCategory]
          : '#047857',
    };
    existing.valueDisplay += r.currentValueDisplay;
    existing.investedDisplay += r.investedDisplay;
    catMap.set(key, existing);

    const platformName = (r.holding.platform ?? '').trim() || 'Unspecified';
    const platAgg = platformMap.get(platformName) ?? {
      count: 0,
      valueDisplay: 0,
      investedDisplay: 0,
    };
    platAgg.count += 1;
    platAgg.valueDisplay += r.currentValueDisplay;
    platAgg.investedDisplay += r.investedDisplay;
    platformMap.set(platformName, platAgg);
  }

  const allocationByCategory = Array.from(catMap.entries())
    .map(([category, agg]) => ({
      category,
      label: agg.label,
      valueDisplay: agg.valueDisplay,
      investedDisplay: agg.investedDisplay,
      pnlPct:
        agg.investedDisplay > 0
          ? ((agg.valueDisplay - agg.investedDisplay) / agg.investedDisplay) * 100
          : 0,
      weightPct: totalCurrentDisplay > 0 ? (agg.valueDisplay / totalCurrentDisplay) * 100 : 0,
      color: agg.color,
    }))
    .sort((a, b) => b.valueDisplay - a.valueDisplay);

  const allocationByPlatform: PlatformAllocationItem[] = Array.from(platformMap.entries())
    .map(([platform, agg]) => ({
      platform,
      count: agg.count,
      valueDisplay: agg.valueDisplay,
      investedDisplay: agg.investedDisplay,
      pnlPct:
        agg.investedDisplay > 0
          ? ((agg.valueDisplay - agg.investedDisplay) / agg.investedDisplay) * 100
          : 0,
      weightPct: totalCurrentDisplay > 0 ? (agg.valueDisplay / totalCurrentDisplay) * 100 : 0,
    }))
    .sort((a, b) => b.valueDisplay - a.valueDisplay);

  const withLive = rows.filter((r) => r.hasLivePrice);
  const sortedByPnl = [...withLive].sort((a, b) => b.pnlPct - a.pnlPct);

  return {
    totalCurrentDisplay,
    totalInvestedDisplay,
    totalPnlDisplay,
    totalPnlPct,
    totalDayChangeDisplay,
    totalDayChangePct,
    rows,
    allocationByCategory,
    allocationByPlatform,
    topPerformer: sortedByPnl[0] ?? null,
    worstPerformer: sortedByPnl.length > 1 ? sortedByPnl[sortedByPnl.length - 1] : null,
  };
}
