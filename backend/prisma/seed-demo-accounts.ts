import 'dotenv/config';
import { MenuCategory, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const demoAccounts = [
  { email: 'admin@smartcampus.edu', name: 'System Administrator', role: Role.ADMIN, phone: '+1-555-0101' },
  { email: 'faculty@smartcampus.edu', name: 'Dr. Sarah Connor', role: Role.FACULTY, phone: '+1-555-0102' },
  { email: 'student@smartcampus.edu', name: 'Alex Johnson', role: Role.STUDENT, phone: '+1-555-0103' },
  { email: 'cafeteria@smartcampus.edu', name: 'Chef Gordon', role: Role.CAFETERIA_STAFF, phone: '+1-555-0104' },
];

async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 16) throw new Error('Set DEMO_PASSWORD to at least 16 characters.');
  const passwordHash = await bcrypt.hash(password, 12);
  const { count } = await prisma.user.createMany({
    data: demoAccounts.map(account => ({ ...account, passwordHash, emailVerifiedAt: new Date() })),
    skipDuplicates: true,
  });
  console.log(`Created ${count} demo accounts. Skipped ${demoAccounts.length - count} existing accounts.`);

  if (process.argv.includes('--with-menu')) {
    const { count: dishes } = await prisma.menuItem.createMany({
      data: [
        { id: '51afa89a-af84-481b-a2a3-aa09af7ba5ce', name: 'Samosa', price: 25, category: 'SNACKS' },
        { id: '66295dc8-24e4-4d87-aa5a-c25c5e4e0db6', name: 'Paneer Rice Bowl', price: 120, category: 'LUNCH' },
        { id: 'cb535355-3ecf-4c16-a22d-ca43a27031d5', name: 'Masala Chai', price: 20, category: 'BEVERAGES' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a01', name: 'Aloo Paratha', price: 65, category: 'BREAKFAST' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a02', name: 'Idli Sambar', price: 55, category: 'BREAKFAST' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a03', name: 'Masala Dosa', price: 85, category: 'BREAKFAST' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a04', name: 'Chole Chawal', price: 95, category: 'LUNCH' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a05', name: 'Dal Tadka Thali', price: 135, category: 'LUNCH' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a06', name: 'Veg Grilled Sandwich', price: 70, category: 'SNACKS' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a07', name: 'Paneer Kathi Roll', price: 90, category: 'SNACKS' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a08', name: 'Cold Coffee', price: 65, category: 'BEVERAGES' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a09', name: 'Fresh Lime Soda', price: 45, category: 'BEVERAGES' },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a0a', name: 'Gulab Jamun', price: 35, category: MenuCategory.DESSERTS },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a0b', name: 'Chocolate Brownie', price: 55, category: MenuCategory.DESSERTS },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a0c', name: 'Chicken Biryani', price: 165, category: 'SPECIAL', isVeg: false },
        { id: '7011a35f-c0aa-4579-b381-34fecba26a0d', name: 'Paneer Tikka Wrap Combo', price: 155, category: 'SPECIAL' },
      ],
      skipDuplicates: true,
    });
    console.log(`Added ${dishes} sample menu items.`);
  }
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
