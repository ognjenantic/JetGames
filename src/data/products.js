/*
 * Jedini izvor istine za pet proizvoda: tekstovi za banner, paleta i veza ka mini igri.
 *
 * TODO(brand): `colors` su PRIVREMENE vrednosti. Zameniti ih tačnim hex kodovima
 * iz zvaničnih logotipa (gradient stopovi u SVG fajlovima sa jetbrains.com/company/brand).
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
    colors: { accent: '#21d789', from: '#21d789', via: '#009ae5', to: '#ed358c' },
  },
  {
    id: 'pycharm',
    name: 'PyCharm',
    short: 'PC',
    gameId: 'python-snake',
    description: 'IDE za Python: web razvoj, data science i rad sa virtuelnim okruženjima.',
    fact: 'TODO: zanimljiv podatak o PyCharm-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#21d789', from: '#fcf84a', via: '#21d789', to: '#07c3f2' },
  },
  {
    id: 'intellij-idea',
    name: 'IntelliJ IDEA',
    short: 'IJ',
    gameId: 'garbage-collector',
    description: 'IDE za Javu i Kotlin, sa pametnim inspekcijama i moćnim debuggerom.',
    fact: 'TODO: zanimljiv podatak o IntelliJ IDEA.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#fe2857', from: '#fc801d', via: '#fe2857', to: '#087cfa' },
  },
  {
    id: 'webstorm',
    name: 'WebStorm',
    short: 'WS',
    gameId: 'web-stack-memory',
    description: 'IDE za JavaScript i TypeScript, sa podrškom za React, Vue, Angular i Node.js.',
    fact: 'TODO: zanimljiv podatak o WebStorm-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#07c3f2', from: '#07c3f2', via: '#087cfa', to: '#fcf84a' },
  },
  {
    id: 'air',
    name: 'Air',
    short: 'AI',
    gameId: 'agent-chase',
    description: 'Okruženje u kom jedan developer upravlja sa više AI agenata odjednom.',
    fact: 'TODO: zanimljiv podatak o Air-u.',
    tip: 'TODO: savet za karticu „Šta si naučio“.',
    colors: { accent: '#8b8ff7', from: '#8b8ff7', via: '#c77dff', to: '#07c3f2' },
  },
].map((product) => ({ ...product, logo: logo(product.id) }))

export const getProduct = (id) => PRODUCTS.find((product) => product.id === id) ?? null
