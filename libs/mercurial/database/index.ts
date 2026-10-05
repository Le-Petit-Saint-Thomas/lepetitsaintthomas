import "server-only";
import { createDatabase } from './client';
import type { PrismaClient } from './generated/client';
import { keys } from './keys';
const globalForPrisma = global as unknown as { prisma: PrismaClient };
export const database = globalForPrisma.prisma || createDatabase(keys().DATABASE_URL);
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = database;
export * from "./generated/client";
