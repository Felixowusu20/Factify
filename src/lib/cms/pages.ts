import { prisma } from '@/lib/db';
import { mapDbPageToTpl } from '@/lib/cms/mappers';
import type { CMSPage } from '@/types';

export async function getCmsPageBySlug(slug: string): Promise<CMSPage | null> {
  try {
    const page = await prisma.cmsPage.findUnique({ where: { slug } });
    if (!page || page.status !== 'published') return null;
    return mapDbPageToTpl(page);
  } catch {
    return null;
  }
}

export function getCmsFieldValue(
  page: CMSPage | null | undefined,
  key: string,
  fallback = ''
): string {
  if (!page) return fallback;
  const field = page.fields.find((f) => f.key === key);
  if (field == null || field.value === '' || field.value == null) return fallback;
  return String(field.value);
}
