import 'dotenv/config';
import { prisma } from '../src/lib/db';

async function main() {
  const { count } = await prisma.admin.deleteMany();
  console.log(`Deleted ${count} admin account(s). Create a new one at /admin/setup.`);
}

main().finally(() => prisma.$disconnect());
