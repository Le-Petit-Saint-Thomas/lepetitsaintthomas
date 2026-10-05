<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project agent memory

- **Tests use root-owned Vitest and live beside source.** pnpm and Vitest workspace checks require Node ≥22.13; Volta pins Node 24.14.1 to match CI/backend checks. `pnpm test` runs pending-state/final-refresh checks in `src/lib/async-action.test.mjs` and the installed editor's real schema/list commands in `src/components/tiptapEditor/tiptap-editor.test.mjs`. Keep the editor suite green when changing Tiptap or the workspace's ProseMirror pins.
