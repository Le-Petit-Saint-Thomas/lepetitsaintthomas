import { createHash, randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from '@repo/database';
import type { AccessContext } from '../contracts';

/** Only V2 business delegates are exposed: callers must scope every predicate by context.establishmentId. */
export type V2Transaction = Pick<Prisma.TransactionClient,
  '$executeRaw' | '$queryRaw' | 'v2ArchiveCheckpoint' | 'v2Document' | 'v2DocumentOrigin' | 'v2ImportTask' | 'v2GmailCheckpoint' | 'v2GmailMessage' |
  'v2Invoice' | 'v2InvoiceLine' | 'v2Inventory' | 'v2InventoryLine' | 'v2ExportSnapshot'>;
export class V2AccessError extends Error { readonly status = 403; constructor() {super('Establishment access denied');} }
export class V2ConflictError extends Error { readonly status = 409; constructor() {super('Inventory revision conflict');} }
async function defaultDatabase():Promise<PrismaClient> {return (await import('@repo/database')).database;}

/** userId must come from getSession(), never from request JSON. */
export async function requireAccessContext(userId:string, establishmentId:string, db?:Pick<Prisma.TransactionClient,'establishmentMember'>):Promise<AccessContext> {
  const client = db ?? await defaultDatabase();
  if (!userId || !establishmentId || !(await client.establishmentMember.findUnique({where:{establishmentId_userId:{establishmentId,userId}},select:{id:true}}))) throw new V2AccessError();
  return Object.freeze({userId,establishmentId});
}
/** Membership is rechecked inside each transaction, including contexts passed from internal jobs. */
export async function withV2Transaction<T>(context:AccessContext, operation:(tx:V2Transaction)=>Promise<T>, db?:PrismaClient):Promise<T> {
  const client = db ?? await defaultDatabase();
  return client.$transaction(async tx => {
    await requireAccessContext(context.userId,context.establishmentId,tx);
    return operation(tx);
  }, {maxWait:10_000,timeout:30_000});
}
/** Claim revision before line writes in the same transaction. A throw rolls back the claim too. */
export async function claimInventoryRevision(tx:V2Transaction,context:AccessContext,id:string,revision:number):Promise<void> {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new V2ConflictError();
  // relationMode=prisma may preselect ids for updateMany; use one atomic SQL predicate.
  const count = await tx.$executeRaw`UPDATE v2_inventory SET revision = revision + 1, "updatedAt" = NOW() WHERE id = ${id} AND "establishmentId" = ${context.establishmentId} AND revision = ${revision}`;
  if (count !== 1) throw new V2ConflictError();
}

/** Resolve solely from the authenticated user; serialize first access on the user row. */
export async function accessContextForUser(userId:string, db?:PrismaClient):Promise<AccessContext> {
  if (!userId) throw new V2AccessError();
  const client = db ?? await defaultDatabase();
  return client.$transaction(async tx => {
    const users = await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
    if (users.length !== 1) throw new V2AccessError();
    const member = await tx.establishmentMember.findFirst({where:{userId},orderBy:[{createdAt:'asc'},{id:'asc'}],select:{establishmentId:true}});
    // Same deterministic identity as historical account bootstrap, without reading V1 prices.
    const establishmentId = member?.establishmentId ?? `est_${createHash('sha256').update(userId).digest('hex').slice(0,32)}`;
    if (!member) {
      await tx.establishment.upsert({where:{id:establishmentId},create:{id:establishmentId,name:'Établissement'},update:{}});
      await tx.establishmentMember.create({data:{id:randomUUID(),userId,establishmentId,role:'owner'}});
    }
    // Legacy OAuth saves retain nullable tenancy. Adopt only this authenticated
    // owner's unbound connections, preserving consent and all V1 import state.
    // Keep the NULL predicate atomic: an already-bound connection must never move.
    await tx.$executeRaw`UPDATE gmail_connection SET "establishmentId"=${establishmentId}, "updatedAt"=NOW() WHERE "userId"=${userId} AND "establishmentId" IS NULL`;
    return Object.freeze({userId,establishmentId});
  },{maxWait:10_000,timeout:30_000});
}
