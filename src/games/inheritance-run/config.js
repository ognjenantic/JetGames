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
    maxSpeed: 30, // najveća brzina vožnje u fazi kapija (statistika Speed sme biti veća)
    minSpeed: 14, // najmanja brzina vožnje, da i spora vozila stignu do cilja u 60 s
    handling: 9, // brzina promene trake (1/s), ista za sva vozila
  },

  track: {
    firstRow: 60, // na kojoj udaljenosti od starta je prvi red kapija
    rowSpacing: 60, // razmak između dva reda kapija (sledeći red se pojavi tek posle izbora)
    // Najviše redova nasleđivanja. Faza kapija se završi ranije ako je klasa list stabla
    // (sealed). Slobodne trake u redu (klasa ima manje od 3 deteta) su pozivi metoda.
    rows: 3,
  },

  /*
   * Klase vozila. `Vehicle` daje početne statistike i osnovne (virtual) metode, a svaka
   * izvedena klasa:
   *   stats       pomak koji njen konstruktor (posle base()) dodaje, pa klasa nasleđuje
   *               zbir pomaka svih predaka
   *   methods     šta rade njeni override-i metoda (posle base poziva, ako ga ima)
   *   durability  množilac u override-u tog svojstva (samo gde postoji override)
   *
   * speed: brzina napred (jedinica/s) · armor: oklop · mass: masa (t)
   * fuel: gorivo (dužina staze sa preprekama: duža staza, više zidova i poena)
   */
  vehicles: {
    Vehicle: {
      stats: { speed: 12, armor: 1, mass: 1, fuel: 4 },
      methods: {
        speedUp: { speed: 2, fuel: -1 },
        addArmor: { armor: 2, mass: 0.4, speed: -1 },
        refuel: { fuel: 3, mass: 0.2 },
      },
    },

    Bike: { stats: { speed: 2, armor: -1, mass: -0.6 }, methods: { speedUp: { speed: 1 } } },
    Motorcycle: { stats: { speed: 4, armor: 1, mass: 0.2 }, methods: { speedUp: { speed: 1 } } },
    SuperBike: { stats: { speed: 5 }, methods: { speedUp: { speed: 2 } } },
    Chopper: { stats: { speed: 1, armor: 2, mass: 0.3 }, durability: 1.3, methods: { addArmor: { armor: 1, mass: 0.2 } } },
    Bmx: { stats: { speed: -1, mass: -0.2 }, methods: { speedUp: { speed: 2 } } }, // bez base: pedale ne troše gorivo

    Car: { stats: { speed: 3, armor: 2, mass: 0.4 }, methods: { addArmor: { armor: 1 } } },
    SportsCar: { stats: { speed: 4, armor: -1, mass: -0.2 }, methods: { speedUp: { speed: 2, fuel: -1 } } },
    RaceCar: { stats: { speed: 5, armor: -1 }, methods: { speedUp: { speed: 2, armor: -1 } } },
    DragRacer: { stats: { speed: 8 }, methods: { speedUp: {} } }, // override zove base.SpeedUp() dvaput (nitro)
    Van: { stats: { speed: -2, armor: 3, mass: 0.8 }, durability: 1.3, methods: { refuel: { fuel: 3 } } },
    OffRoadCar: { stats: { speed: 1, armor: 2, mass: 0.4 }, methods: { addArmor: { armor: 1, mass: 0.2 } } },
    RallyCar: { stats: { speed: 3 }, methods: { addArmor: { armor: 2 } } }, // bez base: oklop ne usporava
    DuneBuggy: { stats: { speed: 2, armor: -1, mass: -0.5 }, methods: { speedUp: { speed: 2 } } },

    Truck: { stats: { speed: -1, armor: 5, mass: 2 }, methods: { speedUp: { speed: 1 }, addArmor: { armor: 1 } } }, // speedUp bez base: dizel
    MonsterTruck: { stats: { speed: 2, armor: 3, mass: 0.5 }, durability: 1.15, methods: { speedUp: { speed: 2 } } },
    Tanker: { stats: { speed: -1, armor: 4, mass: 2 }, durability: 1.4, methods: { refuel: { fuel: 8, mass: 1 } } }, // bez base: puna cisterna
  },

  /** Najmanje vrednosti statistika, da ni najgora kombinacija ne stane u mestu. */
  minStats: { speed: 7, armor: 0, mass: 0.2, fuel: 0 },

  /** Najveće vrednosti za trake u code panelu (samo prikaz). */
  maxStats: { speed: 36, armor: 18, mass: 7, fuel: 20, durability: 60 },

  /*
   * Izvedeno svojstvo (virtual u Vehicle, neke klase ga override-uju):
   *   Durability = Armor + Mass * durabilityMass   teško i oklopljeno izdrži više (HP na stazi)
   */
  formulas: { durabilityMass: 2 },

  /*
   * Završnica posle kapija: staza sa zidovima kocki (C# izuzeci). Zid ima rupe (1–2 kocke),
   * pa se izbegava skretanjem; u rupi ponekad stoji pickup. Čist prolaz (bez udarca) gradi
   * combo, udarac odnosi HP. Zidovi su sve gušći, a vožnja sve brža do cilja.
   */
  final: {
    course: {
      approach: 30, // od poslednje kapije do prvog zida
      base: 420, // dužina staze bez goriva
      perFuel: 18, // svaka jedinica Fuel produži stazu
      maxLength: 720,
      spacing: { start: 26, end: 16 }, // razmak zidova na početku i na kraju staze
      speedRamp: 7, // brzina vožnje raste do +7 na kraju staze
      baseHp: 10, // HP = baseHp + Durability
      knock: 0.3, // deo brzine koji vozilo izgubi pri udarcu
      // Koliko kocki u zidu: težine za 1, 2 i 3 kocke (3 = ne može se izbeći) na početku i na kraju.
      cubes: { start: [6, 3, 0], end: [2, 5, 1] },
      safeWalls: 3, // prvih nekoliko zidova nikad nema 3 kocke
      pickupChance: 0.4, // zid sa rupom ima pickup u jednoj rupi
      pickups: [
        { id: 'heal', code: 'GC.Collect()', hint: '+2 HP', hp: 2, weight: 3 },
        { id: 'shield', code: 'try { }', hint: 'hvata 1 izuzetak', weight: 2 },
      ],
      streakStep: 3, // na svaka 3 čista zida combo množilac +0.5
      streakMax: 3,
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
    call: 25, // poziv metode (slobodna traka u redu nasleđivanja)
    // Množilac staze raste sa nivoom klase: 1 + perTier * nivo (Vehicle x1, nivo 3 x1.75).
    build: { perTier: 0.25 },
    // Čist prolaz kroz zid (× combo × build), probijena kocka i pickup (× build),
    // cilj (clear + preostali HP × perHp, × build).
    obstacles: { perDodge: 15, perSmash: 10, perPickup: 30, clear: 200, perHp: 10 },
  },
}
