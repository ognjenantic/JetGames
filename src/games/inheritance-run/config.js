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
    handling: 9, // brzina promene trake (1/s), ista za sva vozila
  },

  track: {
    firstRow: 60, // na kojoj udaljenosti od starta je prvi red kapija
    rowSpacing: 66, // razmak između dva reda kapija (sledeći red se pojavi tek posle izbora)
    runOut: 40, // od poslednjeg reda do cilja
    // Broj redova po vrsti. Prvi red je uvek nasleđivanje, a redova metoda ima nasumično
    // [min, max] po partiji i ubacuju se na nasumična mesta (gatePhase.js). Red nasleđivanja
    // koji nije moguć (klasa je sealed ili list stabla) postaje red metoda.
    rows: { inheritance: 3, method: [0, 1] },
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
   * speed: brzina napred (jedinica/s) · armor: oklop · mass: masa (t)
   * fuel: gorivo (boost u letu, dužina staze sa preprekama)
   */
  vehicles: {
    Vehicle: {
      stats: { speed: 12, armor: 1, mass: 1, fuel: 4 },
      methods: {
        speedUp: { speed: 2, fuel: -1 },
        turbo: { speed: 5, armor: -1, fuel: -2 },
        addArmor: { armor: 2, mass: 0.4, speed: -1 },
        refuel: { fuel: 3, mass: 0.2 },
      },
    },

    Bike: { stats: { speed: 2, armor: -1, mass: -0.6 }, methods: { speedUp: { speed: 1 } } },
    Motorcycle: { stats: { speed: 4, armor: 1, mass: 0.2 }, methods: { turbo: { speed: 2 } } },
    SuperBike: { stats: { speed: 5 }, methods: { speedUp: { speed: 2 } } },
    Chopper: { stats: { speed: 1, armor: 2, mass: 0.3 }, durability: 1.3, methods: { addArmor: { armor: 1, mass: 0.2 } } },
    Bmx: { stats: { speed: -1, mass: -0.2 }, launch: 1.5, methods: { speedUp: { speed: 2 } } }, // bez base: pedale ne troše gorivo

    Car: { stats: { speed: 3, armor: 2, mass: 0.4 }, methods: { addArmor: { armor: 1 } } },
    SportsCar: { stats: { speed: 4, armor: -1, mass: -0.2 }, methods: { speedUp: { speed: 2, fuel: -1 } } },
    RaceCar: { stats: { speed: 5, armor: -1 }, launch: 1.25, methods: { turbo: { speed: 3, armor: -1 } } },
    DragRacer: { stats: { speed: 8 }, methods: { turbo: {} } }, // override zove base.Turbo() dvaput (nitro)
    Van: { stats: { speed: -2, armor: 3, mass: 0.8 }, durability: 1.3, methods: { refuel: { fuel: 3 } } },
    OffRoadCar: { stats: { speed: 1, armor: 2, mass: 0.4 }, methods: { addArmor: { armor: 1, mass: 0.2 } } },
    RallyCar: { stats: { speed: 3 }, methods: { turbo: { speed: 4, fuel: -1 } } }, // bez base: ne gubi oklop
    DuneBuggy: { stats: { speed: 2, armor: -1, mass: -0.5 }, launch: 1.3, methods: { turbo: { speed: 2 } } },

    Truck: { stats: { speed: -1, armor: 5, mass: 2 }, methods: { turbo: { speed: 2, armor: 1, fuel: -3 }, addArmor: { armor: 1 } } }, // turbo bez base: dizel
    MonsterTruck: { stats: { speed: 2, armor: 3, mass: 0.5 }, launch: 1.2, methods: { speedUp: { speed: 2 } } },
    Tanker: { stats: { speed: -1, armor: 4, mass: 2 }, durability: 1.4, methods: { refuel: { fuel: 8, mass: 1 } } }, // bez base: puna cisterna
  },

  /** Najmanje vrednosti statistika, da ni najgora kombinacija ne stane u mestu. */
  minStats: { speed: 7, armor: 0, mass: 0.2, fuel: 0 },

  /** Najveće vrednosti za trake u code panelu (samo prikaz). */
  maxStats: { speed: 36, armor: 18, mass: 7, fuel: 20, launchPower: 50, durability: 60 },

  /*
   * Izvedena svojstva (virtual u Vehicle, neke klase ih override-uju):
   *   LaunchPower = Speed * launchK / (Mass + launchMass)   lako i brzo leti daleko
   *   Durability  = Armor + Mass * durabilityMass            teško i oklopljeno izdrži
   */
  formulas: { launchK: 2.4, launchMass: 1, durabilityMass: 2 },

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
      angle: 30, // ugao odlaska (stepeni)
      gravity: 14,
      boost: { vy: 1.8, vx: 1.2, cooldown: 0.4, max: 5 }, // boost u vazduhu troši 1 Fuel, najviše `max` po letu
      skidFriction: 2.2, // usporavanje posle sletanja (1/s)
      markerEvery: 10, // oznake daljine na stazi (m)
    },

    /*
     * OBSTACLES: zidovi od kocki preko cele staze, ne mogu se zaobići. Vozilo probija
     * kocku u svojoj traci; skretanjem bira koju (slabiji izuzetak odnosi manje HP-a).
     */
    course: {
      approach: 30, // od račvanja do prvog zida
      base: 96, // dužina staze bez goriva
      perFuel: 12, // svaka jedinica Fuel produži stazu
      maxLength: 200,
      rowSpacing: 18, // razmak zidova
      baseHp: 6, // HP = baseHp + Durability
      knock: 0.3, // deo brzine koji vozilo izgubi pri probijanju
      // Kocke su C# izuzeci; jači izuzetak odnosi više HP-a.
      types: [
        { id: 'NullReferenceException', damage: 2, weight: 4 },
        { id: 'IndexOutOfRangeException', damage: 3, weight: 3 },
        { id: 'InvalidCastException', damage: 4, weight: 2 },
        { id: 'StackOverflowException', damage: 6, weight: 1 },
      ],
    },
  },

  // Skor: formule su u scoring/score.js, ovde su samo brojevi.
  scoring: {
    // Nasleđivanje: base + perTier * nivo nove klase (Car 100, SportsCar 150, RaceCar 200).
    inherit: { base: 50, perTier: 50 },
    // Poziv metode po vrsti kapije: base.X() i override X() su "teži" izbor od običnog poziva.
    call: { virtual: 25, override: 40, base: 35 },
    // Množilac završne faze raste sa nivoom klase: 1 + perTier * nivo (Vehicle x1, nivo 3 x1.75).
    build: { perTier: 0.25 },
    launch: { perMeter: 4, perHeight: 8 }, // po metru daljine i po metru najveće visine
    obstacles: { perSmash: 25, clear: 150, perHp: 10 }, // probijena kocka, cilj, preostali HP na cilju
    fit: 100, // završna faza je ona koju statistike preporučuju (i Auto())
  },
}
