import type { Metadata } from 'next';
import AboutPage from './about-page';
import { getPublishedTeamMembers } from '@/lib/cms/team';
import { getSiteSettings } from '@/lib/cms/settings';
import { getPlatformStats } from '@/lib/analytics/platform-stats';
import { getCmsFieldValue, getCmsPageBySlug } from '@/lib/cms/pages';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Learn about Factify, the AI-powered news verification platform helping users discover the truth.',
};

export default async function Page() {
  const [teamMembers, settings, platformStats, cmsPage] = await Promise.all([
    getPublishedTeamMembers(),
    getSiteSettings(),
    getPlatformStats(),
    getCmsPageBySlug('about'),
  ]);

  return (
    <AboutPage
      teamMembers={teamMembers}
      teamHeadline={settings.teamHeadline}
      teamSubheadline={settings.teamSubheadline}
      platformStats={platformStats}
      headline={getCmsFieldValue(
        cmsPage,
        'headline',
        'Helping You Verify Information Before Believing or Sharing It'
      )}
      intro={getCmsFieldValue(
        cmsPage,
        'intro',
        'Factify is an AI-powered news verification platform that analyzes articles, headlines, claims, and URLs using live evidence search and cross-source corroboration.'
      )}
      missionQuote={getCmsFieldValue(
        cmsPage,
        'missionQuote',
        'We believe that access to verified information is a fundamental right in the digital age. Factify exists to protect that right.'
      )}
    />
  );
}
