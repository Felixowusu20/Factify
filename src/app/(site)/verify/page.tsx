import type { Metadata } from 'next';
import VerifyPage from './verify-page';
import { getCmsFieldValue, getCmsPageBySlug } from '@/lib/cms/pages';

export const metadata: Metadata = {
  title: 'Verify',
  description: 'Submit a headline, URL, article, or claim for AI-powered verification.',
};

export default async function Page() {
  const cmsPage = await getCmsPageBySlug('verify');

  return (
    <VerifyPage
      pageTitle={getCmsFieldValue(cmsPage, 'pageTitle', 'Verify News & Claims')}
      pageDescription={getCmsFieldValue(
        cmsPage,
        'pageDescription',
        'Submit a headline, URL, article, or claim for verification against trusted sources.'
      )}
    />
  );
}
