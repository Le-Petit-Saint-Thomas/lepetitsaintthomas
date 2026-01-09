import useSWR from 'swr';
import { Menu, MenuType } from '../../types/menu';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    throw new Error('Failed to fetch');
  }
  return res.json();
};

// Admin hook - requires authentication
export const useMenus = () => {
  const { data, error, isLoading, mutate } = useSWR<Menu[]>(
    `${API_URL}/menu`,
    fetcher,
  );

  return {
    menus: data || [],
    isLoading,
    isError: error,
    mutate,
  };
};

// Public hook - no authentication required
export const usePublicMenus = () => {
  const { data, error, isLoading } = useSWR<Menu[]>(
    `${API_URL}/menu/public`,
    fetcher,
  );

  return {
    menus: data || [],
    isLoading,
    isError: error,
  };
};

// Public hook - get single active menu by type
export const usePublicMenu = (type: MenuType) => {
  const { data, error, isLoading } = useSWR<Menu>(
    `${API_URL}/menu/public/${type}`,
    fetcher,
  );

  return {
    menu: data,
    isLoading,
    isError: error,
  };
};

export const uploadMenuPdf = async (
  type: MenuType,
  file: File,
  isActive: boolean,
): Promise<Menu> => {
  const formData = new FormData();
  formData.append('pdf', file);
  formData.append('isActive', String(isActive));

  const res = await fetch(
    `${API_URL}/menu/${type}`,
    {
      method: 'PUT',
      credentials: 'include',
      body: formData,
    },
  );

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to upload PDF');
  }

  return res.json();
};

export const toggleMenuActive = async (type: MenuType): Promise<Menu> => {
  const res = await fetch(
    `${API_URL}/menu/${type}/toggle`,
    {
      method: 'PATCH',
      credentials: 'include',
    },
  );

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to toggle menu');
  }

  return res.json();
};

export const deleteMenu = async (type: MenuType): Promise<void> => {
  const res = await fetch(
    `${API_URL}/menu/${type}`,
    {
      method: 'DELETE',
      credentials: 'include',
    },
  );

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to delete menu');
  }
};
