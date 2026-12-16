import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  PRESET_ASSETS,
  getBuyOpportunities,
  getLiveQuotesBatch,
  isValidTickerSymbol,
  searchMarketAssets,
} from './server/marketService.ts';
import { generateAdvisorBrief } from './server/advisorService.ts';
import {
  extractBearerToken,
  getAuthStatus,
  handleConfirmResetPassword,
  handleForgotPassword,
  handleLoginPassword,
  handleRegisterRecoveryEmail,
  handleSetupPassword,
  handleValidateResetToken,
  rateLimitAdvisor,
  requireSession,
  revokeSessionToken,
  verifySessionToken,
} from './server/authService.ts';
import type { CurrencyCode, RiskProfile } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const CRAWLER_UA_REGEX =
  /\b(googlebot|adsbot-google|mediapartners-google|google-inspectiontool|bingbot|msnbot|slurp|duckduckbot|baiduspider|yandexbot|yandeximages|sogou|exabot|facebot|facebookexternalhit|ia_archiver|applebot|bytespider|gptbot|chatgpt-user|oai-searchbot|ccbot|perplexitybot|claudebot|anthropic-ai|amazonbot|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|rogerbot|bingpreview|twitterbot|linkedinbot|pinterestbot)\b/i;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Global security & search-engine blocking headers
  app.use((_req, res, next) => {
    res.setHeader(
      'X-Robots-Tag',
      'noindex, nofollow, noarchive, nosnippet, noimageindex'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), browsing-topics=()'
    );
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  });

  // Explicit robots.txt banning all search engines & crawlers
  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /\n');
  });

  // Block known search engine crawlers & scrapers across all routes
  app.use((req, res, next) => {
    const ua = req.get('user-agent') ?? '';
    if (CRAWLER_UA_REGEX.test(ua)) {
      return res
        .status(403)
        .set('Cache-Control', 'no-store')
        .type('text/plain; charset=utf-8')
        .send('Access denied.');
    }
    return next();
  });

  // Prevent caching of sensitive API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  // =========================================================================
  // Authentication Routes (Password Setup, Login, Logout, Reset, Check)
  // =========================================================================
  app.get('/api/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      return res.status(401).json({ authenticated: false });
    }
    return res.json({ authenticated: true, exp: session.exp });
  });

  app.post('/api/auth/setup', handleSetupPassword);
  app.post('/api/auth/login', handleLoginPassword);
  app.post('/api/auth/forgot-password', handleForgotPassword);
  app.get('/api/auth/reset/validate', handleValidateResetToken);
  app.post('/api/auth/reset/confirm', handleConfirmResetPassword);
  app.post('/api/auth/recovery-email', requireSession, handleRegisterRecoveryEmail);

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // Market Data & Buy-Radar API Routes (Protected)
  // =========================================================================

  app.get('/api/market/presets', requireSession, (_req, res) => {
    res.json({
      presets: PRESET_ASSETS.map((p) => ({
        symbol: p.symbol,
        name: p.name,
        category: p.category,
        defaultUnit: p.defaultUnit,
        nativeCurrency: p.nativeCurrency,
      })),
    });
  });

  app.get('/api/market/quotes', requireSession, async (req, res) => {
    try {
      const rawSymbols = typeof req.query.symbols === 'string' ? req.query.symbols : '';
      const force = req.query.force === 'true';
      const symbolList = rawSymbols
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && isValidTickerSymbol(s));

      if (symbolList.length === 0) {
        return res.json({ quotes: {}, usdInr: 85.0 });
      }

      const data = await getLiveQuotesBatch(symbolList, force);
      return res.json(data);
    } catch (err) {
      console.error('Error fetching quotes:', err);
      return res.status(502).json({
        error: 'Failed to retrieve live market quotes. Please try again shortly.',
      });
    }
  });

  app.get('/api/market/opportunities', requireSession, async (req, res) => {
    try {
      const heldRaw = typeof req.query.held === 'string' ? req.query.held : '';
      const force = req.query.force === 'true';
      const heldList = heldRaw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && isValidTickerSymbol(s))
        .slice(0, 30);

      const data = await getBuyOpportunities(heldList, force);
      return res.json(data);
    } catch (err) {
      console.error('Error computing buy opportunities:', err);
      return res.status(502).json({
        error: 'Unable to scan live market opportunities right now.',
      });
    }
  });

  app.get('/api/market/search', requireSession, async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 1 || q.length > 40) {
        return res.json({ results: [] });
      }
      const results = await searchMarketAssets(q);
      return res.json({ results });
    } catch (err) {
      console.error('Market search error:', err);
      return res.status(502).json({ error: 'Market search temporarily unavailable.' });
    }
  });

  app.post('/api/advisor/analyze', requireSession, rateLimitAdvisor, async (req, res) => {
    try {
      const body = req.body as {
        currency?: unknown;
        riskProfile?: unknown;
        totalValueFormatted?: unknown;
        totalPnlPct?: unknown;
        categoryAllocation?: unknown;
        heldSymbols?: unknown;
        holdingsSummary?: unknown;
      };

      const currency: CurrencyCode = body.currency === 'USD' ? 'USD' : 'INR';
      const riskProfile: RiskProfile =
        body.riskProfile === 'conservative' || body.riskProfile === 'growth'
          ? body.riskProfile
          : 'balanced';

      const heldSymbols = Array.isArray(body.heldSymbols)
        ? body.heldSymbols
            .filter((s): s is string => typeof s === 'string' && isValidTickerSymbol(s))
            .slice(0, 30)
        : [];

      const totalValueFormatted =
        typeof body.totalValueFormatted === 'string'
          ? body.totalValueFormatted.slice(0, 40)
          : '₹0';
      const totalPnlPct =
        typeof body.totalPnlPct === 'number' && Number.isFinite(body.totalPnlPct)
          ? body.totalPnlPct
          : 0;

      const categoryAllocation: Record<string, number> = {};
      if (body.categoryAllocation && typeof body.categoryAllocation === 'object') {
        for (const [k, v] of Object.entries(body.categoryAllocation as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            categoryAllocation[k.slice(0, 24)] = v;
          }
        }
      }

      const holdingsSummary = Array.isArray(body.holdingsSummary)
        ? body.holdingsSummary.slice(0, 25).map((item: Record<string, unknown>) => ({
            symbol: typeof item?.symbol === 'string' ? item.symbol.slice(0, 32) : '',
            name: typeof item?.name === 'string' ? item.name.slice(0, 80) : '',
            category: typeof item?.category === 'string' ? item.category.slice(0, 24) : '',
            pnlPct: typeof item?.pnlPct === 'number' && Number.isFinite(item.pnlPct) ? item.pnlPct : 0,
            weightPct:
              typeof item?.weightPct === 'number' && Number.isFinite(item.weightPct)
                ? item.weightPct
                : 0,
          }))
        : [];

      const { opportunities } = await getBuyOpportunities(heldSymbols, false);
      const report = await generateAdvisorBrief(
        {
          currency,
          riskProfile,
          totalValueFormatted,
          totalPnlPct,
          categoryAllocation,
          holdingsSummary,
        },
        opportunities
      );

      return res.json(report);
    } catch (err) {
      console.error('Advisor brief error:', err);
      const isMissingKey =
        err instanceof Error && err.message.includes('GEMINI_API_KEY');
      return res.status(500).json({
        error: isMissingKey
          ? 'Gemini API key is not configured on the server.'
          : 'Unable to generate AI market brief right now.',
      });
    }
  });

  // =========================================================================
  // Frontend Serving (Vite Dev Middleware or Static Production Dist)
  // =========================================================================
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { dotfiles: 'ignore' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nidhi Kanakku server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
