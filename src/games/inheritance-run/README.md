# Inheritance Run (Rider)

Vozilo samo juri napred. Igrač skretanjem (←/→, A/D, swipe, tap) bira kapiju u redu.
Kapije su C# odluke koje grade klasu vozila (nasleđivanje, pozivi metoda,
`override X()` / `base.X()`). Posle poslednjeg reda dolazi račvanje na završnu fazu:
`Launch()` (rampa i let, Space je boost) ili `Obstacles()` (zidovi 3D kocki, C# izuzeci,
koje vozilo probija; skretanjem se bira koja kocka).

Statistike su četiri (Speed, Armor, Mass, Fuel), plus izvedena LaunchPower i Durability.
Metode su četiri (SpeedUp, Turbo, AddArmor, Refuel). Raspored: 3 reda nasleđivanja i
nasumično 0 ili 1 red metoda na nasumičnom mestu (`config.track.rows.method` je [min, max]);
slobodne trake u redu nasleđivanja su nasumične metode.

## Struktura

| Fajl | Šta radi |
| --- | --- |
| `config.js` | **Svi brojevi**: statistike i pomaci klasa, formule, broj redova, završne faze, skor |
| `vehicles/Vehicle.js` | Koren hijerarhije: statistike, `launchPower`/`durability` (virtual), virtual metode, beleženje okvira poziva |
| `vehicles/types/*.js` | Izvedene klase (prava JS hijerarhija sa `extends` / `super`) |
| `vehicles/registry.js` | Spisak klasa, roditelj/deca iz lanca prototipova, fabrika `createVehicle`, `validateRegistry` |
| `vehicles/methods.js` | Metode koje kapije mogu da pozovu (JS ime i C# ime) |
| `vehicles/codegen.js` | C# prikaz klase za code panel (iz registra, config-a i refleksije) |
| `gates/rowGenerator.js` | Redovi kapija: nasleđivanje, metode, račvanje |
| `run/` | `runController` (faze), `drive` (vožnja), `gatePhase`, `phaseManager`, `launchPhase`, `obstaclePhase`, `input` |
| `scoring/score.js` | Formula skora i knjiga poena (pregled na ekranu rezultata) |
| `render/` | Canvas: staza, kapije i kamera (`renderer`), 3D tela (`solid`), glatko skaliran tekst (`text`), vozila (`vehicleArt`), završna faza, kocke i HUD (`finalArt`), boje C# koda (`syntax`) |
| `ui/CodePanel.jsx` | Code panel: fajlovi lanca, istaknute izvršene linije, Frames, Variables |
| `index.jsx` | Igra: povezuje kontroler, renderer, zvuk i skor sa sesijom kabineta |
| `Summary.jsx` | Rezultat: obračun, hijerarhija, završna faza, pozvane metode |

Logika (`run/`, `gates/`, `vehicles/`, `scoring/`) ne zna za React ni canvas. Sve može da se
pokrene u Node-u (`createRunController(CONFIG)`, pa `update(dt)` i `steer(dir)`).

## Nova klasa vozila

Primer: `Scooter : Bike`.

1. **Klasa** u `vehicles/types/bikes.js` (ili novom fajlu u `types/`):

   ```js
   export class Scooter extends Bike {
     static id = 'Scooter' // ime u igri i u C# prikazu (ne `name`: build skraćuje imena klasa)
     static sealed = true // opciono: iz nje se više ne izvodi
     static look = { ...Bike.look, width: 0.2, wheel: 0.22 } // menja samo deo izgleda roditelja

     constructor(config) {
       super(config)
       this.modify(config.vehicles.Scooter.stats) // pomak statistika ove klase
     }

     // Opciono: override metode. Konvencija: base poziv(i), pa sopstveni pomak.
     refuel() {
       this.frame(Scooter, 'refuel', () => {
         super.refuel() // izostavi za override bez base poziva, ponovi za dva poziva
         this.own(Scooter, 'refuel')
       })
     }

     // Opciono: override svojstva (množilac iz config-a).
     get launchPower() {
       return super.launchPower * this.config.vehicles.Scooter.launch
     }
   }
   ```

2. **Registar**: import i jedan red u `VEHICLE_TYPES` u `vehicles/registry.js`.
   Roditelj se ne upisuje: čita se iz `extends`.

3. **Config**: unos u `config.vehicles`:

   ```js
   Scooter: { stats: { speed: -2, mass: -0.3, fuel: 3 }, launch: 1.1, methods: { refuel: { fuel: 2 } } },
   ```

   `stats` je pomak koji dodaje konstruktor. `launch` / `durability` su množioci za override
   svojstava. `methods` ima po jedan pomak za svaku metodu koju klasa override-uje.

To je sve. Kapija `: Scooter` se sama pojavljuje u redu nasleđivanja kada je vozilo `Bike`.
Code panel sam pravi `Scooter.cs` sa konstruktorom i override-ima, a `override Refuel()` /
`base.Refuel()` par se sam nudi u redovima metoda. U dev modu `validateRegistry` javlja grešku
ako fali unos u config-u, ako roditelj nije registrovan ili je `sealed`, ili ako override
metode nema pomak.

Ako red nasleđivanja ima više od tri deteta, prikazuju se tri nasumična (staza ima tri trake).
Izgled: `look.family` je `'car'` ili `'bike'`; vozilo se crta kao 3D telo (`render/solid.js`),
kamera vidi zadnju stranu, krov i malo boka. Dodaci za crtanje u `render/vehicleArt.js` su
`tank`, `cargo`, `cage`, `spare`, `spoiler`, `roofLights`, `number` (na krovu), `engine`,
`fairing`, `bars` i `stand`; dimenzije su `width` (kod dvotočkaša širina upravljača), `length`,
`body`, `cabin`, `cabinH`, `lift`, `wheel` (prečnik), `wheelW` i `seat`.

## Nova metoda (kapija metode)

1. `vehicles/methods.js`: dodaj `{ js: 'drift', cs: 'Drift' }` u `METHODS`.
2. `vehicles/Vehicle.js`: virtual metoda po istom obrascu kao ostale:
   `drift() { this.frame(Vehicle, 'drift', () => this.own(Vehicle, 'drift')) }`.
3. `config.vehicles.Vehicle.methods`: pomak, npr. `drift: { armor: 1, speed: -1 }`.

Redovi metoda je odmah nude, a code panel je prikazuje u `Vehicle.cs`.

## Nova vrsta reda kapija

1. `gates/rowGenerator.js`: funkcija `createXRow({ vehicle, z, index, config, bornAt })` koja
   vraća `{ id, z, kind, bornAt, gates }`. Svaka kapija ima `{ id, lane, kind, code, title, hint }`
   (`makeRow` meša kapije po trakama). Efekat kapije računaj na kopiji vozila (`vehicle.clone()`).
2. `run/gatePhase.js`: u `createSchedule` ubaci novu vrstu u raspored, u `pushRow` napravi
   red za nju, a u `pass` primeni kapiju i pošalji događaj.
3. `config.track.rows`: broj redova nove vrste.
4. `index.jsx`: obradi događaj (skor kroz `award(...)`, zvuk, efekat).
   `render/renderer.js`: boja kapije u `gateColor`, ako treba posebna.

## Skor

Formula je u komentaru `scoring/score.js`, a brojevi su u `config.scoring`. Sav skor ide kroz
`award(kategorija, poeni, opis)` u `index.jsx`. Tako je pregled na ekranu rezultata uvek tačan
zbir skora partije. Rekord vodi leaderboard kabineta (localStorage).
