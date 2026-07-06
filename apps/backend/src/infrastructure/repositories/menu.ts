import { PrismaClient } from '@prisma/client';
import { IMenuRepository } from '@application/interfaces';
import { Menu, CreateMenuInput, UpdateMenuInput, MenuType } from '@domain/entities';

type Dependencies = {
  db: PrismaClient;
};

export const buildMenuRepository = ({ db }: Dependencies): IMenuRepository => ({
  findAll: async (): Promise<Menu[]> => {
    const menus = await db.menu.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return menus as Menu[];
  },

  findById: async (id: string): Promise<Menu | null> => {
    const menu = await db.menu.findUnique({ where: { id } });
    return menu as Menu | null;
  },

  findByType: async (type: MenuType): Promise<Menu | null> => {
    const menu = await db.menu.findUnique({ where: { type } });
    return menu as Menu | null;
  },

  create: async (input: CreateMenuInput): Promise<Menu> => {
    const menu = await db.menu.create({ data: input });
    return menu as Menu;
  },

  update: async (id: string, input: UpdateMenuInput): Promise<Menu> => {
    const menu = await db.menu.update({ where: { id }, data: input });
    return menu as Menu;
  },

  delete: async (id: string): Promise<void> => {
    await db.menu.delete({ where: { id } });
  },
});
