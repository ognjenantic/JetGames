import { Vehicle } from '../Vehicle.js'

/*
 * Porodica automobila: srednja masa i oklop, najdublje stablo (do tri nivoa).
 * Svaka klasa: konstruktor posle super() dodaje svoj pomak iz config.vehicles,
 * a override svojstva zove super (u C# prikazu `base`).
 */

export class Car extends Vehicle {
  static id = 'Car'
  static look = { ...Vehicle.look, width: 0.62, body: 0.24 }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Car.stats)
  }

  /** ABS: kočenje uz to i štiti. */
  brake() {
    this.frame(Car, 'brake', () => {
      super.brake()
      this.own(Car, 'brake')
    })
  }
}

export class SportsCar extends Car {
  static id = 'SportsCar'
  static look = { ...Car.look, width: 0.68, body: 0.19, cabin: 0.54, cabinH: 0.15, lift: 0.03 }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.SportsCar.stats)
  }

  /** Sportski menjač: više brzine, više goriva. */
  speedUp() {
    this.frame(SportsCar, 'speedUp', () => {
      super.speedUp()
      this.own(SportsCar, 'speedUp')
    })
  }
}

export class RaceCar extends SportsCar {
  static id = 'RaceCar'
  static sealed = true
  static look = { ...SportsCar.look, spoiler: true, number: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.RaceCar.stats)
  }

  /** Aerodinamika: na rampi krilo daje uzgon. */
  get launchPower() {
    return super.launchPower * this.config.vehicles.RaceCar.launch
  }

  /** Trkački turbo: najbrži, ali skida oklop. */
  turbo() {
    this.frame(RaceCar, 'turbo', () => {
      super.turbo()
      this.own(RaceCar, 'turbo')
    })
  }
}

export class DragRacer extends SportsCar {
  static id = 'DragRacer'
  static sealed = true
  static look = { ...SportsCar.look, wheel: 0.3, wheelW: 0.17, cabinH: 0.12, spoiler: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.DragRacer.stats)
  }

  /** Nitro: base.Turbo() dvaput, sa duplom cenom. */
  turbo() {
    this.frame(DragRacer, 'turbo', () => {
      super.turbo()
      super.turbo()
      this.own(DragRacer, 'turbo')
    })
  }
}

export class Van extends Car {
  static id = 'Van'
  static sealed = true
  static look = { ...Car.look, width: 0.66, cabin: 0.96, cabinH: 0.34 }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.Van.stats)
  }

  /** Kutija na točkovima: prima udarce celim bokom. */
  get durability() {
    return super.durability * this.config.vehicles.Van.durability
  }

  /** Veliki rezervoar: sipa duplo. */
  refuel() {
    this.frame(Van, 'refuel', () => {
      super.refuel()
      this.own(Van, 'refuel')
    })
  }
}

export class OffRoadCar extends Car {
  static id = 'OffRoadCar'
  static look = { ...Car.look, lift: 0.14, wheel: 0.22, wheelW: 0.12, cabin: 0.72, spare: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.OffRoadCar.stats)
  }

  /** Vešanje ublaži sletanje. */
  jump() {
    this.frame(OffRoadCar, 'jump', () => {
      super.jump()
      this.own(OffRoadCar, 'jump')
    })
  }
}

export class RallyCar extends OffRoadCar {
  static id = 'RallyCar'
  static sealed = true
  static look = { ...OffRoadCar.look, lift: 0.1, spare: false, roofLights: true, number: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.RallyCar.stats)
  }

  /** Bez base: reli vozač usporava bez gubitka brzine (zamenjuje ponašanje). */
  slowDown() {
    this.frame(RallyCar, 'slowDown', () => {
      this.own(RallyCar, 'slowDown')
    })
  }
}

export class DuneBuggy extends OffRoadCar {
  static id = 'DuneBuggy'
  static sealed = true
  static look = { ...OffRoadCar.look, body: 0.13, cabin: 0, spare: false, cage: true }

  constructor(config) {
    super(config)
    this.modify(config.vehicles.DuneBuggy.stats)
  }

  /** Lagan ram i dug hod opruga: odskoči sa rampe. */
  get launchPower() {
    return super.launchPower * this.config.vehicles.DuneBuggy.launch
  }

  /** Dugi hod opruga: odskoči visoko. */
  jump() {
    this.frame(DuneBuggy, 'jump', () => {
      super.jump()
      this.own(DuneBuggy, 'jump')
    })
  }
}
