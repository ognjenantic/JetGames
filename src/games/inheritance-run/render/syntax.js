/*
 * Bojenje C# koda kao u Rider-ovoj tamnoj temi (ključne reči plave, tipovi
 * ljubičasti, metode tirkizne). Koriste ga kapije na canvasu i code panel.
 */
export const CODE_COLORS = {
  keyword: '#6c95eb',
  type: '#c191ff',
  method: '#39cc9b',
  number: '#ed94c0',
  string: '#c9a26d',
  comment: '#85c46c',
  punct: '#bdbdbd',
  plain: '#d0d0d0',
}

const KEYWORDS = new Set([
  'abstract', 'base', 'class', 'else', 'false', 'if', 'new', 'null', 'override', 'private', 'protected',
  'public', 'return', 'sealed', 'this', 'true', 'var', 'virtual', 'void', 'float', 'int', 'bool',
])

const TOKEN = /(\/\/.*$)|("[^"]*")|(\d+(?:\.\d+)?f?)|([A-Za-z_]\w*)|(\s+)|(.)/g

/** Deli liniju C# koda na tokene { text, kind }; kind je ključ iz CODE_COLORS. */
export function tokenize(line) {
  const tokens = []
  for (const match of line.matchAll(TOKEN)) {
    const [text, comment, string, number, word, space] = match
    let kind = 'punct'
    if (comment) kind = 'comment'
    else if (string) kind = 'string'
    else if (number) kind = 'number'
    else if (space) kind = 'plain'
    else if (word) {
      const rest = line.slice(match.index + text.length)
      if (KEYWORDS.has(word)) kind = 'keyword'
      else if (/^\s*\(/.test(rest)) kind = 'method'
      else if (/^[A-Z]/.test(word)) kind = 'type'
      else kind = 'plain'
    }
    tokens.push({ text, kind })
  }
  return tokens
}
