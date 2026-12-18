import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { submitRestaurantBooking } from '@/server/booking';
import { runRestaurantApi } from '@/server/runtime';

export const handleRestaurantBooking = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, submitRestaurantBooking(request));

export const POST: APIRoute = ({ locals, request }) =>
  handleRestaurantBooking(request, locals);
