import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const testAccounts = [
  {
    email: 'admin@shelter.test',
    password: 'AdminTest123!',
    fullName: 'Shelter Test Admin',
    role: 'ADMIN',
    accountStatus: 'APPROVED'
  },
  {
    email: 'buyer@shelter.test',
    password: 'BuyerTest123!',
    fullName: 'Shelter Test Buyer',
    role: 'BUYER',
    accountStatus: 'APPROVED'
  },
  {
    email: 'seller@shelter.test',
    password: 'SellerTest123!',
    fullName: 'Shelter Test Seller',
    role: 'SELLER',
    accountStatus: 'PENDING'
  },
  {
    email: 'agent@shelter.test',
    password: 'AgentTest123!',
    fullName: 'Shelter Test Agent',
    role: 'AGENT',
    accountStatus: 'PENDING'
  }
];

async function main() {
  for (const account of testAccounts) {
    const passwordHash = await bcrypt.hash(account.password, 12);
    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        passwordHash,
        fullName: account.fullName,
        role: account.role,
        accountStatus: account.accountStatus,
        emailVerified: true,
        phoneVerified: true
      },
      create: {
        email: account.email,
        passwordHash,
        fullName: account.fullName,
        dateOfBirth: new Date('1995-01-01'),
        country: 'Uganda',
        role: account.role,
        accountStatus: account.accountStatus,
        emailVerified: true,
        phoneVerified: true
      }
    });
  }

  console.log('Created or updated 4 RBAC test accounts.');
}

main()
  .catch((error) => {
    console.error('RBAC test account provisioning failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
