import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Bell,
  Compass,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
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
  AssetHolding,
  BuyOpportunity,
  CurrencyCode,
  LiveQuote,
  RiskProfile,
  UserProfile,
  WatchlistItem,
} from './types';
import { computePortfolioSummary } from './utils/finance';
import { AssetModal, type AssetModalPrefill } from './components/AssetModal';
import { AuthGate } from './components/AuthGate';
import { BuyRadarView } from './components/BuyRadarView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HoldingsView } from './components/HoldingsView';
import { OverviewView } from './components/OverviewView';
import { WatchlistModal, type WatchlistPrefill } from './components/WatchlistModal';
import { WatchlistView } from './components/WatchlistView';

type NavTab = 'overview' | 'holdings' | 'radar' | 'watchlist';

const NAV_ITEMS: { key: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'holdings', label: 'Holdings', icon: Wallet },
  { key: 'radar', label: 'Buy Radar', icon: Compass },
  { key: 'watchlist', label: 'Watchlist', icon: Bell },
];

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Overview',
  holdings: 'Holdings',
  radar: 'Buy Radar',
  watchlist: 'Watchlist',
};

function DashboardShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [holdings, setHoldings] = useState<AssetHolding[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [opportunities, setOpportunities] = useState<BuyOpportunity[]>([]);
  const [usdInr, setUsdInr] = useState<number>(85.0);
  const [loadingMarket, setLoadingMarket] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [riskProfile, setRiskProfile] = useState<RiskProfile>('balanced');

  // Modals state
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<AssetHolding | null>(null);
  const [assetPrefill, setAssetPrefill] = useState<AssetModalPrefill | null>(null);

  const [watchlistModalOpen, setWatchlistModalOpen] = useState(false);
  const [watchlistPrefill, setWatchlistPrefill] = useState<WatchlistPrefill | null>(null);

  // Firebase Auth Gate
  useEffect(() => {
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
      }
    });
    return unsub;
  }, []);

  // Firestore real-time subscriptions gated on authReady & user.uid
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;
    setFirestoreError(null);

    const unsubHoldings = subscribeHoldings(
      uid,
      (items) => setHoldings(items),
      (err) => setFirestoreError(err.message)
    );
    const unsubWatchlist = subscribeWatchlist(
      uid,
      (items) => setWatchlist(items),
      (err) => setFirestoreError(err.message)
    );

    return () => {
      unsubHoldings();
      unsubWatchlist();
    };
  }, [authReady, uid]);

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

  // Fetch live market quotes + buy opportunities
  const fetchLiveMarketData = useCallback(
    async (force = false) => {
      setLoadingMarket(true);
      try {
        const oppUrl = `/api/market/opportunities?held=${encodeURIComponent(
          heldSymbolsKey
        )}${force ? '&force=true' : ''}`;
        const oppPromise = fetch(oppUrl).then((r) => (r.ok ? r.json() : null));

        const quotesPromise = trackedSymbolsKey
          ? fetch(
              `/api/market/quotes?symbols=${encodeURIComponent(trackedSymbolsKey)}${
                force ? '&force=true' : ''
              }`
            ).then((r) => (r.ok ? r.json() : null))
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
    [heldSymbolsKey, trackedSymbolsKey]
  );

  useEffect(() => {
    if (!authReady || !uid) return;
    void fetchLiveMarketData(false);
  }, [authReady, uid, fetchLiveMarketData]);

  // Compute live portfolio metrics
  const summary = useMemo(
    () => computePortfolioSummary(holdings, quotes, currency, usdInr),
    [holdings, quotes, currency, usdInr]
  );

  const handleSignIn = async () => {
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

  const handleSignOut = async () => {
    await signOut(auth);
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

  const openAddAssetModal = (prefill: AssetModalPrefill | null = null) => {
    setEditingHolding(null);
    setAssetPrefill(prefill);
    setAssetModalOpen(true);
  };

  const openEditHoldingModal = (holding: AssetHolding) => {
    setEditingHolding(holding);
    setAssetPrefill(null);
    setAssetModalOpen(true);
  };

  const openBuyFromOpportunity = (opp: BuyOpportunity) => {
    const suggestedPrice =
      currency === 'INR' ? opp.quote.priceInr : opp.quote.priceUsd;
    openAddAssetModal({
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
          Loading ArthaLedger...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        signingIn={signingIn}
        authError={authError}
        onSignIn={handleSignIn}
      />
    );
  }

  const actionableCount = opportunities.filter(
    (o) => o.signal === 'Strong Buy' || o.signal === 'Accumulate'
  ).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            ArthaLedger
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.key === 'holdings' && holdings.length > 0 && (
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {holdings.length}
                  </span>
                )}
                {item.key === 'radar' && actionableCount > 0 && (
                  <span className="text-xs font-mono text-emerald-700 tabular-nums">
                    {actionableCount}
                  </span>
                )}
                {item.key === 'watchlist' && watchlist.length > 0 && (
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {watchlist.length}
                  </span>
                )}
              </button>
            );
          })}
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
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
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
                ArthaLedger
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
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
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
              <span className="text-slate-400 hidden sm:inline">Portfolio</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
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
            <button
              type="button"
              onClick={() => openAddAssetModal(null)}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Asset
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Workspace Toolbar (Currency, Risk Profile, Live FX Rate) */}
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
              onAddAsset={() => openAddAssetModal(null)}
              onSeedStarter={handleSeedStarter}
              onEditHolding={openEditHoldingModal}
              onBuyFromOpportunity={openBuyFromOpportunity}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'holdings' && (
            <HoldingsView
              summary={summary}
              currency={currency}
              usdInr={usdInr}
              onAddAsset={() => openAddAssetModal(null)}
              onEditHolding={openEditHoldingModal}
              onDeleteHolding={(id) => removeHolding(user.uid, id)}
            />
          )}

          {activeTab === 'radar' && (
            <BuyRadarView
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
                openAddAssetModal({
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
        </main>
      </div>

      {/* Add / Edit Asset Modal */}
      <AssetModal
        isOpen={assetModalOpen}
        editingHolding={editingHolding}
        prefill={assetPrefill}
        defaultCurrency={currency}
        usdInr={usdInr}
        onClose={() => setAssetModalOpen(false)}
        onSaveNew={async (input) => {
          await createHolding(user.uid, input);
        }}
        onSaveEdit={async (id, updates) => {
          await updateHolding(user.uid, id, updates);
        }}
      />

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
