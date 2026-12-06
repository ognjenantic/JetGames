# Inheritance Run (Rider)

Vozilo samo juri napred. Igrač skretanjem (←/→, A/D, swipe, tap) bira traku.
Prvo do 3 reda kapija (`config.track.rows`): C# odluke koje grade klasu vozila
(nasleđivanje; slobodne trake, kad klasa ima manje od tri deteta, su pozivi metoda).
Kad je klasa list stabla (sealed), kapije se završe ranije. Zatim beskonačna staza sa
zidovima 3D kocki (C# izuzeci), do isteka vremena ili HP-a: skretanjem u rupu zid se
izbegava (combo „Clean“), udarac odnosi HP. U rupi retko stoji power-up: `GC.Collect()`
(+HP) ili `try { }` (štit za jedan izuzetak). Sa pređenim putem zidovi su sve gušći, češće bez rupe, a vožnja sve brža.

Statistike su dve: Speed (brzina vožnje i množilac poena po čistom prolazu; brže je i teže)
i Armor (HP na stazi). Pomaci klasa i metoda su samo pozitivni. Metode su dve (SpeedUp, AddArmor).

## Struktura

| Fajl | Šta radi |
| --- | --- |
| `config.js` | **Svi brojevi**: statistike i pomaci klasa, broj redova, staza (`final.course`), skor |
| `vehicles/Vehicle.js` | Koren hijerarhije: statistike, virtual metode, beleženje okvira poziva |
| `vehicles/types/*.js` | Izvedene klase (prava JS hijerarhija sa `extends` / `super`) |
| `vehicles/registry.js` | Spisak klasa, roditelj/deca iz lanca prototipova, fabrika `createVehicle`, `validateRegistry` |
| `vehicles/methods.js` | Metode koje kapije mogu da pozovu (JS ime i C# ime) |
| `vehicles/codegen.js` | C# prikaz klase za code panel (iz registra, config-a i refleksije) |
| `gates/rowGenerator.js` | Red kapija: deca trenutne klase, slobodne trake su metode |
| `run/` | `runController` (faze), `drive` (vožnja), `gatePhase`, `obstaclePhase` (beskonačna staza), `input` |
| `scoring/score.js` | Formula skora i knjiga poena (pregled na ekranu rezultata) |
| `render/` | Canvas: staza, kapije i kamera (`renderer`), 3D tela (`solid`), glatko skaliran tekst (`text`), vozila (`vehicleArt`), kocke, pickup-ovi i HUD staze (`finalArt`), boje C# koda (`syntax`) |
| `ui/CodePanel.jsx` | Code panel: fajlovi lanca, istaknute izvršene linije, Frames, Variables |
| `index.jsx` | Igra: povezuje kontroler, renderer, zvuk i skor sa sesijom kabineta |
| `Summary.jsx` | Rezultat: obračun, hijerarhija, staza, pozvane metode |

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
     addArmor() {
       this.frame(Scooter, 'addArmor', () => {
         super.addArmor() // izostavi za override bez base poziva, ponovi za dva poziva
         this.own(Scooter, 'addArmor')
       })
     }
   }
   ```

2. **Registar**: import i jedan red u `VEHICLE_TYPES` u `vehicles/registry.js`.
   Roditelj se ne upisuje: čita se iz `extends`.

3. **Config**: unos u `config.vehicles`:

   ```js
   Scooter: { stats: { speed: 2, armor: 1 }, methods: { addArmor: { armor: 2 } } },
   ```

   `stats` je pomak koji dodaje konstruktor (samo pozitivan: klasa se razlikuje po tome šta
   dobija, ne po kazni). `methods` ima po jedan pomak za svaku metodu koju klasa override-uje.

To je sve. Kapija `: Scooter` se sama pojavljuje u redu nasleđivanja kada je vozilo `Bike`.
Code panel sam pravi `Scooter.cs` sa konstruktorom i override-ima, a kapija `AddArmor()` (slobodna
traka) tada izvršava `Scooter.AddArmor → Vehicle.AddArmor`. U dev modu `validateRegistry` javlja grešku
ako fali unos u config-u, ako roditelj nije registrovan ili je `sealed`, ili ako override
metode nema pomak.

Ako red nasleđivanja ima više od tri deteta, prikazuju se tri nasumična (staza ima tri trake).
Izgled: `look.family` je `'car'` ili `'bike'` (koren `Vehicle` je `'base'`: šasija, četiri točka i kocka-jezgro, pa izvedena klasa mora da zada svoj `family` i dimenzije); vozilo se crta kao 3D telo (`render/solid.js`),
kamera vidi zadnju stranu, krov i malo boka. Dodaci za crtanje u `render/vehicleArt.js` su
`tank`, `cargo`, `cage`, `spare`, `spoiler`, `roofLights`, `number` (na krovu), `engine`,
`fairing`, `bars` i `stand`; dimenzije su `width` (kod dvotočkaša širina upravljača), `length`,
`body`, `cabin`, `cabinH`, `lift`, `wheel` (prečnik), `wheelW` i `seat`.

## Nova metoda (kapija metode)

1. `vehicles/methods.js`: dodaj `{ js: 'drift', cs: 'Drift' }` u `METHODS`.
2. `vehicles/Vehicle.js`: virtual metoda po istom obrascu kao ostale:
   `drift() { this.frame(Vehicle, 'drift', () => this.own(Vehicle, 'drift')) }`.
3. `config.vehicles.Vehicle.methods`: pomak, npr. `drift: { speed: 1, armor: 1 }`.

Slobodne trake je odmah nude, a code panel je prikazuje u `Vehicle.cs`.

## Nova vrsta izuzetka ili power-upa

`config.final.course.types` (ime, šteta, težina) i `config.final.course.pickups` (id, kod, opis,
težina). Novi power-up dobija efekat u `take` u `run/obstaclePhase.js`, boju u `PICKUP_COLORS`
i, ako traje, red u HUD-u (`render/finalArt.js`).

## Skor

Formula je u komentaru `scoring/score.js`, a brojevi su u `config.scoring`. Sav skor ide kroz
`award(kategorija, poeni, opis)` u `index.jsx`. Tako je pregled na ekranu rezultata uvek tačan
zbir skora partije. Rekord vodi leaderboard kabineta (localStorage).
