# Project rules
- Studio data (frames x layers) lives in in-memory canvases and autosaves to localStorage, so the Studio works offline without an account.
- Unit tests run with vitest (`./node_modules/.bin/vitest run`); keep pure logic (e.g. flood fill) in src/lib so it is testable.
- AI storyboard generation runs in the Lovable Cloud `generate-storyboard` function through `@lovable.dev/ai-gateway` so model credentials stay server-side; the browser calls it with `supabase.functions.invoke`.
- Keep the Studio's shared 20-layer limit in `src/lib/studioLayers.ts` so every layer-creation path uses the same tested rule.
