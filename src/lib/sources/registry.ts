import type { NewsSource } from '@/types';

// Publisher registry used for names, domains, categories, and search filters.
// It deliberately does not assign fabricated numerical credibility scores.
export const curatedNewsSources: NewsSource[] = [
  { id: 'reuters', name: 'Reuters', domain: 'reuters.com', logo: 'R', category: 'Mainstream' },
  { id: 'ap', name: 'Associated Press', domain: 'apnews.com', logo: 'AP', category: 'Mainstream' },
  { id: 'bbc', name: 'BBC', domain: 'bbc.co.uk', logo: 'BBC', category: 'Mainstream' },
  { id: 'nytimes', name: 'New York Times', domain: 'nytimes.com', logo: 'NYT', category: 'Mainstream' },
  { id: 'washingtonpost', name: 'Washington Post', domain: 'washingtonpost.com', logo: 'WP', category: 'Mainstream' },
  { id: 'guardian', name: 'The Guardian', domain: 'theguardian.com', logo: 'TG', category: 'Mainstream' },
  { id: 'cnn', name: 'CNN', domain: 'cnn.com', logo: 'CNN', category: 'Mainstream' },
  { id: 'al-jazeera', name: 'Al Jazeera', domain: 'aljazeera.com', logo: 'AJ', category: 'Mainstream' },
  { id: 'bloomberg', name: 'Bloomberg', domain: 'bloomberg.com', logo: 'B', category: 'Mainstream' },
  { id: 'wsj', name: 'Wall Street Journal', domain: 'wsj.com', logo: 'WSJ', category: 'Mainstream' },
  { id: 'npr', name: 'NPR', domain: 'npr.org', logo: 'NPR', category: 'Mainstream' },
  { id: 'axios', name: 'Axios', domain: 'axios.com', logo: 'AX', category: 'Mainstream' },
  { id: 'politico', name: 'Politico', domain: 'politico.com', logo: 'P', category: 'Mainstream' },
  { id: 'ft', name: 'Financial Times', domain: 'ft.com', logo: 'FT', category: 'Mainstream' },
  { id: 'cnbc', name: 'CNBC', domain: 'cnbc.com', logo: 'CNBC', category: 'Mainstream' },
  { id: 'vice', name: 'Vice', domain: 'vice.com', logo: 'V', category: 'Independent' },
  { id: 'thehill', name: 'The Hill', domain: 'thehill.com', logo: 'TH', category: 'Independent' },
  { id: 'buzzfeed', name: 'BuzzFeed News', domain: 'buzzfeednews.com', logo: 'BFN', category: 'Independent' },
  { id: 'joy-news', name: 'Joy News', domain: 'myjoyonline.com', logo: 'JN', category: 'Regional' },
  { id: 'citi-news', name: 'Citi News', domain: 'citinewsroom.com', logo: 'CN', category: 'Regional' },
  { id: 'graphic-online', name: 'Graphic Online', domain: 'graphic.com.gh', logo: 'GO', category: 'Regional' },
];
