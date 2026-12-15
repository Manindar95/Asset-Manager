import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CategoryItem,
  MarketType,
  PlatformItem,
  SubCategoryItem,
  TagItem,
} from '../types';

const VALID_MARKET_TYPES: MarketType[] = [
  'gold',
  'silver',
  'crypto',
  'indian_stock',
  'global_stock',
  'custom',
];

function generateId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${raw}`.slice(0, 64);
}

// ============================================================================
// Categories
// ============================================================================
export function subscribeCategories(
  uid: string,
  onData: (items: CategoryItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/categories`;
  const q = query(
    collection(db, 'users', uid, 'categories'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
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

export async function createCategory(
  uid: string,
  name: string,
  marketType: MarketType
): Promise<string> {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) throw new Error('Enter a category name.');
  const safeMarketType: MarketType = VALID_MARKET_TYPES.includes(marketType)
    ? marketType
    : 'custom';

  const id = generateId('cat');
  const path = `users/${uid}/categories/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'categories', id), {
      ownerId: uid,
      name: cleanName,
      marketType: safeMarketType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeCategory(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/categories/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'categories', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Sub-Categories
// ============================================================================
export function subscribeSubCategories(
  uid: string,
  onData: (items: SubCategoryItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/subCategories`;
  const q = query(
    collection(db, 'users', uid, 'subCategories'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubCategoryItem, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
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

export async function createSubCategory(
  uid: string,
  input: {
    name: string;
    categoryId?: string;
    categoryName?: string;
    purityPct?: number;
  }
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 60);
  if (!cleanName) throw new Error('Enter a sub-category name.');

  const id = generateId('sub');
  const path = `users/${uid}/subCategories/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: cleanName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.categoryId?.trim()) {
    payload.categoryId = input.categoryId.trim().slice(0, 128);
  }
  if (input.categoryName?.trim()) {
    payload.categoryName = input.categoryName.trim().slice(0, 60);
  }
  if (
    typeof input.purityPct === 'number' &&
    Number.isFinite(input.purityPct) &&
    input.purityPct >= 1 &&
    input.purityPct <= 100
  ) {
    payload.purityPct = Number(input.purityPct.toFixed(2));
  }

  try {
    await setDoc(doc(db, 'users', uid, 'subCategories', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSubCategory(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/subCategories/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'subCategories', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Brokerage / App / Maintained At (Platforms)
// ============================================================================
export function subscribePlatforms(
  uid: string,
  onData: (items: PlatformItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/platforms`;
  const q = query(
    collection(db, 'users', uid, 'platforms'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformItem, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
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

export async function createPlatform(
  uid: string,
  input: {
    name: string;
    categoryId?: string;
    categoryName?: string;
  }
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) throw new Error('Enter a brokerage, app, or vault name.');

  const id = generateId('plat');
  const path = `users/${uid}/platforms/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: cleanName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.categoryId?.trim()) {
    payload.categoryId = input.categoryId.trim().slice(0, 128);
  }
  if (input.categoryName?.trim()) {
    payload.categoryName = input.categoryName.trim().slice(0, 60);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'platforms', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removePlatform(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/platforms/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'platforms', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Tags
// ============================================================================
export function subscribeTags(
  uid: string,
  onData: (items: TagItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/tags`;
  const q = query(
    collection(db, 'users', uid, 'tags'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TagItem, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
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

export async function createTag(uid: string, name: string): Promise<string> {
  const cleanName = name.trim().replace(/^#+/, '').slice(0, 24);
  if (!cleanName) throw new Error('Enter a tag name.');

  const id = generateId('tag');
  const path = `users/${uid}/tags/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tags', id), {
      ownerId: uid,
      name: cleanName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTagItem(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/tags/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tags', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
