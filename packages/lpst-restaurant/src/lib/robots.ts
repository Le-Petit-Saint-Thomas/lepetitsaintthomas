import {
  buildAiFriendlyRobotsConfig,
  formatRobotsTxt,
} from 'lpst-web-server/seo';
import type { RobotsConfig } from 'lpst-web-server/seo';

import { SITE_URL } from '@/config/site';

export const getRobotsConfig = (): RobotsConfig =>
  buildAiFriendlyRobotsConfig({
    origin: SITE_URL,
  });

export const renderRobotsTxt = (): string => formatRobotsTxt(getRobotsConfig());
