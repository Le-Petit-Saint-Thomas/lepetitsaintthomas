import type { APIRoute } from 'astro';
import { healthResponse } from 'lpst-web-server';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { runRestaurantApi } from '@/server/runtime';

export const handleRestaurantHealth = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, healthResponse);

export const GET: APIRoute = ({ locals, request }) =>
  handleRestaurantHealth(request, locals);
