import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type {
  AdvisorReport,
  AssetCategory,
  BuyOpportunity,
  CurrencyCode,
  RiskProfile,
} from '../types';
import {
  CATEGORY_LABELS,
  formatCategoryLabel,
  formatMoney,
  formatSignedPct,
  type PortfolioSummary,
} from '../utils/finance';
import { Sparkline } from './Sparkline';

interface BuyRadarViewProps {
  sessionToken: string;
  onSessionExpired: () => void;
  opportunities: BuyOpportunity[];
  summary: PortfolioSummary;
  currency: CurrencyCode;
  riskProfile: RiskProfile;
  loading: boolean;
  onRefreshOpportunities: () => void;
  onBuyOpportunity: (opp: BuyOpportunity) => void;
  onWatchOpportunity: (opp: BuyOpportunity) => void;
}

type RadarCategoryFilter = 'all' | 'metals' | AssetCategory;
type SignalFilter = 'all' | 'actionable';

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function BuyRadarView({
  sessionToken,
  onSessionExpired,
  opportunities,
  summary,
  currency,
  riskProfile,
  loading,
  onRefreshOpportunities,
  onBuyOpportunity,
  onWatchOpportunity,
}: BuyRadarViewProps) {
  const [catFilter, setCatFilter] = useState<RadarCategoryFilter>('all');
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('all');

  const [advisorReport, setAdvisorReport] = useState<AdvisorReport | null>(null);
  const [loadingAdvisor, setLoadingAdvisor] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return opportunities.filter((opp) => {
      if (signalFilter === 'actionable') {
        if (opp.signal !== 'Strong Buy' && opp.signal !== 'Accumulate') return false;
      }
      if (catFilter === 'all') return true;
      if (catFilter === 'metals') {
        return opp.quote.category === 'gold' || opp.quote.category === 'silver';
      }
      return opp.quote.category === catFilter;
    });
  }, [opportunities, catFilter, signalFilter]);

  const strongBuyCount = opportunities.filter((o) => o.signal === 'Strong Buy').length;
  const accumulateCount = opportunities.filter((o) => o.signal === 'Accumulate').length;

  const handleGenerateBrief = async () => {
    setLoadingAdvisor(true);
    setAdvisorError(null);
    try {
      const categoryAllocation: Record<string, number> = {};
      for (const item of summary.allocationByCategory) {
        categoryAllocation[item.label] = Number(item.weightPct.toFixed(1));
      }

      const res = await fetch('/api/advisor/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          currency,
          riskProfile,
          totalValueFormatted: formatMoney(summary.totalCurrentDisplay, currency),
          totalPnlPct: summary.totalPnlPct,
          categoryAllocation,
          heldSymbols: summary.rows.map((r) => r.holding.symbol),
          holdingsSummary: summary.rows.slice(0, 15).map((r) => ({
            symbol: r.holding.symbol,
            name: r.holding.name,
            category: formatCategoryLabel(r.holding.category),
            pnlPct: Number(r.pnlPct.toFixed(2)),
            weightPct: Number(r.weightPct.toFixed(1)),
          })),
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const data = (await res.json()) as AdvisorReport & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate market brief.');
      }
      setAdvisorReport(data);
    } catch (err) {
      setAdvisorError(
        err instanceof Error ? err.message : 'Unable to generate market brief.'
      );
    } finally {
      setLoadingAdvisor(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Market Brief */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              AI Buy Advisor
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {strongBuyCount} Strong Buy · {accumulateCount} Accumulate
            </span>
          </div>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={loadingAdvisor || opportunities.length === 0}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {loadingAdvisor ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Compass className="w-3.5 h-3.5" />
            )}
            {advisorReport ? 'Refresh Brief' : 'Generate Brief'}
          </button>
        </div>

        {advisorError && (
          <div className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {advisorError}
          </div>
        )}

        {loadingAdvisor && (
          <div className="pt-5 space-y-3">
            <div className="h-4 w-3/4 bg-slate-100 rounded" />
            <div className="h-4 w-1/2 bg-slate-100 rounded" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3">
              <div className="h-28 bg-slate-50 border border-slate-100 rounded-lg" />
              <div className="h-28 bg-slate-50 border border-slate-100 rounded-lg" />
              <div className="h-28 bg-slate-50 border border-slate-100 rounded-lg" />
            </div>
          </div>
        )}

        {advisorReport && !loadingAdvisor && (
          <div className="pt-5 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7">
                <div className="text-xs font-medium text-slate-500">
                  Market Synthesis
                </div>
                <p className="text-sm text-slate-800 leading-relaxed mt-1">
                  {advisorReport.summary}
                </p>
              </div>
              <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-5">
                <div className="text-xs font-medium text-slate-500">
                  Portfolio Balance Check
                </div>
                <p className="text-sm text-slate-700 leading-relaxed mt-1">
                  {advisorReport.portfolioHealthNote}
                </p>
              </div>
            </div>

            {advisorReport.recommendations.length > 0 && (
              <div className="border-t border-slate-100 pt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                {advisorReport.recommendations.map((rec) => {
                  const matchedOpp = opportunities.find(
                    (o) => o.quote.symbol.toUpperCase() === rec.symbol.toUpperCase()
                  );
                  return (
                    <div
                      key={`${rec.symbol}-${rec.name}`}
                      className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-medium">
                            <span
                              className={
                                rec.action === 'Strong Buy'
                                  ? 'text-emerald-700 font-semibold'
                                  : rec.action === 'Accumulate'
                                    ? 'text-teal-700 font-semibold'
                                    : 'text-amber-700 font-semibold'
                              }
                            >
                              {rec.action}
                            </span>
                            <span className="text-slate-300 mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-slate-500">{rec.symbol}</span>
                          </div>
                          {matchedOpp && (
                            <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                              {formatMoney(
                                currency === 'INR'
                                  ? matchedOpp.quote.priceInr
                                  : matchedOpp.quote.priceUsd,
                                currency
                              )}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mt-1">
                          {rec.name}
                        </h3>
                        <p className="text-xs text-slate-700 leading-relaxed mt-1.5">
                          {rec.entryThesis}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                          <span className="font-medium text-slate-800">Catalyst: </span>
                          {rec.catalyst}
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed mt-1">
                          <span className="font-medium text-slate-700">Risk: </span>
                          {rec.riskNote}
                        </p>
                      </div>

                      {matchedOpp && (
                        <div className="flex items-center gap-4 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => onBuyOpportunity(matchedOpp)}
                            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Log Purchase
                          </button>
                          <button
                            type="button"
                            onClick={() => onWatchOpportunity(matchedOpp)}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Set Target Price
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {advisorReport.sources.some((s) => isSafeHttpUrl(s.uri)) && (
              <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                <span className="font-medium text-slate-600">Market Sources:</span>
                {advisorReport.sources
                  .filter((src) => isSafeHttpUrl(src.uri))
                  .map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 hover:underline max-w-xs truncate"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { key: 'all', label: 'All Markets' },
              { key: 'metals', label: 'Gold & Silver' },
              { key: 'indian_stock', label: 'Indian Stocks' },
              { key: 'crypto', label: 'Crypto' },
              { key: 'global_stock', label: 'Global' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCatFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                catFilter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSignalFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                signalFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Signals
            </button>
            <button
              type="button"
              onClick={() => setSignalFilter('actionable')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                signalFilter === 'actionable'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Buy &amp; Accumulate Only
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshOpportunities}
            disabled={loading}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Rescan
          </button>
        </div>
      </div>

      {/* Live Quantitative Opportunity Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Live Scanner
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
            {filtered.length} assets
          </span>
        </div>

        {loading && filtered.length === 0 ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No assets match this filter right now. Try switching to All Signals.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-medium text-slate-500 bg-slate-50 border-b border-slate-200">
                  <th className="py-3 px-5 font-medium">Asset</th>
                  <th className="py-3 px-4 font-medium">Signal</th>
                  <th className="py-3 px-4 font-medium text-right">Live Price</th>
                  <th className="py-3 px-4 font-medium">52-Week Range</th>
                  <th className="py-3 px-4 font-medium text-right">RSI(14)</th>
                  <th className="py-3 px-4 font-medium text-right">Upside to 52W High</th>
                  <th className="py-3 px-4 font-medium text-center">Trend</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((opp) => {
                  const livePrice =
                    currency === 'INR' ? opp.quote.priceInr : opp.quote.priceUsd;
                  const low52 =
                    currency === 'INR'
                      ? opp.quote.fiftyTwoWeekLowInr
                      : opp.quote.fiftyTwoWeekLowUsd;
                  const high52 =
                    currency === 'INR'
                      ? opp.quote.fiftyTwoWeekHighInr
                      : opp.quote.fiftyTwoWeekHighUsd;

                  const signalClass =
                    opp.signal === 'Strong Buy'
                      ? 'text-emerald-700 font-semibold'
                      : opp.signal === 'Accumulate'
                        ? 'text-teal-700 font-semibold'
                        : opp.signal === 'Watchlist'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500 font-medium';

                  return (
                    <tr
                      key={opp.quote.symbol}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-slate-900">
                          {opp.quote.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          {opp.quote.symbol} · {CATEGORY_LABELS[opp.quote.category]}
                          {opp.currentlyHeld ? ' · Held' : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <div className={`text-xs ${signalClass}`}>{opp.signal}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {opp.affordabilityLabel}
                        </div>
                        <div className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
                          Score {opp.opportunityScore}/100
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        <div className="font-medium text-slate-900">
                          {formatMoney(livePrice, currency)}
                        </div>
                        <div
                          className={`text-xs ${
                            opp.quote.change24hPct >= 0
                              ? 'text-emerald-700'
                              : 'text-red-600'
                          }`}
                        >
                          {formatSignedPct(opp.quote.change24hPct)}
                        </div>
                        <div className="text-xs text-slate-400">
                          per {opp.quote.defaultUnit}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 min-w-[165px] align-top">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums mb-1">
                          <span>{formatMoney(low52, currency, { compact: true })}</span>
                          <span>{formatMoney(high52, currency, { compact: true })}</span>
                        </div>
                        <div className="relative h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="absolute left-0 top-0 bottom-0 bg-emerald-700 rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, opp.quote.range52wPositionPct))}%`,
                            }}
                          />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
                          {opp.quote.drawdownFrom52wHighPct.toFixed(1)}% off 52W high
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        <div
                          className={`font-medium ${
                            opp.quote.rsi14 <= 44
                              ? 'text-emerald-700'
                              : opp.quote.rsi14 >= 70
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {opp.quote.rsi14.toFixed(1)}
                        </div>
                        <div className="text-xs text-slate-400">
                          {opp.quote.rsi14 <= 35
                            ? 'Oversold'
                            : opp.quote.rsi14 <= 48
                              ? 'Buy Zone'
                              : opp.quote.rsi14 >= 70
                                ? 'Overbought'
                                : 'Neutral'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                        <div className="font-medium text-emerald-700 inline-flex items-center gap-0.5">
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />+
                          {opp.reversionUpsidePct.toFixed(1)}%
                        </div>
                        <div className="text-xs text-slate-400">
                          30D: {formatSignedPct(opp.quote.return30dPct)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex justify-center pt-1">
                          <Sparkline
                            data={
                              currency === 'INR'
                                ? opp.quote.sparklineInr
                                : opp.quote.sparklineUsd
                            }
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap align-top">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onBuyOpportunity(opp)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap"
                          >
                            Log Buy
                          </button>
                          <button
                            type="button"
                            onClick={() => onWatchOpportunity(opp)}
                            className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap"
                          >
                            Watch Target
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
