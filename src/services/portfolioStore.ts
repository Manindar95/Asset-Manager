import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AssetCategory,
  AssetHolding,
  AssetUnit,
  CurrencyCode,
  RiskProfile,
  UserProfile,
  WatchlistItem,
} from '../types';

const SYMBOL_REGEX = /^[A-Za-z0-9._^=-]+$/;
const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_CATEGORIES: AssetCategory[] = [
  'gold',
  'silver',
  'crypto',
  'indian_stock',
  'global_stock',
];
const VALID_CURRENCIES: CurrencyCode[] = ['INR', 'USD'];
const VALID_UNITS: AssetUnit[] = ['gram', 'oz', 'kg', 'coin', 'share'];
const VALID_RISK_PROFILES: RiskProfile[] = ['conservative', 'balanced', 'growth'];

function generateDocId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${raw}`.slice(0, 64);
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? 'Investor').trim().slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'Investor';
}

export function sanitizeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    const t = String(raw).trim().replace(/^#+/, '').slice(0, 24);
    const key = t.toLowerCase();
    if (t.length > 0 && !seen.has(key)) {
      seen.add(key);
      cleaned.push(t);
    }
    if (cleaned.length >= 8) break;
  }
  return cleaned;
}

export function validateHoldingInput(input: {
  symbol: string;
  name: string;
  category: string;
  marketType?: string;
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
}): string | null {
  const sym = input.symbol.trim().toUpperCase();
  if (!sym || sym.length > 32 || !SYMBOL_REGEX.test(sym)) {
    return 'Ticker symbol must be 1-32 characters (letters, numbers, ., _, ^, =, -).';
  }
  const name = input.name.trim();
  if (!name || name.length > 100) {
    return 'Asset name must be between 1 and 100 characters.';
  }
  const cat = input.category.trim();
  if (!cat || cat.length > 60) {
    return 'Select a valid category.';
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.quantity > 1_000_000_000) {
    return 'Quantity must be a positive number.';
  }
  if (!VALID_UNITS.includes(input.unit)) {
    return 'Invalid unit.';
  }
  if (!Number.isFinite(input.buyPrice) || input.buyPrice <= 0 || input.buyPrice > 10_000_000_000) {
    return 'Purchase price must be a positive number.';
  }
  if (!VALID_CURRENCIES.includes(input.buyCurrency)) {
    return 'Invalid currency.';
  }
  if (!DATE_REGEX.test(input.purchaseDate)) {
    return 'Purchase date must be in YYYY-MM-DD format.';
  }
  if (input.subCategory && input.subCategory.trim().length > 60) {
    return 'Sub-category cannot exceed 60 characters.';
  }
  if (input.platform && input.platform.trim().length > 80) {
    return 'Platform/brokerage cannot exceed 80 characters.';
  }
  if (input.description && input.description.trim().length > 300) {
    return 'Description cannot exceed 300 characters.';
  }
  if (input.notes && input.notes.trim().length > 300) {
    return 'Notes cannot exceed 300 characters.';
  }
  return null;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile: UserProfile = {
      ownerId: user.uid,
      displayName: sanitizeDisplayName(user.displayName || user.email?.split('@')[0]),
      preferredCurrency: 'INR',
      riskProfile: 'balanced',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return {
      ...newProfile,
      preferredCurrency: 'INR',
      riskProfile: 'balanced',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName?: string;
    preferredCurrency?: CurrencyCode;
    riskProfile?: RiskProfile;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.displayName !== undefined) {
    payload.displayName = sanitizeDisplayName(updates.displayName);
  }
  if (updates.preferredCurrency && VALID_CURRENCIES.includes(updates.preferredCurrency)) {
    payload.preferredCurrency = updates.preferredCurrency;
  }
  if (updates.riskProfile && VALID_RISK_PROFILES.includes(updates.riskProfile)) {
    payload.riskProfile = updates.riskProfile;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeHoldings(
  uid: string,
  onData: (holdings: AssetHolding[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/holdings`;
  const q = query(
    collection(db, 'users', uid, 'holdings'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AssetHolding[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AssetHolding, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeWatchlist(
  uid: string,
  onData: (items: WatchlistItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/watchlist`;
  const q = query(
    collection(db, 'users', uid, 'watchlist'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WatchlistItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WatchlistItem, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createHolding(
  uid: string,
  input: {
    symbol: string;
    name: string;
    category: string;
    marketType?: string;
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
  }
): Promise<string> {
  const errMsg = validateHoldingInput(input);
  if (errMsg) throw new Error(errMsg);

  const id = generateDocId('hold');
  const path = `users/${uid}/holdings/${id}`;
  const ref = doc(db, 'users', uid, 'holdings', id);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    symbol: input.symbol.trim().toUpperCase().slice(0, 32),
    name: input.name.trim().slice(0, 100),
    category: input.category.trim().slice(0, 60),
    quantity: Number(input.quantity),
    unit: input.unit,
    buyPrice: Number(input.buyPrice),
    buyCurrency: input.buyCurrency,
    purchaseDate: input.purchaseDate.trim().slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    input.marketType &&
    [...VALID_CATEGORIES, 'custom'].includes(input.marketType)
  ) {
    payload.marketType = input.marketType;
  }

  if (
    typeof input.purityPct === 'number' &&
    Number.isFinite(input.purityPct) &&
    input.purityPct >= 1 &&
    input.purityPct <= 100
  ) {
    payload.purityPct = Number(input.purityPct.toFixed(2));
  }

  const trimmedSub = input.subCategory?.trim().slice(0, 60);
  if (trimmedSub) payload.subCategory = trimmedSub;

  const trimmedPlatform = input.platform?.trim().slice(0, 80);
  if (trimmedPlatform) payload.platform = trimmedPlatform;

  const trimmedDesc = input.description?.trim().slice(0, 300);
  if (trimmedDesc) payload.description = trimmedDesc;

  const cleanedTags = sanitizeTags(input.tags);
  if (cleanedTags.length > 0) payload.tags = cleanedTags;

  const trimmedNotes = input.notes?.trim().slice(0, 300);
  if (trimmedNotes) payload.notes = trimmedNotes;

  try {
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHolding(
  uid: string,
  holdingId: string,
  updates: {
    category?: string;
    marketType?: string;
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
  }
): Promise<void> {
  if (!Number.isFinite(updates.quantity) || updates.quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  if (!Number.isFinite(updates.buyPrice) || updates.buyPrice <= 0) {
    throw new Error('Buy price must be greater than zero.');
  }
  if (!DATE_REGEX.test(updates.purchaseDate)) {
    throw new Error('Purchase date must be in YYYY-MM-DD format.');
  }

  const path = `users/${uid}/holdings/${holdingId}`;
  const ref = doc(db, 'users', uid, 'holdings', holdingId);
  const payload: Record<string, unknown> = {
    quantity: Number(updates.quantity),
    unit: updates.unit,
    buyPrice: Number(updates.buyPrice),
    buyCurrency: updates.buyCurrency,
    purchaseDate: updates.purchaseDate.trim().slice(0, 20),
    subCategory: (updates.subCategory ?? '').trim().slice(0, 60),
    platform: (updates.platform ?? '').trim().slice(0, 80),
    description: (updates.description ?? '').trim().slice(0, 300),
    tags: sanitizeTags(updates.tags),
    notes: (updates.notes ?? '').trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  };

  if (updates.category?.trim()) {
    payload.category = updates.category.trim().slice(0, 60);
  }
  if (
    updates.marketType &&
    [...VALID_CATEGORIES, 'custom'].includes(updates.marketType)
  ) {
    payload.marketType = updates.marketType;
  }
  if (
    typeof updates.purityPct === 'number' &&
    Number.isFinite(updates.purityPct) &&
    updates.purityPct >= 1 &&
    updates.purityPct <= 100
  ) {
    payload.purityPct = Number(updates.purityPct.toFixed(2));
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeHolding(uid: string, holdingId: string): Promise<void> {
  const path = `users/${uid}/holdings/${holdingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'holdings', holdingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createWatchlistItem(
  uid: string,
  input: {
    symbol: string;
    name: string;
    category: AssetCategory;
    targetBuyPrice: number;
    targetCurrency: CurrencyCode;
    notes?: string;
  }
): Promise<string> {
  const sym = input.symbol.trim().toUpperCase();
  if (!sym || sym.length > 32 || !SYMBOL_REGEX.test(sym)) {
    throw new Error('Invalid asset symbol.');
  }
  if (!Number.isFinite(input.targetBuyPrice) || input.targetBuyPrice <= 0) {
    throw new Error('Target buy price must be greater than zero.');
  }

  const id = generateDocId('watch');
  const path = `users/${uid}/watchlist/${id}`;
  const ref = doc(db, 'users', uid, 'watchlist', id);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    symbol: sym,
    name: input.name.trim().slice(0, 100),
    category: input.category,
    targetBuyPrice: Number(input.targetBuyPrice),
    targetCurrency: input.targetCurrency,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedNotes = input.notes?.trim().slice(0, 300);
  if (trimmedNotes) {
    payload.notes = trimmedNotes;
  }

  try {
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeWatchlistItem(uid: string, watchId: string): Promise<void> {
  const path = `users/${uid}/watchlist/${watchId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlist', watchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterPortfolio(uid: string): Promise<void> {
  const path = `users/${uid}/holdings`;
  const batch = writeBatch(db);
  const starterItems: Array<{
    symbol: string;
    name: string;
    category: AssetCategory;
    subCategory: string;
    platform: string;
    quantity: number;
    unit: AssetUnit;
    buyPrice: number;
    buyCurrency: CurrencyCode;
    purchaseDate: string;
    description: string;
    tags: string[];
  }> = [
    {
      symbol: 'GOLD_24K',
      name: '24K Digital Gold',
      category: 'gold',
      subCategory: '24K Digital Gold',
      platform: 'Aura Gold',
      quantity: 12,
      unit: 'gram',
      buyPrice: 9850,
      buyCurrency: 'INR',
      purchaseDate: '2026-01-14',
      description: 'Monthly digital gold SIP accumulated in Aura Gold wallet',
      tags: ['sip', 'digital-gold', '24k'],
    },
    {
      symbol: 'GOLD_24K',
      name: '22K Gold Jewellery',
      category: 'gold',
      subCategory: '22K Gold Jewellery',
      platform: 'Tanishq',
      quantity: 16,
      unit: 'gram',
      buyPrice: 8900,
      buyCurrency: 'INR',
      purchaseDate: '2025-10-20',
      description: 'BIS hallmarked 22K gold ornaments stored in locker',
      tags: ['jewellery', '22k', 'hallmarked'],
    },
    {
      symbol: 'BTC-USD',
      name: 'Bitcoin',
      category: 'crypto',
      subCategory: 'Spot Crypto',
      platform: 'CoinDCX',
      quantity: 0.05,
      unit: 'coin',
      buyPrice: 74000,
      buyCurrency: 'USD',
      purchaseDate: '2025-11-05',
      description: 'Long-term spot Bitcoin holding',
      tags: ['btc', 'long-term'],
    },
    {
      symbol: 'TCS.NS',
      name: 'Tata Consultancy Services',
      category: 'indian_stock',
      subCategory: 'IT & Software',
      platform: 'Zerodha Kite',
      quantity: 15,
      unit: 'share',
      buyPrice: 3820,
      buyCurrency: 'INR',
      purchaseDate: '2025-10-12',
      description: 'Large-cap Indian IT services leader with regular dividends',
      tags: ['it', 'dividend', 'blue-chip'],
    },
    {
      symbol: 'TATAMOTORS.NS',
      name: 'Tata Motors',
      category: 'indian_stock',
      subCategory: 'Automobile & EV',
      platform: 'Groww',
      quantity: 50,
      unit: 'share',
      buyPrice: 790,
      buyCurrency: 'INR',
      purchaseDate: '2025-12-02',
      description: 'Indian EV and commercial vehicle growth play',
      tags: ['auto', 'ev', 'growth'],
    },
  ];

  for (const item of starterItems) {
    const id = generateDocId('hold');
    const ref = doc(db, 'users', uid, 'holdings', id);
    batch.set(ref, {
      ownerId: uid,
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
