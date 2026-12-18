import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { submitNewsletterSubscription } from '@/server/newsletter';
import { runRestaurantApi } from '@/server/runtime';

export const handleNewsletterSubscription = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runRestaurantApi(request, locals, submitNewsletterSubscription(request));

export const POST: APIRoute = ({ locals, request }) =>
  handleNewsletterSubscription(request, locals);
