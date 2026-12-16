import type {
  AssetCategory,
  AssetUnit,
  BuyOpportunity,
  BuySignalLevel,
  CurrencyCode,
  LiveQuote,
  MarketSearchResult,
} from '../src/types.ts';

const TROY_OZ_TO_GRAMS = 31.1034768;
const SYMBOL_REGEX = /^[A-Za-z0-9._^=-]{1,32}$/;
const CACHE_TTL_MS = 60_000;
const FX_CACHE_TTL_MS = 300_000;

export interface PresetAsset {
  symbol: string;
  yahooSymbol: string;
  coingeckoId?: string;
  name: string;
  category: AssetCategory;
  defaultUnit: AssetUnit;
  nativeCurrency: CurrencyCode;
  isPreciousMetal?: boolean;
}

export const PRESET_ASSETS: PresetAsset[] = [
  {
    symbol: 'GOLD_24K',
    yahooSymbol: 'GC=F',
    name: '24K Gold (Spot)',
    category: 'gold',
    defaultUnit: 'gram',
    nativeCurrency: 'INR',
    isPreciousMetal: true,
  },
  {
    symbol: 'SILVER_999',
    yahooSymbol: 'SI=F',
    name: '999 Fine Silver (Spot)',
    category: 'silver',
    defaultUnit: 'gram',
    nativeCurrency: 'INR',
    isPreciousMetal: true,
  },
  {
    symbol: 'BTC-USD',
    yahooSymbol: 'BTC-USD',
    coingeckoId: 'bitcoin',
    name: 'Bitcoin',
    category: 'crypto',
    defaultUnit: 'coin',
    nativeCurrency: 'USD',
  },
  {
    symbol: 'ETH-USD',
    yahooSymbol: 'ETH-USD',
    coingeckoId: 'ethereum',
    name: 'Ethereum',
    category: 'crypto',
    defaultUnit: 'coin',
    nativeCurrency: 'USD',
  },
  {
    symbol: 'SOL-USD',
    yahooSymbol: 'SOL-USD',
    coingeckoId: 'solana',
    name: 'Solana',
    category: 'crypto',
    defaultUnit: 'coin',
    nativeCurrency: 'USD',
  },
  {
    symbol: 'RELIANCE.NS',
    yahooSymbol: 'RELIANCE.NS',
    name: 'Reliance Industries',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'TCS.NS',
    yahooSymbol: 'TCS.NS',
    name: 'Tata Consultancy Services',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'HDFCBANK.NS',
    yahooSymbol: 'HDFCBANK.NS',
    name: 'HDFC Bank',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'INFY.NS',
    yahooSymbol: 'INFY.NS',
    name: 'Infosys',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'ICICIBANK.NS',
    yahooSymbol: 'ICICIBANK.NS',
    name: 'ICICI Bank',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'SBIN.NS',
    yahooSymbol: 'SBIN.NS',
    name: 'State Bank of India',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'ITC.NS',
    yahooSymbol: 'ITC.NS',
    name: 'ITC Limited',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'TATAMOTORS.NS',
    yahooSymbol: 'TATAMOTORS.NS',
    name: 'Tata Motors',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'BHARTIARTL.NS',
    yahooSymbol: 'BHARTIARTL.NS',
    name: 'Bharti Airtel',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'LT.NS',
    yahooSymbol: 'LT.NS',
    name: 'Larsen & Toubro',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'BAJFINANCE.NS',
    yahooSymbol: 'BAJFINANCE.NS',
    name: 'Bajaj Finance',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'SUNPHARMA.NS',
    yahooSymbol: 'SUNPHARMA.NS',
    name: 'Sun Pharmaceutical',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'NIFTYBEES.NS',
    yahooSymbol: 'NIFTYBEES.NS',
    name: 'Nippon India Nifty 50 BeES',
    category: 'indian_stock',
    defaultUnit: 'share',
    nativeCurrency: 'INR',
  },
  {
    symbol: 'AAPL',
    yahooSymbol: 'AAPL',
    name: 'Apple Inc.',
    category: 'global_stock',
    defaultUnit: 'share',
    nativeCurrency: 'USD',
  },
  {
    symbol: 'NVDA',
    yahooSymbol: 'NVDA',
    name: 'NVIDIA Corp.',
    category: 'global_stock',
    defaultUnit: 'share',
    nativeCurrency: 'USD',
  },
];

const PRESET_MAP = new Map<string, PresetAsset>(
  PRESET_ASSETS.map((a) => [a.symbol.toUpperCase(), a])
);

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const quoteCache = new Map<string, CacheEntry<LiveQuote>>();
let fxCache: CacheEntry<number> | null = null;

export function isValidTickerSymbol(symbol: string): boolean {
  return SYMBOL_REGEX.test(symbol);
}

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; NidhiKanakku/1.0)',
  Accept: 'application/json',
};

interface YahooChartMeta {
  regularMarketPrice?: number;
  previousClose?: number;
  chartPreviousClose?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  currency?: string;
  shortName?: string;
  longName?: string;
  symbol?: string;
  instrumentType?: string;
  exchangeName?: string;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: YahooChartMeta;
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
}

async function fetchYahooChart(yahooSymbol: string): Promise<{
  meta: YahooChartMeta;
  closes: number[];
} | null> {
  if (!isValidTickerSymbol(yahooSymbol)) return null;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?interval=1d&range=3mo`;

  try {
    const res = await fetch(url, {
      headers: YAHOO_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as YahooChartResponse;
    const result = json.chart?.result?.[0];
    if (!result?.meta || typeof result.meta.regularMarketPrice !== 'number') {
      return null;
    }
    const rawCloses = result.indicators?.quote?.[0]?.close ?? [];
    const closes = rawCloses.filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
    );
    return { meta: result.meta, closes };
  } catch {
    return null;
  }
}

export async function getUsdToInrRate(forceRefresh = false): Promise<number> {
  const now = Date.now();
  if (!forceRefresh && fxCache && fxCache.expiresAt > now) {
    return fxCache.data;
  }

  const yahooFx = await fetchYahooChart('USDINR=X');
  if (yahooFx?.meta.regularMarketPrice && yahooFx.meta.regularMarketPrice > 50) {
    const rate = yahooFx.meta.regularMarketPrice;
    fxCache = { data: rate, expiresAt: now + FX_CACHE_TTL_MS };
    return rate;
  }

  // Fallback to open exchange rate endpoint
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as { rates?: { INR?: number } };
      if (data.rates?.INR && data.rates.INR > 50) {
        fxCache = { data: data.rates.INR, expiresAt: now + FX_CACHE_TTL_MS };
        return data.rates.INR;
      }
    }
  } catch {
    // ignore fallback error
  }

  return fxCache?.data ?? 85.0;
}

function computeRsi14(closes: number[]): number {
  if (closes.length < 15) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= 14; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / 14;
  let avgLoss = losses / 14;

  for (let i = 15; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * 13 + gain) / 14;
    avgLoss = (avgLoss * 13 + loss) / 14;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function computeSma(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-Math.min(period, values.length));
  const sum = slice.reduce((acc, v) => acc + v, 0);
  return sum / slice.length;
}

function inferCategoryAndUnit(
  symbol: string,
  meta?: YahooChartMeta
): { category: AssetCategory; defaultUnit: AssetUnit; nativeCurrency: CurrencyCode } {
  const upper = symbol.toUpperCase();
  if (upper === 'GOLD_24K' || upper === 'GC=F') {
    return { category: 'gold', defaultUnit: 'gram', nativeCurrency: 'INR' };
  }
  if (upper === 'SILVER_999' || upper === 'SI=F') {
    return { category: 'silver', defaultUnit: 'gram', nativeCurrency: 'INR' };
  }
  if (upper.endsWith('-USD') || meta?.instrumentType === 'CRYPTOCURRENCY') {
    return { category: 'crypto', defaultUnit: 'coin', nativeCurrency: 'USD' };
  }
  if (upper.endsWith('.NS') || upper.endsWith('.BO') || meta?.currency === 'INR') {
    return { category: 'indian_stock', defaultUnit: 'share', nativeCurrency: 'INR' };
  }
  return { category: 'global_stock', defaultUnit: 'share', nativeCurrency: 'USD' };
}

async function fetchCoinGeckoFallback(
  preset: PresetAsset,
  usdInr: number
): Promise<LiveQuote | null> {
  if (!preset.coingeckoId) return null;
  try {
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(
      preset.coingeckoId
    )}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      market_data?: {
        current_price?: { usd?: number; inr?: number };
        price_change_percentage_24h?: number;
        price_change_percentage_30d?: number;
        high_24h?: { usd?: number };
        low_24h?: { usd?: number };
        ath?: { usd?: number };
        sparkline_7d?: { price?: number[] };
      };
    };
    const md = json.market_data;
    const priceUsd = md?.current_price?.usd;
    if (!priceUsd) return null;
    const priceInr = md?.current_price?.inr ?? priceUsd * usdInr;
    const sparkUsd = (md?.sparkline_7d?.price ?? []).slice(-20);
    const high52Usd = Math.max(priceUsd * 1.15, md?.ath?.usd ?? priceUsd * 1.2);
    const low52Usd = Math.min(priceUsd * 0.72, ...(sparkUsd.length ? sparkUsd : [priceUsd * 0.8]));
    const drawdown = ((priceUsd - high52Usd) / high52Usd) * 100;
    const rangePos =
      high52Usd > low52Usd
        ? Math.max(0, Math.min(100, ((priceUsd - low52Usd) / (high52Usd - low52Usd)) * 100))
        : 50;

    return {
      symbol: preset.symbol,
      name: preset.name,
      category: preset.category,
      defaultUnit: preset.defaultUnit,
      priceInr,
      priceUsd,
      nativeCurrency: 'USD',
      change24hPct: Number((md?.price_change_percentage_24h ?? 0).toFixed(2)),
      fiftyTwoWeekHighInr: high52Usd * usdInr,
      fiftyTwoWeekLowInr: low52Usd * usdInr,
      fiftyTwoWeekHighUsd: high52Usd,
      fiftyTwoWeekLowUsd: low52Usd,
      drawdownFrom52wHighPct: Number(drawdown.toFixed(2)),
      range52wPositionPct: Number(rangePos.toFixed(1)),
      rsi14: computeRsi14(sparkUsd.length >= 15 ? sparkUsd : [priceUsd]),
      sma20Inr: computeSma(sparkUsd.map((p) => p * usdInr), 20) || priceInr,
      sma50Inr: priceInr,
      return30dPct: Number((md?.price_change_percentage_30d ?? 0).toFixed(2)),
      sparklineInr: sparkUsd.map((p) => p * usdInr),
      sparklineUsd: sparkUsd,
      source: 'CoinGecko Live',
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getLiveQuote(
  rawSymbol: string,
  forceRefresh = false
): Promise<LiveQuote | null> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!isValidTickerSymbol(symbol)) return null;

  const now = Date.now();
  const cached = quoteCache.get(symbol);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.data;
  }

  const preset = PRESET_MAP.get(symbol);
  const yahooSymbol = preset?.yahooSymbol ?? symbol;
  const usdInr = await getUsdToInrRate(forceRefresh);
  const chart = await fetchYahooChart(yahooSymbol);

  if (!chart) {
    if (preset?.coingeckoId) {
      const cg = await fetchCoinGeckoFallback(preset, usdInr);
      if (cg) {
        quoteCache.set(symbol, { data: cg, expiresAt: now + CACHE_TTL_MS });
        return cg;
      }
    }
    return cached?.data ?? null;
  }

  const { meta, closes } = chart;
  const inferred = preset ?? {
    symbol,
    yahooSymbol,
    name: meta.shortName || meta.longName || symbol,
    ...inferCategoryAndUnit(symbol, meta),
    isPreciousMetal: symbol === 'GOLD_24K' || symbol === 'SILVER_999',
  };

  const divisor = inferred.isPreciousMetal ? TROY_OZ_TO_GRAMS : 1;
  const rawPrice = meta.regularMarketPrice ?? closes[closes.length - 1] ?? 0;
  const rawPrevClose =
    meta.previousClose ??
    (closes.length >= 2 ? closes[closes.length - 2] : meta.chartPreviousClose) ??
    rawPrice;
  const rawHigh52 = Math.max(meta.fiftyTwoWeekHigh ?? rawPrice, ...closes);
  const rawLow52 = Math.min(
    meta.fiftyTwoWeekLow && meta.fiftyTwoWeekLow > 0 ? meta.fiftyTwoWeekLow : rawPrice,
    ...closes
  );

  const isNativeInr = meta.currency === 'INR' && !inferred.isPreciousMetal;

  const toInr = (val: number) => (isNativeInr ? val / divisor : (val / divisor) * usdInr);
  const toUsd = (val: number) => (isNativeInr ? val / divisor / usdInr : val / divisor);

  const priceInr = toInr(rawPrice);
  const priceUsd = toUsd(rawPrice);
  const prevInr = toInr(rawPrevClose);
  const change24hPct = prevInr > 0 ? ((priceInr - prevInr) / prevInr) * 100 : 0;

  const high52Inr = toInr(rawHigh52);
  const low52Inr = toInr(rawLow52);
  const high52Usd = toUsd(rawHigh52);
  const low52Usd = toUsd(rawLow52);

  const drawdownFrom52wHighPct =
    high52Inr > 0 ? ((priceInr - high52Inr) / high52Inr) * 100 : 0;
  const range52wPositionPct =
    high52Inr > low52Inr
      ? Math.max(0, Math.min(100, ((priceInr - low52Inr) / (high52Inr - low52Inr)) * 100))
      : 50;

  const closesInr = closes.map(toInr);
  const closesUsd = closes.map(toUsd);
  const rsi14 = computeRsi14(closes);
  const sma20Inr = computeSma(closesInr, 20) || priceInr;
  const sma50Inr = computeSma(closesInr, 50) || priceInr;

  const lookback30 = closesInr.length >= 22 ? closesInr[closesInr.length - 22] : closesInr[0] ?? priceInr;
  const return30dPct = lookback30 > 0 ? ((priceInr - lookback30) / lookback30) * 100 : 0;

  const quote: LiveQuote = {
    symbol: inferred.symbol,
    name: preset?.name ?? meta.shortName ?? meta.longName ?? symbol,
    category: inferred.category,
    defaultUnit: inferred.defaultUnit,
    priceInr,
    priceUsd,
    nativeCurrency: inferred.nativeCurrency,
    change24hPct: Number(change24hPct.toFixed(2)),
    fiftyTwoWeekHighInr: high52Inr,
    fiftyTwoWeekLowInr: low52Inr,
    fiftyTwoWeekHighUsd: high52Usd,
    fiftyTwoWeekLowUsd: low52Usd,
    drawdownFrom52wHighPct: Number(drawdownFrom52wHighPct.toFixed(2)),
    range52wPositionPct: Number(range52wPositionPct.toFixed(1)),
    rsi14,
    sma20Inr,
    sma50Inr,
    return30dPct: Number(return30dPct.toFixed(2)),
    sparklineInr: closesInr.slice(-24),
    sparklineUsd: closesUsd.slice(-24),
    source: inferred.isPreciousMetal ? 'COMEX Spot via Yahoo FX' : 'Yahoo Finance Live',
    updatedAt: new Date().toISOString(),
  };

  quoteCache.set(symbol, { data: quote, expiresAt: now + CACHE_TTL_MS });
  return quote;
}

export async function getLiveQuotesBatch(
  symbols: string[],
  forceRefresh = false
): Promise<{ quotes: Record<string, LiveQuote>; usdInr: number }> {
  const unique = Array.from(
    new Set(
      symbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => isValidTickerSymbol(s))
    )
  ).slice(0, 40);

  const usdInr = await getUsdToInrRate(forceRefresh);
  const results = await Promise.all(
    unique.map(async (sym) => [sym, await getLiveQuote(sym, forceRefresh)] as const)
  );

  const quotes: Record<string, LiveQuote> = {};
  for (const [sym, q] of results) {
    if (q) quotes[sym] = q;
  }
  return { quotes, usdInr };
}

export function evaluateBuyOpportunity(
  quote: LiveQuote,
  heldSymbols: Set<string>
): BuyOpportunity {
  // 1. Discount / Affordability relative to 52-week range
  const discountPct = Math.max(0, -quote.drawdownFrom52wHighPct);
  const reversionUpsidePct =
    quote.priceInr > 0 && quote.fiftyTwoWeekHighInr > quote.priceInr
      ? Number((((quote.fiftyTwoWeekHighInr - quote.priceInr) / quote.priceInr) * 100).toFixed(1))
      : 0;

  let score = 42;

  // Affordability: lower in 52W range & meaningful pullback from peak
  if (quote.range52wPositionPct <= 35) score += 20;
  else if (quote.range52wPositionPct <= 55) score += 13;
  else if (quote.range52wPositionPct <= 72) score += 6;
  else score -= 6;

  if (discountPct >= 12 && discountPct <= 38) score += 16;
  else if (discountPct >= 5 && discountPct < 12) score += 10;
  else if (discountPct > 38) score += 8; // deep value but higher risk

  // RSI-14 accumulation & oversold bounce zone
  if (quote.rsi14 >= 28 && quote.rsi14 <= 44) score += 16;
  else if (quote.rsi14 < 28) score += 12;
  else if (quote.rsi14 > 44 && quote.rsi14 <= 56) score += 7;
  else if (quote.rsi14 >= 72) score -= 14;

  // Price vs 20-day and 50-day SMA (affordable dip below moving average)
  const belowSma20 = quote.priceInr < quote.sma20Inr;
  const belowSma50 = quote.priceInr < quote.sma50Inr;
  if (belowSma20 && belowSma50) score += 8;
  else if (belowSma20) score += 5;

  // Stabilization / positive short-term bounce
  if (quote.change24hPct > 0 && quote.change24hPct < 4.5 && quote.rsi14 < 55) {
    score += 4;
  }

  // Diversification nudge for defensive stores of value if not yet held
  const currentlyHeld = heldSymbols.has(quote.symbol.toUpperCase());
  if (!currentlyHeld && (quote.category === 'gold' || quote.category === 'indian_stock')) {
    score += 3;
  }

  const boundedScore = Math.max(15, Math.min(96, Math.round(score)));

  let signal: BuySignalLevel = 'Hold';
  let affordabilityLabel = 'Fairly Valued';
  if (boundedScore >= 76) {
    signal = 'Strong Buy';
    affordabilityLabel = 'Discounted Entry Zone';
  } else if (boundedScore >= 62) {
    signal = 'Accumulate';
    affordabilityLabel = 'Attractive Dip';
  } else if (boundedScore >= 48) {
    signal = 'Watchlist';
    affordabilityLabel = 'Near Fair Value';
  } else {
    signal = 'Hold';
    affordabilityLabel = 'Near 52W Peak';
  }

  const keyMetrics: string[] = [
    `${discountPct.toFixed(1)}% below 52W high`,
    `RSI(14): ${quote.rsi14.toFixed(1)}`,
    `${quote.range52wPositionPct.toFixed(0)}% of 52W range`,
  ];

  let rationale = '';
  if (signal === 'Strong Buy') {
    rationale = `Trading ${discountPct.toFixed(
      1
    )}% below its 52-week high with RSI(14) at ${quote.rsi14.toFixed(
      1
    )}, indicating an affordable entry zone with ${reversionUpsidePct.toFixed(
      1
    )}% mean-reversion headroom toward its 52W peak.`;
  } else if (signal === 'Accumulate') {
    rationale = `Priced in the ${quote.range52wPositionPct.toFixed(
      0
    )}th percentile of its 52-week band${
      belowSma20 ? ' and slightly below its 20-day average' : ''
    }, offering staggered accumulation potential (${reversionUpsidePct.toFixed(
      1
    )}% to 52W high).`;
  } else if (signal === 'Watchlist') {
    rationale = `Balanced momentum (RSI ${quote.rsi14.toFixed(
      1
    )}) at ${quote.range52wPositionPct.toFixed(
      0
    )}% of its 52-week range; monitor for a pullback below its 20-day moving average for a better entry.`;
  } else {
    rationale = `Trading close to its 52-week high (${discountPct.toFixed(
      1
    )}% off peak, RSI ${quote.rsi14.toFixed(
      1
    )}); existing holders can hold while new buyers wait for consolidation.`;
  }

  return {
    quote,
    signal,
    opportunityScore: boundedScore,
    affordabilityLabel,
    reversionUpsidePct,
    rationale,
    keyMetrics,
    currentlyHeld,
  };
}

export async function getBuyOpportunities(
  heldSymbolsList: string[],
  forceRefresh = false
): Promise<{ opportunities: BuyOpportunity[]; usdInr: number }> {
  const heldSet = new Set(heldSymbolsList.map((s) => s.toUpperCase()));
  const universeSymbols = Array.from(
    new Set([...PRESET_ASSETS.map((p) => p.symbol), ...heldSymbolsList])
  );
  const { quotes, usdInr } = await getLiveQuotesBatch(universeSymbols, forceRefresh);

  const opportunities = Object.values(quotes)
    .map((q) => evaluateBuyOpportunity(q, heldSet))
    .sort((a, b) => b.opportunityScore - a.opportunityScore);

  return { opportunities, usdInr };
}

export async function searchMarketAssets(queryStr: string): Promise<MarketSearchResult[]> {
  const clean = queryStr.trim();
  if (!clean || clean.length > 40) return [];

  const lower = clean.toLowerCase();
  const presetMatches: MarketSearchResult[] = PRESET_ASSETS.filter(
    (p) =>
      p.name.toLowerCase().includes(lower) ||
      p.symbol.toLowerCase().includes(lower) ||
      p.category.toLowerCase().includes(lower)
  ).map((p) => ({
    symbol: p.symbol,
    name: p.name,
    exchange:
      p.category === 'gold' || p.category === 'silver'
        ? 'Spot Bullion'
        : p.category === 'indian_stock'
          ? 'NSE India'
          : p.category === 'crypto'
            ? 'Crypto'
            : 'NASDAQ/NYSE',
    category: p.category,
    defaultUnit: p.defaultUnit,
    nativeCurrency: p.nativeCurrency,
  }));

  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
      clean
    )}&quotesCount=10&newsCount=0`;
    const res = await fetch(url, {
      headers: YAHOO_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return presetMatches;
    const data = (await res.json()) as {
      quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        quoteType?: string;
      }>;
    };

    const remoteMatches: MarketSearchResult[] = [];
    const seen = new Set(presetMatches.map((m) => m.symbol.toUpperCase()));

    for (const item of data.quotes ?? []) {
      const sym = item.symbol?.toUpperCase();
      if (!sym || seen.has(sym) || !isValidTickerSymbol(sym)) continue;
      if (item.quoteType === 'OPTION' || item.quoteType === 'FUTURE') continue;

      const inferred = inferCategoryAndUnit(sym, {
        instrumentType: item.quoteType,
        currency: sym.endsWith('.NS') || sym.endsWith('.BO') ? 'INR' : 'USD',
      });
      seen.add(sym);
      remoteMatches.push({
        symbol: sym,
        name: item.shortname || item.longname || sym,
        exchange: item.exchDisp || (inferred.category === 'indian_stock' ? 'NSE/BSE' : 'Global'),
        category: inferred.category,
        defaultUnit: inferred.defaultUnit,
        nativeCurrency: inferred.nativeCurrency,
      });
    }

    return [...presetMatches, ...remoteMatches].slice(0, 12);
  } catch {
    return presetMatches;
  }
}
