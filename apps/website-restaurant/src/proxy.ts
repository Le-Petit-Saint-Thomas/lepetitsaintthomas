import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Run on every path EXCEPT the admin tree, API routes, Next internals and any
  // file with an extension (images, fonts, etc.). Admin stays un-localized.
  matcher: ["/((?!admin|api|_next|_vercel|.*\\..*).*)"],
};
