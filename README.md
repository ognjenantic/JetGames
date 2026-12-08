# JetBet

An arcade cabinet in the style of a JetBrains IDE. A slot reel draws one of seven JetBrains products, a banner explains its mini game, and you play it against the clock (60 seconds, with more time earned through progress). The run ends with your score and a spot on the global leaderboard.

Everything runs in the browser, works on desktop and phones (touch controls for every game), and all sound and music is synthesized live with the Web Audio API — there are no audio files.

> The UI text and code comments are in Serbian (Latin script).

## The games

| Product | Mini game | What it's about |
|---|---|---|
| **CLion** | Malloc Tower | Stack memory blocks on the heap. Misaligned overhang is cut off as an allocation error (overflow, fragmentation); a block that misses the tower is a `SIGSEGV`. Full pages trigger page faults, later blocks get swapped out. |
| **IntelliJ IDEA** | Garbage Collector | Space Invaders on the heap: collect object generations before they reach the `OutOfMemoryError` line. Power-ups are GC concepts (Parallel GC, G1 Regions, ZGC, Stop-the-World, Full GC, `-Xmx`…), random events include NullPointerException dives and exception storms. |
| **PyCharm** | Python Snake | Eat packages to fill `requirements.txt`, avoid red version conflicts, don't hit the wall or your tail. |
| **WebStorm** | Web Stack Memory | A memory game pairing web technologies with a snippet from their file, highlighted like the IDE. Find Usages (`Alt+F7`) reveals a pair. |
| **Air** | Agent Chase | A maze chase: collect tasks while five AI agents (Codex, Gemini, GitHub Copilot, Claude, Junie) hunt your cursor, each with its own personality. A `429 Rate limit` token makes them flee. |
| **DataGrip** | Query Racer | Type SQL queries character by character in a console (case insensitive) and run them with `Ctrl+Enter`. JOINs, CTEs, window functions, transactions. |
| **Rider** | Inheritance Run | Drive through gates that build your vehicle's C# class hierarchy (Speed and Armor), then survive an endless course of exception walls by steering through the gaps. |

### The three-reel slot machine

Press `Space` / SPIN three times quickly in the menu to open a classic three-reel machine. It doesn't launch a game: every spin costs a bet from your local point balance, and three of a kind on the payline pays **bet × the product's multiplier** (WebStorm ×4 up to Air ×12, shown on the machine). Change the bet with the − / + buttons or `←` / `→`. Every finished game adds its score to the balance.

## Features

- Slot reel with anticipation, near misses, turbo stop and motion blur; quick game picker (gamepad icon) to jump straight into any game.
- Shared game shell: countdown, timer, score that pops exactly where points are earned, combo meter, FEVER mode, pause (`Esc`, button, or losing window focus), end splash.
- "Neon IDE" arcade layer on top of the JetBrains New UI Dark look, with a **Lite** effects mode for weaker devices and full `prefers-reduced-motion` support.
- Global leaderboard per game plus an overall ranking (Cloudflare Pages Functions + D1), cached locally so it still shows offline.
- QR code screen to continue on a phone.
- Fully responsive: portrait, landscape and small screens, with touch, swipe and on-screen keyboard support.

## Tech stack

- [React 19](https://react.dev) + [Vite](https://vite.dev), plain JavaScript (no TypeScript)
- [Tailwind CSS v4](https://tailwindcss.com) (theme lives in `src/index.css`, no `tailwind.config.js`)
- [Zustand](https://zustand.docs.pmnd.rs) for state, no router
- Canvas 2D for most games, DOM for the memory and SQL games
- Web Audio API for all music and sound effects
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/) + [D1](https://developers.cloudflare.com/d1/) for the leaderboard API

## Getting started

Requires a recent Node.js LTS and npm.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Without the API, everything works and the leaderboard simply shows as offline.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (proxies `/api` to the local API) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | ESLint (must pass) |
| `npm run dev:api` | Local leaderboard API: `wrangler pages dev dist` with a local D1 database on port 8788 (run `npm run build` first) |
| `npm run check:mobile` | Screenshots of the menu, slot machine, banner, every game, results and leaderboard in three phone sizes (390×844, 844×390, 360×640) with touch emulation, saved to `.mobile-shots/`. Needs the dev server running and a local Chrome (`CHROME_PATH`); `-- <productId>` captures a single game. |

### Environment variables

| Variable | Used by | Purpose |
|---|---|---|
| `VITE_SITE_URL` | build | Address the QR code points to. Defaults to the address the site was opened from (in development, your machine's LAN address so a phone on the same Wi-Fi can open the dev server). |
| `APP_URL` | `check:mobile` | App address (default `http://localhost:5173/`). |
| `CHROME_PATH` | `check:mobile` | Path to Chrome if it isn't in a standard location. |

Dev-only URL flags: `?slot=win` / `?slot=near` force a win or a near miss on the three-reel machine.

## Deployment

The site is deployed on Cloudflare Pages: build command `npm run build`, output directory `dist`. The leaderboard function in `functions/api/scores.js` needs a D1 database bound as `DB` in the Pages project settings; the `scores` table is created automatically on the first request. There is intentionally no `wrangler.toml` in the repo, so the project settings on Cloudflare are not overwritten.

The API (`GET /api/scores`, `POST /api/scores { gameId, nickname, score }`) validates the game, a per-game score ceiling and the nickname, and rate-limits submissions per IP (only a SHA-256 hash of the IP is stored).

## Project structure

```
src/
  app/store.js           app flow: menu -> banner -> game -> results (+ leaderboard, share)
  data/products.js       single source of truth for products: text, palette, logo, gameId
  games/registry.js      lazy game registry + game contract (rules, controls, scoring)
  games/<game>/          one game per folder (index.jsx, Summary.jsx, engine, renderer…)
  game-shell/            shared session, timer, score, popups, countdown, board frame, swipe
  features/
    slot/                slot reel and the three-reel machine
    wallet/              local point balance for the slot machine
    leaderboard/         leaderboard client store + rules shared with the API
    quick-play/          game picker
    graphics/            effects quality (full / lite)
    share/               QR code
  audio/                 Web Audio engine, synth, sequencer, tracks, sound effects
  screens/               one screen per app state
  ui/                    shared components (Button, Panel, ProductLogo, icons…)
functions/api/scores.js  Cloudflare Pages Function for the leaderboard
scripts/mobile-check.mjs headless Chrome phone screenshots (DevTools protocol, no packages)
```

### Adding a game

A game is a folder in `src/games/` whose default export is `Game({ session, product })`, registered in `games/registry.js` with its rules, keyboard and touch controls, and scoring style. The game only reports events to the session (`addScore`, `setCombo`, `popup`, `addTime`, `setSummary`, `end`…) and never draws the timer or score itself — the game shell does that, and also handles pause and the countdown. Every keyboard control needs a touch alternative, and the board must make good use of a portrait phone screen. See `CLAUDE.md` for the full contract and per-game details.

## Assets and trademarks

JetBrains product names and logos are trademarks of JetBrains s.r.o. and are taken from the official [JetBrains brand resources](https://www.jetbrains.com/company/brand/). AI agent logos in Agent Chase belong to their respective companies. The JetBrains Sans font files are expected in `public/fonts/` (`JetBrainsSans-Regular.woff2`, `-SemiBold.woff2`, `-Bold.woff2`); JetBrains Mono comes from `@fontsource-variable/jetbrains-mono`.
