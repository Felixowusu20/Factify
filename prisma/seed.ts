import 'dotenv/config';
import { prisma } from '../src/lib/db';
import { defaultSiteSettings } from '../src/lib/cms/defaults';

async function main() {
  const existingSettings = await prisma.siteSettings.findUnique({ where: { id: 'default' } });
  if (!existingSettings) {
    await prisma.siteSettings.create({ data: { id: 'default', ...defaultSiteSettings } });
    console.log('Created default site settings.');
  } else {
    console.log('Site settings already exist — skipped (your CMS edits are preserved).');
  }

  console.log('Seed complete.');
  console.log('Create CMS pages from Admin → CMS → Pages (not seeded).');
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
