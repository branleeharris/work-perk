# Work Perk

Coffee ordering page and live barista board.

- `docs/` is the site (GitHub Pages, no build step). Menu and flavors live in `docs/config.js` and `docs/index.html`.
- `api/` is the orders API, a Neon Function with a Postgres table behind it. Bundle with
  `npx esbuild api/index.mjs --bundle --minify --platform=node --target=node24 --format=esm --outfile=.build/index.mjs`.
  It also checks drinks and flavors, so menu changes need both.
- `BOARD_KEY` and the push keys are secrets on the Neon Function. They are not in this repo.
