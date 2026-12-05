/*
 * Koren hijerarhije vozila. Ovo je prava hijerarhija klasa: izvedene klase koriste
 * `extends`, konstruktor poziva `super()` (u C# prikazu `: base()`), a override
 * metode ili svojstva zove `super.x()` (u C# prikazu `base.X()`). Statistike i
 * ponašanje dolaze iz lanca klasa, ne iz velikog switch-a.
 *
 * Statički podaci klase (nasleđuju se kao i sve statičko u JS-u):
 *   id      ime klase u igri i u C# prikazu (ne `name`, jer build skraćuje imena klasa)
 *   sealed  klasa je zapečaćena, iz nje se ne može izvoditi
 *   look    kako se vozilo crta (render/vehicleArt.js); izvedena klasa menja samo deo
 *
 * Metode (speedUp, turbo...) su "virtual": poziv ide kroz JS prototipove, pa se izvršava
 * override najizvedenije klase. Svaka implementacija je umotana u `frame()`, koji beleži
 * okvire poziva (kao Frames u debuggeru), pa code panel prikazuje ono što se stvarno izvršilo.
 * Konvencija za override: prvo base poziv(i), pa `this.own(Klasa, 'metoda')` (pomak iz config-a).
 *
 * Vehicle nije `abstract`, jer igra počinje baš sa običnim Vehicle-om.
 * Nova klasa: klasa u types/, unos u vehicles/registry.js i u config.vehicles.
 */
export class Vehicle {
  static id = 'Vehicle'
  static sealed = false
  static look = {
    family: 'car',
    width: 0.6, // širina karoserije (trake)
    body: 0.24, // visina karoserije
    cabin: 0.62, // širina kabine u odnosu na karoseriju (0 = bez kabine)
    cabinH: 0.2,
    lift: 0.05, // razmak od tla
    wheel: 0.16, // visina točka
    wheelW: 0.1,
  }

  /**
   * @param {object} config ceo CONFIG (vrednosti klasa su u config.vehicles)
   */
  constructor(config) {
    this.config = config
    this.stats = { ...config.vehicles.Vehicle.stats }
    this.sealedByGate = false
    this.history = [] // pozvane metode: { method, base } (base = id klase čija je implementacija pozvana)
    this.frames = null // okviri poziva koji je u toku (null = ne beleži se, npr. pri ponavljanju)
  }

  /* ---------- statistike ---------- */

  /** Dodaje pomak statistika (konstruktori i metode). */
  modify(delta = {}) {
    for (const [key, value] of Object.entries(delta)) this.stats[key] = (this.stats[key] ?? 0) + value
  }

  /** Pomak koji metoda `method` klase `type` dodaje, iz config.vehicles[type.id].methods. */
  own(type, method) {
    this.modify(this.config.vehicles[type.id].methods?.[method])
  }

  /** Klasa ovog vozila (konstruktor), za registar i prikaz. */
  get type() {
    return this.constructor
  }

  /** Statistika ograničena odozdo (config.minStats). */
  stat(key) {
    return Math.max(this.config.minStats[key] ?? -Infinity, this.stats[key] ?? 0)
  }

  get speed() {
    return this.stat('speed')
  }
  get handling() {
    return this.stat('handling')
  }
  get armor() {
    return this.stat('armor')
  }
  get mass() {
    return this.stat('mass')
  }
  get fuel() {
    return this.stat('fuel')
  }
  get lift() {
    return this.stat('lift')
  }

  /** virtual: koliko daleko vozilo leti sa rampe. Lako, brzo i sa odrazom leti dalje. */
  get launchPower() {
    const { launchK, launchMass, launchLift } = this.config.formulas
    return (this.speed * launchK) / (this.mass + launchMass) + this.lift * launchLift
  }

  /** virtual: koliko udaraca vozilo izdrži kroz prepreke. Teško i oklopljeno izdrži više. */
  get durability() {
    const { durabilityMass } = this.config.formulas
    return this.armor + this.mass * durabilityMass
  }

  /* ---------- pozivi metoda ---------- */

  /** Beleži okvir poziva (klasa + metoda + dubina) oko tela implementacije. */
  frame(type, method, body) {
    const frames = this.frames
    if (frames) frames.push({ type: type.id, method, depth: frames.depth++ })
    body()
    if (frames) frames.depth--
  }

  /** Virtualan poziv sa kapije: izvršava se override najizvedenije klase. Vraća okvire. */
  call(method) {
    return this.record({ method, base: null }, () => this[method]())
  }

  /**
   * `base.X()` sa kapije: izvršava implementaciju roditelja trenutne klase (preskače
   * njen override), kao `base.X()` napisan u trenutnoj klasi. Vraća okvire.
   */
  callBase(method) {
    const parent = Object.getPrototypeOf(this.type)
    return this.record({ method, base: parent.id }, () => parent.prototype[method].call(this))
  }

  record(entry, run) {
    const frames = Object.assign([], { depth: 0 })
    this.frames = frames
    run()
    this.frames = null
    this.history.push(entry)
    return [...frames]
  }

  /**
   * Ponavlja ranije pozive na ovoj instanci (posle prelaska u izvedenu klasu): isti
   * program, ali virtual pozivi sada pogađaju override-e nove klase.
   */
  replay(history, resolveType) {
    for (const entry of history) {
      if (entry.base) resolveType(entry.base).prototype[entry.method].call(this)
      else this[entry.method]()
      this.history.push(entry)
    }
    return this
  }

  /** Kopija sa istim stanjem i istom klasom (za pregled efekta kapije pre prolaska). */
  clone() {
    const copy = Object.create(Object.getPrototypeOf(this))
    return Object.assign(copy, this, { stats: { ...this.stats }, history: [...this.history], frames: null })
  }

  /* ---------- virtual metode ---------- */

  speedUp() {
    this.frame(Vehicle, 'speedUp', () => this.own(Vehicle, 'speedUp'))
  }
  slowDown() {
    this.frame(Vehicle, 'slowDown', () => this.own(Vehicle, 'slowDown'))
  }
  turbo() {
    this.frame(Vehicle, 'turbo', () => this.own(Vehicle, 'turbo'))
  }
  brake() {
    this.frame(Vehicle, 'brake', () => this.own(Vehicle, 'brake'))
  }
  jump() {
    this.frame(Vehicle, 'jump', () => this.own(Vehicle, 'jump'))
  }
  addArmor() {
    this.frame(Vehicle, 'addArmor', () => this.own(Vehicle, 'addArmor'))
  }
  refuel() {
    this.frame(Vehicle, 'refuel', () => this.own(Vehicle, 'refuel'))
  }

  /* ---------- sealed ---------- */

  /** Kapija `sealed`: od ove klase se više ne izvodi, a JIT devirtualizuje pozive (mali bonus). */
  seal() {
    if (this.isSealed) return false
    this.sealedByGate = true
    this.modify(this.config.sealedBonus)
    return true
  }

  get isSealed() {
    return this.type.sealed || this.sealedByGate
  }
}
