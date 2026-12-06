import bcrypt from 'bcryptjs';
import { prisma } from '../src/prismaClient.js';

async function main() {
  const saltRounds = 10;

  // --- Create Departments ---
  const departments = [
    { name: 'Water Management', description: 'Handles water supply, leakage, drainage, and flooding issues.' },
    { name: 'Road Maintenance Service', description: 'Handles potholes, damaged roads, bridges, and pavement issues.' },
    { name: 'Nature Management', description: 'Handles tree-related, animal, and natural disaster issues.' },
    { name: 'Electrical Department', description: 'Handles power outages, street lights, and electrical issues.' },
    { name: 'Sanitation & Waste Management', description: 'Handles garbage, dustbins, and cleanliness issues.' },
    { name: 'Ambulance', description: 'Emergency medical services for accidents.' },
    { name: 'Fire Brigade', description: 'Emergency fire response services.' },
    { name: 'Traffic Police', description: 'Traffic management and road safety.' },
  ];

  for (const dept of departments) {
    await prisma.department.upsert({
      where: { name: dept.name },
      update: {},
      create: dept,
    });
  }
  console.log('✅ Departments seeded');

  // --- Create Admin User ---
  const adminPasswordHash = await bcrypt.hash('admin123', saltRounds);
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@localgov.com' },
    update: {},
    create: {
      email: 'admin@localgov.com',
      password_hash: adminPasswordHash,
      full_name: 'System Administrator',
      role: 'admin',
      email_verified: true,
    },
  });
  console.log('✅ Admin user created:', adminUser.email);

  // --- Create Demo Citizen User ---
  const citizenPasswordHash = await bcrypt.hash('citizen123', saltRounds);
  const citizenUser = await prisma.user.upsert({
    where: { email: 'citizen@localgov.com' },
    update: {},
    create: {
      email: 'citizen@localgov.com',
      password_hash: citizenPasswordHash,
      full_name: 'Demo Citizen',
      role: 'citizen',
      email_verified: true,
    },
  });
  console.log('✅ Citizen user created:', citizenUser.email);

  console.log('🌱 Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });