import dotenv from 'dotenv';
import path from 'node:path';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';

dotenv.config();
if (process.env.NODE_ENV !== 'production') {
  const frontendEnv = dotenv.config({
    path: path.resolve(process.cwd(), '../frontend/localgov-connect-frontend/.env.local'),
  }).parsed;
  if (frontendEnv?.DATABASE_URL) process.env.DATABASE_URL = frontendEnv.DATABASE_URL;
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be set to start the backend.');
}

const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });