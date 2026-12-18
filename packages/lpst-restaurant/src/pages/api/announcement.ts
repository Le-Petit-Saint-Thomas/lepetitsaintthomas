import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { fetchPublicAnnouncement } from '@/server/public-api';
import { runRestaurantApi } from '@/server/runtime';

export const handlePublicAnnouncement = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, fetchPublicAnnouncement);

export const GET: APIRoute = ({ locals, request }) =>
  handlePublicAnnouncement(request, locals);
