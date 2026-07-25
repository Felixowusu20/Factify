'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Loader2, Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { defaultCmsPages } from '@/lib/cms/defaults';
import { useAdminStore } from '@/store/admin-store';
import type { CMSPage } from '@/types';

interface CMSPageListProps {
  pages: CMSPage[];
}

export default function CMSPageList({ pages }: CMSPageListProps) {
  const router = useRouter();
  const addPageFromTemplate = useAdminStore((s) => s.addPageFromTemplate);
  const [creatingSlug, setCreatingSlug] = useState<string | null>(null);

  const existingSlugs = new Set(pages.map((page) => page.slug));
  const availableTemplates = defaultCmsPages.filter((template) => !existingSlugs.has(template.slug));

  const handleCreate = async (slug: string) => {
    setCreatingSlug(slug);
    const page = await addPageFromTemplate(slug);
    setCreatingSlug(null);
    if (page) router.push(`/admin/cms/pages/${page.slug}`);
  };

  return (
    <div className="space-y-6">
      {availableTemplates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create a page</CardTitle>
            <p className="text-sm text-factify-gray-dark">
              Add a page from here, then edit its fields. Changes publish to the live site route.
            </p>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {availableTemplates.map((template) => (
              <div
                key={template.slug}
                className="flex flex-col gap-3 rounded-lg border border-factify-gray p-4"
              >
                <div>
                  <p className="font-medium text-factify-navy">{template.title}</p>
                  <p className="mt-1 text-xs text-factify-gray-dark">{template.description}</p>
                  <p className="mt-2 text-xs text-factify-gold">Route: {template.route}</p>
                </div>
                <Button
                  size="sm"
                  className="w-fit"
                  disabled={creatingSlug === template.slug}
                  onClick={() => handleCreate(template.slug)}
                >
                  {creatingSlug === template.slug ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create {template.title}
                    </>
                  )}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {pages.length === 0 ? (
        <div className="rounded-xl border border-dashed border-factify-gray bg-white p-8 text-center">
          <p className="text-sm font-medium text-factify-navy">No pages yet</p>
          <p className="mt-1 text-sm text-factify-gray-dark">
            Create Home, About, Verify, or Search above to start editing live content.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {pages.map((page) => (
            <Card key={page.id} className="card-hover">
              <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
                <div>
                  <CardTitle className="text-base">{page.title}</CardTitle>
                  <p className="text-sm text-factify-gray-dark mt-1">{page.description}</p>
                </div>
                <Badge variant={page.status === 'published' ? 'success' : 'warning'}>
                  {page.status}
                </Badge>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0">
                <div className="flex items-center gap-4 text-xs text-factify-gray-dark">
                  <span>Route: {page.route}</span>
                  <span>Updated: {page.lastUpdated}</span>
                  <span>{page.fields.length} fields</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={page.route} target="_blank">
                      <ExternalLink className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href={`/admin/cms/pages/${page.slug}`}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
