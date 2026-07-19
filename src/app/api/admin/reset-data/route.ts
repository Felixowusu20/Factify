import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { defaultCmsPages, defaultSiteSettings } from '@/lib/cms/defaults';
import { revalidateCmsPublicPages } from '@/lib/cms/revalidate';
import { getSession, verifyPassword } from '@/lib/auth/session';

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { password, confirmation } = await request.json();
    if (!password || confirmation !== 'RESET') {
      return NextResponse.json(
        { error: 'Enter your password and type RESET to confirm' },
        { status: 400 }
      );
    }

    const admin = await prisma.admin.findUnique({ where: { id: session.id } });
    if (!admin || !(await verifyPassword(password, admin.password))) {
      return NextResponse.json({ error: 'Admin password is incorrect' }, { status: 401 });
    }

    await prisma.$transaction(async (tx) => {
      await Promise.all([
        tx.verificationReport.deleteMany(),
        tx.cmsArticle.deleteMany(),
        tx.cmsTestimonial.deleteMany(),
        tx.cmsTeamMember.deleteMany(),
      ]);

      await tx.cmsPage.deleteMany();
      await tx.siteSettings.deleteMany();

      await tx.siteSettings.create({
        data: { id: 'default', ...defaultSiteSettings },
      });

      for (const page of defaultCmsPages) {
        await tx.cmsPage.create({
          data: {
            slug: page.slug,
            title: page.title,
            route: page.route,
            description: page.description,
            status: page.status,
            fields: page.fields as object,
          },
        });
      }
    });

    revalidateCmsPublicPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Reset site data error:', error);
    return NextResponse.json({ error: 'Failed to reset site data' }, { status: 500 });
  }
}
