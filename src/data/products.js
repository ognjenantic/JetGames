/*
 * Jedini izvor istine za proizvode: tekstovi za banner, paleta i veza ka mini igri.
 *
 * `colors` su preuzete iz gradijenata zvaničnih logotipa (src/assets/logos/*.svg).
 *
 * Logotipi se učitavaju iz src/assets/logos/<id>.svg; dok fajl ne postoji,
 * <ProductLogo> prikazuje rezervnu pločicu sa inicijalima.
 */

const logoUrls = import.meta.glob('../assets/logos/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})

const logo = (id) => logoUrls[`../assets/logos/${id}.svg`] ?? null

export const PRODUCTS = [
  {
    id: 'clion',
    name: 'CLion',
    short: 'CL',
    gameId: 'shortcut-hero',
    description: 'IDE za C i C++, sa ugrađenom podrškom za CMake, debagovanje i refaktorisanje.',
    fact: 'TODO: zanimljiv podatak o CLion-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#00d980', from: '#00d980', via: '#009ae5', to: '#ff2d90' },
  },
  {
    id: 'pycharm',
    name: 'PyCharm',
    short: 'PC',
    gameId: 'python-snake',
    description: 'IDE za Python: web razvoj, data science i rad sa virtuelnim okruženjima.',
    fact: 'TODO: zanimljiv podatak o PyCharm-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#00d886', from: '#f0eb18', via: '#00d886', to: '#00c4f4' },
  },
  {
    id: 'intellij-idea',
    name: 'IntelliJ IDEA',
    short: 'IJ',
    gameId: 'garbage-collector',
    description: 'IDE za Javu i Kotlin, sa pametnim inspekcijama i moćnim debuggerom.',
    fact: 'TODO: zanimljiv podatak o IntelliJ IDEA.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#fe2857', from: '#fc801d', via: '#fe2857', to: '#007eff' },
  },
  {
    id: 'webstorm',
    name: 'WebStorm',
    short: 'WS',
    gameId: 'web-stack-memory',
    description: 'IDE za JavaScript i TypeScript, sa podrškom za React, Vue, Angular i Node.js.',
    fact: 'TODO: zanimljiv podatak o WebStorm-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#00c4f4', from: '#00c4f4', via: '#007dfe', to: '#f0eb18' },
  },
  {
    id: 'air',
    name: 'Air',
    short: 'AI',
    gameId: 'agent-chase',
    description: 'Okruženje u kom jedan developer upravlja sa više AI agenata odjednom.',
    fact: 'TODO: zanimljiv podatak o Air-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#00dfe3', from: '#00dfe3', via: '#a8e5e7', to: '#1e6296' },
  },
  {
    id: 'datagrip',
    name: 'DataGrip',
    short: 'DG',
    gameId: 'query-racer',
    description: 'IDE za baze podataka i SQL: pametno dopunjavanje upita, rad sa šemom i sa više baza odjednom.',
    fact: 'TODO: zanimljiv podatak o DataGrip-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    // Akcenat je roze iz logotipa, da se DataGrip ne bi mešao sa CLion-ovom zelenom.
    colors: { accent: '#ff43f2', from: '#00d980', via: '#7256ff', to: '#ff43f2' },
  },
].map((product) => ({ ...product, logo: logo(product.id) }))

export const getProduct = (id) => PRODUCTS.find((product) => product.id === id) ?? null
