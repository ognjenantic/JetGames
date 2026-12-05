/*
 * Sve balans vrednosti Inheritance Run-a na jednom mestu. Logika ne sme imati
 * "magične" brojeve: ako nešto treba podešavati, dolazi ovde.
 *
 * Jedinice sveta: 1 = širina jedne trake. z raste napred (u pravcu vožnje),
 * x je bočno (traka -1 levo, 0 sredina, 1 desno).
 */
export const CONFIG = {
  lanes: [-1, 0, 1],

  run: {
    accel: 1.6, // koliko brzo stvarna brzina sustiže brzinu klase (eksponencijalno, 1/s)
    maxSpeed: 30, // najveća brzina vožnje (statistika Speed sme biti veća: važi za rampu)
    minSpeed: 14, // najmanja brzina vožnje, da i spora vozila stignu do završne faze u 60 s
  },

  track: {
    firstRow: 60, // na kojoj udaljenosti od starta je prvi red kapija
    rowSpacing: 60, // razmak između dva reda kapija (sledeći red se pojavi tek posle izbora)
    runOut: 40, // od poslednjeg reda do cilja
    // Redosled redova. Red nasleđivanja koji nije moguć (klasa je sealed ili list) postaje red metoda.
    schedule: ['inheritance', 'method', 'inheritance', 'method', 'inheritance', 'method'],
    // Kad trenutna klasa sama override-uje neku metodu, red metoda sa ovom verovatnoćom nudi
    // par `override X()` / `base.X()` (+ jednu drugu metodu).
    overridePairChance: 0.65,
  },

  /*
   * Klase vozila. `Vehicle` daje početne statistike i osnovne (virtual) metode, a svaka
   * izvedena klasa:
   *   stats       pomak koji njen konstruktor (posle base()) dodaje, pa klasa nasleđuje
   *               zbir pomaka svih predaka
   *   methods     šta rade njeni override-i metoda (posle base poziva, ako ga ima)
   *   launch / durability  množioci u override-u tog svojstva (samo gde postoji override)
   *
   * speed: brzina napred (jedinica/s) · handling: brzina promene trake · armor: oklop
   * mass: masa (t) · fuel: gorivo (troši se u završnoj fazi) · lift: odraz sa rampe
   */
  vehicles: {
    Vehicle: {
      stats: { speed: 12, handling: 7, armor: 1, mass: 1, fuel: 4, lift: 0 },
      methods: {
        speedUp: { speed: 2, fuel: -1 },
        slowDown: { speed: -2, handling: 2 },
        turbo: { speed: 5, handling: -2, fuel: -2 },
        brake: { speed: -3, handling: 1, armor: 1 },
        jump: { lift: 2, armor: -1 },
        addArmor: { armor: 2, mass: 0.4, speed: -1 },
        refuel: { fuel: 3, mass: 0.2 },
      },
    },

    Bike: { stats: { speed: 2, handling: 4, armor: -1, mass: -0.6 }, methods: { jump: { lift: 1 } } },
    Motorcycle: { stats: { speed: 4, handling: 1, armor: 1, mass: 0.2 }, methods: { turbo: { speed: 2, handling: -1 } } },
    SuperBike: { stats: { speed: 5, handling: -1 }, methods: { speedUp: { speed: 2 } } },
    Chopper: { stats: { speed: 1, handling: -2, armor: 2, mass: 0.3 }, durability: 1.3, methods: { addArmor: { armor: 1, mass: 0.2 } } },
    Bmx: { stats: { speed: -1, handling: 3, mass: -0.2 }, launch: 1.5, methods: { jump: { lift: 2, armor: -1 } } },

    Car: { stats: { speed: 3, handling: 1, armor: 2, mass: 0.4 }, methods: { brake: { armor: 1 } } },
    SportsCar: { stats: { speed: 4, handling: 2, armor: -1, mass: -0.2 }, methods: { speedUp: { speed: 2, fuel: -1 } } },
    RaceCar: { stats: { speed: 5, handling: 1, armor: -1 }, launch: 1.25, methods: { turbo: { speed: 3, armor: -1 } } },
    DragRacer: { stats: { speed: 8, handling: -4 }, methods: { turbo: {} } }, // override zove base.Turbo() dvaput (nitro)
    Van: { stats: { speed: -2, armor: 3, mass: 0.8 }, durability: 1.3, methods: { refuel: { fuel: 3 } } },
    OffRoadCar: { stats: { speed: 1, handling: -1, armor: 2, mass: 0.4 }, methods: { jump: { armor: 1 } } },
    RallyCar: { stats: { speed: 3, handling: 3 }, methods: { slowDown: { handling: 4, speed: -1 } } }, // bez base: ne gubi brzinu
    DuneBuggy: { stats: { speed: 2, armor: -1, mass: -0.5 }, launch: 1.3, methods: { jump: { lift: 2 } } },

    Truck: { stats: { speed: -1, handling: -3, armor: 5, mass: 2 }, methods: { turbo: { speed: 2, armor: 1, fuel: -3 }, addArmor: { armor: 1 } } }, // turbo bez base: dizel
    MonsterTruck: { stats: { speed: 2, armor: 3, mass: 0.5 }, launch: 1.2, methods: { jump: { lift: 3 } } },
    Tanker: { stats: { speed: -1, armor: 4, mass: 2 }, durability: 1.4, methods: { refuel: { fuel: 8, mass: 1 } } }, // bez base: puna cisterna
  },

  /** Najmanje vrednosti statistika, da ni najgora kombinacija ne stane u mestu. */
  minStats: { speed: 7, handling: 3, armor: 0, mass: 0.2, fuel: 0, lift: 0 },

  /** Najveće vrednosti za trake u code panelu (samo prikaz). */
  maxStats: { speed: 36, handling: 18, armor: 18, mass: 7, fuel: 20, lift: 12, launchPower: 50, durability: 60 },

  /*
   * Izvedena svojstva (virtual u Vehicle, neke klase ih override-uju):
   *   LaunchPower = Speed * launchK / (Mass + launchMass) + Lift * launchLift   lako i brzo leti daleko
   *   Durability  = Armor + Mass * durabilityMass                              teško i oklopljeno izdrži
   */
  formulas: { launchK: 2, launchMass: 1, launchLift: 0.8, durabilityMass: 2 },

  /*
   * Kapija `sealed`: klasa se proglašava zapečaćenom. Nema daljeg nasleđivanja, ali JIT
   * može da devirtualizuje pozive, pa vozilo odmah dobija mali bonus.
   */
  sealedBonus: { speed: 1, handling: 1 },

  /*
   * Završna faza. Posle poslednjeg reda iz rasporeda dolazi račvanje: levo `Launch()`
   * (rampa), desno `Obstacles()` (prepreke), u sredini `Auto()` (bira fazu koja više
   * odgovara statistikama: LaunchPower * launch prema Durability * durability).
   */
  final: {
    recommend: { launch: 1, durability: 1.1 },

    launch: {
      approach: 24, // od račvanja do početka rampe
      rampLength: 12,
      rampHeight: 1.4,
      // Brzina odlaska sa rampe = speedK * √LaunchPower: raste sa snagom, ali ne eksplodira
      // (daljina leta raste sa kvadratom brzine).
      speedK: 8,
      baseAngle: 26, // stepeni
      liftAngle: 2.5, // stepeni po jedinici Lift-a
      maxAngle: 45,
      gravity: 14,
      boost: { vy: 1.8, vx: 1.2, cooldown: 0.4, max: 5 }, // boost u vazduhu troši 1 Fuel, najviše `max` po letu
      skidFriction: 2.2, // usporavanje posle sletanja (1/s)
      markerEvery: 10, // oznake daljine na stazi (m)
    },

    course: {
      approach: 30, // od račvanja do prve prepreke
      base: 120, // dužina staze sa preprekama bez goriva
      perFuel: 22, // svaka jedinica Fuel produži stazu
      maxLength: 240,
      rowSpacing: 16, // razmak redova prepreka
      doubleChance: [0.15, 0.6], // verovatnoća da red blokira dve trake (na početku, na kraju staze)
      baseHp: 4, // HP = baseHp + Durability
      hitWidth: 0.62, // bočno rastojanje centara ispod kog je udarac
      // Prepreke su C# izuzeci; jači izuzetak odnosi više HP-a.
      types: [
        { id: 'NullReferenceException', damage: 3, weight: 4 },
        { id: 'IndexOutOfRangeException', damage: 4, weight: 3 },
        { id: 'InvalidCastException', damage: 5, weight: 2 },
        { id: 'StackOverflowException', damage: 8, weight: 1 },
      ],
    },
  },

  // Skor: formule su u scoring/score.js, ovde su samo brojevi.
  scoring: {
    // Nasleđivanje: base + perTier * nivo nove klase (Car 100, SportsCar 150, RaceCar 200).
    inherit: { base: 50, perTier: 50 },
    sealed: 60, // kapija `sealed`
    // Poziv metode po vrsti kapije: base.X() i override X() su "teži" izbor od običnog poziva.
    call: { virtual: 25, override: 40, base: 35 },
    // Množilac završne faze raste sa nivoom klase: 1 + perTier * nivo (Vehicle x1, nivo 3 x1.75).
    build: { perTier: 0.25 },
    launch: { perMeter: 4, perHeight: 8 }, // po metru daljine i po metru najveće visine
    obstacles: { perDodge: 20, clear: 150, perHp: 10 }, // izbegnuta prepreka, cilj, preostali HP na cilju
    fit: 100, // završna faza je ona koju statistike preporučuju (i Auto())
  },
}
