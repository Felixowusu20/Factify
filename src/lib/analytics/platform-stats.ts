import { prisma } from '@/lib/db';
import type { PlatformStats, VerificationSource } from '@/types';

const EVIDENCE_PROVIDER_KEYS = [
  'NEWS_API_KEY',
  'GNEWS_API_KEY',
  'BING_SEARCH_API_KEY',
  'TAVILY_API_KEY',
] as const;

export async function getPlatformStats(): Promise<PlatformStats> {
  const [verifications, conclusiveReports, reports] = await Promise.all([
    prisma.verificationReport.count(),
    prisma.verificationReport.count({
      where: { verdict: { in: ['True', 'False', 'Likely True', 'Likely False', 'Partially True', 'Misleading'] } },
    }),
    prisma.verificationReport.findMany({
      select: { sources: true },
    }),
  ]);

  const sourceDomains = new Set<string>();

  for (const report of reports) {
    const sources = report.sources as unknown as VerificationSource[];
    if (!Array.isArray(sources)) continue;

    for (const source of sources) {
      try {
        sourceDomains.add(new URL(source.url).hostname.replace(/^www\./, '').toLowerCase());
      } catch {
        // Ignore malformed historical source URLs.
      }
    }
  }

  return {
    verifications,
    conclusiveReports,
    uniqueSources: sourceDomains.size,
    activeEvidenceProviders: EVIDENCE_PROVIDER_KEYS.filter((key) =>
      Boolean(process.env[key]?.trim())
    ).length,
  };
}
