import type { VerificationSource } from '@/types';

/** Sources that back a True claim. */
export function getSupportingSources(sources: VerificationSource[]) {
  return sources.filter((s) => s.stance === 'Supports Claim');
}

/** Clarifying / similar news shown for False claims. */
export function getClarifyingNews(sources: VerificationSource[]) {
  return sources.filter((s) => s.stance === 'Clarifies Context');
}
