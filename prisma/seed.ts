import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  // Check if a user already exists
  let user = await prisma.user.findFirst();
  
  if (!user) {
    // Get credentials from environment variables or use defaults for development
    const email = process.env.SEED_EMAIL || 'admin@example.com';
    const password = process.env.SEED_PASSWORD || 'changeme123';

    // Hash the password using Argon2id
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MiB
      timeCost: 3,
      parallelism: 4,
    });

    // Create the user
    user = await prisma.user.create({
      data: {
        email,
        passwordHash,
      },
    });

    console.log(`Created user: ${user.email}`);
  } else {
    console.log(`User already exists: ${user.email}`);
  }

  // Create categories if none exist
  const existingCategories = await prisma.category.count();
  if (existingCategories === 0) {
    const categories = await Promise.all([
      prisma.category.create({ data: { name: 'Groceries', color: '#22c55e' } }),
      prisma.category.create({ data: { name: 'Dining', color: '#f97316' } }),
      prisma.category.create({ data: { name: 'Transportation', color: '#3b82f6' } }),
      prisma.category.create({ data: { name: 'Utilities', color: '#8b5cf6' } }),
      prisma.category.create({ data: { name: 'Entertainment', color: '#ec4899' } }),
      prisma.category.create({ data: { name: 'Shopping', color: '#eab308' } }),
      prisma.category.create({ data: { name: 'Healthcare', color: '#14b8a6' } }),
      prisma.category.create({ data: { name: 'Income', color: '#22c55e', isIncome: true } }),
      prisma.category.create({ data: { name: 'Subscriptions', color: '#6366f1' } }),
    ]);
    console.log(`Created ${categories.length} default categories`);
  } else {
    console.log(`Categories already exist (${existingCategories})`);
  }

  // Create a default account if none exist for this user
  const existingAccount = await prisma.account.findFirst({ where: { userId: user.id } });
  if (!existingAccount) {
    const account = await prisma.account.create({
      data: {
        userId: user.id,
        name: 'Main Checking',
        accountType: 'checking',
      },
    });
    console.log(`Created default account: ${account.name}`);
  } else {
    console.log(`Account already exists: ${existingAccount.name}`);
  }

  console.log('\n===========================================');
  console.log('Seed completed successfully!');
  console.log('===========================================');
  console.log(`\nLogin with:`);
  console.log(`  Email: ${user.email}`);
  console.log(`  Password: ${process.env.SEED_PASSWORD || 'changeme123'}`);
  console.log('\n⚠️  Change the password after first login!');
  console.log('===========================================\n');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
