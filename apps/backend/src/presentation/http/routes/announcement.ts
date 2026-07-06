import { IRouter, Request, Response } from 'express';
import { Dependencies } from '@presentation/container';
import { isAuthenticated } from './auth';

export const Announcement = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}) => {
  const { logger, announcementRepository } = dependencies;

  // Get active announcement (public)
  router.get('/public', async (_req: Request, res: Response) => {
    try {
      const announcement = await announcementRepository.findActive();

      if (!announcement) {
        return res.json({ active: false });
      }

      res.json({
        active: true,
        title: announcement.title,
        content: announcement.content,
      });
    } catch (error) {
      logger.error({ message: 'Error fetching public announcement', error });
      res.status(500).json({ error: 'Failed to fetch announcement' });
    }
  });

  // Get announcement for admin (protected)
  router.get('/', isAuthenticated, async (_req: Request, res: Response) => {
    try {
      const announcement = await announcementRepository.findFirst();
      res.json(announcement || { id: null, title: '', content: '', isActive: false });
    } catch (error) {
      logger.error({ message: 'Error fetching announcement', error });
      res.status(500).json({ error: 'Failed to fetch announcement' });
    }
  });

  // Create or update announcement (protected)
  router.put('/', isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { title, content, isActive } = req.body;

      if (!title || !content) {
        return res.status(400).json({ error: 'Title and content are required' });
      }

      const existing = await announcementRepository.findFirst();

      let announcement;
      if (existing) {
        announcement = await announcementRepository.update(existing.id, {
          title,
          content,
          isActive: Boolean(isActive),
        });
      } else {
        announcement = await announcementRepository.create({
          title,
          content,
          isActive: Boolean(isActive),
        });
      }

      logger.info({
        message: 'Announcement updated',
        context: { id: announcement.id, isActive: announcement.isActive },
      });
      res.json(announcement);
    } catch (error) {
      logger.error({ message: 'Error updating announcement', error });
      res.status(500).json({ error: 'Failed to update announcement' });
    }
  });

  // Toggle announcement active status (protected)
  router.patch('/toggle', isAuthenticated, async (_req: Request, res: Response) => {
    try {
      const existing = await announcementRepository.findFirst();

      if (!existing) {
        return res.status(404).json({ error: 'No announcement found. Please create one first.' });
      }

      const announcement = await announcementRepository.update(existing.id, {
        isActive: !existing.isActive,
      });

      logger.info({
        message: 'Announcement toggled',
        context: { id: announcement.id, isActive: announcement.isActive },
      });
      res.json(announcement);
    } catch (error) {
      logger.error({ message: 'Error toggling announcement', error });
      res.status(500).json({ error: 'Failed to toggle announcement' });
    }
  });

  return router;
};
