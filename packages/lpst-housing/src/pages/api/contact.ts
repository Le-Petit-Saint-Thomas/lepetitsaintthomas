import type { APIRoute } from 'astro';
import type { AstroCloudflareLocals } from 'lpst-web-server';

import { submitHousingContact } from '@/server/contact';
import { runHousingApi } from '@/server/runtime';

export const handleHousingContact = (
  request: Request,
  locals?: AstroCloudflareLocals
) => runHousingApi(request, locals, submitHousingContact(request));

export const POST: APIRoute = ({ locals, request }) =>
  handleHousingContact(request, locals);
