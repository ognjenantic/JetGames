/*
 * Metode vozila koje kapije mogu da pozovu: JS ime (metoda na klasi) i C# ime (prikaz).
 * Svaka je virtual u Vehicle, a izvedene klase ih override-uju (vidi types/).
 */
export const METHODS = [
  { js: 'speedUp', cs: 'SpeedUp' },
  { js: 'slowDown', cs: 'SlowDown' },
  { js: 'turbo', cs: 'Turbo' },
  { js: 'brake', cs: 'Brake' },
  { js: 'jump', cs: 'Jump' },
  { js: 'addArmor', cs: 'AddArmor' },
  { js: 'refuel', cs: 'Refuel' },
]

export const METHOD_NAMES = METHODS.map((m) => m.js)

const csNames = Object.fromEntries(METHODS.map((m) => [m.js, m.cs]))

/** C# ime metode ili svojstva: 'speedUp' -> 'SpeedUp', 'launchPower' -> 'LaunchPower'. */
export const csName = (js) => csNames[js] ?? js.charAt(0).toUpperCase() + js.slice(1)
