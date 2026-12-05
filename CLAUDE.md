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
  game-shell/               zajedničko za sve igre: sesija, tajmer, skor, oznake, odbrojavanje; okvir table (`BoardFrame`: neon, FEVER, efekti) i natpis kraja (`EndSplash`)
  features/slot/            SlotReel + pickProduct (isti IDE ne može dva puta zaredom)
  features/dev/             QuickMenu: brzo pokretanje igre, samo u dev modu
  features/leaderboard/     store (localStorage) + selektori
  screens/                  po jedan ekran za svako stanje toka
  ui/                       Button, Panel, Kbd, ProductLogo, ProductTheme, ArcadeBackdrop, Burst
  audio/                    sav zvuk se sintetiše (Web Audio), bez audio fajlova:
    engine.js               graf (muzika/efekti/master + kompresor, reverb, delay), otključavanje, podešavanja
    synth.js                tone() i noise(): gradivni blokovi
    music.js + tracks.js    sekvencer i trake (lobby + po jedna za svaku igru, ključ je gameId)
    sfx.js                  katalog efekata, `sfx.play(name, options)`
    useSoundtrack.js        bira traku po ekranu (koristi App)
```

### Ugovor mini igre

Default export foldera igre je komponenta `Game({ session, product })`.

- `session` je vanilla zustand store iz `game-shell/createGameSession.js`. Čita se sa `useStore(session, selector)` ili `session.getState()` unutar petlje.
- Igra javlja samo događaje: `addScore(points, label)`, `setCombo(n)`, `popup(text, tone)` (`tone`: `'accent'` ili `'danger'`; negativan `addScore` je automatski `'danger'`), `setSummary(summary)`, `end(reason, summary)`. Razlozi: `'timeout' | 'completed' | 'failed'`.
- `setSummary` igra zove usput, jer partiju na `timeout` završava `tick`, a ne igra; `end` bez summary-ja šalje poslednji postavljeni.
- Igra ne crta tajmer, skor ni iskakuće oznake; to radi `GameShell`. Glavni sat (`tick`) takođe pokreće `GameShell`.
- Igra sme da radi samo dok je `status === 'running'` (pre toga traje odbrojavanje 3-2-1). Status može biti i `'paused'`: pauzu (Esc, dugme u zaglavlju, gubitak fokusa prozora) vodi `GameShell`, tajmer tada stoji, a igra ne sme da reaguje na unos. Esc je rezervisan za pauzu i ne stiže do igre.
- `summary` su podaci specifični za igru koje prikazuje ekran sa rezultatom (npr. spisak pogođenih prečica).
- Efekti table (opciono): `fx(kind, { tone, strength })`, `kind` je `'shake'` (udarac + crvena ivica), `'edge'` (sjaj ivice) ili `'flash'` (bljesak). Sesija ih već zove sama: negativan `addScore` → `shake`, `addScore` ≥ 100 → `edge`, `announce` → `flash`; igra ih zove samo za svoje posebne momente. Crta ih `BoardFrame`.

### Tema

- Neutralne boje su tokeni u `@theme`: `ink` (pozadina), `panel`, `raised`, `line`, `fg`, `fg-muted`, `fg-unused`, `danger` (greške). Pozadina se zove `ink`, a ne `base`, jer bi se `text-base` sudario sa Tailwind klasom za veličinu fonta.
- Akcenat proizvoda postavlja `ProductTheme` preko CSS promenljivih. Koristiti `bg-accent`, `text-accent`, `border-accent`, `bg-accent-gradient`, `glow-accent`; nikad hex kodove proizvoda direktno u komponentama.
- Fontovi: `font-sans` (JetBrains Sans) za naslove i UI, `font-mono` (JetBrains Mono) za kod, prečice, skor i tajmer.
- Easing: `ease-out-soft` i `ease-overshoot`. Bez belih ekrana.
- Kontrole prate New UI Dark temu (vrednosti iz `expUI_dark.theme.json` u intellij-community): `line-strong` (Gray4, ivica panela/popup-a), `control` (Gray5, ivica dugmeta i polja), `primary`/`primary-hover`/`primary-pressed` (Blue6/7/5, default dugme i fokus), `selection` (Blue2, izabran red). Dugme je ravno, radijus 8, bez gradijenta i pomeranja na hover; `Button` ima `size` `md`/`lg`. Glavno (`primary`) dugme je u boji izvučenog proizvoda sa tamnim tekstom i sjajem (`glow-button`); `ghost` je obično IDE dugme. Toolbar ikonice: `IconButton` + `ui/icons.jsx`.
- `--accent*` su registrovane `@property` promenljive, pa promena proizvoda ide glatkim prelazom (klasa `product-theme` na `ProductTheme`). Kada bubanj stane, `onLand` odmah prebaci temu na pobednika, a banner dolazi posle ~1,3 s.
- Neon IDE (arkadni sloj preko IDE izgleda, sve u `index.css`, boje samo iz `--accent*`): `neon-frame` (rotirajuća conic ivica, element mora biti `relative`; jačina preko `--neon-heat` 0..1, `neon-fever` za FEVER), `Panel neon`; `ArcadeBackdrop` (aurora, neon horizont, mreža poda, `.crt` scanline; `dim` u igri); `screen-flash`, `shockwave`, `arcade-text`, `blink-arcade`, `glitch-in`, `btn-shine` (na svakom `primary` dugmetu), `Burst` (prstenovi + iskre). Novi efekti moraju imati gašenje u `prefers-reduced-motion` bloku na kraju `index.css`.
- Kvalitet efekata (`features/graphics/store.js`, `quality` `'high'`/`'lite'`, localStorage `jetbrains-graphics`; prvi put `lite` ako uređaj ima ≤ 4 jezgra ili ≤ 4 GB RAM-a): `lite` stavlja klasu `gfx-lite` na koren aplikacije, a blok `.gfx-lite` na kraju `index.css` vraća mirnu staru pozadinu i gasi CRT, auroru, pod, ivice koje kruže, odsjaje, bljeskove, iskre i `backdrop-blur`. Svaki novi skup efekat mora dobiti i pravilo u tom bloku. Prekidač `ui/GraphicsToggle.jsx` („Efekti: Puni / Lagani“) je dole desno na svim ekranima osim igre; u igri je u dijalogu pauze.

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
- Arkadni skor: oznake iskaču razbacane po sredini table ili tačno na mestu događaja (`at` u koordinatama prozora), sa udarcem, sjajem i iskrama za +100 i više; greške su crvene i tresu se. Skor je na sredini zaglavlja: odvrće se, „udari“ na svaku promenu (`scoreEvent`), ispod je rekord igre (`Hi`, iz leaderboarda) ili „Novi rekord“; desno je combo metar. Velika najava preko table: `announce(title, sub)`. Preostale sekunde su desno, poslednjih 10 crvene. Stilovi u `index.css` (`.score-popup-*`, `.score-main`, `.combo-badge`, `.announcement`), poštuje `prefers-reduced-motion`.
- Skor po igri: `scoring` u `registry.js` (natpis combo-a, broj koraka, format, stil oznaka), igra šalje metar kroz `setCombo(combo, { multiplier, progress | timer })`.
  - Shortcut Hero: „Streak“ (8 tačkica do sledećeg množioca), poeni iskaču iznad linije pogotka u stilu ocene (PERFECT zlatan), najava na svakih 25 zaredom i na novi množilac, javlja se prekinut niz od 10+.
  - Garbage Collector: „Chain“ (5 tačkica), skor na 6 cifara (`Score<1>`), retro pikselizovane oznake na mestu pogotka, „Chain x1.5“ na novi množilac, najava „Wave N očišćen“.
  - Python Snake: „pip install“ (5 tačkica), oznaka nad pojedenim paketom (`ime==verzija`), najava novog množioca, oznaka `len(python) == N` na svakih 10 dužine (samo novi rekord dužine).
  - Web Stack Memory: „Parovi“ (3 tačkice), oznaka nad otvorenom karticom; runda bez promašaja daje +200 (`FLAWLESS_BONUS`, `flawless` u summary-ju) i najavu „Bez greške“.
  - Query Racer: „Flow“ (traka do 40 znakova), najava „Flow xN“, oznaka u stilu konzole za izvršen upit, javlja se prekid niza od 20+.
  - Agent Chase: „Chain“ sa trakom koja ističe: ako 1,5 s (`CHAIN_WINDOW`) nema novog zadatka, lanac se gasi; množilac +1 na svakih 10, oznake nad kursorom.
- Leaderboard store sa selektorima (top 10 po igri, ukupno, lični rekord, plasman).
- Tema, osnovne UI komponente.
- Zvuk i muzika (`src/audio/`), sve sintetisano:
  - Muzika: step sekvencer sa rasporedom unapred na satu AudioContext-a. Trake u `tracks.js` su zapis (tempo, tonalitet, akordi po taktu, slojevi kao šabloni od 16 znakova); svaki sloj ima `min`/`max` intenzitet i `urgent`. Meni/leaderboard: `lobby` (intenzitet 1; dok se bubanj vrti 2, ulaze bubnjevi). Banner, igra i rezultat sviraju traku igre: banner, odbrojavanje i rezultat mirnu verziju (0, na rezultatu posle 1,8 s), igra 1, aktivan combo množilac 2 (melodija), poslednjih 10 s `urgent` (tempo +6%, brze činele), pauza prigušeno (lowpass), kraj partije „gašenje“ (filter se zatvara). Karakter po igri: CLion synthwave četiri na pod, PyCharm chiptune, IntelliJ tamni svemir (bas je marš formacije), WebStorm lo-fi sa swingom, DataGrip minimal techno, Air brzi arpeđo potere.
  - Efekti: `sfx.play(name, options)`. Tonski efekti koriste `note(step)`, pentatoniku u tonalitetu trake koja svira, pa se uklapaju u muziku; uzastopni pogoci se penju (`step` = combo). `GAPS` ograničava brzu paljbu.
  - Okvir igre (`game-shell/useGameAudio.js`) za sve igre: pauza/nastavak, tik poslednjih 10 s, `multiplier` kad combo množilac poraste, zvuk kraja po razlogu (`timeup`/`complete`/`gameover`). Igre javljaju samo svoje događaje (npr. Snake `eat`/`conflict`/`crash`, Memory `flip`/`match`/`deal`/`usages`, Query Racer `type`/`enter`/`ready`/`execute`, GC `shoot`/`march`/`explode`/`ufo`..., Agent Chase `pickup`/`spawn`/`chase`/`retreat`).
  - UI: `Button`/`IconButton` imaju hover i klik zvuk (`sound={null}` kada akcija ima svoj zvuk), tabovi, najave (`announce`), nabrajanje skora (`tally`), čuvanje/rekord, kucanje nadimka.
  - Prekidači muzike i efekata (`ui/AudioControls.jsx`): meni i zaglavlje igre pored ostalih ikonica, dijalog pauze, ostali ekrani gore desno. Pamte se u localStorage (`jetbrains.audio`).
  - Zvuk kreće tek posle prve interakcije (pravilo browsera); kontekst se suspenduje kada je tab sakriven. Nivoi su izmereni: muzika u igri ~−28 dB RMS, efekti pogotka ~10 dB iznad nje.
- Naslov u meniju je zvanični JetBrains logo (`src/assets/logos/jetbrains.svg`, preuzet sa resources.jetbrains.com; tekst prebačen iz crne u belu za tamnu pozadinu, ikonica nepromenjena).
- `SlotReel`: animirani bubanj (polako se vrti u mestu dok se čeka SPIN, pa trenutni zalet i dugo kočenje sa near-miss, nasumičan bounce (prebačaj ili podbačaj), motion blur, klik po ikoni, glow pobednika). Ishod se bira unapred, `onResult` se zove posle kratkog prikaza pobednika. Space ili SPIN dok se vrti je turbo spin: brzo kočenje do izvučenog proizvoda, sa zvukom `turbo` (motor zaurla, triler, udarac). Poštuje `prefers-reduced-motion`.
- Quick play meni levo od bubnja (samo `npm run dev`): klik na proizvod odmah pokreće njegovu igru, bez bubnja i bannera.
- Shortcut Hero (CLion): canvas staza u pravoj perspektivi (kao Guitar Hero): prečice su 3D tasteri koji izranjaju iz magle na horizontu i ubrzavaju ka liniji pogotka (76% visine). Boje iz gradijenta CLion logotipa (`product.colors`): ivice staze svetle i jačaju sa combo-om, taster u zoni pogotka postaje zeleno-plav sa glow-om, pogodak daje prsten na stazi, čestice C++ sintakse (`{}`, `;`, `::`...) i ocenu PERFECT/GREAT/GOOD. Sve je u vremenu (`hitTime`), ne u pikselima: put od horizonta do linije ~5.6 s na početku, najviše ~3.3 s; razmak 3.1 → 1.75 s. Prvih 18 s samo prečice sa najviše dva tastera. Prozor pogotka 0.55 s ranije / 0.4 s kasnije (Perfect ≤0.14, Great ≤0.28); tačna prečica još ranije je samo „Prerano“, bez kazne i bez gubitka combo-a. Pogrešna prečica −10 i resetuje combo. Combo množilac +0.5 na svakih 8, do x3 (tačkice desno od linije). Dvostruki Shift za Search Everywhere. Keymap macOS/Windows se bira prekidačem u statusnoj traci (podrazumevano po platformi, pamti se u localStorage); prečice koje browser ne pušta su izbačene (`shortcuts.js`). Logika u `engine.js`, crtanje u `render.js`. Summary: `perfect`, `great`, `good`, `missed`, `early`, `wrong`, `hits`, `maxCombo`, `accuracy`, `learned` (akcija, tasteri, broj pogodaka).
- Python Snake (PyCharm): canvas tabla 24x14, zmija u bojama Python logotipa (plava glava i prednja polovina, žuta zadnja, ljuspice, bele oči, jezik); telo je jedna kontinuirana putanja kroz centre polja sa zaobljenim krivinama (`snakePath` u `render.js`), uzorkovana po udaljenosti od glave, pa se boja, debljina i ljuspice kreću sa telom. Odziv: skretanje pritisnuto u prvih 35% koraka važi za taj korak (`LATE_TURN`), a pred zidom/repom zmija čeka 0.12 s (`GRACE`) pre sudara. Paketi su stilizovane kutije u boji paketa sa kratkom oznakom (`np`, `pd`, `dj`...), bez zvaničnih logotipa (`packages.js`). Pojedeni paket ide u `requirements.txt` panel desno (+100, combo množilac do x3 na svakih 5). Konflikt verzija (npr. `numpy<2`) se pojavljuje tek za već instaliran paket: crvena kutija, −50, zmija se skraćuje za 2, posle 7–10 s se seli. Zid ili rep: `end('failed')` posle kratkog prikaza sudara. Strelice ili WASD; brzina raste sa vremenom i dužinom. Logika u `engine.js`, crtanje u `render.js`. Summary: `packages`, `conflicts`, `conflictLog`, `maxCombo`, `maxLength`, `length`, `death`, `requirements`, `learned` (`ime==verzija`).
- Web Stack Memory (WebStorm): memorija gde je par tehnologija (stilizovana pločica sa skraćenicom, ime, kategorija) i isečak koda iz njenog fajla (tab sa imenom fajla, bojenje sintakse kao u IDE Dark temi). Podaci i mali tokenizer su u `stack.js` (14 tehnologija). Runde 6/8/10 parova (4x3, 4x4, 5x4); na početku runde kartice se okrenu na ~3,2–4 s („Indexing…“, 2 s + 0,2 s po paru). Par +100 sa combo množiocem do x3 (na svaka 3 para), bonus za očišćenu tablu 150 + 50 po rundi; promašaj samo resetuje combo. Find Usages (Alt+F7 / ⌥F7 ili dugme u statusnoj traci, 3 puta po partiji) ističe par otvorene kartice, a tako nađen par vredi pola. Poleđina kartice je WebStorm logo. Logika u `engine.js`. Summary: `pairs`, `misses`, `rounds`, `findUsages`, `maxCombo`, `accuracy`, `learned` (ime, fajl, kod).
- Query Racer (DataGrip): kucanje SQL upita u konzoli (`console.sql` tab, brojevi redova, bojenje sintakse, zadatak kao `--` komentar koji se ne kuca). 10 upita u `queries.js` (JOIN/GROUP BY, INSERT, UPDATE, CREATE TABLE, DELETE, HAVING, CTE, window funkcija, LEFT JOIN, transakcija), redosled nasumičan. Kuca se tačno znak po znak; novi red je Enter (prikazan kao ↵), uvlačenje posle njega editor dodaje sam, a razmaci odmah posle Enter-a se ignorišu. Greška ne pomera kursor (crven kursor + poruka šta se očekuje) i resetuje niz. Gotov upit se izvršava sa Ctrl+Enter / ⌘+Enter, rezultat ide u Output panel. Poeni: 2 po znaku × množilac (+1 na svakih 40 tačnih zaredom, do x3), +100 po upitu, +50 ako je bez greške; svih 10 upita = `end('completed')`. Logika u `engine.js`. Summary: `queries`, `chars`, `errors`, `accuracy`, `wpm`, `maxStreak`, `learned` (zadatak, koncept, sql).
- Garbage Collector (IntelliJ IDEA): Space Invaders na heap-u, canvas sa fiksnim svetom 960x600 koji se skalira. Pixel art sprajtovi (`sprites.js`, dva frejma marša) u bojama gradijenta logotipa iz `product.colors`: `chip` memorijski čip sa pinovima-nožicama (Young Gen, from, 10), `cup` šolja Java kafe koja se puši (Old Gen, via, 20), `dimm` RAM modul sa zlatnim kontaktima iz kog curi kap (memory leak, to, 40, dva pogotka); pri uništenju se rasipaju bitovi 0/1. Kolektor je brod u gradijentu sa crnim JetBrains ekranom; Space/↑/W puca (drži za rafal), ←/→ ili A/D. Formacija 5x10 maršira i ubrzava kako se prazni; izuzeci (crveni cik-cak) gađaju igrača, mogu se oboriti hicem (`catch` +15). Bunkeri su blokovi memorije koji se krune. System.gc() tanjir: 100–300 i Parallel GC (dupli hitac, 7 s). 3 života, pogodak −100; formacija na crvenoj liniji ili 0 života: `end('failed')`. Očišćen talas: bonus, GC sweep i novi talas niže i brži. Combo do x3 (na 5 pogodaka), promašaj ga resetuje. Power-upi (`POWERS` u `engine.js`): kapsule ispadaju iz objekata (9%, ronilac 30%, zlatni uvek), kupe se brodom: Parallel GC (dupli brzi hitac, i od tanjira), G1 Regions (lepeza od 3 hica), ZGC (hici probijaju objekte i bunkere), Stop-the-World (sve osim broda stoji 3.5 s), SoftReference (štit za jedan pogodak), Full GC (briše najniži red i sve izuzetke), -Xmx (+1 život). Nasumični događaji (`EVENTS`, prvi posle 6–8 s, pa na 8.5–11.5 s, bez ponavljanja zaredom, najava na sredini polja): NullPointerException (ronioci se obrušavaju na brod, ×2 poena, pa se vraćaju u formaciju), Exception storm (4.5 s kiše izuzetaka sa crvenom najavom 0.75 s), HotSpot (3 zlatna objekta ×5 + kapsula), Allocation spike (novi red čipova iznad formacije, samo ako ima mesta), JIT warmup (dve kapsule sa vrha). Posle 20 s povremeno roni i po jedan objekat. Statusna traka: životi, Memory Indicator (heap), aktivni power-upi sa preostalim sekundama, wave. Logika u `engine.js`, crtanje u `render.js` (zvezde, glow, krhotine). Summary: `shots`, `hits`, `accuracy`, `collected`, `byKind`, `caught`, `ufos`, `waves`, `wave`, `livesLost`, `maxCombo`, `dives`, `golden`, `powerups`, `events`, `death`, `learned` (GC pojmovi, uključujući pokupljene power-upe).
- Agent Chase (Air): Pac-Man lavirint 23x13 (3 lavirinta bez slepih ulica, smenjuju se po nivou); kursor skuplja zadatke, 5 AI agenata ga juri i puštaju se postepeno (3/6/15/25/35 s). Svaki agent ima svoju ličnost kao duhovi u Pac-Man-u (`brain`): Codex juri direktno, Gemini cilja 4 polja ispred kursora, Copilot pravi klešta sa Codex-om, Claude juri izdaleka a izbliza (≤7 polja) se povlači u ugao, Junie čuva zadatak najbliži igraču. Faze povlačenja u uglove i jurnjave se smenjuju (`MODE_SCHEDULE`: 5/15/5/15/4 s, pa samo jurnjava); pri promeni se agenti okrenu nazad, a u povlačenju slabije sijaju i HUD piše „Agenti se povlače“. Cilj prate 75–85% vremena (`focus`), ostalo nasumično, i uvek su sporiji od igrača (3.9 polja/s + 0.3 po nivou, najviše 5.6; igrač 6.5). 3 života, udarac −75 i 3 s neranjivosti. Power pellet je „429 Rate limit“ (`POWER_SPOTS`, 4 tokena po lavirintu, nisu potrebni za kraj nivoa): +50, pušteni agenti se okrenu, uspore na 55% i beže od igrača (`frightened`, plave pločice sa „429“, trepću poslednje 2 s), traje 7 s − 1 po nivou (najmanje 4), faze stoje dok traje. Uhvaćen agent daje 100/200/400/800/1600 i kao obris sa očima se vraća u kućicu (`eaten`), pa posle 1 s ponovo juri. Sve je u `index.jsx`. Summary: `tasks`, `levels`, `hits`, `powerups`, `caught`.
- Pauza u igri: dugme u zaglavlju ili Esc otvara dijalog (Nastavi / Počni ispočetka / Izađi u meni); igra se pauzira i kad prozor izgubi fokus. Restart pravi novu sesiju (`run` u app store-u je `key` za `GameScreen`).
- Leaderboard se iz menija otvara ikonicom pehara u gornjem desnom uglu.
- Odziv i veličina ekrana (sve igre): `GameShell` i statusne trake imaju manje margine ispod `md`/`lg`, a sporedni podaci u statusnim trakama se tada sakrivaju. Shortcut Hero ocenjuje pritisak po `event.timeStamp` (ne po poslednjem frejmu). Web Stack Memory okreće karticu na `pointerdown`, a sadržaj kartice se skalira container jedinicama (`cqmin`). Query Racer: font editora prati prostor (`cqi`/`cqh`), a kucanje posle izvršavanja odmah otvara sledeći upit. Garbage Collector: tap pucanja se pamti 0.15 s (`FIRE_BUFFER`), kod oba pravca važi poslednji pritisnut. Agent Chase: skretanje do 0.3 polja posle raskršća važi za njega (`LATE_TURN`), HUD se skalira sa tablom. Python Snake: panel `requirements.txt` je sakriven ispod `md`.
- `ResultsScreen` (završni dizajn): dve kolone (jedna ispod `lg`). Levo: logo i naziv igre, oznaka razloga kraja (`timeout`/`completed`/`failed`), skor koji nabraja do konačne vrednosti (`useCountUp`), plasman i lični rekord za uneti nadimak, unos nadimka (autofokus, Enter čuva), dugmad (spin ponovo je retry ikonica, `RetryIcon`). Novi lični rekord: prstenovi i iskre u bojama proizvoda (`ui/Burst.jsx`, CSS `.record-*` u `index.css`), natpis „NEW HIGH SCORE“; kad nabrajanje stigne do kraja, skor udari uz udarni talas, značka sa razlikom i zvuk `record`. Desno: summary igre i savet proizvoda (`product.tip`).
- Summary po igri: `games/<igra>/Summary.jsx` (`Summary({ summary })`, lazy preko `registry.js`), od zajedničkih delova iz `features/results/parts.jsx` (`StatGrid`, `Section`, `SplitBar`, `EditorWindow`, `EditorLine`, `Empty`). `summary` može biti `null`. Shortcut Hero: ocene + naučene prečice sa `Kbd`; Python Snake: `requirements.txt` sa konfliktima i uzrok smrti; Web Stack Memory: parovi sa logom, fajlom i obojenim kodom; Query Racer: WPM/preciznost i izvršeni upiti (klik otvara obojen SQL); Garbage Collector: generacije, uzrok kraja i GC pojmovi; Agent Chase: samo statistika.
- Leaderboard po igrama: `LeaderboardScreen` ima tabove u stilu IDE editor tabova (podvučen aktivni tab, ime proizvoda): Ukupno + po jedna lista za svaku igru, tema menja akcenat po proizvodu, trenutni nadimak je istaknut. `ResultsScreen` ima unos nadimka + „Sačuvaj“ (`submitScore` u listu te igre), plasman i poruku „Novi lični rekord“.

- `fact` (banner) i `tip` (kartica „Šta si naučio“) za svih šest proizvoda u `data/products.js`, provereni na zvaničnim JetBrains stranicama i blogu. Savet je vezan za igru tog proizvoda (npr. Find Action za Shortcut Hero, Memory tab za Garbage Collector).
- Neon IDE arkadni sloj: animirana pozadina i CRT na svim ekranima, bljesak pri promeni ekrana. Meni: logo koji diše sjajem, HI-SCORE gore levo (`topOverall`), bubanj u neon kabinetu sa sijalicama koje jure (brže dok se vrti, trepnu na pobedi), strelice linije dobitka, na pobedi bljesak + `Burst` + zvuk `jackpot`, „PRESS Space“. Banner: neon panel, `Burst` iz logotipa, `glitch-in` naslov, Enter/Space pokreće igru. Odbrojavanje: neon brojevi u bojama gradijenta sa udarnim talasom, „GO!“ 0,45 s pre starta. Igra (`BoardFrame`, sve igre): ivica sija sa combo-om, FEVER na x3 (bez metra na 20 zaredom) sa značkom i zvukom `fever`, efekti iz `fx`, crvena vinjeta i treperav tajmer poslednjih 10 s, svetleća glava tajmer trake. Kraj: `EndSplash` (TIME UP! / CLEAR! / GAME OVER) 1,5 s, pa rezultati (`GameScreen` odlaže `finishGame`). Leaderboard: redovi ulaze redom, medalje sijaju, prvo mesto se presijava.

Placeholderi (rade, ali nisu prava implementacija):
- `BannerScreen`, `LeaderboardScreen`: osnovni raspored, bez završnog dizajna.

Čeka se od korisnika:
- JetBrains Sans u `public/fonts/`: `JetBrainsSans-Regular.woff2`, `-SemiBold.woff2`, `-Bold.woff2`.

Poznate privremene vrednosti:
- `colors` u `data/products.js` su približne (Air je nagađanje; DataGrip je preuzet iz `datagrip.svg`); zameniti hex kodovima iz zvaničnih SVG logotipa.
- `public/favicon.svg` je i dalje Vite-ov.

Plan: funkcionalnosti se rade deo po deo (slot bubanj, banner, pa pojedinačne igre, rezultati i leaderboard). Posle svakog dela ažurirati ovaj odeljak.
