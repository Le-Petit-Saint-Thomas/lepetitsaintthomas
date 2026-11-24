import type { Dependencies } from '@presentation/container';
import type { IRouter, Request, Response } from 'express';

import { handleAsyncRoute } from '../handle-async-route';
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
  router.get(
    '/public',
    handleAsyncRoute(async (_req: Request, res: Response) => {
      try {
        const announcement = await announcementRepository.findActive();

        if (!announcement) {
          return res.json({ active: false });
        }

        res.json({
          active: true,
          content: announcement.content,
          title: announcement.title,
        });
      } catch (error) {
        logger.error({ error, message: 'Error fetching public announcement' });
        res.status(500).json({ error: 'Failed to fetch announcement' });
      }
    })
  );

  // Get announcement for admin (protected)
  router.get(
    '/',
    isAuthenticated,
    handleAsyncRoute(async (_req: Request, res: Response) => {
      try {
        const announcement = await announcementRepository.findFirst();
        res.json(announcement || { content: '', id: null, isActive: false, title: '' });
      } catch (error) {
        logger.error({ error, message: 'Error fetching announcement' });
        res.status(500).json({ error: 'Failed to fetch announcement' });
      }
    })
  );

  // Create or update announcement (protected)
  router.put(
    '/',
    isAuthenticated,
    handleAsyncRoute(async (req: Request, res: Response) => {
      try {
        const { title, content, isActive } = req.body;

        if (!title || !content) {
          return res.status(400).json({ error: 'Title and content are required' });
        }

        const existing = await announcementRepository.findFirst();

        const input = { content, isActive: Boolean(isActive), title };
        const announcement = existing
          ? await announcementRepository.update(existing.id, input)
          : await announcementRepository.create(input);

        logger.info({
          context: { id: announcement.id, isActive: announcement.isActive },
          message: 'Announcement updated',
        });
        res.json(announcement);
      } catch (error) {
        logger.error({ error, message: 'Error updating announcement' });
        res.status(500).json({ error: 'Failed to update announcement' });
      }
    })
  );

  // Toggle announcement active status (protected)
  router.patch(
    '/toggle',
    isAuthenticated,
    handleAsyncRoute(async (_req: Request, res: Response) => {
      try {
        const existing = await announcementRepository.findFirst();

        if (!existing) {
          return res.status(404).json({ error: 'No announcement found. Please create one first.' });
        }

        const announcement = await announcementRepository.update(existing.id, {
          isActive: !existing.isActive,
        });

        logger.info({
          context: { id: announcement.id, isActive: announcement.isActive },
          message: 'Announcement toggled',
        });
        res.json(announcement);
      } catch (error) {
        logger.error({ error, message: 'Error toggling announcement' });
        res.status(500).json({ error: 'Failed to toggle announcement' });
      }
    })
  );

  return router;
};
