/*
 * Web tehnologije za Web Stack Memory. Par čine dve različite kartice:
 * tehnologija (ikonica, ime, kategorija) i tipičan isečak koda iz fajla
 * te tehnologije. Ikonice su logotipi iz src/assets/stack/ (dok fajla nema,
 * prikazuje se pločica sa skraćenicom).
 */
export const STACK = [
  { id: 'react', name: 'React', abbr: 'Re', color: '#61dafb', category: 'UI biblioteka', file: 'App.jsx', code: 'const [n, setN] = useState(0)' },
  { id: 'vue', name: 'Vue', abbr: 'Vu', color: '#42b883', category: 'Framework', file: 'TodoList.vue', code: '<li v-for="t in todos">' },
  { id: 'angular', name: 'Angular', abbr: 'Ng', color: '#dd0031', category: 'Framework', file: 'app.component.ts', code: "@Component({ selector: 'app-root' })" },
  { id: 'svelte', name: 'Svelte', abbr: 'Sv', color: '#ff3e00', category: 'Kompajler', file: 'List.svelte', code: '{#each items as item}' },
  { id: 'typescript', name: 'TypeScript', abbr: 'TS', color: '#3178c6', category: 'Jezik', file: 'user.ts', code: 'interface User { id: number }' },
  { id: 'node', name: 'Node.js', abbr: 'Nd', color: '#5fa04e', category: 'Runtime', file: 'server.js', code: "import { readFile } from 'node:fs'" },
  { id: 'css', name: 'CSS', abbr: 'CSS', color: '#7e57c2', category: 'Stilovi', file: 'styles.css', code: '.grid { display: grid; gap: 1rem; }' },
  { id: 'html', name: 'HTML', abbr: '<>', color: '#e34f26', category: 'Markup', file: 'index.html', code: '<main><h1>Zdravo</h1></main>' },
  { id: 'tailwind', name: 'Tailwind CSS', abbr: 'Tw', color: '#38bdf8', category: 'Stilovi', file: 'Card.jsx', code: 'className="flex gap-4 p-6"' },
  { id: 'next', name: 'Next.js', abbr: 'Nx', color: '#e8e8e8', category: 'Framework', file: 'app/[slug]/page.tsx', code: 'export async function generateStaticParams()' },
  { id: 'vite', name: 'Vite', abbr: 'Vi', color: '#a78bfa', category: 'Build alat', file: 'vite.config.js', code: 'export default defineConfig({ plugins: [react()] })' },
  { id: 'vitest', name: 'Vitest', abbr: 'Vt', color: '#729b1b', category: 'Testovi', file: 'sum.test.js', code: 'expect(sum(1, 2)).toBe(3)' },
  { id: 'graphql', name: 'GraphQL', abbr: 'GQ', color: '#e10098', category: 'API jezik', file: 'schema.graphql', code: 'type Query { users: [User!]! }' },
  { id: 'express', name: 'Express', abbr: 'Ex', color: '#9da0a8', category: 'Server', file: 'app.js', code: "app.get('/api', (req, res) => res.json(data))" },
]

// Boje sintakse iz IDE Dark teme (nisu boje proizvoda).
export const SYNTAX = {
  plain: '#bcbec4',
  keyword: '#cf8e6d',
  string: '#6aab73',
  number: '#2aacb8',
  function: '#56a8f5',
  type: '#c77dbb',
  tag: '#d5b778',
  annotation: '#b3ae60',
}

const KEYWORDS = new Set([
  'const', 'let', 'export', 'default', 'function', 'async', 'await', 'import',
  'from', 'return', 'interface', 'type', 'as', 'in', 'number',
])

/** Mali tokenizer, dovoljan za bojenje kratkih isečaka. */
export function tokenize(code) {
  const pattern = /(\s+)|('[^']*'|"[^"]*")|(\d+)|(@?#?[A-Za-z_$][\w$]*)|(\S)/g
  const tokens = []
  const recent = [] // poslednja dva ne-prazna tokena
  let match
  while ((match = pattern.exec(code))) {
    const [text, space, string, number, word] = match
    let kind = 'plain'
    if (string) kind = 'string'
    else if (number) kind = 'number'
    else if (word) {
      const afterLt = recent.at(-1) === '<' || (recent.at(-1) === '/' && recent.at(-2) === '<')
      if (word.startsWith('@')) kind = 'annotation'
      else if (word.startsWith('#') || KEYWORDS.has(word)) kind = 'keyword'
      else if (afterLt) kind = 'tag'
      else if (code[pattern.lastIndex] === '(') kind = 'function'
      else if (/^[A-Z]/.test(word)) kind = 'type'
    }
    tokens.push({ text, kind })
    if (!space) recent.push(text)
  }
  return tokens
}

/** Tamna ili svetla slova, zavisno od svetline pozadine pločice. */
function inkFor(hex) {
  const value = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#19191c' : '#ffffff'
}

for (const tech of STACK) {
  tech.tokens = tokenize(tech.code)
  tech.ink = inkFor(tech.color)
}
