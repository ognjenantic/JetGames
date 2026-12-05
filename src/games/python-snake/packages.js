/*
 * Paketi koje zmija jede. Prikazuju se stilizovano (kutija u boji sa kratkom
 * oznakom), bez zvaničnih logotipa projekata.
 *
 * `version` je verzija koja se instalira, a `conflict` je zahtev koji se sa
 * njom ne slaže (npr. neki drugi paket traži `numpy<2`). Konflikt se pojavljuje
 * tek kada je paket već instaliran, jer tek tada ima sa čim da se sudari.
 */
export const PACKAGES = [
  { id: 'numpy', glyph: 'np', color: '#4dabcf', version: '2.1.3', conflict: '<2' },
  { id: 'pandas', glyph: 'pd', color: '#e70488', version: '2.2.3', conflict: '<2' },
  { id: 'requests', glyph: 'rq', color: '#f2b134', version: '2.32.3', conflict: '<2.30' },
  { id: 'django', glyph: 'dj', color: '#2ba977', version: '5.1.4', conflict: '<5' },
  { id: 'flask', glyph: 'fl', color: '#b9c2cc', version: '3.1.0', conflict: '<3' },
  { id: 'fastapi', glyph: 'fa', color: '#05998b', version: '0.115.6', conflict: '<0.100' },
  { id: 'pytest', glyph: 'pt', color: '#e3b341', version: '8.3.4', conflict: '<8' },
  { id: 'matplotlib', glyph: 'mpl', color: '#3d7ab8', version: '3.9.3', conflict: '<3.8' },
  { id: 'scipy', glyph: 'sp', color: '#8caae6', version: '1.14.1', conflict: '<1.10' },
  { id: 'torch', glyph: 'th', color: '#ee4c2c', version: '2.5.1', conflict: '<2' },
  { id: 'polars', glyph: 'pl', color: '#e0893a', version: '1.17.1', conflict: '<1' },
  { id: 'pydantic', glyph: 'pyd', color: '#e92063', version: '2.10.3', conflict: '<2' },
]
