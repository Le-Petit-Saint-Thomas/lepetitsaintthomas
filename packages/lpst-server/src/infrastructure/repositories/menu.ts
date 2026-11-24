import type { IMenuRepository } from '@application/interfaces/i-menu-repository';
import type { Menu, CreateMenuInput, UpdateMenuInput, MenuType } from '@domain/entities/menu';
import { MENU_TYPES } from '@domain/entities/menu';
import type { PrismaClient, Menu as MenuModel } from '@prisma/client';

interface Dependencies {
  db: PrismaClient;
}

const toMenu = (menu: MenuModel): Menu => {
  const supported = MENU_TYPES.find(({ type }) => type === menu.type);
  if (!supported) {
    throw new Error(`Unsupported stored menu type: ${menu.type}`);
  }
  return { ...menu, type: supported.type };
};

export const buildMenuRepository = ({ db }: Dependencies): IMenuRepository => ({
  create: async (input: CreateMenuInput): Promise<Menu> => {
    const menu = await db.menu.create({ data: input });
    return toMenu(menu);
  },

  delete: async (id: string): Promise<void> => {
    await db.menu.delete({ where: { id } });
  },

  findAll: async (): Promise<Menu[]> => {
    const menus = await db.menu.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return menus.map(toMenu);
  },

  findById: async (id: string): Promise<Menu | null> => {
    const menu = await db.menu.findUnique({ where: { id } });
    return menu ? toMenu(menu) : null;
  },

  findByType: async (type: MenuType): Promise<Menu | null> => {
    const menu = await db.menu.findUnique({ where: { type } });
    return menu ? toMenu(menu) : null;
  },

  update: async (id: string, input: UpdateMenuInput): Promise<Menu> => {
    const menu = await db.menu.update({ data: input, where: { id } });
    return toMenu(menu);
  },
});
