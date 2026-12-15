# Lemon Ledger: project rules

A lemonade-stand simulator shipped as a single `index.html`, published with GitHub Pages from `main`.

## Rules

- **Keep `index.html` standalone.** All HTML, CSS and JS stay inline in that one file. No frameworks, build tooling, CDN links, web fonts, external assets or runtime dependencies. It must work when opened from disk with no network.
- **Keep constants in one config block.** Every balance number lives in `CONFIG` at the top of `<script id="sim-core">`. Don't put magic numbers in the formulas or the UI; read them from `CONFIG`.
- **Keep `sim-core` pure.** The `Sim` functions take state, `rng` and `config`, return new state, and never touch the DOM or `localStorage`. All randomness goes through the `rng` argument: only `Sim.makeRng()` with no seed may fall back to `Math.random`. The UI script does rendering and storage only. `tests/simulate.js` evaluates the `sim-core` block on its own, so it must not reference anything defined in the UI script.
- **Run `node tests/simulate.js` after changing balance** (anything in `CONFIG` or the `Sim` formulas). All checks must PASS. Report the before/after numbers in the commit message.
- The Windows exe (`desktop/`) only wraps `index.html`; never move game logic into it. Rebuild with `desktop/build.ps1` and keep `dist/` out of git.
- Dev-only tools (Playwright and similar) stay outside the repo or in ignored folders. Never add them to the shipped game, and don't commit `node_modules/` or `package.json` for them.

## Checks before committing

- `node tests/simulate.js` prints the report and all checks PASS.
- The game plays a full 30 days with no console errors at 375px and 1280px widths.
- The game works by keyboard alone: focus stays on the pressed control and moves to the new heading on screen changes.

## Git

- Small, focused commits with clear messages. Never force-push or rewrite pushed history.
