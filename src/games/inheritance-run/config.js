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
    accel: 1.6, // koliko brzo stvarna brzina sustiže ciljnu (eksponencijalno, 1/s)
    maxSpeed: 46, // najveća brzina vožnje (sa ubrzanjem staze)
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
   * Klase vozila. Statistike su samo dve:
   *   speed  brzina vožnje; brže vozilo nosi više poena po čistom prolazu, ali je staza teža
   *   armor  oklop = HP na stazi
   * `Vehicle` daje početne statistike i osnovne (virtual) metode, a svaka izvedena klasa:
   *   stats    pomak koji njen konstruktor (posle base()) dodaje, pa klasa nasleđuje zbir
   *            pomaka svih predaka; pomaci su samo pozitivni (nema kazne za brzinu)
   *   methods  šta rade njeni override-i metoda (posle base poziva, ako ga ima)
   */
  vehicles: {
    Vehicle: {
      stats: { speed: 15, armor: 8 },
      methods: {
        speedUp: { speed: 3 },
        addArmor: { armor: 3 },
      },
    },

    // Dvotočkaši: najbrži, malo oklopa.
    Bike: { stats: { speed: 4 }, methods: { speedUp: { speed: 1 } } },
    Motorcycle: { stats: { speed: 4, armor: 1 }, methods: { speedUp: { speed: 1 } } },
    SuperBike: { stats: { speed: 6 }, methods: { speedUp: { speed: 2 } } },
    Chopper: { stats: { speed: 1, armor: 4 }, methods: { addArmor: { armor: 2 } } },
    Bmx: { stats: { speed: 2, armor: 1 }, methods: { speedUp: { speed: 5 } } }, // bez base: pedale

    // Automobili: između.
    Car: { stats: { speed: 2, armor: 3 }, methods: { addArmor: { armor: 1 } } },
    SportsCar: { stats: { speed: 4 }, methods: { speedUp: { speed: 1 } } },
    RaceCar: { stats: { speed: 6 }, methods: { speedUp: { speed: 2 } } },
    DragRacer: { stats: { speed: 8 }, methods: { speedUp: {} } }, // override zove base.SpeedUp() dvaput (nitro)
    Van: { stats: { armor: 5 }, methods: { addArmor: { armor: 2 } } },
    OffRoadCar: { stats: { speed: 1, armor: 3 }, methods: { addArmor: { armor: 1 } } },
    RallyCar: { stats: { speed: 3, armor: 2 }, methods: { addArmor: { armor: 3, speed: 1 } } }, // bez base
    DuneBuggy: { stats: { speed: 4 }, methods: { speedUp: { speed: 2 } } },

    // Kamioni: najviše oklopa, sporiji (ali bez kazne: samo ne dobijaju brzinu).
    Truck: { stats: { armor: 7 }, methods: { speedUp: { speed: 2 }, addArmor: { armor: 2 } } }, // speedUp bez base: dizel
    MonsterTruck: { stats: { speed: 3, armor: 3 }, methods: { speedUp: { speed: 2 } } },
    Tanker: { stats: { armor: 8 }, methods: { addArmor: { armor: 6 } } }, // bez base: pun oklop
  },

  /** Najveće vrednosti za trake u code panelu (samo prikaz). */
  maxStats: { speed: 40, armor: 36 },

  /*
   * Staza posle kapija je beskonačna: traje dok ne istekne vreme ili HP padne na nulu.
   * Zid ima 1–3 kocke (C# izuzeci) u nasumičnim trakama; slobodna traka je rupa kroz koju
   * se prolazi čisto (combo), a udarac odnosi HP. U rupi ponekad stoji power-up. Sa
   * pređenim putem zidovi su sve gušći, češće bez rupe, a vožnja sve brža.
   */
  final: {
    course: {
      approach: 26, // od poslednje kapije do prvog zida
      ramp: 700, // na ovoliko metara staze težina dostiže "end" vrednosti (brzina raste i dalje)
      spacing: { start: 24, end: 12 }, // razmak zidova
      speedRamp: 14, // brzina vožnje raste za +14 na svakih `ramp` metara (do run.maxSpeed)
      knock: 0.25, // deo brzine koji vozilo izgubi pri udarcu
      // Koliko kocki u zidu: težine za 1, 2 i 3 kocke (3 = ne može se izbeći) na početku i posle `ramp`.
      cubes: { start: [5, 4, 0], end: [1, 5, 2] },
      safeWalls: 3, // prvih nekoliko zidova nikad nema 3 kocke
      pickupChance: 0.35, // zid sa rupom ima power-up u jednoj rupi
      // Power-upovi. `time` je trajanje u sekundama (za efekte koji traju).
      pickups: [
        { id: 'heal', code: 'GC.Collect()', hint: '+4 HP', hp: 4, weight: 3 },
        { id: 'shield', code: 'try { }', hint: 'hvata 1 izuzetak', weight: 2 },
        { id: 'double', code: 'Parallel.For()', hint: '2x poeni', time: 6, weight: 2 },
        { id: 'slow', code: 'Thread.Sleep()', hint: 'usporava', time: 4, factor: 0.6, weight: 2 },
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
    // Čist prolaz kroz zid: perDodge × combo množilac × brzina / refSpeed (× 2 uz Parallel.For()).
    dodge: { perDodge: 20, refSpeed: 20 },
  },
}
