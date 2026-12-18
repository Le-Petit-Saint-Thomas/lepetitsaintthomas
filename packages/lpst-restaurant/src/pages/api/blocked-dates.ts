import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { fetchPublicBlockedDates } from '@/server/public-api';
import { runRestaurantApi } from '@/server/runtime';

export const handlePublicBlockedDates = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, fetchPublicBlockedDates(request));

export const GET: APIRoute = ({ locals, request }) =>
  handlePublicBlockedDates(request, locals);
