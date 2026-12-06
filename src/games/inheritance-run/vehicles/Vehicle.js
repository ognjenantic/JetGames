/*
 * Koren hijerarhije vozila. Ovo je prava hijerarhija klasa: izvedene klase koriste
 * `extends`, konstruktor poziva `super()` (u C# prikazu `: base()`), a override
 * metode zove `super.x()` (u C# prikazu `base.X()`). Statistike i
 * ponašanje dolaze iz lanca klasa, ne iz velikog switch-a.
 *
 * Statički podaci klase (nasleđuju se kao i sve statičko u JS-u):
 *   id      ime klase u igri i u C# prikazu (ne `name`, jer build skraćuje imena klasa)
 *   sealed  klasa je zapečaćena, iz nje se ne može izvoditi
 *   look    kako se vozilo crta (render/vehicleArt.js); izvedena klasa menja samo deo
 *
 * Metode (speedUp, addArmor) su "virtual": poziv ide kroz JS prototipove, pa se izvršava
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
  // Osnovno vozilo je "prototip": šasija, četiri točka i kocka-jezgro (render/vehicleArt.js
  // drawBase). Izvedene klase biraju family ('car' ili 'bike') i svoje dimenzije.
  static look = {
    family: 'base',
    width: 0.66, // širina (trake)
    length: 1.2, // dužina (trake)
    body: 0.07, // visina šasije
    lift: 0.1, // razmak od tla
    wheel: 0.26, // prečnik točka
    wheelW: 0.11,
  }

  /**
   * @param {object} config ceo CONFIG (vrednosti klasa su u config.vehicles)
   */
  constructor(config) {
    this.config = config
    this.stats = { ...config.vehicles.Vehicle.stats }
    this.history = [] // pozvane metode: { method }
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

  stat(key) {
    return this.stats[key] ?? 0
  }

  get speed() {
    return this.stat('speed')
  }
  get armor() {
    return this.stat('armor')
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
    return this.record({ method }, () => this[method]())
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
  replay(history) {
    for (const entry of history) {
      this[entry.method]()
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
  addArmor() {
    this.frame(Vehicle, 'addArmor', () => this.own(Vehicle, 'addArmor'))
  }

  /** Klasa je `sealed` (list stabla): iz nje se više ne izvodi. */
  get isSealed() {
    return this.type.sealed
  }
}
