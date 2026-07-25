import type { CMSPage, CMSSiteSettings } from '@/types';

export const defaultSiteSettings: CMSSiteSettings = {
  siteName: 'FACTIFY',
  tagline: 'Truth in Every Story',
  heroHeadline: 'Verify News Before You Believe It',
  heroSubheadline:
    'Factify uses AI and trusted news sources to analyze articles, claims, and URLs, helping you identify misinformation and discover the truth behind every story.',
  heroVideoUrl: '',
  ctaHeadline: 'Discover the Truth Behind Every Story',
  ctaButtonText: 'Start Verifying News',
  statVerifications: 0,
  statAccuracy: 0,
  statSources: 0,
  statMonitoring: '',
  teamHeadline: 'Leadership Team',
  teamSubheadline:
    'Experts in journalism, AI, and information integrity building the future of news verification.',
  showTeamOnHome: true,
};

export const defaultCmsPages: Omit<CMSPage, 'id' | 'lastUpdated'>[] = [
  {
    slug: 'home',
    title: 'Home Page',
    route: '/',
    description: 'Landing page hero, stats, and call-to-action content.',
    status: 'published',
    fields: [
      { id: 'home-hero-headline', key: 'heroHeadline', label: 'Hero Headline', type: 'text', value: defaultSiteSettings.heroHeadline },
      { id: 'home-hero-sub', key: 'heroSubheadline', label: 'Hero Subheadline', type: 'textarea', value: defaultSiteSettings.heroSubheadline },
      { id: 'home-hero-video', key: 'heroVideoUrl', label: 'How-To Video URL (YouTube, Vimeo, or .mp4 — empty shows the default card)', type: 'text', value: defaultSiteSettings.heroVideoUrl },
      { id: 'home-cta-headline', key: 'ctaHeadline', label: 'CTA Headline', type: 'text', value: defaultSiteSettings.ctaHeadline },
      { id: 'home-cta-btn', key: 'ctaButtonText', label: 'CTA Button Text', type: 'text', value: defaultSiteSettings.ctaButtonText },
    ],
  },
  {
    slug: 'about',
    title: 'About Page',
    route: '/about',
    description: 'Mission statement and about page content.',
    status: 'published',
    fields: [
      { id: 'about-headline', key: 'headline', label: 'Page Headline', type: 'text', value: 'Helping You Verify Information Before Believing or Sharing It' },
      { id: 'about-intro', key: 'intro', label: 'Introduction', type: 'textarea', value: 'Factify is an AI-powered news verification platform that analyzes articles, headlines, claims, and URLs using live evidence search and cross-source corroboration.' },
      { id: 'about-mission', key: 'missionQuote', label: 'Mission Quote', type: 'textarea', value: 'We believe that access to verified information is a fundamental right in the digital age. Factify exists to protect that right.' },
    ],
  },
  {
    slug: 'verify',
    title: 'Verify Page',
    route: '/verify',
    description: 'Verification page headings and helper text.',
    status: 'published',
    fields: [
      { id: 'verify-title', key: 'pageTitle', label: 'Page Title', type: 'text', value: 'Verify News & Claims' },
      { id: 'verify-desc', key: 'pageDescription', label: 'Page Description', type: 'textarea', value: 'Submit a headline, URL, article, or claim for AI-powered verification against trusted sources.' },
    ],
  },
  {
    slug: 'search',
    title: 'Search Page',
    route: '/search',
    description: 'News search page headings.',
    status: 'published',
    fields: [
      { id: 'search-title', key: 'pageTitle', label: 'Page Title', type: 'text', value: 'Search News' },
      { id: 'search-desc', key: 'pageDescription', label: 'Page Description', type: 'textarea', value: 'Browse and search news articles before verifying them with Factify.' },
    ],
  },
];

