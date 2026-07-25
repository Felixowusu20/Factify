import { Suspense } from 'react';
import type { Metadata } from 'next';
import SearchPage from './search-page';
import { getCmsFieldValue, getCmsPageBySlug } from '@/lib/cms/pages';

export const metadata: Metadata = {
  title: 'Search News',
  description: 'Browse and search news articles before verifying them with Factify.',
};

export default async function Page() {
  const cmsPage = await getCmsPageBySlug('search');

  return (
    <Suspense
      fallback={
        <div className="wrapper py-16 text-center text-factify-gray-dark">Loading...</div>
      }
    >
      <SearchPage
        pageTitle={getCmsFieldValue(cmsPage, 'pageTitle', 'Search News')}
        pageDescription={getCmsFieldValue(
          cmsPage,
          'pageDescription',
          'Browse the latest headlines below, or search a topic. Click any card to verify it with Factify.'
        )}
      />
    </Suspense>
  );
}
