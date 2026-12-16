# Security Summary

**Reviewed Files**: 17
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Search Engine Indexing & Crawlers | `index.html`, `server.ts`, `public/robots.txt` | `index.html:6`, `server.ts:44` | Missing `noindex` meta tags, exposed OpenGraph/Twitter summary metadata, missing `/robots.txt`, and no HTTP `X-Robots-Tag` or crawler User-Agent blocking. | Medium | Fixed | Added `robots`/`googlebot`/`bingbot` `noindex, nofollow, noarchive, nosnippet, noimageindex` tags, stripped scraper preview meta tags, served strict `Disallow: /` via `/robots.txt`, added global `X-Robots-Tag` headers, and blocked search/AI crawler User-Agents with HTTP 403. |
| Rate-Limit Bypass via Header Spoofing | `server/authService.ts`, `server.ts` | `server/authService.ts:265`, `server.ts:41` | Client IP extraction trusted the leftmost entry of `X-Forwarded-For`, allowing callers to spoof arbitrary headers to evade brute-force login and reset rate limits. | High | Fixed | Enabled `app.set('trust proxy', 1)` in Express and switched `getClientIp` to `req.ip` with bounded IP tracking maps (`MAX_TRACKED_IPS`). |
| Host Header Injection in Reset Links | `server/authService.ts` | `319` | Password reset URL generation accepted unverified `X-Forwarded-Host` and arbitrary `Host` headers when `APP_URL` was unset, risking poisoned reset links. | High | Fixed | Removed `X-Forwarded-Host` fallback and enforced `isAllowedHostHeader` allowlisting (`APP_URL`, `ALLOWED_HOSTS`, `localhost`, or verified hosting suffixes). |
| Missing Auth & AI Endpoint Rate Limits | `server/authService.ts`, `server.ts` | `server/authService.ts:338, 513, 544`, `server.ts:193` | First-time setup, reset-token validation/confirmation, and AI brief generation routes lacked per-IP rate limiting and session cap bounds. | Medium | Fixed | Added rate limiters for setup, reset-token checks, reset confirmation, and `POST /api/advisor/analyze`, plus bounded session eviction (`MAX_ACTIVE_SESSIONS`). |
| Missing HTTP Security & Cache Headers | `server.ts` | `40, 81, 286` | Express exposed `X-Powered-By`, allowed caching on `/api/*`, omitted `X-Content-Type-Options` / `Referrer-Policy` / `Permissions-Policy`, and served static files without ignoring dotfiles. | Medium | Fixed | Disabled `x-powered-by`, added `nosniff`, `no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, forced `Cache-Control: no-store` on `/api/*`, and set `dotfiles: 'ignore'` on static serving. |
| CSV Formula Injection | `src/components/HoldingsView.tsx` | `131` | Holding names, descriptions, platforms, and tags exported to CSV could start with `=`, `+`, `-`, `@`, or tab characters and execute formulas in spreadsheet apps. | Medium | Fixed | Added `sanitizeCsvCell` to strip embedded newlines and prefix formula-triggering characters with a leading quote before RFC-4180 quoting. |
| Prompt Injection & Output Bounds | `server/advisorService.ts` | `46, 151` | Portfolio strings and category names were interpolated into the AI prompt without stripping control characters/newlines, and parsed fields were unbounded. | Medium | Fixed | Added `sanitizePromptField` to strip control characters, newlines, and template delimiters, and clamped returned string lengths and array sizes. |
| Reset Token Exposure in Browser History | `src/App.tsx` | `208` | Valid `?reset=<token>` query parameters remained in the browser URL bar until password submission, exposing the token to browser history and Referer headers. | Medium | Fixed | Immediately cleared the `?reset=` query string with `window.history.replaceState` as soon as the token is read into memory. |
| Partial List-Element Rules Validation | `firestore.rules` | `98` | `hasValidOptionalTags` only verified `tags[0]`, leaving elements `1` through `7` unchecked for string type and length (`1..24`). | Low | Fixed | Added `isValidTagAt` and checked all eight permitted array indices (`0..7`) in `firestore.rules`, verified with ESLint and redeployed. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/advisorService.ts`, `server/emailService.ts` | `GEMINI_API_KEY` and `SMTP_PASS` are read exclusively on the backend from `process.env` and never bundled into client assets. |
| Password Storage & Sessions | `server/authService.ts` | Passwords are salted (`16` random bytes) and hashed with `scrypt`, verified with `crypto.timingSafeEqual`, and backed by HMAC-SHA256 signed server-tracked sessions. |
| Single-Use Password Reset | `server/authService.ts` | Reset tokens use 32 random bytes stored only as SHA-256 hashes with a 24-hour TTL, single-use invalidation, and full session revocation on reset. |
| Database Isolation & Schema | `firestore.rules`, `src/services/portfolioStore.ts` | Enforces default-deny catch-all, strict `request.auth.uid == userId` isolation, verified email enforcement, immutable `ownerId`/`createdAt`, and strict `hasAll`/`hasOnly` field schemas. |
| External Grounding Links | `src/components/BuyRadarView.tsx` | Client and server both validate source URLs against `http:` / `https:` schemes before rendering `<a href>` with `rel="noopener noreferrer"`. |
| Supply Chain Dependencies | `package.json`, `bun.lock` | `bun audit` verified `0` known vulnerabilities across `481` installed packages. |

## PoC Verification

### Search Engine Crawler & Indexing Blocking
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Anti-Crawler & No-Index Protections |
| Impact | Medium |
| Affected File | `server.ts:44`, `index.html:6`, `public/robots.txt:1` |
| Test Scenario | `GET /robots.txt` and `GET /` with `User-Agent: Googlebot/2.1 (+http://www.google.com/bot.html)` |

#### How It Was Fixed
Configured global `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` response headers, a dedicated `/robots.txt` disallowing all paths, crawler User-Agent denial middleware returning HTTP `403`, and `<meta name="robots" ...>` directives in `index.html`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crawler requests `/robots.txt` (`server.ts:62`) | Receives `User-agent: *\nDisallow: /\n` with `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` |
| 2 | Crawler requests `/` or `/api/auth/status` with `User-Agent: Googlebot/2.1` | Global header middleware attaches `X-Robots-Tag` (`server.ts:45`) |
| 3 | Bot-blocker middleware evaluates `CRAWLER_UA_REGEX.test(ua)` (`server.ts:68-78`) | **Blocked with HTTP 403 (`Access denied.`)** |

#### Conclusion
**Fix Verified** - Crawlers are explicitly instructed not to index any path via `/robots.txt`, HTTP headers, and HTML meta tags, and known search/AI crawler User-Agents are rejected with HTTP 403 before reaching application routes.

---

### Rate-Limit Bypass via Spoofed X-Forwarded-For
#### Summary
| Field | Value |
|---|---|
| Issue Type | Brute-Force Rate-Limit Bypass |
| Impact | High |
| Affected File | `server/authService.ts:265`, `server.ts:41` |
| Test Scenario | Repeated `POST /api/auth/login` requests sending rotating `X-Forwarded-For: 10.0.0.1`, `10.0.0.2`, ... headers |

#### How It Was Fixed
Configured `app.set('trust proxy', 1)` in Express and changed `getClientIp` to read `req.ip` rather than trusting client-supplied leftmost `X-Forwarded-For` header values.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests with spoofed `X-Forwarded-For` headers arrive at `POST /api/auth/login` | Express `trust proxy: 1` ignores untrusted leftmost header entries |
| 2 | `handleLoginPassword` calls `getClientIp(req)` (`server/authService.ts:402`) | Returns `req.ip` (`server/authService.ts:267`) matching the actual peer/proxy connection |
| 3 | After 12 failed attempts within 5 minutes, `checkWindowLimit` returns `false` (`server/authService.ts:403`) | **Blocked with HTTP 429** |

#### Conclusion
**Fix Verified** - Forging `X-Forwarded-For` headers no longer creates fresh rate-limit buckets.

---

### Host Header Injection in Password Reset Links
#### Summary
| Field | Value |
|---|---|
| Issue Type | Poisoned Password Reset URL Generation |
| Impact | High |
| Affected File | `server/authService.ts:319` |
| Test Scenario | `POST /api/auth/forgot-password` with spoofed `Host: attacker.example.com` and `X-Forwarded-Host: attacker.example.com` when `APP_URL` is unset |

#### How It Was Fixed
Removed `X-Forwarded-Host` consumption and restricted `getSafeBaseUrl` to `APP_URL`, explicit `ALLOWED_HOSTS`, or verified local/hosting domains via `isAllowedHostHeader`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `handleForgotPassword` calls `getSafeBaseUrl(req)` (`server/authService.ts:493`) | Checks configured `APP_URL` first |
| 2 | When `APP_URL` is unset, `isAllowedHostHeader(rawHost)` evaluates `attacker.example.com` (`server/authService.ts:330`) | Regex & allowlist reject unapproved external domain |
| 3 | Falls back to `http://localhost:3000` (`server/authService.ts:335`) | **Attacker domain excluded from reset email** |

#### Conclusion
**Fix Verified** - Unverified `Host` and `X-Forwarded-Host` headers can no longer hijack generated reset links.

---

### CSV Formula Injection in Holdings Export
#### Summary
| Field | Value |
|---|---|
| Issue Type | Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `src/components/HoldingsView.tsx:131` |
| Test Scenario | Exporting a holding whose `name` or `description` is `=HYPERLINK("http://evil.test","Click")` |

#### How It Was Fixed
Added `sanitizeCsvCell` in `HoldingsView.tsx` to normalize line breaks and prepend a single quote (`'`) whenever a cell begins with `=`, `+`, `-`, `@`, or leading whitespace before a formula prefix.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User clicks CSV export in `HoldingsView.tsx` | `handleExportCsv` invokes `sanitizeCsvCell` (`src/components/HoldingsView.tsx:152`) |
| 2 | Pattern `/^[\t ]*[=+\-@]/` matches leading `=` (`src/components/HoldingsView.tsx:133`) | Cell becomes `"'=HYPERLINK(...)"` |
| 3 | Spreadsheet application opens downloaded `.csv` | **Treated as inert literal text rather than an active formula** |

#### Conclusion
**Fix Verified** - Formula-prefixed values in user-managed holding metadata are neutralized on export.
