import type { EventInput, VerifiedPlan } from '../types/event';
import { hashEventInput } from './format';

const CACHE_PREFIX = 'agent_trio_plan_cache_v1_';
const memoryCache = new Map<string, VerifiedPlan>();

/**
 * Retrieves a cached VerifiedPlan for identical event input within the session.
 */
export function getCachedPlan(input: EventInput): VerifiedPlan | null {
  const key = CACHE_PREFIX + hashEventInput(input);
  const fromMemory = memoryCache.get(key);
  if (fromMemory) return fromMemory;

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as VerifiedPlan;
        memoryCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore storage access errors (private browsing / quota)
  }

  return null;
}

/**
 * Stores a VerifiedPlan in session cache for identical repeat requests.
 */
export function setCachedPlan(input: EventInput, plan: VerifiedPlan): void {
  const key = CACHE_PREFIX + hashEventInput(input);
  memoryCache.set(key, plan);

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, JSON.stringify(plan));
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Clears in-memory and sessionStorage plan cache (useful for testing/force-retry).
 */
export function clearPlanCache(): void {
  memoryCache.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const k = sessionStorage.key(i);
        if (k?.startsWith(CACHE_PREFIX)) keysToRemove.push(k);
      }
      for (const k of keysToRemove) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore
  }
}
