import {
  buildAiFriendlyRobotsConfig,
  formatRobotsTxt,
} from 'lpst-web-server/seo';
import type { RobotsConfig } from 'lpst-web-server/seo';

import { SITE_BASE } from '@/lib/seo';

export const getRobotsConfig = (): RobotsConfig =>
  buildAiFriendlyRobotsConfig({
    origin: SITE_BASE,
  });

export const renderRobotsTxt = (): string => formatRobotsTxt(getRobotsConfig());
