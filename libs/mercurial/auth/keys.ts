import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const keys = () =>
  createEnv({
    skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
    server: {
      BETTER_AUTH_SECRET: z.string().min(32),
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
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      MERCURIAL_URL: process.env.MERCURIAL_URL,
      AUTH_ALLOWED_DOMAIN: process.env.AUTH_ALLOWED_DOMAIN,
    },
  });
