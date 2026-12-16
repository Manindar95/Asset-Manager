/**
 * Phase 0 Security Specification Test Suite for Nidhi Kanakku Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads and expected valid flows
 * against the Eight Pillars of Hardened Rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  pillar: string;
}

export const dirtyDozenCases: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on user holding',
    operation: 'get',
    path: '/users/alice_uid/holdings/hold_01',
    auth: null,
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 6: PII & Private Portfolio Isolation',
  },
  {
    id: 2,
    name: 'Cross-user get on another user profile',
    operation: 'get',
    path: '/users/alice_uid',
    auth: { uid: 'bob_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 6: PII Isolation',
  },
  {
    id: 3,
    name: 'Cross-user list on another user holdings',
    operation: 'list',
    path: '/users/alice_uid/holdings',
    auth: { uid: 'bob_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 8: Secure List Queries',
  },
  {
    id: 4,
    name: 'Unverified email creating profile',
    operation: 'create',
    path: '/users/alice_uid',
    auth: { uid: 'alice_uid', email_verified: false },
    payload: {
      ownerId: 'alice_uid',
      displayName: 'Alice',
      preferredCurrency: 'INR',
      riskProfile: 'balanced',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Email Spoofing Guard',
  },
  {
    id: 5,
    name: 'Identity spoofing ownerId on holding create',
    operation: 'create',
    path: '/users/alice_uid/holdings/hold_02',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      ownerId: 'bob_uid',
      symbol: 'BTC-USD',
      name: 'Bitcoin',
      category: 'crypto',
      quantity: 0.5,
      unit: 'coin',
      buyPrice: 60000,
      buyCurrency: 'USD',
      purchaseDate: '2026-01-15',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2: Validation Blueprint Identity Integrity',
  },
  {
    id: 6,
    name: 'Shadow field injection on create',
    operation: 'create',
    path: '/users/alice_uid/holdings/hold_03',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      ownerId: 'alice_uid',
      symbol: 'RELIANCE.NS',
      name: 'Reliance Industries',
      category: 'indian_stock',
      quantity: 10,
      unit: 'share',
      buyPrice: 2800,
      buyCurrency: 'INR',
      purchaseDate: '2026-02-01',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2: Anti-Update-Gap / Strict Keys',
  },
  {
    id: 7,
    name: 'Shadow field injection on update',
    operation: 'update',
    path: '/users/alice_uid/holdings/hold_01',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      quantity: 15,
      ghostFlag: 'elevated',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2 & Action-Based Update',
  },
  {
    id: 8,
    name: 'Orphaned holding write without parent user document',
    operation: 'create',
    path: '/users/orphan_uid/holdings/hold_04',
    auth: { uid: 'orphan_uid', email_verified: true },
    payload: {
      ownerId: 'orphan_uid',
      symbol: 'GOLD_24K',
      name: '24K Gold',
      category: 'gold',
      quantity: 10,
      unit: 'gram',
      buyPrice: 7500,
      buyCurrency: 'INR',
      purchaseDate: '2026-02-10',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 1: Master Gate Relational Sync',
  },
  {
    id: 9,
    name: 'Immutable createdAt tampering on update',
    operation: 'update',
    path: '/users/alice_uid/holdings/hold_01',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Immortal Field Rule',
  },
  {
    id: 10,
    name: 'Client timestamp forgery on create',
    operation: 'create',
    path: '/users/alice_uid/watchlist/watch_01',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      ownerId: 'alice_uid',
      symbol: 'TCS.NS',
      name: 'Tata Consultancy Services',
      category: 'indian_stock',
      targetBuyPrice: 3600,
      targetCurrency: 'INR',
      createdAt: '2022-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Temporal Integrity (request.time)',
  },
  {
    id: 11,
    name: 'Value poisoning negative quantity and oversized notes',
    operation: 'update',
    path: '/users/alice_uid/holdings/hold_01',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      quantity: -100,
      notes: 'x'.repeat(500),
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2: Value & Size Boundary Limits',
  },
  {
    id: 12,
    name: 'Path ID poisoning with special characters',
    operation: 'create',
    path: '/users/alice_uid/holdings/bad$id%poison',
    auth: { uid: 'alice_uid', email_verified: true },
    payload: {
      ownerId: 'alice_uid',
      symbol: 'SILVER_999',
      name: '999 Silver',
      category: 'silver',
      quantity: 100,
      unit: 'gram',
      buyPrice: 95,
      buyCurrency: 'INR',
      purchaseDate: '2026-03-01',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 3: Path Variable Hardening',
  },
];
