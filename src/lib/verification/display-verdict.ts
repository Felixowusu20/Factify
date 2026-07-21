import type { Verdict } from '@/types';
import { resolveFinalVerdict, type FinalVerdict } from '@/lib/verification/bottom-line';

/** Always show True or False — never Unverified / Partially True / etc. */
export function toDisplayVerdict(verdict: string | Verdict | null | undefined): FinalVerdict {
  if (!verdict) return 'False';
  return resolveFinalVerdict(verdict as Verdict);
}
