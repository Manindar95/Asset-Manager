export type AssetCategory =
  | 'gold'
  | 'silver'
  | 'crypto'
  | 'indian_stock'
  | 'global_stock';

export type MarketType = AssetCategory | 'custom';

export type CurrencyCode = 'INR' | 'USD';

export type AssetUnit = 'gram' | 'oz' | 'kg' | 'coin' | 'share';

export type RiskProfile = 'conservative' | 'balanced' | 'growth';

export type BuySignalLevel = 'Strong Buy' | 'Accumulate' | 'Watchlist' | 'Hold';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  preferredCurrency: CurrencyCode;
  riskProfile: RiskProfile;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryItem {
  id: string;
  ownerId: string;
  name: string;
  marketType: MarketType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubCategoryItem {
  id: string;
  ownerId: string;
  name: string;
  categoryId?: string;
  categoryName?: string;
  purityPct?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformItem {
  id: string;
  ownerId: string;
  name: string;
  categoryId?: string;
  categoryName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TagItem {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssetHolding {
  id: string;
  ownerId: string;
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
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WatchlistItem {
  id: string;
  ownerId: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  targetBuyPrice: number;
  targetCurrency: CurrencyCode;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveQuote {
  symbol: string;
  name: string;
  category: AssetCategory;
  defaultUnit: AssetUnit;
  /** Canonical price per defaultUnit (per gram for Gold/Silver, per coin for Crypto, per share for Stocks) */
  priceInr: number;
  priceUsd: number;
  nativeCurrency: CurrencyCode;
  change24hPct: number;
  fiftyTwoWeekHighInr: number;
  fiftyTwoWeekLowInr: number;
  fiftyTwoWeekHighUsd: number;
  fiftyTwoWeekLowUsd: number;
  drawdownFrom52wHighPct: number;
  range52wPositionPct: number;
  rsi14: number;
  sma20Inr: number;
  sma50Inr: number;
  return30dPct: number;
  sparklineInr: number[];
  sparklineUsd: number[];
  source: string;
  updatedAt: string;
}

export interface BuyOpportunity {
  quote: LiveQuote;
  signal: BuySignalLevel;
  opportunityScore: number;
  affordabilityLabel: string;
  reversionUpsidePct: number;
  rationale: string;
  keyMetrics: string[];
  currentlyHeld: boolean;
}

export interface MarketSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  category: AssetCategory;
  defaultUnit: AssetUnit;
  nativeCurrency: CurrencyCode;
}

export interface AdvisorRecommendation {
  symbol: string;
  name: string;
  action: 'Strong Buy' | 'Accumulate' | 'Watch';
  entryThesis: string;
  catalyst: string;
  riskNote: string;
}

export interface AdvisorReport {
  summary: string;
  portfolioHealthNote: string;
  recommendations: AdvisorRecommendation[];
  sources: { title: string; uri: string }[];
  generatedAt: string;
}
