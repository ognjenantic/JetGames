import { Vehicle } from '../Vehicle.js'

/*
 * Porodica dvotočkaša: lako, okretno, malo oklopa. Dobro leti sa rampe, loše trpi udarce.
 * Svaka klasa: konstruktor posle super() dodaje svoj pomak iz config.vehicles,
 * a override svojstva zove super (u C# prikazu `base`).
 */

export class Bike extends Vehicle {
  static id = 'Bike'
  static look = { ...Vehicle.look, family: 'bike', width: 0.5, length: 1.1, body: 0.15, wheel: 0.36, wheelW: 0.05, lift: 0, seat: 0.42 }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Bike.stats)
  }

  /** Lak ram: svako ubrzanje vredi malo više nego kod Vehicle-a. */
  speedUp() {
    this.frame(Bike, 'speedUp', () => {
      super.speedUp()
      this.own(Bike, 'speedUp')
    })
  }
}

export class Motorcycle extends Bike {
  static id = 'Motorcycle'
  static look = { ...Bike.look, width: 0.56, length: 1.28, wheel: 0.38, wheelW: 0.09, seat: 0.44, engine: true }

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
  static look = { ...Motorcycle.look, width: 0.44, length: 1.32, fairing: true }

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
  static look = { ...Motorcycle.look, width: 0.7, length: 1.45, wheel: 0.4, seat: 0.36, bars: true }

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
  static look = { ...Bike.look, width: 0.48, length: 0.92, wheel: 0.28, wheelW: 0.05, seat: 0.34, stand: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Bmx.stats)
  }

  /** Napravljen za skokove: sa rampe leti dalje od svega ostalog. */
  get launchPower() {
    return super.launchPower * this.config.vehicles.Bmx.launch
  }

  /** Bez base: pedale ubrzavaju bez trošenja goriva (zamenjuje ponašanje). */
  speedUp() {
    this.frame(Bmx, 'speedUp', () => {
      this.own(Bmx, 'speedUp')
    })
  }
}
