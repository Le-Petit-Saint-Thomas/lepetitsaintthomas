import { MENU_TYPES } from '@domain/entities/menu';
import { getObjectKeyFromUrl } from '@infrastructure/storage/object-key';
import type { Dependencies } from '@presentation/container';
import type { IRouter, Request, Response } from 'express';
import multer from 'multer';

import { handleAsyncRoute } from '../handle-async-route';
import { isAuthenticated } from './auth';

const upload = multer({
  fileFilter: (_req, file, cb) =>
    file.mimetype === 'application/pdf'
      ? cb(null, true)
      : cb(new Error('Only PDF files are allowed')),
  limits: {
    // 10MB limit
    fileSize: 10 * 1024 * 1024,
  },
  storage: multer.memoryStorage(),
});

export const Menu = ({ dependencies, router }: { dependencies: Dependencies; router: IRouter }) => {
  const { logger, menuRepository, storageService } = dependencies;
  const objectKeyOptions = {
    legacyS3Bucket: process.env.AWS_S3_BUCKET || process.env.STORAGE_BUCKET,
    publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL,
  };

  // Get all menus (protected - for admin)
  router.get(
    '/',
    isAuthenticated,
    handleAsyncRoute(async (_req: Request, res: Response) => {
      try {
        const menus = await menuRepository.findAll();

        // Return all menu types with existing data or defaults
        const allMenus = MENU_TYPES.map(({ type, name }) => {
          const existingMenu = menus.find((m) => m.type === type);
          return (
            existingMenu || {
              createdAt: null,
              id: null,
              isActive: false,
              name,
              pdfUrl: null,
              type,
              updatedAt: null,
            }
          );
        });

        res.json(allMenus);
      } catch (error) {
        logger.error({ error, message: 'Error fetching menus' });
        res.status(500).json({ error: 'Failed to fetch menus' });
      }
    })
  );

  // Get active menu by type (public - for website)
  router.get(
    '/public/:type',
    handleAsyncRoute(async (req: Request, res: Response) => {
      try {
        const { type } = req.params;

        const menuTypeInfo = MENU_TYPES.find((m) => m.type === type);
        if (!menuTypeInfo) {
          return res.status(400).json({ error: 'Invalid menu type' });
        }

        const menu = await menuRepository.findByType(menuTypeInfo.type);

        if (!menu || !menu.isActive) {
          return res.status(404).json({ error: 'Menu not found or not active' });
        }

        res.json(menu);
      } catch (error) {
        logger.error({ error, message: 'Error fetching public menu' });
        res.status(500).json({ error: 'Failed to fetch menu' });
      }
    })
  );

  // Get all active menus (public - for website)
  router.get(
    '/public',
    handleAsyncRoute(async (_req: Request, res: Response) => {
      try {
        const menus = await menuRepository.findAll();
        const activeMenus = menus.filter((m) => m.isActive);
        res.json(activeMenus);
      } catch (error) {
        logger.error({ error, message: 'Error fetching public menus' });
        res.status(500).json({ error: 'Failed to fetch menus' });
      }
    })
  );

  // Create or update menu with PDF upload (protected)
  router.put(
    '/:type',
    isAuthenticated,
    upload.single('pdf'),
    handleAsyncRoute(async (req: Request, res: Response) => {
      try {
        const { type } = req.params;
        const { isActive } = req.body;

        const menuTypeInfo = MENU_TYPES.find((m) => m.type === type);
        if (!menuTypeInfo) {
          return res.status(400).json({ error: 'Invalid menu type' });
        }

        let pdfUrl: string | null = null;

        // Upload PDF if provided
        if (req.file) {
          const key = `menus/${type}/${Date.now()}.pdf`;
          pdfUrl = await storageService.uploadFile(key, req.file.buffer, 'application/pdf');
        }

        // Check if menu exists
        const existingMenu = await menuRepository.findByType(menuTypeInfo.type);

        let menu;
        if (existingMenu) {
          // Delete old PDF if uploading new one
          if (req.file && existingMenu.pdfUrl) {
            try {
              const oldKey = getObjectKeyFromUrl(existingMenu.pdfUrl, objectKeyOptions);
              if (oldKey) {
                await storageService.deleteFile(oldKey);
              }
            } catch (deleteError) {
              logger.warn({ error: deleteError, message: 'Failed to delete old PDF' });
            }
          }

          // Update existing menu
          menu = await menuRepository.update(existingMenu.id, {
            ...(pdfUrl && { pdfUrl }),
            ...(isActive !== undefined && { isActive: isActive === 'true' || isActive === true }),
          });
        } else {
          // Create new menu
          menu = await menuRepository.create({
            isActive: isActive === 'true' || isActive === true,
            name: menuTypeInfo.name,
            pdfUrl,
            type: menuTypeInfo.type,
          });
        }

        logger.info({ context: { hasNewPdf: !!req.file, type }, message: 'Menu updated' });
        res.json(menu);
      } catch (error) {
        logger.error({
          error: error instanceof Error ? error.message : String(error),
          message: 'Error updating menu',
          stack: error instanceof Error ? error.stack : undefined,
        });
        res.status(500).json({ error: 'Failed to update menu' });
      }
    })
  );

  // Toggle menu active status (protected)
  router.patch(
    '/:type/toggle',
    isAuthenticated,
    handleAsyncRoute(async (req: Request, res: Response) => {
      try {
        const { type } = req.params;

        const menuTypeInfo = MENU_TYPES.find((m) => m.type === type);
        if (!menuTypeInfo) {
          return res.status(400).json({ error: 'Invalid menu type' });
        }

        const existingMenu = await menuRepository.findByType(menuTypeInfo.type);

        if (!existingMenu) {
          return res.status(404).json({ error: 'Menu not found. Please upload a PDF first.' });
        }

        const menu = await menuRepository.update(existingMenu.id, {
          isActive: !existingMenu.isActive,
        });

        logger.info({ context: { isActive: menu.isActive, type }, message: 'Menu toggled' });
        res.json(menu);
      } catch (error) {
        logger.error({ error, message: 'Error toggling menu' });
        res.status(500).json({ error: 'Failed to toggle menu' });
      }
    })
  );

  // Delete menu (protected)
  router.delete(
    '/:type',
    isAuthenticated,
    handleAsyncRoute(async (req: Request, res: Response) => {
      try {
        const { type } = req.params;

        const menuTypeInfo = MENU_TYPES.find((m) => m.type === type);
        if (!menuTypeInfo) {
          return res.status(400).json({ error: 'Invalid menu type' });
        }

        const existingMenu = await menuRepository.findByType(menuTypeInfo.type);

        if (!existingMenu) {
          return res.status(404).json({ error: 'Menu not found' });
        }

        // Delete PDF only when its URL belongs to this application's storage.
        if (existingMenu.pdfUrl) {
          try {
            const key = getObjectKeyFromUrl(existingMenu.pdfUrl, objectKeyOptions);
            if (key) {
              await storageService.deleteFile(key);
            }
          } catch (deleteError) {
            logger.warn({ error: deleteError, message: 'Failed to delete PDF from storage' });
          }
        }

        await menuRepository.delete(existingMenu.id);

        logger.info({ context: { type }, message: 'Menu deleted' });
        res.json({ success: true });
      } catch (error) {
        logger.error({ error, message: 'Error deleting menu' });
        res.status(500).json({ error: 'Failed to delete menu' });
      }
    })
  );

  return router;
};
