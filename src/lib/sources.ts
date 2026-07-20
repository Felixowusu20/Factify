import type { NewsSource, SourceCategory } from '@/types';
import { curatedNewsSources } from './sources/registry';

// Use the registry only for publisher identity, category, and domain matching.
export const newsSources: NewsSource[] = curatedNewsSources;

export function getSourceById(id: string): NewsSource | undefined {
  return newsSources.find((s) => s.id === id);
}

export function getSourceByDomain(domain: string): NewsSource | undefined {
  const normalized = domain.replace(/^www\./, '').toLowerCase();
  // exact match or subdomain match
  const exact = newsSources.find((s) => normalized === s.domain || normalized.endsWith(`.${s.domain}`));
  if (exact) return exact;

  // fallback: try matching by root domain parts (handles co.uk, .com.au, etc.)
  const parts = normalized.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join('.');
    const found = newsSources.find((s) => candidate === s.domain);
    if (found) return found;
  }

  return undefined;
}

export function resolveSourceFromUrl(url: string): {
  sourceId: string;
  category: SourceCategory;
  recognized: boolean;
} {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    const matched = getSourceByDomain(hostname);
    if (matched) {
      return { sourceId: matched.id, category: matched.category, recognized: true };
    }
    if (hostname.includes('.gov')) {
      return { sourceId: 'government', category: 'Government', recognized: true };
    }
    if (hostname.includes('.edu')) {
      return { sourceId: 'academic', category: 'Academic', recognized: true };
    }
    return { sourceId: 'unknown', category: 'Unknown', recognized: false };
  } catch {
    return { sourceId: 'unknown', category: 'Unknown', recognized: false };
  }
}

export function getSourceName(sourceId: string, fallback?: string): string {
  return getSourceById(sourceId)?.name ?? fallback ?? 'Unknown Source';
}
