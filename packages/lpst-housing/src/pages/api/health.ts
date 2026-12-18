import type { APIRoute } from 'astro';
import { healthResponse } from 'lpst-web-server';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { runHousingApi } from '@/server/runtime';

export const handleHousingHealth = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runHousingApi(request, locals, healthResponse);

export const GET: APIRoute = ({ locals, request }) =>
  handleHousingHealth(request, locals);
