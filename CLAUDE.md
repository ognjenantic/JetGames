# JetBet

Arkadni "kabinet" u JetBrains stilu: slot bubanj izvlači jedan od pet proizvoda (CLion, PyCharm, IntelliJ IDEA, WebStorm, Air), prikazuje se informativni banner, pa se igra mini igra tog proizvoda (najviše 60 s). Na kraju idu rezultat, leaderboard i kartica „Šta si naučio“.

UI tekstovi i komentari u kodu su na srpskom (latinica).

## Komande

- `npm run dev` — razvojni server
- `npm run build` — produkcioni build
- `npm run lint` — ESLint (mora da prolazi pre završetka zadatka)

Testova za sada nema.

## Stack

React 19 + Vite, JavaScript (bez TypeScript-a), Tailwind v4 (`@tailwindcss/vite`, tema je u `src/index.css`, nema `tailwind.config.js`), Zustand za stanje. Bez rutera.

## Arhitektura

```
src/
  app/store.js              tok aplikacije: menu -> banner -> game -> results (+ leaderboard)
  data/products.js          jedini izvor istine za proizvode: tekstovi, paleta, logo, gameId
  games/registry.js         registar igara (lazy) + ugovor igre
  games/<igra>/index.jsx    jedna igra po folderu
  game-shell/               zajedničko za sve igre: sesija, tajmer, skor, oznake, odbrojavanje
  features/slot/            SlotReel + pickProduct (isti IDE ne može dva puta zaredom)
  features/leaderboard/     store (localStorage) + selektori
  screens/                  po jedan ekran za svako stanje toka
  ui/                       Button, Panel, Kbd, ProductLogo, ProductTheme
  audio/sfx.js              sintetisani zvuci (Web Audio), bez audio fajlova
```

### Ugovor mini igre

Default export foldera igre je komponenta `Game({ session, product })`.

- `session` je vanilla zustand store iz `game-shell/createGameSession.js`. Čita se sa `useStore(session, selector)` ili `session.getState()` unutar petlje.
- Igra javlja samo događaje: `addScore(points, label)`, `setCombo(n)`, `popup(text)`, `end(reason, summary)`. Razlozi: `'timeout' | 'completed' | 'failed'`.
- Igra ne crta tajmer, skor ni iskakuće oznake; to radi `GameShell`. Glavni sat (`tick`) takođe pokreće `GameShell`.
- Igra sme da radi samo dok je `status === 'running'` (pre toga traje odbrojavanje 3-2-1).
- `summary` su podaci specifični za igru koje prikazuje ekran sa rezultatom (npr. spisak pogođenih prečica).

### Tema

- Neutralne boje su tokeni u `@theme`: `ink` (pozadina), `panel`, `raised`, `line`, `fg`, `fg-muted`, `fg-unused`. Pozadina se zove `ink`, a ne `base`, jer bi se `text-base` sudario sa Tailwind klasom za veličinu fonta.
- Akcenat proizvoda postavlja `ProductTheme` preko CSS promenljivih. Koristiti `bg-accent`, `text-accent`, `border-accent`, `bg-accent-gradient`, `glow-accent`; nikad hex kodove proizvoda direktno u komponentama.
- Fontovi: `font-sans` (JetBrains Sans) za naslove i UI, `font-mono` (JetBrains Mono) za kod, prečice, skor i tajmer.
- Easing: `ease-out-soft` i `ease-overshoot`. Bez belih ekrana.

## Pravila dizajna

- Sve mora da izgleda kao JetBrains proizvod: tamna pozadina, zaobljeni paneli, tanke ivice, blagi glow u boji proizvoda, puno praznog prostora.
- Boje i logotipi se preuzimaju sa zvaničnih JetBrains brand resursa, ne pogađaju se.
- AI agenti u igri Agent Chase (Codex, Gemini, GitHub Copilot, Claude, Junie) prikazuju se stilizovano, bojom i imenom, bez zvaničnih logotipa drugih kompanija.
- Shortcut Hero: ne koristiti prečice koje browser ne dozvoljava da se presretnu (Ctrl+W, Ctrl+T, Ctrl+N).
- Slike i fontove ne preuzimati samostalno: navesti koji fajlovi trebaju i gde idu, korisnik ih dodaje.

## Trenutni status

Poslednje ažuriranje: 2026-12-05.

Urađeno:
- Kostur arhitekture i ceo tok ekrana, povezan od menija do leaderboarda.
- Zajednički okvir igre: sesija, tajmer bar, skor, combo, iskakuće oznake, odbrojavanje.
- Leaderboard store sa selektorima (top 10 po igri, ukupno, lični rekord, plasman).
- Tema, osnovne UI komponente, zvučni modul.
- `SlotReel`: animirani bubanj (anticipacija, zalet, kočenje sa near-miss, bounce, motion blur, klik po ikoni, glow pobednika). Ishod se bira unapred, `onResult` se zove posle kratkog prikaza pobednika. Space/SPIN su blokirani dok se vrti; poštuje `prefers-reduced-motion`.

Placeholderi (rade, ali nisu prava implementacija):
- Svih pet igara: `GamePlaceholder` sa dugmadima „+100“ i „Završi“.
- `BannerScreen`, `ResultsScreen`, `LeaderboardScreen`: osnovni raspored, bez završnog dizajna. Nedostaju unos nadimka, slanje rezultata, lični rekord, plasman, animacija novog rekorda i tabovi po igrama.

Čeka se od korisnika:
- Logotipi u `src/assets/logos/`: `clion.svg`, `pycharm.svg`, `intellij-idea.svg`, `webstorm.svg`, `air.svg`.
- JetBrains Sans u `public/fonts/`: `JetBrainsSans-Regular.woff2`, `-SemiBold.woff2`, `-Bold.woff2`.

Poznate privremene vrednosti:
- `colors` u `data/products.js` su približne (Air je nagađanje); zameniti hex kodovima iz zvaničnih SVG logotipa.
- `fact` i `tip` za svaki proizvod su `TODO`.
- `public/favicon.svg` je i dalje Vite-ov.

Plan: funkcionalnosti se rade deo po deo (slot bubanj, banner, pa pojedinačne igre, rezultati i leaderboard). Posle svakog dela ažurirati ovaj odeljak.
