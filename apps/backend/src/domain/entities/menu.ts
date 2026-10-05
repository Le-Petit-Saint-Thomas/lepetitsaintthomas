export type MenuType = 'takeaway' | 'menu' | 'valentine_day' | 'christmas' | 'new_year_eve';

export interface Menu {
  id: string;
  type: MenuType;
  name: string;
  isActive: boolean;
  pdfUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateMenuInput = Omit<Menu, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateMenuInput = Partial<Omit<Menu, 'id' | 'type' | 'createdAt' | 'updatedAt'>>;

export const MENU_TYPES: { type: MenuType; name: string }[] = [
  { name: 'Menu', type: 'menu' },
  { name: 'À Emporter', type: 'takeaway' },
  { name: 'Saint-Valentin', type: 'valentine_day' },
  { name: 'Noël', type: 'christmas' },
  { name: 'Réveillon du Nouvel An', type: 'new_year_eve' },
];
