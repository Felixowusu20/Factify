import type { Verdict } from '@/types';

export type FinalVerdict = 'True' | 'False';

const BOTTOM_LINE_RE = /\n\nBottom line:\s*(True|False)\.?$/i;

export function appendBottomLine(explanation: string, bottomLine: FinalVerdict): string {
  const trimmed = explanation.trim();
  if (BOTTOM_LINE_RE.test(trimmed)) {
    return trimmed.replace(BOTTOM_LINE_RE, `\n\nBottom line: ${bottomLine}.`);
  }
  return `${trimmed}\n\nBottom line: ${bottomLine}.`;
}

/**
 * Infer True/False from explicit support counts.
 * Related topic coverage alone must not produce True.
 */
export function inferBottomLineFromSources(input: {
  supporting: number;
  contradicting: number;
  evidenceCount?: number;
  classification?: 'Real News' | 'Fake News';
}): FinalVerdict {
  if (input.classification === 'Real News') return 'True';
  if (input.classification === 'Fake News') return 'False';
  if (input.supporting >= 2 && input.supporting > input.contradicting) return 'True';
  if (input.supporting >= 1 && input.contradicting === 0) return 'True';
  return 'False';
}

export function resolveFinalVerdict(
  verdict: Verdict | FinalVerdict,
  bottomLine?: FinalVerdict
): FinalVerdict {
  if (verdict === 'True' || verdict === 'Likely True') return 'True';
  if (verdict === 'False' || verdict === 'Likely False' || verdict === 'Misleading') {
    return 'False';
  }
  return bottomLine ?? 'False';
}
