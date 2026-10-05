import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const keys = () =>
  createEnv({
    skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
    server: {
      NEON_AUTH_BASE_URL: z
        .string()
        .url()
        .refine((value) => {
          try {
            const url = new URL(value);
            return (
              url.protocol === "https:" &&
              !url.username &&
              !url.password &&
              !url.search &&
              !url.hash
            );
          } catch {
            return false;
          }
        }, "Managed auth requires an HTTPS URL without credentials or query parameters"),
      NEON_AUTH_COOKIE_SECRET: z.string().min(32),
      MERCURIAL_URL: z
        .string()
        .url()
        .refine((value) => {
          try {
            const url = new URL(value);
            const developmentLoopback =
              ["development", "test"].includes(process.env.NODE_ENV ?? "") &&
              url.protocol === "http:" &&
              ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
            return (
              (url.protocol === "https:" || developmentLoopback) &&
              !url.username &&
              !url.password &&
              !url.search &&
              !url.hash &&
              url.pathname === "/"
            );
          } catch {
            return false;
          }
        }, "Mercurial requires a canonical HTTPS origin")
        .default("https://mercurial.lepetitsaintthomas.com"),
      AUTH_ALLOWED_DOMAIN: z
        .string()
        .regex(/^[a-z0-9.-]+$/i)
        .default("lepetitsaintthomas.com"),
    },
    runtimeEnv: {
      NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
      NEON_AUTH_COOKIE_SECRET: process.env.NEON_AUTH_COOKIE_SECRET,
      MERCURIAL_URL: process.env.MERCURIAL_URL,
      AUTH_ALLOWED_DOMAIN: process.env.AUTH_ALLOWED_DOMAIN,
    },
  });
