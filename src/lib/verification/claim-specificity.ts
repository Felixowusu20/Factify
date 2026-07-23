import type { EvidenceItem, RiskLevel } from '@/types';
import { resolveSourceFromUrl } from '@/lib/sources';

const MONEY_RE = /\$\s?(\d+(?:\.\d{1,2})?)|\b(\d+(?:\.\d{1,2})?)\s?(?:usd|dollars?)\b/gi;
const MONTH_RE =
  /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

/** Evidence older than this cannot count as claim support (clarifying context is still allowed). */
const SUPPORT_MAX_AGE_DAYS = 90;

const STOP = new Set([
  'that',
  'this',
  'with',
  'from',
  'have',
  'will',
  'been',
  'were',
  'they',
  'their',
  'about',
  'after',
  'before',
  'into',
  'over',
  'under',
  'confirm',
  'confirms',
  'confirmed',
  'says',
  'said',
  'start',
  'users',
  'every',
  'month',
  'year',
  'news',
  'report',
  'reports',
]);

/** Strong metric profile that should keep a True verdict for corroborated real news. */
export function metricsIndicateTrueSupport(metrics: {
  confidence: number;
  sourceCoverage: number;
  evidenceStrength: number;
  riskLevel: RiskLevel | string;
}): boolean {
  const { confidence, sourceCoverage, evidenceStrength, riskLevel } = metrics;
  if (riskLevel === 'High' || riskLevel === 'Critical') return false;
  return confidence >= 75 && sourceCoverage >= 70 && evidenceStrength >= 70;
}

export function extractMoneyAmounts(text: string): string[] {
  const amounts = new Set<string>();
  for (const match of text.matchAll(MONEY_RE)) {
    const raw = match[1] || match[2];
    if (!raw) continue;
    amounts.add(Number(raw).toFixed(2).replace(/\.00$/, ''));
  }
  return [...amounts];
}

export function extractYear(text: string): string | null {
  const match = text.match(/\b(20\d{2})\b/);
  return match?.[1] ?? null;
}

export function extractMonth(text: string): string | null {
  const match = text.match(MONTH_RE);
  return match?.[1]?.toLowerCase() ?? null;
}

export function looksLikeDebunk(text: string): boolean {
  return /\b(false|fake|hoax|debunk|not confirm|did not confirm|no plan|misinformation|fact.?check|rumou?r|scam|viral claim|not true|untrue|no evidence|has not announced|did not announce|denies|denied)\b/i.test(
    text
  );
}

/** Viral claim restatements must never count as proof. Avoid bare "social media" — real news mentions it often. */
export function looksLikeRumorRestatement(text: string): boolean {
  return /\b(viral (claim|post|message|rumour|rumor)|allegedly circulating|rumour|rumor circulating|unverified claim|users? (say|claim) that|is it true|whatsapp.?message|forwarded|chain message|claim that|claims that|supposedly|purportedly)\b/i.test(
    text
  );
}

/** True support needs affirmative reporting, not topic overlap. */
export function looksLikeAffirmativeReporting(text: string): boolean {
  return /\b(officially|announces|announced|confirmed|confirms|confirmation|will (begin|start|charge|require|introduce)|has (begun|started|announced|confirmed)|introduces|introduced|approved|rolled out|begins? charging|according to (an? )?(official|spokesperson|nasa|meta|whatsapp|government)|reports? that|said that|signed|passes?|passed|elected|wins?|won|launches?|launched|reveals?|revealed|states that|stated that|declares?|declared|agrees? to|agreed to|implements?|implemented)\b/i.test(
    text
  );
}

/** Fee/date/absolute claims need exact evidence match. */
export function isHighSpecificityClaim(claim: string): boolean {
  return (
    extractMoneyAmounts(claim).length > 0 ||
    Boolean(extractMonth(claim)) ||
    Boolean(extractYear(claim)) ||
    /\b(permanent(ly)?|confirm(s|ed)?|charg(e|ing)|subscription fee)\b/i.test(claim)
  );
}

function parsePublishedAt(value: string): Date | null {
  if (!value?.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function claimTokens(claim: string): string[] {
  return claim
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

/** Old / outdated articles must not count as support for a new claim. Missing dates are allowed. */
export function isFreshEnoughToSupport(claim: string, item: EvidenceItem, now = new Date()): boolean {
  const published = parsePublishedAt(item.publishedAt);
  // Many search APIs omit dates — do not reject real coverage solely for that.
  if (!published) return true;

  const ageMs = now.getTime() - published.getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  if (ageDays > SUPPORT_MAX_AGE_DAYS) return false;

  const claimYear = extractYear(claim);
  if (claimYear) {
    const yearNum = Number(claimYear);
    // Do not let older-year coverage "support" a claim about a later year.
    if (published.getUTCFullYear() < yearNum - 1) return false;
  }

  return true;
}

function hasClaimEntityOverlap(claim: string, haystack: string): boolean {
  const tokens = claimTokens(claim);
  if (tokens.length === 0) return false;
  const needed = Math.min(2, tokens.length);
  const hits = tokens.filter((token) => haystack.includes(token)).length;
  return hits >= needed;
}

function matchesClaimSpecifics(claim: string, haystack: string): boolean {
  const claimAmounts = extractMoneyAmounts(claim);
  if (claimAmounts.length > 0) {
    const evidenceAmounts = extractMoneyAmounts(haystack);
    const amountMatch = claimAmounts.some((amount) => evidenceAmounts.includes(amount));
    if (!amountMatch) return false;
  }

  const claimYear = extractYear(claim);
  if (claimYear && !haystack.includes(claimYear)) return false;

  const claimMonth = extractMonth(claim);
  if (claimMonth && !haystack.includes(claimMonth)) return false;

  if (/\bpermanent(ly)?\b/i.test(claim) && !/\bpermanent(ly)?\b/i.test(haystack)) {
    return false;
  }

  if (/\b(charg(e|ing)|fee|subscription|pay)\b/i.test(claim)) {
    if (!/\b(charg(e|ing)|fee|subscription|paid|price|pricing|\$)\b/i.test(haystack)) {
      return false;
    }
  }

  return true;
}

/**
 * Soft corroboration: recognized outlet covers the same actors/action without needing
 * perfect "announced/confirmed" wording. Used when metrics already look strong.
 */
export function evidenceCorroboratesClaim(claim: string, item: EvidenceItem): boolean {
  const haystack = `${item.title} ${item.excerpt}`.toLowerCase();
  if (looksLikeDebunk(haystack)) return false;
  if (looksLikeRumorRestatement(haystack)) return false;
  if (!isFreshEnoughToSupport(claim, item)) return false;
  if (!hasClaimEntityOverlap(claim, haystack)) return false;
  if (!matchesClaimSpecifics(claim, haystack)) return false;
  return true;
}

/**
 * Evidence supports a claim only when:
 * - it is fresh enough (or date is unknown)
 * - key claim details match
 * - it uses affirmative reporting language
 * - it is NOT a debunk, rumor restatement, or previously circulating claim rewrite
 *
 * Related topic news and viral claim headlines do NOT count as support.
 */
export function evidenceExplicitlySupportsClaim(claim: string, item: EvidenceItem): boolean {
  const haystack = `${item.title} ${item.excerpt}`.toLowerCase();
  if (looksLikeDebunk(haystack)) return false;
  if (looksLikeRumorRestatement(haystack)) return false;
  if (!isFreshEnoughToSupport(claim, item)) return false;
  if (!hasClaimEntityOverlap(claim, haystack)) return false;
  if (!matchesClaimSpecifics(claim, haystack)) return false;
  if (!looksLikeAffirmativeReporting(haystack)) return false;

  // High-specificity claims: exact details + affirmative reporting is enough.
  if (isHighSpecificityClaim(claim)) return true;

  // General claims need stronger entity overlap.
  const tokens = claimTokens(claim);
  const hits = tokens.filter((token) => haystack.includes(token)).length;
  return hits >= Math.min(3, tokens.length);
}

/**
 * For high-specificity claims, return true when no evidence matches exact details.
 * Used as a safety net to force False on viral fee/date rumors.
 */
export function claimLacksSpecificSupport(claim: string, evidence: EvidenceItem[]): boolean {
  if (!isHighSpecificityClaim(claim)) return false;
  if (evidence.length === 0) return true;
  return !evidence.some(
    (item) => evidenceExplicitlySupportsClaim(claim, item) || evidenceCorroboratesClaim(claim, item)
  );
}

/**
 * Decide True/False from combined sources.
 * Default False — True with clear support, or strong recognized-source corroboration.
 */
export function concludeVerdictFromEvidence(
  claim: string,
  evidence: EvidenceItem[]
): {
  verdict: 'True' | 'False';
  supporting: EvidenceItem[];
  debunking: EvidenceItem[];
  clarifying: EvidenceItem[];
  lacksSpecific: boolean;
} {
  const supporting = evidence.filter((item) => evidenceExplicitlySupportsClaim(claim, item));
  const corroborating = evidence.filter(
    (item) =>
      !supporting.includes(item) &&
      evidenceCorroboratesClaim(claim, item) &&
      resolveSourceFromUrl(item.url).recognized
  );
  const effectiveSupport = [...supporting, ...corroborating];
  const debunking = evidence.filter((item) => looksLikeDebunk(`${item.title} ${item.excerpt}`));
  const clarifying = evidence.filter((item) => !effectiveSupport.includes(item));
  const lacksSpecific = claimLacksSpecificSupport(claim, evidence);
  const recognizedSupport = effectiveSupport.filter((item) => resolveSourceFromUrl(item.url).recognized);

  // Default False. Related coverage / viral restatements are not proof.
  let verdict: 'True' | 'False' = 'False';

  const strongSupport =
    supporting.length >= 2 ||
    (supporting.length >= 1 && recognizedSupport.length >= 1) ||
    (corroborating.length >= 2 && supporting.length + corroborating.length > debunking.length) ||
    (corroborating.length >= 1 &&
      recognizedSupport.length >= 1 &&
      effectiveSupport.length > debunking.length);

  if (!lacksSpecific && strongSupport && effectiveSupport.length > debunking.length) {
    verdict = 'True';
  }

  if (debunking.length > 0 && effectiveSupport.length <= debunking.length) {
    verdict = 'False';
  }

  // Only force False for empty support when high-specificity claims lack exact matches.
  if (lacksSpecific) {
    verdict = 'False';
  } else if (effectiveSupport.length === 0) {
    verdict = 'False';
  }

  return {
    verdict,
    supporting: effectiveSupport.length > 0 ? effectiveSupport : supporting,
    debunking,
    clarifying,
    lacksSpecific,
  };
}

export function buildFactCheckQuery(claim: string): string {
  const core = claim.slice(0, 160);
  return `${core} fact check OR hoax OR rumor OR scam OR false`;
}
