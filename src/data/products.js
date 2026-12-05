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
    gameId: 'malloc-tower',
    description: 'IDE za C i C++, sa ugrađenom podrškom za CMake, debagovanje i refaktorisanje.',
    fact:
      'CLion je izašao u aprilu 2015, a nastao je iz C++ podrške koju je JetBrains prvo razvijao za AppCode, svoj IDE za iOS i macOS. Za prve dve nedelje preuzet je oko 30.000 puta.',
    tip: 'Tokom debagovanja izaberi pokazivač i otvori Memory View: vidiš sirove bajtove oko te adrese. Greške iz igre (heap-buffer-overflow, curenja) CLion hvata preko AddressSanitizer-a i Valgrind Memcheck-a, sa tačnom linijom koda.',
    colors: { accent: '#00d980', from: '#00d980', via: '#009ae5', to: '#ff2d90' },
  },
  {
    id: 'pycharm',
    name: 'PyCharm',
    short: 'PC',
    gameId: 'python-snake',
    description: 'IDE za Python: web razvoj, data science i rad sa virtuelnim okruženjima.',
    fact:
      'PyCharm 1.0 je izašao u oktobru 2010. kao IDE za Python i Django. Od 2025. Community i Professional su spojeni u jedan PyCharm, čije su osnovne funkcije besplatne, uključujući Jupyter notebook-e.',
    tip: 'Kad import ne može da se razreši, Alt+Enter (⌥↩) nudi da odmah instaliraš paket, a PyCharm upozori i kad paketi iz requirements.txt nisu instalirani.',
    colors: { accent: '#00d886', from: '#f0eb18', via: '#00d886', to: '#00c4f4' },
  },
  {
    id: 'intellij-idea',
    name: 'IntelliJ IDEA',
    short: 'IJ',
    gameId: 'garbage-collector',
    description: 'IDE za Javu i Kotlin, sa pametnim inspekcijama i moćnim debuggerom.',
    fact:
      'Prva verzija IntelliJ IDEA izašla je u januaru 2001. i bila je među prvim Java IDE-ima sa naprednom navigacijom kroz kod i refaktorisanjem. Google je na njegovoj open-source verziji napravio Android Studio.',
    tip: 'Tokom debagovanja, Memory tab u debuggeru pokazuje koliko objekata svake klase živi na heap-u i koliko ih je nastalo od prethodne tačke prekida.',
    colors: { accent: '#fe2857', from: '#fc801d', via: '#fe2857', to: '#007eff' },
  },
  {
    id: 'webstorm',
    name: 'WebStorm',
    short: 'WS',
    gameId: 'web-stack-memory',
    description: 'IDE za JavaScript i TypeScript, sa podrškom za React, Vue, Angular i Node.js.',
    fact:
      'WebStorm je 2010. krenuo kao Web IDE sa dva izdanja: Standard je postao WebStorm, a PHP Developer je postao PhpStorm. Od oktobra 2024. besplatan je za nekomercijalnu upotrebu.',
    tip: 'Alt+F7 (⌥F7) je Find Usages i u pravom WebStorm-u: pokazuje svako mesto u projektu gde se koristi funkcija, komponenta ili promenljiva.',
    colors: { accent: '#00c4f4', from: '#00c4f4', via: '#007dfe', to: '#f0eb18' },
  },
  {
    id: 'air',
    name: 'Air',
    short: 'AI',
    gameId: 'agent-chase',
    description: 'Okruženje u kom jedan developer upravlja sa više AI agenata odjednom.',
    fact:
      'Air je u martu 2026. izašao kao public preview, napravljen na osnovi Fleet-a, JetBrains-ovog ugašenog editora. Ne dolazi ni sa jednim agentom: Codex, Claude, Gemini, Copilot i Junie se povezuju preko tvojih pretplata ili API ključeva.',
    tip: 'Daj svakom agentu poseban zadatak i pusti ga u sopstvenom Git worktree-u ili Docker kontejneru, da agenti ne menjaju iste fajlove u isto vreme.',
    colors: { accent: '#00dfe3', from: '#00dfe3', via: '#a8e5e7', to: '#1e6296' },
  },
  {
    id: 'datagrip',
    name: 'DataGrip',
    short: 'DG',
    gameId: 'query-racer',
    description: 'IDE za baze podataka i SQL: pametno dopunjavanje upita, rad sa šemom i sa više baza odjednom.',
    fact:
      'Pre nego što je dobio ime, DataGrip se zvao 0xDBE i bio je u Early Access programu skoro godinu i po. Verzija 1.0 je izašla 16. decembra 2015.',
    tip: 'Ctrl+Enter (⌘↩) izvršava upit na kom je kursor, a Ctrl+Space dopunjava imena tabela i kolona direktno iz šeme baze.',
    // Akcenat je roze iz logotipa, da se DataGrip ne bi mešao sa CLion-ovom zelenom.
    colors: { accent: '#ff43f2', from: '#00d980', via: '#7256ff', to: '#ff43f2' },
  },
  {
    id: 'rider',
    name: 'Rider',
    short: 'RD',
    gameId: 'inheritance-run',
    description: 'IDE za .NET i C#: ASP.NET, Unity, Unreal Engine i desktop aplikacije, sa analizom koda iz ReSharper-a.',
    fact:
      'Rider 1.0 je izašao u avgustu 2017. Interfejs je IntelliJ platforma, a C# kod analizira ReSharper, koji radi kao poseban .NET proces u pozadini. Od oktobra 2024. besplatan je za nekomercijalnu upotrebu.',
    tip: 'Ikonice na margini pored metode pokazuju šta ona override-uje i ko nju override-uje: klik vodi do base verzije ili do izvedenih klasa. Celo stablo nasleđivanja vidiš u Type Hierarchy prozoru.',
    colors: { accent: '#ffb700', from: '#007dfe', via: '#ffb700', to: '#ff0a67' },
  },
].map((product) => ({ ...product, logo: logo(product.id) }))

export const getProduct = (id) => PRODUCTS.find((product) => product.id === id) ?? null
