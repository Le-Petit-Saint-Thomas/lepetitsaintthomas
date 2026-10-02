import { IRouter, Request, Response } from 'express';
import multer from 'multer';
import { Dependencies } from '@presentation/container';
import { MENU_TYPES, MenuType } from '@domain/entities';
import { getObjectKeyFromUrl } from '@infrastructure/storage/objectKey';
import { isAuthenticated } from './auth';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

export const Menu = ({ dependencies, router }: { dependencies: Dependencies; router: IRouter }) => {
  const { logger, menuRepository, storageService } = dependencies;
  const objectKeyOptions = {
    publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL,
    legacyS3Bucket: process.env.AWS_S3_BUCKET || process.env.STORAGE_BUCKET,
  };

  // Get all menus (protected - for admin)
  router.get('/', isAuthenticated, async (_req: Request, res: Response) => {
    try {
      const menus = await menuRepository.findAll();

      // Return all menu types with existing data or defaults
      const allMenus = MENU_TYPES.map(({ type, name }) => {
        const existingMenu = menus.find((m) => m.type === type);
        return (
          existingMenu || {
            id: null,
            type,
            name,
            isActive: false,
            pdfUrl: null,
            createdAt: null,
            updatedAt: null,
          }
        );
      });

      res.json(allMenus);
    } catch (error) {
      logger.error({ message: 'Error fetching menus', error });
      res.status(500).json({ error: 'Failed to fetch menus' });
    }
  });

  // Get active menu by type (public - for website)
  router.get('/public/:type', async (req: Request, res: Response) => {
    try {
      const { type } = req.params;

      if (!MENU_TYPES.find((m) => m.type === type)) {
        return res.status(400).json({ error: 'Invalid menu type' });
      }

      const menu = await menuRepository.findByType(type as MenuType);

      if (!menu || !menu.isActive) {
        return res.status(404).json({ error: 'Menu not found or not active' });
      }

      res.json(menu);
    } catch (error) {
      logger.error({ message: 'Error fetching public menu', error });
      res.status(500).json({ error: 'Failed to fetch menu' });
    }
  });

  // Get all active menus (public - for website)
  router.get('/public', async (_req: Request, res: Response) => {
    try {
      const menus = await menuRepository.findAll();
      const activeMenus = menus.filter((m) => m.isActive);
      res.json(activeMenus);
    } catch (error) {
      logger.error({ message: 'Error fetching public menus', error });
      res.status(500).json({ error: 'Failed to fetch menus' });
    }
  });

  // Create or update menu with PDF upload (protected)
  router.put(
    '/:type',
    isAuthenticated,
    upload.single('pdf'),
    async (req: Request, res: Response) => {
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
        const existingMenu = await menuRepository.findByType(type as MenuType);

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
              logger.warn({ message: 'Failed to delete old PDF', error: deleteError });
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
            type: type as MenuType,
            name: menuTypeInfo.name,
            isActive: isActive === 'true' || isActive === true,
            pdfUrl,
          });
        }

        logger.info({ message: 'Menu updated', context: { type, hasNewPdf: !!req.file } });
        res.json(menu);
      } catch (error) {
        logger.error({
          message: 'Error updating menu',
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        });
        res.status(500).json({ error: 'Failed to update menu' });
      }
    },
  );

  // Toggle menu active status (protected)
  router.patch('/:type/toggle', isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { type } = req.params;

      if (!MENU_TYPES.find((m) => m.type === type)) {
        return res.status(400).json({ error: 'Invalid menu type' });
      }

      const existingMenu = await menuRepository.findByType(type as MenuType);

      if (!existingMenu) {
        return res.status(404).json({ error: 'Menu not found. Please upload a PDF first.' });
      }

      const menu = await menuRepository.update(existingMenu.id, {
        isActive: !existingMenu.isActive,
      });

      logger.info({ message: 'Menu toggled', context: { type, isActive: menu.isActive } });
      res.json(menu);
    } catch (error) {
      logger.error({ message: 'Error toggling menu', error });
      res.status(500).json({ error: 'Failed to toggle menu' });
    }
  });

  // Delete menu (protected)
  router.delete('/:type', isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { type } = req.params;

      if (!MENU_TYPES.find((m) => m.type === type)) {
        return res.status(400).json({ error: 'Invalid menu type' });
      }

      const existingMenu = await menuRepository.findByType(type as MenuType);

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
          logger.warn({ message: 'Failed to delete PDF from storage', error: deleteError });
        }
      }

      await menuRepository.delete(existingMenu.id);

      logger.info({ message: 'Menu deleted', context: { type } });
      res.json({ success: true });
    } catch (error) {
      logger.error({ message: 'Error deleting menu', error });
      res.status(500).json({ error: 'Failed to delete menu' });
    }
  });

  return router;
};
