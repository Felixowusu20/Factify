import 'dotenv/config';
import { prisma } from '../src/lib/db';
import {
  defaultSiteSettings,
  defaultCmsPages,
} from '../src/lib/cms/defaults';

async function main() {
  const existingSettings = await prisma.siteSettings.findUnique({ where: { id: 'default' } });
  if (!existingSettings) {
    await prisma.siteSettings.create({ data: { id: 'default', ...defaultSiteSettings } });
    console.log('Created default site settings.');
  } else {
    console.log('Site settings already exist — skipped (your CMS edits are preserved).');
  }

  for (const page of defaultCmsPages) {
    const existing = await prisma.cmsPage.findUnique({ where: { slug: page.slug } });
    if (!existing) {
      await prisma.cmsPage.create({
        data: {
          slug: page.slug,
          title: page.title,
          route: page.route,
          description: page.description,
          status: page.status,
          fields: page.fields as object,
        },
      });
      console.log(`Created CMS page: ${page.slug}`);
    } else {
      await prisma.cmsPage.update({
        where: { slug: page.slug },
        data: {
          title: page.title,
          route: page.route,
          description: page.description,
        },
      });
    }
  }

  console.log('Seed complete.');
  console.log('Create your admin account at /admin/setup if none exists yet.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
