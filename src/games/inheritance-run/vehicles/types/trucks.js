import { Vehicle } from '../Vehicle.js'

/*
 * Porodica kamiona: sporo i teško, puno oklopa. Loše leti, odlično trpi prepreke.
 * Svaka klasa: konstruktor posle super() dodaje svoj pomak iz config.vehicles,
 * a override svojstva zove super (u C# prikazu `base`).
 */

export class Truck extends Vehicle {
  static id = 'Truck'
  static look = { ...Vehicle.look, width: 0.78, length: 2.1, body: 0.26, cabin: 0.92, cabinH: 0.42, lift: 0.1, wheel: 0.24, wheelW: 0.14, cargo: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Truck.stats)
  }

  /** Bez base: dizel ubrzava malo, ali ne troši gorivo (zamenjuje ponašanje). */
  speedUp() {
    this.frame(Truck, 'speedUp', () => {
      this.own(Truck, 'speedUp')
    })
  }

  /** Kamion nosi više oklopa. */
  addArmor() {
    this.frame(Truck, 'addArmor', () => {
      super.addArmor()
      this.own(Truck, 'addArmor')
    })
  }
}

export class MonsterTruck extends Truck {
  static id = 'MonsterTruck'
  static sealed = true
  static look = { ...Truck.look, width: 0.72, length: 1.6, body: 0.22, cabin: 0.62, cabinH: 0.2, lift: 0.34, wheel: 0.46, wheelW: 0.2, cargo: false }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.MonsterTruck.stats)
  }

  /** Ogromni točkovi i opruge: preko izuzetaka prelazi lakše od običnog kamiona. */
  get durability() {
    return super.durability * this.config.vehicles.MonsterTruck.durability
  }

  /** V8 motor: ubrzava kao da nije kamion. */
  speedUp() {
    this.frame(MonsterTruck, 'speedUp', () => {
      super.speedUp()
      this.own(MonsterTruck, 'speedUp')
    })
  }
}

export class Tanker extends Truck {
  static id = 'Tanker'
  static sealed = true
  static look = { ...Truck.look, length: 2.2, cabin: 0, tank: true, cargo: false }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Tanker.stats)
  }

  /** Cisterna od debelog čelika: najizdržljivije vozilo u igri. */
  get durability() {
    return super.durability * this.config.vehicles.Tanker.durability
  }

  /** Bez base: puni celu cisternu (zamenjuje ponašanje). */
  refuel() {
    this.frame(Tanker, 'refuel', () => {
      this.own(Tanker, 'refuel')
    })
  }
}
