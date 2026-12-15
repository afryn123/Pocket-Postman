# AGENTS.md

PocketHitAPI: a mobile API client built with Lynx + ReactLynx (TypeScript strict). See README.md for architecture, the native-module contract and known limitations.

## Read in Advance

- Lynx: [llms.txt](https://lynxjs.org/next/llms.txt), **REQUIRED** before Lynx-specific work.

## Commands (pnpm)

- `pnpm dev`: start the dev server
- `pnpm build`: build `dist/main.lynx.bundle` (copied into the Android/iOS host apps)
- `pnpm typecheck`: TypeScript for app and tests
- `pnpm lint` / `pnpm check`: Biome lint (check / auto-fix)
- `pnpm test`: rstest in Node (`node:sqlite` stands in for the native SQLite module)

## Conventions

- Layering: screens → services → repositories → `database/client`. No SQL in components.
- HTTP method configuration lives only in `src/features/request/http-methods.ts`.
- Native modules (`PocketDatabase`, `PocketSecureStorage`, `PocketClipboard`) take string arguments and reply with one JSON string. Keep `src/lib/native-modules.ts`, `android/…/modules` and `ios/PocketHitAPI/Modules` in sync.
- Secrets never go to SQLite, history or logs.
- Schema changes: append a migration in `src/database/migrations.ts`; never edit a shipped one.
