import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  AdvisorReport,
  BuyOpportunity,
  CurrencyCode,
  RiskProfile,
} from '../src/types.ts';

let cachedAi: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured on the server. Please verify GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export interface PortfolioSnapshotInput {
  currency: CurrencyCode;
  riskProfile: RiskProfile;
  totalValueFormatted: string;
  totalPnlPct: number;
  categoryAllocation: Record<string, number>;
  holdingsSummary: Array<{
    symbol: string;
    name: string;
    category: string;
    pnlPct: number;
    weightPct: number;
  }>;
}

export async function generateAdvisorBrief(
  portfolio: PortfolioSnapshotInput,
  topOpportunities: BuyOpportunity[]
): Promise<AdvisorReport> {
  const ai = getGeminiClient();

  const candidateLines = topOpportunities
    .slice(0, 8)
    .map((opp) => {
      const priceStr =
        portfolio.currency === 'INR'
          ? `₹${opp.quote.priceInr.toFixed(2)}`
          : `$${opp.quote.priceUsd.toFixed(2)}`;
      return `- ${opp.quote.name} (${opp.quote.symbol}, ${opp.quote.category}): Live Price ${priceStr}, Signal=${opp.signal}, Score=${opp.opportunityScore}/100, DrawdownFrom52WHigh=${opp.quote.drawdownFrom52wHighPct}%, RSI14=${opp.quote.rsi14}, 30dReturn=${opp.quote.return30dPct}%, ReversionUpside=${opp.reversionUpsidePct}%, Held=${opp.currentlyHeld}`;
    })
    .join('\n');

  const allocationStr = Object.entries(portfolio.categoryAllocation)
    .map(([k, v]) => `${k}: ${v.toFixed(1)}%`)
    .join(', ');

  const prompt = `You are a quantitative multi-asset portfolio analyst covering Indian equities (NSE), precious metals (24K Gold & Silver), cryptocurrencies (Bitcoin/Ethereum), and global stocks.

Use live web search to verify current macro conditions, Indian market sentiment, gold/silver trends, and crypto catalysts, then combine them with the live quantitative market snapshot below.

USER PORTFOLIO CONTEXT:
- Preferred Currency: ${portfolio.currency}
- Risk Profile: ${portfolio.riskProfile}
- Portfolio Total Value: ${portfolio.totalValueFormatted}
- Total P&L: ${portfolio.totalPnlPct.toFixed(2)}%
- Current Asset Allocation: ${allocationStr || 'Empty portfolio (starting fresh)'}

LIVE QUANTITATIVE BUY RADAR CANDIDATES (Real-Time Prices & Technicals):
${candidateLines}

Return ONLY valid raw JSON (no markdown code fences) matching this exact schema:
{
  "summary": "2-3 sentence executive synthesis of the current market window and best affordable entries right now.",
  "portfolioHealthNote": "1-2 sentence tailored observation on the user's current diversification and risk balance.",
  "recommendations": [
    {
      "symbol": "exact symbol from candidates above",
      "name": "asset name",
      "action": "Strong Buy" | "Accumulate" | "Watch",
      "entryThesis": "Specific 1-2 sentence explanation of why current pricing is affordable using real numbers.",
      "catalyst": "Specific near-term growth catalyst supported by current market context.",
      "riskNote": "Concise 1-sentence downside risk to watch."
    }
  ]
}
Provide exactly 3 or 4 high-conviction recommendations ordered by attractiveness for a ${portfolio.riskProfile} investor.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const rawText = (response.text ?? '').trim();
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not parse structured market brief from Gemini response.');
  }

  const parsed = JSON.parse(jsonMatch[0]) as {
    summary?: string;
    portfolioHealthNote?: string;
    recommendations?: Array<{
      symbol?: string;
      name?: string;
      action?: string;
      entryThesis?: string;
      catalyst?: string;
      riskNote?: string;
    }>;
  };

  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources: { title: string; uri: string }[] = [];
  const seenUris = new Set<string>();

  for (const chunk of groundingChunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (
      uri &&
      (uri.startsWith('https://') || uri.startsWith('http://')) &&
      !seenUris.has(uri)
    ) {
      seenUris.add(uri);
      sources.push({ title: title || uri, uri });
    }
  }

  return {
    summary:
      parsed.summary ||
      'Live market scan complete across precious metals, Indian equities, and digital assets.',
    portfolioHealthNote:
      parsed.portfolioHealthNote ||
      'Consider maintaining balanced exposure across Indian equities, gold, and high-liquidity growth assets.',
    recommendations: (parsed.recommendations ?? []).slice(0, 4).map((r) => ({
      symbol: String(r.symbol ?? ''),
      name: String(r.name ?? ''),
      action:
        r.action === 'Strong Buy' || r.action === 'Accumulate' || r.action === 'Watch'
          ? r.action
          : 'Accumulate',
      entryThesis: String(r.entryThesis ?? ''),
      catalyst: String(r.catalyst ?? ''),
      riskNote: String(r.riskNote ?? ''),
    })),
    sources: sources.slice(0, 6),
    generatedAt: new Date().toISOString(),
  };
}
