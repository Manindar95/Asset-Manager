import type { AssetCategory, AssetUnit, CurrencyCode, MarketSearchResult } from '../types';

export interface SubCategoryOption {
  value: string;
  label: string;
  /** Multiplier applied to live spot price (e.g. 22/24 for 22K gold jewellery) */
  purityMultiplier?: number;
  defaultSymbol?: string;
}

export const SUB_CATEGORIES_BY_CATEGORY: Record<AssetCategory, SubCategoryOption[]> = {
  gold: [
    { value: '24K Digital Gold', label: '24K Digital Gold', purityMultiplier: 1, defaultSymbol: 'GOLD_24K' },
    { value: '24K Gold Coin / Bar', label: '24K Gold Coin / Bar', purityMultiplier: 1, defaultSymbol: 'GOLD_24K' },
    { value: '22K Gold Jewellery', label: '22K Gold Jewellery', purityMultiplier: 22 / 24, defaultSymbol: 'GOLD_24K' },
    { value: '18K Gold Jewellery', label: '18K Gold Jewellery', purityMultiplier: 18 / 24, defaultSymbol: 'GOLD_24K' },
    { value: 'Sovereign Gold Bond (SGB)', label: 'Sovereign Gold Bond (SGB)', purityMultiplier: 1, defaultSymbol: 'GOLD_24K' },
    { value: 'Gold ETF / Mutual Fund', label: 'Gold ETF / Mutual Fund', purityMultiplier: 1, defaultSymbol: 'GOLDBEES.NS' },
  ],
  silver: [
    { value: '999 Digital Silver', label: '999 Digital Silver', purityMultiplier: 1, defaultSymbol: 'SILVER_999' },
    { value: '999 Silver Bar / Coin', label: '999 Silver Bar / Coin', purityMultiplier: 1, defaultSymbol: 'SILVER_999' },
    { value: '925 Sterling Jewellery', label: '925 Sterling Jewellery', purityMultiplier: 0.925, defaultSymbol: 'SILVER_999' },
    { value: 'Silver Articles / Utensils', label: 'Silver Articles / Utensils', purityMultiplier: 0.925, defaultSymbol: 'SILVER_999' },
    { value: 'Silver ETF', label: 'Silver ETF', purityMultiplier: 1, defaultSymbol: 'SILVER_999' },
  ],
  crypto: [
    { value: 'Spot Crypto', label: 'Spot Crypto' },
    { value: 'Cold Storage / Hardware Wallet', label: 'Cold Storage / Hardware Wallet' },
    { value: 'Staked / Yield', label: 'Staked / Yield' },
    { value: 'Crypto SIP / Basket', label: 'Crypto SIP / Basket' },
    { value: 'Wrapped / Layer-2', label: 'Wrapped / Layer-2' },
    { value: 'Stablecoin', label: 'Stablecoin' },
  ],
  indian_stock: [
    { value: 'IT & Software', label: 'IT & Software' },
    { value: 'Automobile & EV', label: 'Automobile & EV' },
    { value: 'Medical & Pharma', label: 'Medical & Pharma' },
    { value: 'Banking & Finance', label: 'Banking & Finance' },
    { value: 'Energy & Oil', label: 'Energy & Oil' },
    { value: 'FMCG & Consumer', label: 'FMCG & Consumer' },
    { value: 'Infrastructure & Capital Goods', label: 'Infrastructure & Capital Goods' },
    { value: 'Telecom & Media', label: 'Telecom & Media' },
    { value: 'Metals & Mining', label: 'Metals & Mining' },
    { value: 'Index ETF / Mutual Fund', label: 'Index ETF / Mutual Fund' },
    { value: 'Other Sector', label: 'Other Sector' },
  ],
  global_stock: [
    { value: 'IT & Software', label: 'IT & Software' },
    { value: 'Semiconductors & AI', label: 'Semiconductors & AI' },
    { value: 'Automobile & EV', label: 'Automobile & EV' },
    { value: 'Medical & Pharma', label: 'Medical & Pharma' },
    { value: 'Banking & Finance', label: 'Banking & Finance' },
    { value: 'Consumer & Retail', label: 'Consumer & Retail' },
    { value: 'Index ETF', label: 'Index ETF' },
    { value: 'Other Sector', label: 'Other Sector' },
  ],
};

export const PLATFORM_SUGGESTIONS: Record<AssetCategory, string[]> = {
  gold: [
    'Aura Gold',
    'MMTC-PAMP',
    'Tanishq',
    'SafeGold / PhonePe',
    'Jar',
    'Kalyan Jewellers',
    'Zerodha Coin (SGB)',
    'Bank Locker',
  ],
  silver: [
    'Aura Gold',
    'MMTC-PAMP',
    'SafeGold',
    'Local Jeweller',
    'Home Vault / Locker',
    'Zerodha Kite',
  ],
  crypto: [
    'CoinDCX',
    'Binance',
    'CoinSwitch',
    'Mudrex',
    'Ledger Hardware Wallet',
    'MetaMask',
    'Trust Wallet',
  ],
  indian_stock: [
    'Zerodha Kite',
    'Groww',
    'Upstox',
    'Angel One',
    'Dhan',
    'ICICI Direct',
    'HDFC Securities',
  ],
  global_stock: [
    'INDmoney',
    'Vested',
    'Interactive Brokers',
    'Charles Schwab',
  ],
};

export const CATEGORY_QUICK_ASSETS: Record<
  AssetCategory,
  Array<MarketSearchResult & { defaultSubCategory?: string }>
> = {
  gold: [
    {
      symbol: 'GOLD_24K',
      name: '24K Gold (Spot)',
      exchange: 'Spot Bullion',
      category: 'gold',
      defaultUnit: 'gram',
      nativeCurrency: 'INR',
      defaultSubCategory: '24K Digital Gold',
    },
    {
      symbol: 'GOLDBEES.NS',
      name: 'Nippon India Gold BeES',
      exchange: 'NSE India',
      category: 'gold',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Gold ETF / Mutual Fund',
    },
  ],
  silver: [
    {
      symbol: 'SILVER_999',
      name: '999 Fine Silver (Spot)',
      exchange: 'Spot Bullion',
      category: 'silver',
      defaultUnit: 'gram',
      nativeCurrency: 'INR',
      defaultSubCategory: '999 Digital Silver',
    },
    {
      symbol: 'SILVERBEES.NS',
      name: 'Nippon India Silver ETF',
      exchange: 'NSE India',
      category: 'silver',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Silver ETF',
    },
  ],
  crypto: [
    {
      symbol: 'BTC-USD',
      name: 'Bitcoin',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
    {
      symbol: 'ETH-USD',
      name: 'Ethereum',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
    {
      symbol: 'SOL-USD',
      name: 'Solana',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
    {
      symbol: 'BNB-USD',
      name: 'BNB',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
    {
      symbol: 'XRP-USD',
      name: 'XRP',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
    {
      symbol: 'DOGE-USD',
      name: 'Dogecoin',
      exchange: 'Crypto',
      category: 'crypto',
      defaultUnit: 'coin',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Spot Crypto',
    },
  ],
  indian_stock: [
    {
      symbol: 'TCS.NS',
      name: 'Tata Consultancy Services',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'IT & Software',
    },
    {
      symbol: 'INFY.NS',
      name: 'Infosys',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'IT & Software',
    },
    {
      symbol: 'TATAMOTORS.NS',
      name: 'Tata Motors',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Automobile & EV',
    },
    {
      symbol: 'MARUTI.NS',
      name: 'Maruti Suzuki India',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Automobile & EV',
    },
    {
      symbol: 'SUNPHARMA.NS',
      name: 'Sun Pharmaceutical',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Medical & Pharma',
    },
    {
      symbol: 'DRREDDY.NS',
      name: "Dr. Reddy's Laboratories",
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Medical & Pharma',
    },
    {
      symbol: 'RELIANCE.NS',
      name: 'Reliance Industries',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Energy & Oil',
    },
    {
      symbol: 'HDFCBANK.NS',
      name: 'HDFC Bank',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'Banking & Finance',
    },
    {
      symbol: 'ITC.NS',
      name: 'ITC Limited',
      exchange: 'NSE India',
      category: 'indian_stock',
      defaultUnit: 'share',
      nativeCurrency: 'INR',
      defaultSubCategory: 'FMCG & Consumer',
    },
  ],
  global_stock: [
    {
      symbol: 'AAPL',
      name: 'Apple Inc.',
      exchange: 'NASDAQ',
      category: 'global_stock',
      defaultUnit: 'share',
      nativeCurrency: 'USD',
      defaultSubCategory: 'IT & Software',
    },
    {
      symbol: 'NVDA',
      name: 'NVIDIA Corp.',
      exchange: 'NASDAQ',
      category: 'global_stock',
      defaultUnit: 'share',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Semiconductors & AI',
    },
    {
      symbol: 'MSFT',
      name: 'Microsoft Corp.',
      exchange: 'NASDAQ',
      category: 'global_stock',
      defaultUnit: 'share',
      nativeCurrency: 'USD',
      defaultSubCategory: 'IT & Software',
    },
    {
      symbol: 'TSLA',
      name: 'Tesla Inc.',
      exchange: 'NASDAQ',
      category: 'global_stock',
      defaultUnit: 'share',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Automobile & EV',
    },
    {
      symbol: 'LLY',
      name: 'Eli Lilly and Co.',
      exchange: 'NYSE',
      category: 'global_stock',
      defaultUnit: 'share',
      nativeCurrency: 'USD',
      defaultSubCategory: 'Medical & Pharma',
    },
  ],
};

export const SYMBOL_SECTOR_DEFAULTS: Record<string, string> = {
  'TCS.NS': 'IT & Software',
  'INFY.NS': 'IT & Software',
  'WIPRO.NS': 'IT & Software',
  'HCLTECH.NS': 'IT & Software',
  'TECHM.NS': 'IT & Software',
  'TATAMOTORS.NS': 'Automobile & EV',
  'MARUTI.NS': 'Automobile & EV',
  'M&M.NS': 'Automobile & EV',
  'BAJAJ-AUTO.NS': 'Automobile & EV',
  'SUNPHARMA.NS': 'Medical & Pharma',
  'DRREDDY.NS': 'Medical & Pharma',
  'CIPLA.NS': 'Medical & Pharma',
  'APOLLOHOSP.NS': 'Medical & Pharma',
  'HDFCBANK.NS': 'Banking & Finance',
  'ICICIBANK.NS': 'Banking & Finance',
  'SBIN.NS': 'Banking & Finance',
  'BAJFINANCE.NS': 'Banking & Finance',
  'RELIANCE.NS': 'Energy & Oil',
  'ITC.NS': 'FMCG & Consumer',
  'HINDUNILVR.NS': 'FMCG & Consumer',
  'LT.NS': 'Infrastructure & Capital Goods',
  'BHARTIARTL.NS': 'Telecom & Media',
  'NIFTYBEES.NS': 'Index ETF / Mutual Fund',
  'GOLDBEES.NS': 'Gold ETF / Mutual Fund',
  'SILVERBEES.NS': 'Silver ETF',
  AAPL: 'IT & Software',
  MSFT: 'IT & Software',
  GOOGL: 'IT & Software',
  NVDA: 'Semiconductors & AI',
  TSLA: 'Automobile & EV',
  LLY: 'Medical & Pharma',
};

export function getPurityMultiplier(
  category: AssetCategory,
  subCategory?: string,
  symbol?: string
): number {
  const upperSym = (symbol ?? '').toUpperCase();
  // ETFs trade at market share price directly, not bullion gram spot
  if (upperSym.endsWith('.NS') || upperSym.endsWith('.BO')) {
    return 1;
  }
  if (category === 'gold' || category === 'silver') {
    const match = SUB_CATEGORIES_BY_CATEGORY[category].find(
      (opt) => opt.value === subCategory
    );
    if (match?.purityMultiplier) return match.purityMultiplier;
  }
  return 1;
}

export function getDefaultUnitForAsset(
  category: AssetCategory,
  symbol: string
): AssetUnit {
  const upper = symbol.toUpperCase();
  if ((category === 'gold' || category === 'silver') && (upper === 'GOLD_24K' || upper === 'SILVER_999')) {
    return 'gram';
  }
  if (category === 'crypto') return 'coin';
  return 'share';
}

export function getDefaultCurrencyForCategory(category: AssetCategory): CurrencyCode {
  if (category === 'crypto' || category === 'global_stock') return 'USD';
  return 'INR';
}
