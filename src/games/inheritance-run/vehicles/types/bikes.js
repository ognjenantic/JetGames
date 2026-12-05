import { Vehicle } from '../Vehicle.js'

/*
 * Porodica dvotočkaša: lako, okretno, malo oklopa. Dobro leti sa rampe, loše trpi udarce.
 * Svaka klasa: konstruktor posle super() dodaje svoj pomak iz config.vehicles,
 * a override svojstva zove super (u C# prikazu `base`).
 */

export class Bike extends Vehicle {
  static id = 'Bike'
  static look = { ...Vehicle.look, family: 'bike', width: 0.22, body: 0.15, wheel: 0.34, wheelW: 0.07, lift: 0, rider: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Bike.stats)
  }

  /** Lak ram: odraz je jači nego kod Vehicle-a. */
  jump() {
    this.frame(Bike, 'jump', () => {
      super.jump()
      this.own(Bike, 'jump')
    })
  }
}

export class Motorcycle extends Bike {
  static id = 'Motorcycle'
  static look = { ...Bike.look, width: 0.3, body: 0.2, wheelW: 0.1, exhaust: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Motorcycle.stats)
  }

  /** Jak motor: još brže, ali se teže drži traka. */
  turbo() {
    this.frame(Motorcycle, 'turbo', () => {
      super.turbo()
      this.own(Motorcycle, 'turbo')
    })
  }
}

export class SuperBike extends Motorcycle {
  static id = 'SuperBike'
  static sealed = true
  static look = { ...Motorcycle.look, width: 0.34, fairing: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.SuperBike.stats)
  }

  /** Trkački motor: svako ubrzanje vredi više. */
  speedUp() {
    this.frame(SuperBike, 'speedUp', () => {
      super.speedUp()
      this.own(SuperBike, 'speedUp')
    })
  }
}

export class Chopper extends Motorcycle {
  static id = 'Chopper'
  static sealed = true
  static look = { ...Motorcycle.look, width: 0.36, bars: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Chopper.stats)
  }

  /** Težak ram i široke gume: izdrži više od običnog motora. */
  get durability() {
    return super.durability * this.config.vehicles.Chopper.durability
  }

  /** Debeli ram nosi više oklopa (i težine). */
  addArmor() {
    this.frame(Chopper, 'addArmor', () => {
      super.addArmor()
      this.own(Chopper, 'addArmor')
    })
  }
}

export class Bmx extends Bike {
  static id = 'Bmx'
  static sealed = true
  static look = { ...Bike.look, width: 0.18, body: 0.06, wheel: 0.27, wheelW: 0.05, stand: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Bmx.stats)
  }

  /** Napravljen za skokove: sa rampe leti dalje od svega ostalog. */
  get launchPower() {
    return super.launchPower * this.config.vehicles.Bmx.launch
  }

  /** Bike.Jump() + trik u vazduhu: veći odraz, rizičnije sletanje. */
  jump() {
    this.frame(Bmx, 'jump', () => {
      super.jump()
      this.own(Bmx, 'jump')
    })
  }
}
