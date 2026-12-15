import { useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import type { CurrencyCode, LiveQuote, WatchlistItem } from '../types';
import {
  CATEGORY_LABELS,
  convertCurrency,
  formatMoney,
  formatSignedPct,
} from '../utils/finance';

interface WatchlistViewProps {
  items: WatchlistItem[];
  quotes: Record<string, LiveQuote>;
  currency: CurrencyCode;
  usdInr: number;
  onAddTarget: () => void;
  onConvertToHolding: (item: WatchlistItem, livePrice?: number) => void;
  onDeleteTarget: (watchId: string) => Promise<void>;
}

export function WatchlistView({
  items,
  quotes,
  currency,
  usdInr,
  onAddTarget,
  onConvertToHolding,
  onDeleteTarget,
}: WatchlistViewProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteTarget(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-slate-900">
          Target Prices
        </h2>
        <button
          type="button"
          onClick={onAddTarget}
          className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Target
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {items.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 mx-auto mb-3">
              <Bell className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No targets set
            </h3>
            <button
              type="button"
              onClick={onAddTarget}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Target
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-medium text-slate-500 bg-slate-50 border-b border-slate-200">
                  <th className="py-3 px-5 font-medium">Asset</th>
                  <th className="py-3 px-4 font-medium text-right">Live Rate</th>
                  <th className="py-3 px-4 font-medium text-right">Your Target</th>
                  <th className="py-3 px-4 font-medium text-right">Entry Status</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => {
                  const quote = quotes[item.symbol.toUpperCase()];
                  const livePriceDisplay = quote
                    ? currency === 'INR'
                      ? quote.priceInr
                      : quote.priceUsd
                    : null;
                  const targetDisplay = convertCurrency(
                    item.targetBuyPrice,
                    item.targetCurrency,
                    currency,
                    usdInr
                  );
                  const diffPct =
                    livePriceDisplay !== null && targetDisplay > 0
                      ? ((livePriceDisplay - targetDisplay) / targetDisplay) * 100
                      : null;
                  const reached = diffPct !== null && diffPct <= 0;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {item.symbol} · {CATEGORY_LABELS[item.category]}
                        </div>
                        {item.notes && (
                          <div className="text-xs text-slate-400 mt-0.5">{item.notes}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {livePriceDisplay !== null ? (
                          <div>
                            <div className="font-medium text-slate-900">
                              {formatMoney(livePriceDisplay, currency)}
                            </div>
                            <div
                              className={`text-xs ${
                                (quote?.change24hPct ?? 0) >= 0
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {formatSignedPct(quote?.change24hPct ?? 0)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Fetching...</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-700 whitespace-nowrap">
                        {formatMoney(targetDisplay, currency)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {diffPct === null ? (
                          <span className="text-xs text-slate-400">Pending rate</span>
                        ) : reached ? (
                          <div>
                            <div className="text-xs font-semibold text-emerald-700">
                              Target Reached · Buy Zone
                            </div>
                            <div className="text-xs font-mono text-emerald-700 tabular-nums">
                              {Math.abs(diffPct).toFixed(1)}% below target
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-xs font-medium text-amber-700">
                              Waiting for dip
                            </div>
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              +{diffPct.toFixed(1)}% above target
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              onConvertToHolding(item, livePriceDisplay ?? targetDisplay)
                            }
                            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-2"
                          >
                            Log as Holding
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
