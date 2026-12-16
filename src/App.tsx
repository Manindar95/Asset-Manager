import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Bell,
  Building2,
  Compass,
  FolderTree,
  LayoutDashboard,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Plus,
  PlusCircle,
  RefreshCw,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { auth, googleProvider, isFirebaseConfigured } from './firebase';
import {
  createCategory,
  createPlatform,
  createSubCategory,
  createTag,
  removeCategory,
  removePlatform,
  removeSubCategory,
  removeTagItem,
  subscribeCategories,
  subscribePlatforms,
  subscribeSubCategories,
  subscribeTags,
} from './services/masterDataStore';
import {
  createHolding,
  createWatchlistItem,
  ensureUserProfile,
  removeHolding,
  removeWatchlistItem,
  seedStarterPortfolio,
  subscribeHoldings,
  subscribeWatchlist,
  updateHolding,
  updateUserPreferences,
} from './services/portfolioStore';
import type {
  AssetCategory,
  AssetHolding,
  AssetUnit,
  BuyOpportunity,
  CategoryItem,
  CurrencyCode,
  LiveQuote,
  MarketType,
  PlatformItem,
  RiskProfile,
  SubCategoryItem,
  TagItem,
  UserProfile,
  WatchlistItem,
} from './types';
import { computePortfolioSummary, formatCategoryLabel } from './utils/finance';
import { AddAssetView, type AddAssetDraft } from './components/AddAssetView';
import { AuthGate } from './components/AuthGate';
import { BuyRadarView } from './components/BuyRadarView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HoldingsView } from './components/HoldingsView';
import {
  CategoriesView,
  PlatformsView,
  SubCategoriesView,
  TagsView,
} from './components/MasterDataViews';
import { OverviewView } from './components/OverviewView';
import { WatchlistModal, type WatchlistPrefill } from './components/WatchlistModal';
import { WatchlistView } from './components/WatchlistView';

type NavTab =
  | 'overview'
  | 'holdings'
  | 'add_asset'
  | 'radar'
  | 'watchlist'
  | 'categories'
  | 'sub_categories'
  | 'platforms'
  | 'tags';

interface AddAssetPrefill {
  symbol: string;
  name: string;
  category: AssetCategory;
  unit: AssetUnit;
  buyCurrency: CurrencyCode;
  suggestedPrice?: number;
}

const PORTFOLIO_NAV_ITEMS: { key: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'holdings', label: 'Holdings', icon: Wallet },
  { key: 'add_asset', label: 'Add Asset', icon: PlusCircle },
  { key: 'radar', label: 'Buy Radar', icon: Compass },
  { key: 'watchlist', label: 'Watchlist', icon: Bell },
];

const MASTER_NAV_ITEMS: { key: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'categories', label: 'Categories', icon: Layers },
  { key: 'sub_categories', label: 'Sub-Categories', icon: FolderTree },
  { key: 'platforms', label: 'Brokerage / App', icon: Building2 },
  { key: 'tags', label: 'Tags', icon: Tag },
];

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Overview',
  holdings: 'Holdings',
  add_asset: 'Add Asset',
  radar: 'Buy Radar',
  watchlist: 'Watchlist',
  categories: 'Categories',
  sub_categories: 'Sub-Categories',
  platforms: 'Brokerage / App / Maintained At',
  tags: 'Tags',
};

function createEmptyDraft(defaultCurrency: CurrencyCode): AddAssetDraft {
  return {
    categoryId: '',
    categoryName: '',
    marketType: 'custom',
    subCategory: '',
    purityPct: undefined,
    platform: '',
    symbol: '',
    name: '',
    unit: 'share',
    quantity: '',
    buyPrice: '',
    buyCurrency: defaultCurrency,
    purchaseDate: new Date().toISOString().slice(0, 10),
    description: '',
    tags: [],
  };
}

function DashboardShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Server-verified password session (held in JS memory only)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [passwordConfigured, setPasswordConfigured] = useState(false);
  const [passwordMode, setPasswordMode] = useState<'env' | 'claimed' | 'setup'>('setup');
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [hasRecoveryEmail, setHasRecoveryEmail] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resetValidationError, setResetValidationError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [returnToAddAsset, setReturnToAddAsset] = useState(false);

  const [holdings, setHoldings] = useState<AssetHolding[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategoryItem[]>([]);
  const [platforms, setPlatforms] = useState<PlatformItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [opportunities, setOpportunities] = useState<BuyOpportunity[]>([]);
  const [usdInr, setUsdInr] = useState<number>(85.0);
  const [loadingMarket, setLoadingMarket] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [riskProfile, setRiskProfile] = useState<RiskProfile>('balanced');

  // Add / Edit Asset page state (preserved when navigating to master pages)
  const [editingHolding, setEditingHolding] = useState<AssetHolding | null>(null);
  const [assetDraft, setAssetDraft] = useState<AddAssetDraft>(() =>
    createEmptyDraft('INR')
  );

  // Watchlist modal state
  const [watchlistModalOpen, setWatchlistModalOpen] = useState(false);
  const [watchlistPrefill, setWatchlistPrefill] = useState<WatchlistPrefill | null>(null);

  // Check server auth status & validate one-time ?reset=<token> URL if present
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const urlResetToken = params.get('reset')?.trim() || '';
    if (urlResetToken) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const statusPromise = fetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);

    const resetPromise = urlResetToken
      ? fetch(`/api/auth/reset/validate?token=${encodeURIComponent(urlResetToken)}`)
          .then(async (res) => {
            const data = (await res.json()) as { valid?: boolean; error?: string };
            return { ok: res.ok && Boolean(data.valid), error: data.error };
          })
          .catch(() => ({
            ok: false,
            error: 'Unable to verify reset link.',
          }))
      : Promise.resolve(null);

    Promise.all([statusPromise, resetPromise])
      .then(([statusData, resetData]) => {
        if (cancelled) return;
        if (statusData) {
          setPasswordConfigured(Boolean(statusData.configured));
          setPasswordMode(statusData.mode ?? 'setup');
          setEmailConfigured(Boolean(statusData.emailConfigured));
          setHasRecoveryEmail(Boolean(statusData.hasRecoveryEmail));
          setMaskedEmail(statusData.maskedEmail ?? null);
        }
        if (urlResetToken && resetData) {
          if (resetData.ok) {
            setResetToken(urlResetToken);
            setResetValidationError(null);
            setSessionToken(null);
          } else {
            setResetToken(null);
            setResetValidationError(
              resetData.error || 'This reset link is invalid, already used, or has expired.'
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) setAuthStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Firebase Auth Gate
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(nextUser);
          setProfile(prof);
          setCurrency(prof.preferredCurrency || 'INR');
          setRiskProfile(prof.riskProfile || 'balanced');
        } catch (err) {
          setFirestoreError(
            err instanceof Error ? err.message : 'Unable to initialize user profile.'
          );
        }
      } else {
        setProfile(null);
        setHoldings([]);
        setWatchlist([]);
        setCategories([]);
        setSubCategories([]);
        setPlatforms([]);
        setTags([]);
      }
    });
    return unsub;
  }, []);

  // Register verified Firebase email as recovery email if none saved yet
  useEffect(() => {
    if (!authReady || !sessionToken || !user?.email || hasRecoveryEmail) return;
    fetch('/api/auth/recovery-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ email: user.email }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { maskedEmail?: string } | null) => {
        if (data?.maskedEmail) {
          setHasRecoveryEmail(true);
          setMaskedEmail(data.maskedEmail);
        }
      })
      .catch(() => {});
  }, [authReady, sessionToken, user?.email, hasRecoveryEmail]);

  // Firestore real-time subscriptions gated on authReady, user.uid & password sessionToken
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !sessionToken) return;
    setFirestoreError(null);

    const onErr = (err: Error) => setFirestoreError(err.message);

    const unsubHoldings = subscribeHoldings(uid, setHoldings, onErr);
    const unsubWatchlist = subscribeWatchlist(uid, setWatchlist, onErr);
    const unsubCategories = subscribeCategories(uid, setCategories, onErr);
    const unsubSubCategories = subscribeSubCategories(uid, setSubCategories, onErr);
    const unsubPlatforms = subscribePlatforms(uid, setPlatforms, onErr);
    const unsubTags = subscribeTags(uid, setTags, onErr);

    return () => {
      unsubHoldings();
      unsubWatchlist();
      unsubCategories();
      unsubSubCategories();
      unsubPlatforms();
      unsubTags();
    };
  }, [authReady, uid, sessionToken]);

  // Unique tracked symbols from holdings + watchlist
  const trackedSymbolsKey = useMemo(() => {
    const syms = new Set<string>();
    for (const h of holdings) syms.add(h.symbol.toUpperCase());
    for (const w of watchlist) syms.add(w.symbol.toUpperCase());
    return Array.from(syms).sort().join(',');
  }, [holdings, watchlist]);

  const heldSymbolsKey = useMemo(() => {
    return Array.from(new Set(holdings.map((h) => h.symbol.toUpperCase())))
      .sort()
      .join(',');
  }, [holdings]);

  const handleSessionExpired = useCallback(() => {
    setSessionToken(null);
  }, []);

  // Fetch live market quotes + buy opportunities
  const fetchLiveMarketData = useCallback(
    async (force = false) => {
      if (!sessionToken) return;
      setLoadingMarket(true);
      try {
        const authHeaders = { Authorization: `Bearer ${sessionToken}` };
        const oppUrl = `/api/market/opportunities?held=${encodeURIComponent(
          heldSymbolsKey
        )}${force ? '&force=true' : ''}`;
        const oppPromise = fetch(oppUrl, { headers: authHeaders }).then((r) => {
          if (r.status === 401) {
            setSessionToken(null);
            return null;
          }
          return r.ok ? r.json() : null;
        });

        const quotesPromise = trackedSymbolsKey
          ? fetch(
              `/api/market/quotes?symbols=${encodeURIComponent(trackedSymbolsKey)}${
                force ? '&force=true' : ''
              }`,
              { headers: authHeaders }
            ).then((r) => {
              if (r.status === 401) {
                setSessionToken(null);
                return null;
              }
              return r.ok ? r.json() : null;
            })
          : Promise.resolve(null);

        const [oppData, quotesData] = (await Promise.all([
          oppPromise,
          quotesPromise,
        ])) as [
          { opportunities?: BuyOpportunity[]; usdInr?: number } | null,
          { quotes?: Record<string, LiveQuote>; usdInr?: number } | null,
        ];

        const mergedQuotes: Record<string, LiveQuote> = {};
        if (oppData?.opportunities) {
          setOpportunities(oppData.opportunities);
          for (const opp of oppData.opportunities) {
            mergedQuotes[opp.quote.symbol.toUpperCase()] = opp.quote;
          }
        }
        if (quotesData?.quotes) {
          Object.assign(mergedQuotes, quotesData.quotes);
        }

        setQuotes((prev) => ({ ...prev, ...mergedQuotes }));
        if (quotesData?.usdInr || oppData?.usdInr) {
          setUsdInr(quotesData?.usdInr ?? oppData?.usdInr ?? 85.0);
        }
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        console.error('Market data fetch error:', err);
      } finally {
        setLoadingMarket(false);
      }
    },
    [heldSymbolsKey, trackedSymbolsKey, sessionToken]
  );

  useEffect(() => {
    if (!authReady || !uid || !sessionToken) return;
    void fetchLiveMarketData(false);
  }, [authReady, uid, sessionToken, fetchLiveMarketData]);

  // Compute live portfolio metrics
  const summary = useMemo(
    () => computePortfolioSummary(holdings, quotes, currency, usdInr),
    [holdings, quotes, currency, usdInr]
  );

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (!res.ok) return;
      const statusData = (await res.json()) as {
        configured?: boolean;
        mode?: 'env' | 'claimed' | 'setup';
        emailConfigured?: boolean;
        hasRecoveryEmail?: boolean;
        maskedEmail?: string | null;
      };
      setPasswordConfigured(Boolean(statusData.configured));
      setPasswordMode(statusData.mode ?? 'setup');
      setEmailConfigured(Boolean(statusData.emailConfigured));
      setHasRecoveryEmail(Boolean(statusData.hasRecoveryEmail));
      setMaskedEmail(statusData.maskedEmail ?? null);
    } catch {
      // Ignore transient status refresh error
    }
  }, []);

  const handleSetupPassword = async (password: string, email?: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, ...(email ? { email } : {}) }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Unable to set password.');
    }
    setPasswordConfigured(true);
    setSessionToken(data.token);
    void refreshAuthStatus();
  };

  const handleConfirmResetPassword = async (token: string, password: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Unable to reset password.');
    }
    setResetToken(null);
    setResetValidationError(null);
    setPasswordConfigured(true);
    window.history.replaceState({}, '', window.location.pathname);
    setSessionToken(data.token);
    void refreshAuthStatus();
  };

  const handleRequestPasswordReset = async (): Promise<{ maskedEmail: string }> => {
    setAuthError(null);
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = (await res.json()) as { maskedEmail?: string; error?: string };
    if (!res.ok || !data.maskedEmail) {
      throw new Error(data.error || 'Unable to send reset link.');
    }
    return { maskedEmail: data.maskedEmail };
  };

  const handleClearResetToken = useCallback(() => {
    setResetToken(null);
    setResetValidationError(null);
    if (window.location.search.includes('reset=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleLoginPassword = async (password: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Incorrect password.');
    }
    setSessionToken(data.token);
  };

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase is not configured.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailPasswordSignIn = async (
    email: string,
    password: string,
    createAccount: boolean
  ) => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase is not configured.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      if (createAccount) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not enabled in Firebase Console (Authentication → Sign-in method). Enable it or use Google Sign-In.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    const token = sessionToken;
    setSessionToken(null);
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const handleSwitchFirebaseAccount = async () => {
    await handleSignOut();
    if (auth) {
      await signOut(auth);
    }
  };

  const handleCurrencyChange = async (next: CurrencyCode) => {
    setCurrency(next);
    if (uid) {
      try {
        await updateUserPreferences(uid, { preferredCurrency: next });
      } catch {
        // Keep local preference if transient update fails
      }
    }
  };

  const handleRiskProfileChange = async (next: RiskProfile) => {
    setRiskProfile(next);
    if (uid) {
      try {
        await updateUserPreferences(uid, { riskProfile: next });
      } catch {
        // Keep local preference
      }
    }
  };

  const openAddAssetPage = (prefill: AddAssetPrefill | null = null) => {
    setEditingHolding(null);
    setReturnToAddAsset(false);

    if (prefill) {
      const matchedCat =
        categories.find((c) => c.marketType === prefill.category) ??
        categories.find(
          (c) =>
            c.name.toLowerCase() === formatCategoryLabel(prefill.category).toLowerCase()
        ) ??
        null;
      setAssetDraft({
        categoryId: matchedCat?.id ?? '',
        categoryName: matchedCat?.name ?? formatCategoryLabel(prefill.category),
        marketType: matchedCat?.marketType ?? prefill.category,
        subCategory: '',
        purityPct: undefined,
        platform: '',
        symbol: prefill.symbol,
        name: prefill.name,
        unit: prefill.unit,
        quantity: '1',
        buyPrice: prefill.suggestedPrice
          ? String(Number(prefill.suggestedPrice.toFixed(2)))
          : '',
        buyCurrency: prefill.buyCurrency,
        purchaseDate: new Date().toISOString().slice(0, 10),
        description: '',
        tags: [],
      });
    } else {
      setAssetDraft(createEmptyDraft(currency));
    }

    setActiveTab('add_asset');
  };

  const openEditHoldingPage = (holding: AssetHolding) => {
    setEditingHolding(holding);
    setReturnToAddAsset(false);
    const matchedCat =
      categories.find(
        (c) =>
          c.name.toLowerCase() === holding.category.toLowerCase() ||
          c.name.toLowerCase() === formatCategoryLabel(holding.category).toLowerCase()
      ) ?? null;

    const inferredMarketType: MarketType =
      holding.marketType ??
      matchedCat?.marketType ??
      (['gold', 'silver', 'crypto', 'indian_stock', 'global_stock'].includes(
        holding.category
      )
        ? (holding.category as MarketType)
        : 'custom');

    setAssetDraft({
      categoryId: matchedCat?.id ?? '',
      categoryName: matchedCat?.name ?? holding.category,
      marketType: inferredMarketType,
      subCategory: holding.subCategory ?? '',
      purityPct: holding.purityPct,
      platform: holding.platform ?? '',
      symbol: holding.symbol,
      name: holding.name,
      unit: holding.unit,
      quantity: String(holding.quantity),
      buyPrice: String(holding.buyPrice),
      buyCurrency: holding.buyCurrency,
      purchaseDate: holding.purchaseDate,
      description: holding.description ?? holding.notes ?? '',
      tags: holding.tags ?? [],
    });
    setActiveTab('add_asset');
  };

  const openBuyFromOpportunity = (opp: BuyOpportunity) => {
    const suggestedPrice =
      currency === 'INR' ? opp.quote.priceInr : opp.quote.priceUsd;
    openAddAssetPage({
      symbol: opp.quote.symbol,
      name: opp.quote.name,
      category: opp.quote.category,
      unit: opp.quote.defaultUnit,
      buyCurrency: currency,
      suggestedPrice,
    });
  };

  const openWatchFromOpportunity = (opp: BuyOpportunity) => {
    const livePrice = currency === 'INR' ? opp.quote.priceInr : opp.quote.priceUsd;
    setWatchlistPrefill({
      symbol: opp.quote.symbol,
      name: opp.quote.name,
      category: opp.quote.category,
      targetCurrency: currency,
      suggestedTarget: Number((livePrice * 0.95).toFixed(2)),
    });
    setWatchlistModalOpen(true);
  };

  const handleSeedStarter = async () => {
    if (!uid) return;
    setSeeding(true);
    try {
      await seedStarterPortfolio(uid);
    } finally {
      setSeeding(false);
    }
  };

  const navigateMasterFromAddAsset = (target: NavTab) => {
    setReturnToAddAsset(true);
    setActiveTab(target);
  };

  const navigateFromSidebar = (tab: NavTab) => {
    setReturnToAddAsset(false);
    if (tab === 'add_asset') {
      openAddAssetPage(null);
    } else {
      setActiveTab(tab);
    }
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
          Loading Nidhi Kanakku...
        </div>
      </div>
    );
  }

  if (!sessionToken || !user) {
    return (
      <AuthGate
        authStatusLoading={authStatusLoading}
        passwordConfigured={passwordConfigured}
        passwordMode={passwordMode}
        emailConfigured={emailConfigured}
        hasRecoveryEmail={hasRecoveryEmail}
        maskedEmail={maskedEmail}
        resetToken={resetToken}
        resetValidationError={resetValidationError}
        sessionToken={sessionToken}
        hasFirebaseUser={Boolean(user)}
        firebaseConfigured={isFirebaseConfigured}
        signingIn={signingIn}
        authError={authError}
        onSetupPassword={handleSetupPassword}
        onConfirmResetPassword={handleConfirmResetPassword}
        onLoginPassword={handleLoginPassword}
        onRequestPasswordReset={handleRequestPasswordReset}
        onClearResetToken={handleClearResetToken}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailPasswordSignIn={handleEmailPasswordSignIn}
      />
    );
  }

  const actionableCount = opportunities.filter(
    (o) => o.signal === 'Strong Buy' || o.signal === 'Accumulate'
  ).length;

  const getBadgeCount = (key: NavTab): { count: number; highlight?: boolean } | null => {
    if (key === 'holdings' && holdings.length > 0) return { count: holdings.length };
    if (key === 'radar' && actionableCount > 0)
      return { count: actionableCount, highlight: true };
    if (key === 'watchlist' && watchlist.length > 0) return { count: watchlist.length };
    if (key === 'categories' && categories.length > 0) return { count: categories.length };
    if (key === 'sub_categories' && subCategories.length > 0)
      return { count: subCategories.length };
    if (key === 'platforms' && platforms.length > 0) return { count: platforms.length };
    if (key === 'tags' && tags.length > 0) return { count: tags.length };
    return null;
  };

  const renderNavItems = (items: typeof PORTFOLIO_NAV_ITEMS) =>
    items.map((item) => {
      const Icon = item.icon;
      const active = activeTab === item.key;
      const badge = getBadgeCount(item.key);
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => navigateFromSidebar(item.key)}
          className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            active
              ? 'bg-emerald-50 text-emerald-800'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <Icon className="w-4 h-4 shrink-0" />
            {item.label}
          </span>
          {badge && (
            <span
              className={`text-xs font-mono tabular-nums ${
                badge.highlight ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {badge.count}
            </span>
          )}
        </button>
      );
    });

  const isMasterOrAddTab =
    activeTab === 'add_asset' ||
    activeTab === 'categories' ||
    activeTab === 'sub_categories' ||
    activeTab === 'platforms' ||
    activeTab === 'tags';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            Nidhi Kanakku
          </span>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
          aria-label="Main navigation"
        >
          <div className="space-y-1">{renderNavItems(PORTFOLIO_NAV_ITEMS)}</div>

          <div className="pt-3 border-t border-slate-100 space-y-1">
            <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Setup
            </div>
            {renderNavItems(MASTER_NAV_ITEMS)}
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 truncate">
                {profile?.displayName || user.displayName || 'Investor'}
              </div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 text-slate-400 hover:text-slate-800 rounded-lg transition-colors shrink-0"
              aria-label="Lock / Log out"
              title="Lock / Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleSwitchFirebaseAccount}
            className="mt-2 text-[11px] text-slate-400 hover:text-slate-700"
          >
            Switch Google account
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900 font-display">
                Nidhi Kanakku
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-800"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
              <div className="space-y-1">{renderNavItems(PORTFOLIO_NAV_ITEMS)}</div>
              <div className="pt-3 border-t border-slate-100 space-y-1">
                <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Setup
                </div>
                {renderNavItems(MASTER_NAV_ITEMS)}
              </div>
            </nav>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-600 truncate">{user.email}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">
                {activeTab === 'categories' ||
                activeTab === 'sub_categories' ||
                activeTab === 'platforms' ||
                activeTab === 'tags'
                  ? 'Setup'
                  : 'Portfolio'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {activeTab === 'add_asset' && editingHolding
                  ? `Edit ${editingHolding.name}`
                  : TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchLiveMarketData(true)}
              disabled={loadingMarket}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMarket ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh Rates</span>
            </button>
            {activeTab !== 'add_asset' && (
              <button
                type="button"
                onClick={() => openAddAssetPage(null)}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Asset
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Workspace Toolbar (Currency, Risk Profile, Live FX Rate) */}
          {!isMasterOrAddTab && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  USD/INR ₹{usdInr.toFixed(2)}
                </span>
                {lastUpdated && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Market quotes updated {lastUpdated}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
                  role="group"
                  aria-label="Display currency"
                >
                  {(['INR', 'USD'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleCurrencyChange(code)}
                      className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                        currency === code
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {code === 'INR' ? 'INR ₹' : 'USD $'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="risk-select"
                    className="text-xs text-slate-500 whitespace-nowrap"
                  >
                    Profile:
                  </label>
                  <select
                    id="risk-select"
                    value={riskProfile}
                    onChange={(e) => handleRiskProfileChange(e.target.value as RiskProfile)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  >
                    <option value="conservative">Conservative</option>
                    <option value="balanced">Balanced</option>
                    <option value="growth">Growth</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {firestoreError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-4 py-3">
              {firestoreError}
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              summary={summary}
              opportunities={opportunities}
              currency={currency}
              loadingQuotes={loadingMarket}
              seeding={seeding}
              onAddAsset={() => openAddAssetPage(null)}
              onSeedStarter={handleSeedStarter}
              onEditHolding={openEditHoldingPage}
              onBuyFromOpportunity={openBuyFromOpportunity}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'holdings' && (
            <HoldingsView
              summary={summary}
              currency={currency}
              usdInr={usdInr}
              onAddAsset={() => openAddAssetPage(null)}
              onEditHolding={openEditHoldingPage}
              onDeleteHolding={(id) => removeHolding(user.uid, id)}
            />
          )}

          {activeTab === 'add_asset' && (
            <AddAssetView
              sessionToken={sessionToken}
              onSessionExpired={handleSessionExpired}
              editingHolding={editingHolding}
              draft={assetDraft}
              onDraftChange={setAssetDraft}
              categories={categories}
              subCategories={subCategories}
              platforms={platforms}
              tags={tags}
              onGoToAddCategory={() => navigateMasterFromAddAsset('categories')}
              onGoToAddSubCategory={() => navigateMasterFromAddAsset('sub_categories')}
              onGoToAddPlatform={() => navigateMasterFromAddAsset('platforms')}
              onGoToAddTags={() => navigateMasterFromAddAsset('tags')}
              onCancel={() => {
                setEditingHolding(null);
                setReturnToAddAsset(false);
                setActiveTab('holdings');
              }}
              onSaveNew={async (input) => {
                await createHolding(user.uid, input);
                setEditingHolding(null);
                setReturnToAddAsset(false);
                setAssetDraft(createEmptyDraft(currency));
                setActiveTab('holdings');
              }}
              onSaveEdit={async (id, updates) => {
                await updateHolding(user.uid, id, updates);
                setEditingHolding(null);
                setReturnToAddAsset(false);
                setAssetDraft(createEmptyDraft(currency));
                setActiveTab('holdings');
              }}
            />
          )}

          {activeTab === 'radar' && (
            <BuyRadarView
              sessionToken={sessionToken}
              onSessionExpired={handleSessionExpired}
              opportunities={opportunities}
              summary={summary}
              currency={currency}
              riskProfile={riskProfile}
              loading={loadingMarket}
              onRefreshOpportunities={() => fetchLiveMarketData(true)}
              onBuyOpportunity={openBuyFromOpportunity}
              onWatchOpportunity={openWatchFromOpportunity}
            />
          )}

          {activeTab === 'watchlist' && (
            <WatchlistView
              items={watchlist}
              quotes={quotes}
              currency={currency}
              usdInr={usdInr}
              onAddTarget={() => {
                setWatchlistPrefill(null);
                setWatchlistModalOpen(true);
              }}
              onConvertToHolding={(item, livePrice) =>
                openAddAssetPage({
                  symbol: item.symbol,
                  name: item.name,
                  category: item.category,
                  unit:
                    item.category === 'gold' || item.category === 'silver'
                      ? 'gram'
                      : item.category === 'crypto'
                        ? 'coin'
                        : 'share',
                  buyCurrency: currency,
                  suggestedPrice: livePrice,
                })
              }
              onDeleteTarget={(id) => removeWatchlistItem(user.uid, id)}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesView
              categories={categories}
              showBackToAddAsset={returnToAddAsset}
              onBackToAddAsset={() => {
                setReturnToAddAsset(false);
                setActiveTab('add_asset');
              }}
              onAddCategory={async (name, marketType) => {
                const newId = await createCategory(user.uid, name, marketType);
                if (returnToAddAsset) {
                  setAssetDraft((prev) => ({
                    ...prev,
                    categoryId: newId,
                    categoryName: name,
                    marketType,
                  }));
                }
              }}
              onDeleteCategory={(id) => removeCategory(user.uid, id)}
            />
          )}

          {activeTab === 'sub_categories' && (
            <SubCategoriesView
              categories={categories}
              subCategories={subCategories}
              showBackToAddAsset={returnToAddAsset}
              onBackToAddAsset={() => {
                setReturnToAddAsset(false);
                setActiveTab('add_asset');
              }}
              onGoToAddCategory={() => setActiveTab('categories')}
              onAddSubCategory={async (input) => {
                await createSubCategory(user.uid, input);
                if (returnToAddAsset) {
                  setAssetDraft((prev) => ({
                    ...prev,
                    subCategory: input.name,
                    purityPct: input.purityPct,
                  }));
                }
              }}
              onDeleteSubCategory={(id) => removeSubCategory(user.uid, id)}
            />
          )}

          {activeTab === 'platforms' && (
            <PlatformsView
              categories={categories}
              platforms={platforms}
              showBackToAddAsset={returnToAddAsset}
              onBackToAddAsset={() => {
                setReturnToAddAsset(false);
                setActiveTab('add_asset');
              }}
              onAddPlatform={async (input) => {
                await createPlatform(user.uid, input);
                if (returnToAddAsset) {
                  setAssetDraft((prev) => ({
                    ...prev,
                    platform: input.name,
                  }));
                }
              }}
              onDeletePlatform={(id) => removePlatform(user.uid, id)}
            />
          )}

          {activeTab === 'tags' && (
            <TagsView
              tags={tags}
              showBackToAddAsset={returnToAddAsset}
              onBackToAddAsset={() => {
                setReturnToAddAsset(false);
                setActiveTab('add_asset');
              }}
              onAddTag={async (name) => {
                await createTag(user.uid, name);
                if (returnToAddAsset) {
                  setAssetDraft((prev) =>
                    prev.tags.length < 8 &&
                    !prev.tags.some((t) => t.toLowerCase() === name.toLowerCase())
                      ? { ...prev, tags: [...prev.tags, name] }
                      : prev
                  );
                }
              }}
              onDeleteTag={(id) => removeTagItem(user.uid, id)}
            />
          )}
        </main>
      </div>

      {/* Watchlist Target Modal */}
      <WatchlistModal
        isOpen={watchlistModalOpen}
        prefill={watchlistPrefill}
        defaultCurrency={currency}
        onClose={() => setWatchlistModalOpen(false)}
        onSave={async (input) => {
          await createWatchlistItem(user.uid, input);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardShell />
    </ErrorBoundary>
  );
}
