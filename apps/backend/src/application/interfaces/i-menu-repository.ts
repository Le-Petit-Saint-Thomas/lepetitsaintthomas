import type { Menu, CreateMenuInput, UpdateMenuInput, MenuType } from '@domain/entities/menu';

export interface IMenuRepository {
  findAll: () => Promise<Menu[]>;
  findById: (id: string) => Promise<Menu | null>;
  findByType: (type: MenuType) => Promise<Menu | null>;
  create: (input: CreateMenuInput) => Promise<Menu>;
  update: (id: string, input: UpdateMenuInput) => Promise<Menu>;
  delete: (id: string) => Promise<void>;
}
