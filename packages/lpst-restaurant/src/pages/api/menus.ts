import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { fetchPublicMenus } from '@/server/public-api';
import { runRestaurantApi } from '@/server/runtime';

export const handlePublicMenus = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, fetchPublicMenus(request));

export const GET: APIRoute = ({ locals, request }) =>
  handlePublicMenus(request, locals);
