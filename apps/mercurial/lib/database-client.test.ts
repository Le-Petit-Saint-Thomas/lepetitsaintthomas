import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../../libs/mercurial/database/client';
import { requireAccessContext, withMercurialTransaction, claimInventoryRevision, accessContextForUser } from './mercurial/data';

// Real PostgreSQL only: no imitation transaction can satisfy these assertions.
const url = process.env.MERCURIAL_TEST_DATABASE_URL;
const db = url ? createDatabase(url) : undefined;
const suite = url ? describe : describe.skip;
const prefix = `mercurial-test-${randomUUID()}`;
const a = `${prefix}-a`, b = `${prefix}-b`, userId = `${prefix}-user`;
suite('Mercurial PostgreSQL persistence', () => {
  beforeAll(async () => {
    await db!.user.create({data:{id:userId,name:'Synthetic user',email:`${userId}@example.test`}});
    await db!.establishment.createMany({data:[{id:a,name:'Synthetic A'},{id:b,name:'Synthetic B'}]});
    await db!.establishmentMember.create({data:{id:prefix,establishmentId:a,userId}});
    await db!.mercurialDocument.createMany({data:[{id:`${a}-doc`,establishmentId:a,contentHash:'a'.repeat(64),storageLocator:'r2:synthetic-a',filename:'synthetic.pdf',byteSize:100},{id:`${b}-doc`,establishmentId:b,contentHash:'a'.repeat(64),storageLocator:'r2:synthetic-b',filename:'synthetic.pdf',byteSize:100}]});
  });
  afterAll(async () => {await db!.$disconnect();});
  it('rejects a forged establishment context before reading business data',async () => {
    expect(await requireAccessContext(userId,a,db!)).toEqual({userId,establishmentId:a});
    await expect(requireAccessContext(userId,b,db!)).rejects.toMatchObject({status:403});
    await expect(withMercurialTransaction({userId,establishmentId:b},async (tx) => tx.mercurialDocument.findMany({where:{establishmentId:b}}),db!)).rejects.toMatchObject({status:403});
  });
  it('bootstraps one establishment atomically for concurrent authenticated first access',async () => {
    const freshUser = `${prefix}-fresh`;
    await db!.user.create({data:{id:freshUser,name:'Synthetic fresh user',email:`${freshUser}@example.test`}});
    const contexts = await Promise.all([1,2].map(() => accessContextForUser(freshUser,db!)));
    expect(contexts[0]).toEqual(contexts[1]);
    expect(await db!.establishmentMember.count({where:{userId:freshUser}})).toBe(1);
    expect(await accessContextForUser(userId,db!)).toEqual({userId,establishmentId:a});
    await expect(accessContextForUser(`${prefix}-absent`,db!)).rejects.toMatchObject({status:403});
  });
  it('rolls back all business writes when a later statement fails',async () => {
    await expect(withMercurialTransaction({userId,establishmentId:a},async (tx) => {
      await tx.mercurialInventory.create({data:{id:`${prefix}-rollback`,establishmentId:a,date:new Date('2026-09-01')}});
      throw new Error('synthetic failure');
    },db!)).rejects.toThrow('synthetic failure');
    expect(await db!.mercurialInventory.count({where:{id:`${prefix}-rollback`}})).toBe(0);
  });
  it('enforces tenant scoped hash uniqueness',async () => {
    await expect(db!.mercurialDocument.create({data:{id:`${a}-dup`,establishmentId:a,contentHash:'a'.repeat(64),storageLocator:'r2:other',filename:'synthetic.pdf',byteSize:100}})).rejects.toMatchObject({code:'P2002'});
    expect(await db!.mercurialDocument.count({where:{contentHash:'a'.repeat(64),establishmentId:{in:[a,b]}}})).toBe(2);
  });
  it('blocks cross-tenant child references at the database boundary',async () => {
    await expect(db!.mercurialImportTask.create({data:{id:`${prefix}-foreign-task`,establishmentId:a,documentId:`${b}-doc`}})).rejects.toThrow();
    expect(await db!.mercurialImportTask.count({where:{id:`${prefix}-foreign-task`}})).toBe(0);
  });
  it('allows exactly one concurrent expected-revision mutation',async () => {
    const inventoryId = `${prefix}-race`;
    await db!.mercurialInventory.create({data:{id:inventoryId,establishmentId:a,date:new Date('2026-09-01')}});
    const context = {userId,establishmentId:a};
    const results = await Promise.allSettled([1,2].map(() => withMercurialTransaction(context, tx => claimInventoryRevision(tx,context,inventoryId,0),db!)));
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1);
    const rejected = results.find(x=>x.status==='rejected') as PromiseRejectedResult;
    expect(rejected.reason.status).toBe(409);
    expect((await db!.mercurialInventory.findUnique({where:{id:inventoryId}}))?.revision).toBe(1);
  });
  it('keeps uncounted and counted-empty quantities distinct with exact decimals',async () => {
    const inventoryId = `${prefix}-counts`;
    await db!.mercurialInventory.create({data:{id:inventoryId,establishmentId:a,date:new Date('2026-09-01')}});
    await db!.mercurialInventoryLine.createMany({data:[{id:`${prefix}-blank`,establishmentId:a,inventoryId,description:'Blank',position:0,quantity:null},{id:`${prefix}-zero`,establishmentId:a,inventoryId,description:'Zero',position:1,quantity:'0',unitPrice:'15.60000001'}]});
    const lines = await db!.mercurialInventoryLine.findMany({where:{establishmentId:a,inventoryId},orderBy:{position:'asc'}});
    expect(lines[0].quantity).toBeNull();
    expect(lines[1].quantity?.toString()).toBe('0');
    expect(lines[1].unitPrice?.toFixed(8)).toBe('15.60000001');
  });
  it('makes completed export snapshots immutable even to direct SQL writers',async () => {
    const inventoryId = `${prefix}-export-inventory`, exportId = `${prefix}-export`;
    await db!.mercurialInventory.create({data:{id:inventoryId,establishmentId:a,date:new Date('2026-09-01')}});
    await db!.mercurialExportSnapshot.create({data:{id:exportId,establishmentId:a,inventoryId,revision:0,date:new Date('2026-09-01'),lines:[],total:'0.00'}});
    await expect(db!.mercurialExportSnapshot.update({where:{id:exportId},data:{total:'99.00'}})).rejects.toThrow();
    await expect(db!.mercurialExportSnapshot.delete({where:{id:exportId}})).rejects.toThrow();
    expect((await db!.mercurialExportSnapshot.findUnique({where:{id:exportId}}))?.total.toFixed(2)).toBe('0.00');
  });
  it('resumes archive checkpoints without floating-point offsets or cross-tenant dedupe',async () => {
    const archiveHash = 'c'.repeat(64);
    const data = {archiveHash,byteOffset:9007199254740993n,messageCount:17,revision:1};
    await db!.mercurialArchiveCheckpoint.createMany({data:[{...data,id:`${a}-archive`,establishmentId:a},{...data,id:`${b}-archive`,establishmentId:b}]});
    expect((await db!.mercurialArchiveCheckpoint.findUnique({where:{establishmentId_archiveHash:{establishmentId:a,archiveHash}}}))?.byteOffset).toBe(9007199254740993n);
    await expect(db!.mercurialArchiveCheckpoint.create({data:{...data,id:`${a}-archive-duplicate`,establishmentId:a}})).rejects.toMatchObject({code:'P2002'});
    await expect(db!.mercurialArchiveCheckpoint.update({where:{id:`${a}-archive`},data:{byteOffset:-1n}})).rejects.toThrow();
  });
  it('preserves existing auth sessions and Gmail connection reads through the TCP client',async () => {
    await db!.session.create({data:{id:`${prefix}-session`,token:`${prefix}-synthetic`,userId,expiresAt:new Date('2030-01-01')}});
    await db!.gmailConnection.create({data:{id:`${prefix}-gmail`,userId,establishmentId:a,googleAccountId:`${prefix}-google`,emailAddress:'synthetic@example.test',scope:'synthetic'}});
    expect((await db!.session.findUnique({where:{token:`${prefix}-synthetic`},include:{user:true}}))?.user.id).toBe(userId);
    expect((await db!.gmailConnection.findUnique({where:{id:`${prefix}-gmail`}}))?.establishmentId).toBe(a);
  });
});
