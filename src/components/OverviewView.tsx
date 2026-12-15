import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Plus,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AssetHolding,
  BuyOpportunity,
  CurrencyCode,
} from '../types';
import {
  CATEGORY_LABELS,
  formatCategoryLabel,
  formatMoney,
  formatSignedPct,
  type PortfolioSummary,
  UNIT_LABELS,
} from '../utils/finance';
import { Sparkline } from './Sparkline';

interface OverviewViewProps {
  summary: PortfolioSummary;
  opportunities: BuyOpportunity[];
  currency: CurrencyCode;
  loadingQuotes: boolean;
  seeding: boolean;
  onAddAsset: () => void;
  onSeedStarter: () => void;
  onEditHolding: (holding: AssetHolding) => void;
  onBuyFromOpportunity: (opp: BuyOpportunity) => void;
  onNavigate: (tab: 'holdings' | 'radar') => void;
}

export function OverviewView({
  summary,
  opportunities,
  currency,
  loadingQuotes,
  seeding,
  onAddAsset,
  onSeedStarter,
  onEditHolding,
  onBuyFromOpportunity,
  onNavigate,
}: OverviewViewProps) {
  const [allocationView, setAllocationView] = useState<'category' | 'platform'>(
    'category'
  );

  const topOpportunities = opportunities
    .filter((o) => o.signal === 'Strong Buy' || o.signal === 'Accumulate')
    .slice(0, 4);

  const displayOpportunities =
    topOpportunities.length > 0 ? topOpportunities : opportunities.slice(0, 4);

  const hasHoldings = summary.rows.length > 0;
  const isGain = summary.totalPnlDisplay >= 0;
  const isDayGain = summary.totalDayChangeDisplay >= 0;

  return (
    <div className="space-y-6">
      {/* 4-Column Full-Width KPI Strip */}
      <section
        aria-label="Portfolio summary metrics"
        className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Current Portfolio Value
          </div>
          {loadingQuotes && !hasHoldings ? (
            <div className="h-8 w-32 bg-slate-100 rounded mt-2" />
          ) : (
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
              {formatMoney(summary.totalCurrentDisplay, currency)}
            </div>
          )}
          <div className="text-xs text-slate-500 mt-1.5">
            {summary.rows.length}{' '}
            {summary.rows.length === 1 ? 'active position' : 'active positions'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Invested Capital
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatMoney(summary.totalInvestedDisplay, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Cost basis across {summary.allocationByCategory.length} asset{' '}
            {summary.allocationByCategory.length === 1 ? 'class' : 'classes'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Profit / Loss
          </div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 ${
              !hasHoldings
                ? 'text-slate-900'
                : isGain
                  ? 'text-emerald-700'
                  : 'text-red-600'
            }`}
          >
            {isGain && summary.totalPnlDisplay > 0 ? '+' : ''}
            {formatMoney(summary.totalPnlDisplay, currency)}
          </div>
          <div className="flex items-center gap-1.5 text-xs mt-1.5">
            {hasHoldings ? (
              <>
                {isGain ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 text-red-600 shrink-0" />
                )}
                <span
                  className={`font-mono font-medium tabular-nums ${
                    isGain ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatSignedPct(summary.totalPnlPct)}
                </span>
                <span className="text-slate-500">
                  {isGain ? 'Net Gain' : 'Net Loss'}
                </span>
              </>
            ) : (
              <span className="text-slate-500">Add assets to track return</span>
            )}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            24h Portfolio Change
          </div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 ${
              !hasHoldings
                ? 'text-slate-900'
                : isDayGain
                  ? 'text-emerald-700'
                  : 'text-red-600'
            }`}
          >
            {isDayGain && summary.totalDayChangeDisplay > 0 ? '+' : ''}
            {formatMoney(summary.totalDayChangeDisplay, currency)}
          </div>
          <div className="flex items-center gap-1.5 text-xs mt-1.5">
            {hasHoldings ? (
              <>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    isDayGain ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatSignedPct(summary.totalDayChangePct)}
                </span>
                <span className="text-slate-500">today · live market feed</span>
              </>
            ) : (
              <span className="text-slate-500">Live quotes ready</span>
            )}
          </div>
        </div>
      </section>

      {/* Main Split: Allocation Chart + Top Affordable Buy Signals */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Allocation & Cost vs Current */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Allocation
            </h2>
            {hasHoldings && (
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setAllocationView('category')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    allocationView === 'category'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Category
                </button>
                <button
                  type="button"
                  onClick={() => setAllocationView('platform')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    allocationView === 'platform'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Platform
                </button>
              </div>
            )}
          </div>

          {!hasHoldings ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 mb-3">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                No assets yet
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
                <button
                  type="button"
                  onClick={onAddAsset}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Asset
                </button>
                <button
                  type="button"
                  onClick={onSeedStarter}
                  disabled={seeding}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {seeding ? 'Loading...' : 'Load Sample'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between pt-5 gap-6">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={
                      allocationView === 'category'
                        ? summary.allocationByCategory.map((c) => ({
                            label: c.label,
                            investedDisplay: c.investedDisplay,
                            valueDisplay: c.valueDisplay,
                          }))
                        : summary.allocationByPlatform.map((p) => ({
                            label: p.platform,
                            investedDisplay: p.investedDisplay,
                            valueDisplay: p.valueDisplay,
                          }))
                    }
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                    barGap={6}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        formatMoney(v, currency, { compact: true, maximumFractionDigits: 1 })
                      }
                    />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        formatMoney(Number(value), currency),
                        name === 'investedDisplay' ? 'Invested' : 'Live Value',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="investedDisplay"
                      name="investedDisplay"
                      fill="#CBD5E1"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="valueDisplay"
                      name="valueDisplay"
                      fill="#047857"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="border-t border-slate-100 pt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-xs font-medium text-slate-500 border-b border-slate-100">
                      <th className="pb-2 font-medium">
                        {allocationView === 'category' ? 'Asset Class' : 'Platform / Brokerage'}
                      </th>
                      <th className="pb-2 font-medium text-right">Weight</th>
                      <th className="pb-2 font-medium text-right">Invested</th>
                      <th className="pb-2 font-medium text-right">Live Value</th>
                      <th className="pb-2 font-medium text-right">Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {(allocationView === 'category'
                      ? summary.allocationByCategory.map((c) => ({
                          key: c.category,
                          label: c.label,
                          weightPct: c.weightPct,
                          investedDisplay: c.investedDisplay,
                          valueDisplay: c.valueDisplay,
                          pnlPct: c.pnlPct,
                        }))
                      : summary.allocationByPlatform.map((p) => ({
                          key: p.platform,
                          label: `${p.platform} (${p.count})`,
                          weightPct: p.weightPct,
                          investedDisplay: p.investedDisplay,
                          valueDisplay: p.valueDisplay,
                          pnlPct: p.pnlPct,
                        }))
                    ).map((item) => (
                      <tr key={item.key}>
                        <td className="py-2.5 font-medium text-slate-900">
                          {item.label}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {item.weightPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {formatMoney(item.investedDisplay, currency)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatMoney(item.valueDisplay, currency)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono tabular-nums font-medium ${
                            item.pnlPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatSignedPct(item.pnlPct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Right: Auto-Suggested Affordable Buy Opportunities */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Buy Opportunities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('radar')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100 mt-1">
            {displayOpportunities.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Scanning live markets for affordable entry levels...
              </div>
            ) : (
              displayOpportunities.map((opp) => {
                const livePrice =
                  currency === 'INR' ? opp.quote.priceInr : opp.quote.priceUsd;
                const signalColor =
                  opp.signal === 'Strong Buy'
                    ? 'text-emerald-700'
                    : opp.signal === 'Accumulate'
                      ? 'text-teal-700'
                      : 'text-amber-700';

                return (
                  <div key={opp.quote.symbol} className="py-4 first:pt-3 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`font-semibold ${signalColor}`}>
                            {opp.signal}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-500">
                            {CATEGORY_LABELS[opp.quote.category]}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {opp.reversionUpsidePct.toFixed(1)}% to 52W high
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                          {opp.quote.name}{' '}
                          <span className="font-mono font-normal text-xs text-slate-500">
                            ({opp.quote.symbol})
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                          {formatMoney(livePrice, currency)}
                        </div>
                        <div
                          className={`text-xs font-mono tabular-nums ${
                            opp.quote.change24hPct >= 0
                              ? 'text-emerald-700'
                              : 'text-red-600'
                          }`}
                        >
                          {formatSignedPct(opp.quote.change24hPct)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 mt-2">
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {opp.quote.drawdownFrom52wHighPct.toFixed(1)}% off 52W · RSI {opp.quote.rsi14.toFixed(1)} · Score {opp.opportunityScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => onBuyFromOpportunity(opp)}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                      >
                        + Buy
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Holdings Quick Ledger */}
      {hasHoldings && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Holdings
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('holdings')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              All ({summary.rows.length})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-medium text-slate-500 bg-slate-50 border-b border-slate-200">
                  <th className="py-3 px-6 font-medium">Asset</th>
                  <th className="py-3 px-4 font-medium text-right">Quantity</th>
                  <th className="py-3 px-4 font-medium text-right">Live Rate</th>
                  <th className="py-3 px-4 font-medium text-center">30D Trend</th>
                  <th className="py-3 px-4 font-medium text-right">Current Value</th>
                  <th className="py-3 px-6 font-medium text-right">Profit / Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.rows.slice(0, 6).map((row) => {
                  const rowGain = row.pnlDisplay >= 0;
                  return (
                    <tr
                      key={row.holding.id}
                      onClick={() => onEditHolding(row.holding)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">
                          {row.holding.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          {row.holding.subCategory ||
                            formatCategoryLabel(row.holding.category)}
                          {row.holding.platform ? ` · ${row.holding.platform}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.holding.quantity} {UNIT_LABELS[row.holding.unit]}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.liveUnitPriceDisplay !== null ? (
                          <div>
                            <div className="text-slate-900">
                              {formatMoney(row.liveUnitPriceDisplay, currency)}
                            </div>
                            <div
                              className={`text-xs ${
                                row.dayChangePct >= 0
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {formatSignedPct(row.dayChangePct)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex justify-center">
                          <Sparkline
                            data={
                              currency === 'INR'
                                ? row.quote?.sparklineInr ?? []
                                : row.quote?.sparklineUsd ?? []
                            }
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="font-medium text-slate-900">
                          {formatMoney(row.currentValueDisplay, currency)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.weightPct.toFixed(1)}% weight
                        </div>
                      </td>
                      <td className="py-3 px-6 text-right font-mono tabular-nums">
                        <div
                          className={`font-medium ${
                            rowGain ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {rowGain && row.pnlDisplay > 0 ? '+' : ''}
                          {formatMoney(row.pnlDisplay, currency)}
                        </div>
                        <div
                          className={`text-xs ${
                            rowGain ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatSignedPct(row.pnlPct)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
