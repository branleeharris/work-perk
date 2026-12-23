# Work Perk

Coffee ordering page and live barista board.

- `docs/` is the site (GitHub Pages, no build step). Menu and flavors live in `docs/config.js` and `docs/index.html`.
- `api/` is the orders API, a Neon Function with a Postgres table behind it. Bundle with
  `npx esbuild api/index.mjs --bundle --minify --platform=node --target=node24 --format=esm --outfile=.build/index.mjs`.
  It also checks drinks and flavors, so menu changes need both.
- Reviews are saved on the order and stay off `docs/reviews.html` until approved from the board. The wait estimate is
  `MINUTES_PER_DRINK` in `docs/app.js`.
- The bar is open, paused, opening at a set time, or closed; all four are set from the status button on the board.
- `BOARD_KEY` and the push keys are secrets on the Neon Function. They are not in this repo.
