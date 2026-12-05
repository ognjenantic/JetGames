# JetBrains

Arkadni "kabinet" u JetBrains stilu: slot bubanj izvlači jedan od šest proizvoda (CLion, PyCharm, IntelliJ IDEA, WebStorm, Air, DataGrip), prikazuje se informativni banner, pa se igra mini igra tog proizvoda (najviše 60 s). Na kraju idu rezultat, leaderboard i kartica „Šta si naučio“.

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
  features/dev/             QuickMenu: brzo pokretanje igre, samo u dev modu
  features/leaderboard/     store (localStorage) + selektori
  screens/                  po jedan ekran za svako stanje toka
  ui/                       Button, Panel, Kbd, ProductLogo, ProductTheme
  audio/sfx.js              sintetisani zvuci (Web Audio), bez audio fajlova
```

### Ugovor mini igre

Default export foldera igre je komponenta `Game({ session, product })`.

- `session` je vanilla zustand store iz `game-shell/createGameSession.js`. Čita se sa `useStore(session, selector)` ili `session.getState()` unutar petlje.
- Igra javlja samo događaje: `addScore(points, label)`, `setCombo(n)`, `popup(text, tone)` (`tone`: `'accent'` ili `'danger'`; negativan `addScore` je automatski `'danger'`), `setSummary(summary)`, `end(reason, summary)`. Razlozi: `'timeout' | 'completed' | 'failed'`.
- `setSummary` igra zove usput, jer partiju na `timeout` završava `tick`, a ne igra; `end` bez summary-ja šalje poslednji postavljeni.
- Igra ne crta tajmer, skor ni iskakuće oznake; to radi `GameShell`. Glavni sat (`tick`) takođe pokreće `GameShell`.
- Igra sme da radi samo dok je `status === 'running'` (pre toga traje odbrojavanje 3-2-1). Status može biti i `'paused'`: pauzu (Esc, dugme u zaglavlju, gubitak fokusa prozora) vodi `GameShell`, tajmer tada stoji, a igra ne sme da reaguje na unos. Esc je rezervisan za pauzu i ne stiže do igre.
- `summary` su podaci specifični za igru koje prikazuje ekran sa rezultatom (npr. spisak pogođenih prečica).

### Tema

- Neutralne boje su tokeni u `@theme`: `ink` (pozadina), `panel`, `raised`, `line`, `fg`, `fg-muted`, `fg-unused`, `danger` (greške). Pozadina se zove `ink`, a ne `base`, jer bi se `text-base` sudario sa Tailwind klasom za veličinu fonta.
- Akcenat proizvoda postavlja `ProductTheme` preko CSS promenljivih. Koristiti `bg-accent`, `text-accent`, `border-accent`, `bg-accent-gradient`, `glow-accent`; nikad hex kodove proizvoda direktno u komponentama.
- Fontovi: `font-sans` (JetBrains Sans) za naslove i UI, `font-mono` (JetBrains Mono) za kod, prečice, skor i tajmer.
- Easing: `ease-out-soft` i `ease-overshoot`. Bez belih ekrana.
- Kontrole prate New UI Dark temu (vrednosti iz `expUI_dark.theme.json` u intellij-community): `line-strong` (Gray4, ivica panela/popup-a), `control` (Gray5, ivica dugmeta i polja), `primary`/`primary-hover`/`primary-pressed` (Blue6/7/5, default dugme i fokus), `selection` (Blue2, izabran red). Dugme je ravno, radijus 8, bez gradijenta i pomeranja na hover; `Button` ima `size` `md`/`lg`. Glavno (`primary`) dugme je u boji izvučenog proizvoda sa tamnim tekstom i sjajem (`glow-button`); `ghost` je obično IDE dugme. Toolbar ikonice: `IconButton` + `ui/icons.jsx`.
- `--accent*` su registrovane `@property` promenljive, pa promena proizvoda ide glatkim prelazom (klasa `product-theme` na `ProductTheme`). Kada bubanj stane, `onLand` odmah prebaci temu na pobednika, a banner dolazi posle ~1,3 s.

## Pravila dizajna

- Sve mora da izgleda kao JetBrains proizvod: tamna pozadina, zaobljeni paneli, tanke ivice, blagi glow u boji proizvoda, puno praznog prostora.
- Boje i logotipi se preuzimaju sa zvaničnih JetBrains brand resursa, ne pogađaju se.
- AI agenti u igri Agent Chase (Codex, Gemini, GitHub Copilot, Claude, Junie) prikazuju se sa logotipima iz `src/assets/agents/` (po izričitom zahtevu korisnika; logotipi su vlasništvo njihovih kompanija).
- Shortcut Hero: ne koristiti prečice koje browser ne dozvoljava da se presretnu (Ctrl+W, Ctrl+T, Ctrl+N).
- Slike i fontove ne preuzimati samostalno: navesti koji fajlovi trebaju i gde idu, korisnik ih dodaje.

## Trenutni status

Poslednje ažuriranje: 2026-12-05.

Urađeno:
- Kostur arhitekture i ceo tok ekrana, povezan od menija do leaderboarda.
- Zajednički okvir igre: sesija, tajmer bar, skor, combo, iskakuće oznake, odbrojavanje.
- Leaderboard store sa selektorima (top 10 po igri, ukupno, lični rekord, plasman).
- Tema, osnovne UI komponente, zvučni modul.
- Naslov u meniju je zvanični JetBrains logo (`src/assets/logos/jetbrains.svg`, preuzet sa resources.jetbrains.com; tekst prebačen iz crne u belu za tamnu pozadinu, ikonica nepromenjena).
- `SlotReel`: animirani bubanj (polako se vrti u mestu dok se čeka SPIN, pa trenutni zalet i dugo kočenje sa near-miss, nasumičan bounce (prebačaj ili podbačaj), motion blur, klik po ikoni, glow pobednika). Ishod se bira unapred, `onResult` se zove posle kratkog prikaza pobednika. Space/SPIN su blokirani dok se vrti; poštuje `prefers-reduced-motion`.
- Quick play meni levo od bubnja (samo `npm run dev`): klik na proizvod odmah pokreće njegovu igru, bez bubnja i bannera.
- Shortcut Hero (CLion): canvas staza u pravoj perspektivi (kao Guitar Hero): prečice su 3D tasteri koji izranjaju iz magle na horizontu i ubrzavaju ka liniji pogotka (76% visine). Boje iz gradijenta CLion logotipa (`product.colors`): ivice staze svetle i jačaju sa combo-om, taster u zoni pogotka postaje zeleno-plav sa glow-om, pogodak daje prsten na stazi, čestice C++ sintakse (`{}`, `;`, `::`...) i ocenu PERFECT/GREAT/GOOD. Sve je u vremenu (`hitTime`), ne u pikselima: put od horizonta do linije ~5.6 s na početku, najviše ~3.3 s; razmak 3.1 → 1.75 s. Prvih 18 s samo prečice sa najviše dva tastera. Prozor pogotka 0.55 s ranije / 0.4 s kasnije (Perfect ≤0.14, Great ≤0.28); tačna prečica još ranije je samo „Prerano“, bez kazne i bez gubitka combo-a. Pogrešna prečica −10 i resetuje combo. Combo množilac +0.5 na svakih 8, do x3 (tačkice desno od linije). Dvostruki Shift za Search Everywhere. Keymap macOS/Windows se bira prekidačem u statusnoj traci (podrazumevano po platformi, pamti se u localStorage); prečice koje browser ne pušta su izbačene (`shortcuts.js`). Logika u `engine.js`, crtanje u `render.js`. Summary: `perfect`, `great`, `good`, `missed`, `early`, `wrong`, `hits`, `maxCombo`, `accuracy`, `learned` (akcija, tasteri, broj pogodaka).
- Python Snake (PyCharm): canvas tabla 24x14, zmija u bojama Python logotipa (plava glava i prednja polovina, žuta zadnja, ljuspice, bele oči, jezik); telo je jedna kontinuirana putanja kroz centre polja sa zaobljenim krivinama (`snakePath` u `render.js`), uzorkovana po udaljenosti od glave, pa se boja, debljina i ljuspice kreću sa telom. Odziv: skretanje pritisnuto u prvih 35% koraka važi za taj korak (`LATE_TURN`), a pred zidom/repom zmija čeka 0.12 s (`GRACE`) pre sudara. Paketi su stilizovane kutije u boji paketa sa kratkom oznakom (`np`, `pd`, `dj`...), bez zvaničnih logotipa (`packages.js`). Pojedeni paket ide u `requirements.txt` panel desno (+100, combo množilac do x3 na svakih 5). Konflikt verzija (npr. `numpy<2`) se pojavljuje tek za već instaliran paket: crvena kutija, −50, zmija se skraćuje za 2, posle 7–10 s se seli. Zid ili rep: `end('failed')` posle kratkog prikaza sudara. Strelice ili WASD; brzina raste sa vremenom i dužinom. Logika u `engine.js`, crtanje u `render.js`. Summary: `packages`, `conflicts`, `conflictLog`, `maxCombo`, `maxLength`, `length`, `death`, `requirements`, `learned` (`ime==verzija`).
- Web Stack Memory (WebStorm): memorija gde je par tehnologija (stilizovana pločica sa skraćenicom, ime, kategorija) i isečak koda iz njenog fajla (tab sa imenom fajla, bojenje sintakse kao u IDE Dark temi). Podaci i mali tokenizer su u `stack.js` (14 tehnologija). Runde 6/8/10 parova (4x3, 4x4, 5x4); na početku runde kartice se okrenu na ~2 s („Indexing…“). Par +100 sa combo množiocem do x3 (na svaka 3 para), bonus za očišćenu tablu 150 + 50 po rundi; promašaj samo resetuje combo. Find Usages (Alt+F7 / ⌥F7 ili dugme u statusnoj traci, 3 puta po partiji) ističe par otvorene kartice, a tako nađen par vredi pola. Poleđina kartice je WebStorm logo. Logika u `engine.js`. Summary: `pairs`, `misses`, `rounds`, `findUsages`, `maxCombo`, `accuracy`, `learned` (ime, fajl, kod).
- Query Racer (DataGrip): kucanje SQL upita u konzoli (`console.sql` tab, brojevi redova, bojenje sintakse, zadatak kao `--` komentar koji se ne kuca). 10 upita u `queries.js` (JOIN/GROUP BY, INSERT, UPDATE, CREATE TABLE, DELETE, HAVING, CTE, window funkcija, LEFT JOIN, transakcija), redosled nasumičan. Kuca se tačno znak po znak; novi red je Enter (prikazan kao ↵), uvlačenje posle njega editor dodaje sam, a razmaci odmah posle Enter-a se ignorišu. Greška ne pomera kursor (crven kursor + poruka šta se očekuje) i resetuje niz. Gotov upit se izvršava sa Ctrl+Enter / ⌘+Enter, rezultat ide u Output panel. Poeni: 2 po znaku × množilac (+1 na svakih 40 tačnih zaredom, do x3), +100 po upitu, +50 ako je bez greške; svih 10 upita = `end('completed')`. Logika u `engine.js`. Summary: `queries`, `chars`, `errors`, `accuracy`, `wpm`, `maxStreak`, `learned` (zadatak, koncept, sql).
- Garbage Collector (IntelliJ IDEA): Space Invaders na heap-u, canvas sa fiksnim svetom 960x600 koji se skalira. Pixel art sprajtovi (`sprites.js`, dva frejma marša) u bojama gradijenta logotipa iz `product.colors`: `chip` memorijski čip sa pinovima-nožicama (Young Gen, from, 10), `cup` šolja Java kafe koja se puši (Old Gen, via, 20), `dimm` RAM modul sa zlatnim kontaktima iz kog curi kap (memory leak, to, 40, dva pogotka); pri uništenju se rasipaju bitovi 0/1. Kolektor je brod u gradijentu sa crnim JetBrains ekranom; Space/↑/W puca (drži za rafal), ←/→ ili A/D. Formacija 5x10 maršira i ubrzava kako se prazni; izuzeci (crveni cik-cak) gađaju igrača, mogu se oboriti hicem (`catch` +15). Bunkeri su blokovi memorije koji se krune. System.gc() tanjir: 100–300 i Parallel GC (dupli hitac, 7 s). 3 života, pogodak −100; formacija na crvenoj liniji ili 0 života: `end('failed')`. Očišćen talas: bonus, GC sweep i novi talas niže i brži. Combo do x3 (na 5 pogodaka), promašaj ga resetuje. Statusna traka: životi, Memory Indicator (heap), wave. Logika u `engine.js`, crtanje u `render.js` (zvezde, glow, krhotine). Summary: `shots`, `hits`, `accuracy`, `collected`, `byKind`, `caught`, `ufos`, `waves`, `wave`, `livesLost`, `maxCombo`, `death`, `learned` (GC pojmovi).
- Agent Chase (Air): Pac-Man lavirint 23x13 (3 lavirinta bez slepih ulica, smenjuju se po nivou); kursor skuplja zadatke, 5 AI agenata ga juri i puštaju se postepeno (3/6/15/25/35 s). Agenti biraju najkraći put samo deo vremena (`chase` 0.45–0.6), ostalo nasumično, i uvek su sporiji od igrača (3.9 polja/s + 0.3 po nivou, najviše 5.6; igrač 6.5). 3 života, udarac −75 i 3 s neranjivosti. Sve je u `index.jsx`.
- Pauza u igri: dugme u zaglavlju ili Esc otvara dijalog (Nastavi / Počni ispočetka / Izađi u meni); igra se pauzira i kad prozor izgubi fokus. Restart pravi novu sesiju (`run` u app store-u je `key` za `GameScreen`).
- Leaderboard se iz menija otvara ikonicom pehara u gornjem desnom uglu.
- Odziv i veličina ekrana (sve igre): `GameShell` i statusne trake imaju manje margine ispod `md`/`lg`, a sporedni podaci u statusnim trakama se tada sakrivaju. Shortcut Hero ocenjuje pritisak po `event.timeStamp` (ne po poslednjem frejmu). Web Stack Memory okreće karticu na `pointerdown`, a sadržaj kartice se skalira container jedinicama (`cqmin`). Query Racer: font editora prati prostor (`cqi`/`cqh`), a kucanje posle izvršavanja odmah otvara sledeći upit. Garbage Collector: tap pucanja se pamti 0.15 s (`FIRE_BUFFER`), kod oba pravca važi poslednji pritisnut. Agent Chase: skretanje do 0.3 polja posle raskršća važi za njega (`LATE_TURN`), HUD se skalira sa tablom. Python Snake: panel `requirements.txt` je sakriven ispod `md`.
- Leaderboard po igrama: `LeaderboardScreen` ima tabove u stilu IDE editor tabova (podvučen aktivni tab, ime proizvoda): Ukupno + po jedna lista za svaku igru, tema menja akcenat po proizvodu, trenutni nadimak je istaknut. `ResultsScreen` ima unos nadimka + „Sačuvaj“ (`submitScore` u listu te igre), plasman i poruku „Novi lični rekord“.

- `fact` (banner) i `tip` (kartica „Šta si naučio“) za svih šest proizvoda u `data/products.js`, provereni na zvaničnim JetBrains stranicama i blogu. Savet je vezan za igru tog proizvoda (npr. Find Action za Shortcut Hero, Memory tab za Garbage Collector).

Placeholderi (rade, ali nisu prava implementacija):
- `BannerScreen`, `ResultsScreen`, `LeaderboardScreen`: osnovni raspored, bez završnog dizajna. Nedostaju prikaz `result.summary` (npr. naučene prečice iz Shortcut Hero-a) i animacija novog rekorda.

Čeka se od korisnika:
- JetBrains Sans u `public/fonts/`: `JetBrainsSans-Regular.woff2`, `-SemiBold.woff2`, `-Bold.woff2`.

Poznate privremene vrednosti:
- `colors` u `data/products.js` su približne (Air je nagađanje; DataGrip je preuzet iz `datagrip.svg`); zameniti hex kodovima iz zvaničnih SVG logotipa.
- `public/favicon.svg` je i dalje Vite-ov.

Plan: funkcionalnosti se rade deo po deo (slot bubanj, banner, pa pojedinačne igre, rezultati i leaderboard). Posle svakog dela ažurirati ovaj odeljak.
