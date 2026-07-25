export type Verdict =
  | 'True'
  | 'False'
  // Legacy labels kept for older DB rows; always converted to True/False before display.
  | 'Likely True'
  | 'Likely False'
  | 'Unverified'
  | 'Partially True'
  | 'Misleading';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type SourceStance =
  | 'Supports Claim'
  | 'Contradicts Claim'
  | 'Neutral'
  | 'Contradicts Trusted Sources'
  | 'Clarifies Context';
export type SourceCategory = 'Mainstream' | 'Regional' | 'Independent' | 'Unknown' | 'Government' | 'Academic';

export interface NewsSource {
  id: string;
  name: string;
  domain: string;
  logo: string;
  category: SourceCategory;
}

export interface VerificationSource {
  id: string;
  sourceId: string;
  url: string;
  publishedAt: string;
  stance: SourceStance;
  category: SourceCategory;
  excerpt?: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  url: string;
  thumbnail: string;
  publishedAt: string;
  category: string;
  region: string;
}

export interface NewsSearchResult extends NewsArticle {
  /** Optional — search cards are news-only; verification runs on /verify. */
  verification?: {
    classification: 'Real News' | 'Fake News';
    sourceCoverage: number;
    confidence: number;
    evidenceStrength: number;
    riskLevel: RiskLevel;
    verdict: Verdict;
  };
}

export interface VerificationReport {
  id: string;
  claim: string;
  summary: string;
  verdict: Verdict;
  confidence: number;
  riskLevel: RiskLevel;
  sourceCredibility: number;
  evidenceStrength: number;
  aiExplanation: string;
  recommendations: string[];
  sources: VerificationSource[];
  createdAt: string;
  category: string;
}

export interface TrendingFakeNews {
  id: string;
  title: string;
  claim: string;
  detectedAt: string;
  verdict: Verdict;
  reportId: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  organization: string;
  content: string;
  avatar: string;
  rating: number;
}

export type CMSFieldType = 'text' | 'textarea' | 'number';

export interface CMSField {
  id: string;
  key: string;
  label: string;
  type: CMSFieldType;
  value: string | number;
  placeholder?: string;
}

export interface CMSPage {
  id: string;
  slug: string;
  title: string;
  route: string;
  description: string;
  status: 'published' | 'draft';
  lastUpdated: string;
  fields: CMSField[];
}

export interface CMSArticle {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  category: string;
  region: string;
  status: 'published' | 'draft';
  publishedAt: string;
}

export interface CMSTestimonial {
  id: string;
  name: string;
  role: string;
  organization: string;
  content: string;
  rating: number;
  status: 'published' | 'draft';
}

export interface CMSTeamMember {
  id: string;
  name: string;
  level: string;
  bio?: string;
  imageUrl?: string;
  sortIndex: number;
  status: 'published' | 'draft';
}

export interface CMSSiteSettings {
  siteName: string;
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  /** YouTube/Vimeo link or direct .mp4 URL for the "how to use the verifier" video. Empty = show the default animated card. */
  heroVideoUrl: string;
  ctaHeadline: string;
  ctaButtonText: string;
  statVerifications: number;
  statAccuracy: number;
  statSources: number;
  statMonitoring: string;
  teamHeadline: string;
  teamSubheadline: string;
  showTeamOnHome: boolean;
}

export interface PlatformStats {
  verifications: number;
  conclusiveReports: number;
  uniqueSources: number;
  activeEvidenceProviders: number;
}

export interface DashboardSummary {
  totalSearches: number;
  verifiedStories: number;
  fakeNewsDetected: number;
  savedReports: number;
  weeklyActivity: number[];
  credibilityDistribution: { high: number; medium: number; low: number };
  popularCategories: { name: string; count: number; color: string }[];
  sourceReliabilityTrends: { month: string; reuters: number; bbc: number; ap: number }[];
}

export interface EvidenceItem {
  title: string;
  url: string;
  source: string;
  domain: string;
  publishedAt: string;
  excerpt: string;
  imageUrl?: string;
  provider: 'newsapi' | 'gnews' | 'bing' | 'tavily';
  category?: string;
}
