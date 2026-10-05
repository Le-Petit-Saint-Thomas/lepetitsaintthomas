import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client';

/** Node/TCP adapter: interactive transactions have real commit and rollback. */
export function createDatabase(connectionString:string):PrismaClient {
  return new PrismaClient({adapter:new PrismaPg({connectionString,max:5,connectionTimeoutMillis:10_000,idleTimeoutMillis:30_000})});
}
