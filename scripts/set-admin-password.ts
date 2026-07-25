import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/db';

async function main() {
  const [, , emailArg, passwordArg, nameArg] = process.argv;
  const email = emailArg?.toLowerCase().trim();
  const password = passwordArg;
  const name = nameArg?.trim() || 'Admin';

  if (!email || !password) {
    console.error(
      'Usage: npm run admin:set-password -- <email> <password> [name]\n' +
        'Example: npm run admin:set-password -- admin@example.com \'MySecurePass123\''
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.admin.findUnique({ where: { email } });

  if (existing) {
    await prisma.admin.update({
      where: { email },
      data: { password: passwordHash, name: nameArg ? name : existing.name },
    });
    console.log(`Updated password for ${email}. Sign in at /admin/login.`);
    return;
  }

  const count = await prisma.admin.count();
  if (count > 0) {
    const admins = await prisma.admin.findMany({ select: { email: true } });
    console.error(
      'An admin already exists with a different email. Update that account, or run npm run admin:reset first.'
    );
    console.error(`Existing: ${admins.map((a) => a.email).join(', ')}`);
    process.exit(1);
  }

  await prisma.admin.create({
    data: {
      email,
      password: passwordHash,
      name,
      role: 'admin',
    },
  });
  console.log(`Created admin ${email}. Sign in at /admin/login.`);
}

main().finally(() => prisma.$disconnect());
