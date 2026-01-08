export type MenuType = 'takeaway' | 'menu' | 'valentine_day' | 'christmas' | 'new_year_eve';

export interface Menu {
  id: string | null;
  type: MenuType;
  name: string;
  isActive: boolean;
  pdfUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export const MENU_TYPE_LABELS: Record<MenuType, string> = {
  menu: 'Menu',
  takeaway: 'À Emporter',
  valentine_day: 'Saint-Valentin',
  christmas: 'Noël',
  new_year_eve: 'Réveillon du Nouvel An',
};