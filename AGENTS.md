# Project rules
- Studio data (frames x layers) lives in in-memory canvases and autosaves to localStorage, so the Studio works offline without an account.
- Unit tests run with vitest (`./node_modules/.bin/vitest run`); keep pure logic (e.g. flood fill) in src/lib so it is testable.
