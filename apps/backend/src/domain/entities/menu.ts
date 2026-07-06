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
  { type: 'menu', name: 'Menu' },
  { type: 'takeaway', name: 'À Emporter' },
  { type: 'valentine_day', name: 'Saint-Valentin' },
  { type: 'christmas', name: 'Noël' },
  { type: 'new_year_eve', name: 'Réveillon du Nouvel An' },
];
