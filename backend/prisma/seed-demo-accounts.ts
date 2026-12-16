import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const demoAccounts = [
  { email: 'admin@smartcampus.edu', name: 'System Administrator', role: Role.ADMIN, phone: '+1-555-0101' },
  { email: 'faculty@smartcampus.edu', name: 'Dr. Sarah Connor', role: Role.FACULTY, phone: '+1-555-0102' },
  { email: 'student@smartcampus.edu', name: 'Alex Johnson', role: Role.STUDENT, phone: '+1-555-0103' },
  { email: 'cafeteria@smartcampus.edu', name: 'Chef Gordon', role: Role.CAFETERIA_STAFF, phone: '+1-555-0104' },
];

async function main() {
  const passwordHash = await bcrypt.hash('Password@123', 12);
  const { count } = await prisma.user.createMany({
    data: demoAccounts.map(account => ({ ...account, passwordHash })),
    skipDuplicates: true,
  });
  console.log(`Created ${count} demo accounts. Skipped ${demoAccounts.length - count} existing accounts.`);
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
