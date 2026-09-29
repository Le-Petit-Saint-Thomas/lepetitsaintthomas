import { withRouteLog } from "@/lib/server-log";
import { auth } from "@repo/auth/server";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);
export const GET = withRouteLog("auth", handlers.GET);
export const POST = withRouteLog("auth", handlers.POST);
