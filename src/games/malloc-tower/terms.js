/*
 * Pojmovi iz rada sa memorijom koje igra prikazuje (oznake, statusna traka) i
 * koji idu u karticu „Šta si naučio“. Ključ je id pojma; igra ga beleži prvi put
 * kada se pojam desi u partiji (npr. prvi heap-buffer-overflow).
 *
 * `group`: 'alloc' (alokacija), 'segment' (segmenti procesa), 'page' (straničenje), 'error' (greška).
 */
export const TERMS = {
  malloc: {
    term: 'malloc / new',
    group: 'alloc',
    text: 'Traži blok memorije na heap-u i vraća adresu njegovog početka. Blok ostaje zauzet dok ga ne oslobodiš sa free ili delete.',
  },
  alignment: {
    term: 'Poravnanje (alignment)',
    group: 'alloc',
    text: 'Alokator vraća adrese poravnate na 16 B, a procesor najbrže čita podatke sa poravnatih adresa. Razlika do sledeće granice je padding.',
  },
  realloc: {
    term: 'realloc',
    group: 'alloc',
    text: 'Menja veličinu postojećeg bloka. Ako iza bloka nema mesta, alokator ga kopira na novu adresu, pa stari pokazivači više ne važe.',
  },
  segments: {
    term: 'Segmenti procesa',
    group: 'segment',
    text: '.text je kod, .data i .bss su globalne promenljive, heap raste naviše od kraja .bss-a (brk), a stack raste naniže sa vrha adresnog prostora.',
  },
  misaligned: {
    term: 'Unutrašnja fragmentacija',
    group: 'error',
    text: 'Zahtev se zaokruži naviše do veličine koju alokator deli, pa deo bloka ostaje neiskorišćen. Mali gubitak, ali na hiljadama alokacija se skupi.',
  },
  overflow: {
    term: 'heap-buffer-overflow',
    group: 'error',
    text: 'Upis iza kraja alociranog bloka (npr. buf[n] u nizu od n elemenata). AddressSanitizer javlja koliko je bajtova desno od regiona pogođeno.',
  },
  underflow: {
    term: 'Buffer underflow',
    group: 'error',
    text: 'Pristup ispred početka bloka, najčešće indeks −1. ASan ga takođe prijavljuje kao heap-buffer-overflow, ali N bajtova levo od regiona.',
  },
  fragmentation: {
    term: 'Fragmentacija heap-a',
    group: 'error',
    text: 'Slobodna memorija je rascepkana na male rupe između zauzetih blokova, pa veliki zahtev ne uspeva iako ukupno ima dovoljno mesta.',
  },
  leak: {
    term: 'Memory leak',
    group: 'error',
    text: 'Blok koji je alociran, a na koji više ne pokazuje nijedan pokazivač, pa ne može ni da se oslobodi. Valgrind i LeakSanitizer ga javljaju na kraju programa.',
  },
  segfault: {
    term: 'Segmentation fault (SIGSEGV)',
    group: 'error',
    text: 'Pristup adresi koja nije mapirana u proces ili nema prava pristupa (npr. dereferenciran nullptr). Kernel šalje SIGSEGV i proces pada uz core dump.',
  },
  page: {
    term: 'Stranica (page)',
    group: 'page',
    text: 'Virtuelna memorija je podeljena na stranice, obično od 4 KiB. Tabela stranica preslikava virtuelnu stranicu (VPN) u fizički okvir (PFN).',
  },
  pageFault: {
    term: 'Page fault',
    group: 'page',
    text: 'Pristup stranici koja još nije u RAM-u. Minor page fault samo mapira okvir, a major mora prvo da učita stranicu sa diska.',
  },
  tlb: {
    term: 'TLB miss',
    group: 'page',
    text: 'TLB je keš procesora za skorašnja preslikavanja stranica. Kad preslikavanja nema u njemu, MMU mora da prođe kroz tabelu stranica.',
  },
  swap: {
    term: 'Swap',
    group: 'page',
    text: 'Kad ponestane RAM-a, OS izbacuje retko korišćene stranice na disk. Vraćanje takve stranice je major page fault i višestruko je sporije.',
  },
}

/** Pozivi alokacije za natpis na bloku; `n` je veličina bloka u bajtovima. */
const CALLS = [
  (n) => `malloc(${n})`,
  (n) => `new char[${n}]`,
  (n) => (n % 4 === 0 ? `calloc(${n / 4}, 4)` : `calloc(${n}, 1)`),
  (n) => `std::vector<char>(${n})`,
  (n) => (n % 8 === 0 ? `new int64_t[${n / 8}]` : `new char[${n}]`),
  (n) => `operator new(${n})`,
  (n) => `std::make_unique<char[]>(${n})`,
  (n) => (n % 16 === 0 ? `aligned_alloc(16, ${n})` : `malloc(${n})`),
]

export const allocCall = (n, seed) => CALLS[seed % CALLS.length](n)

/** Adresa kao u Memory View-u CLion debuggera: 0x0000'5591'a2c0. */
export function hex(address, digits = 12) {
  const raw = address.toString(16).padStart(digits, '0')
  return `0x${raw.replace(/(?=(?:.{4})+$)/g, "'").replace(/^'/, '')}`
}
