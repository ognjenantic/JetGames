/*
 * SQL upiti za Query Racer. Svaki upit ima zadatak (prikazuje se kao komentar
 * iznad koda i ne kuca se), koncept koji uči i lažni rezultat izvršavanja
 * za Output panel. Novi red se kuca Enter-om, a uvlačenje posle njega editor
 * dodaje sam (kao u DataGrip-u), pa razmake na početku reda ne treba kucati.
 *
 * Pravila za tekstove: bez razmaka na kraju reda i bez tabova, uvlačenje su
 * dva razmaka.
 */
export const QUERIES = [
  {
    id: 'top-customers',
    title: 'Top 5 kupaca po potrošnji',
    concept: 'JOIN + GROUP BY',
    result: '5 rows retrieved',
    sql: `SELECT c.name, SUM(o.total) AS spent
FROM customers c
JOIN orders o ON o.customer_id = c.id
GROUP BY c.name
ORDER BY spent DESC
LIMIT 5;`,
  },
  {
    id: 'new-user',
    title: 'Dodaj novog korisnika',
    concept: 'INSERT',
    result: '1 row affected',
    sql: `INSERT INTO users (email, name, created_at)
VALUES ('ana@jetbrains.dev', 'Ana', NOW());`,
  },
  {
    id: 'price-up',
    title: 'Poskupi IDE-ove koji su na stanju za 10%',
    concept: 'UPDATE',
    result: '6 rows affected',
    sql: `UPDATE products
SET price = price * 1.1
WHERE category = 'ide'
  AND stock > 0;`,
  },
  {
    id: 'create-scores',
    title: 'Napravi tabelu za leaderboard',
    concept: 'CREATE TABLE',
    result: 'completed',
    sql: `CREATE TABLE scores (
  id SERIAL PRIMARY KEY,
  nickname VARCHAR(16) NOT NULL,
  score INT DEFAULT 0
);`,
  },
  {
    id: 'old-sessions',
    title: 'Obriši sesije starije od 30 dana',
    concept: 'DELETE + INTERVAL',
    result: '128 rows affected',
    sql: `DELETE FROM sessions
WHERE last_seen < NOW() - INTERVAL '30 days';`,
  },
  {
    id: 'big-categories',
    title: 'Kategorije sa više od 10 proizvoda',
    concept: 'HAVING',
    result: '3 rows retrieved',
    sql: `SELECT category, COUNT(*) AS total
FROM products
GROUP BY category
HAVING COUNT(*) > 10;`,
  },
  {
    id: 'monthly-revenue',
    title: 'Prihod po mesecima',
    concept: 'WITH (CTE)',
    result: '12 rows retrieved',
    sql: `WITH monthly AS (
  SELECT DATE_TRUNC('month', paid_at) AS m,
    SUM(amount) AS revenue
  FROM payments
  GROUP BY m
)
SELECT * FROM monthly ORDER BY m;`,
  },
  {
    id: 'rank-players',
    title: 'Rang lista igrača Query Racer-a',
    concept: 'Window funkcija',
    result: '10 rows retrieved',
    sql: `SELECT name, score,
  RANK() OVER (ORDER BY score DESC) AS place
FROM leaderboard
WHERE game = 'query-racer';`,
  },
  {
    id: 'no-orders',
    title: 'Korisnici koji nikad nisu naručili',
    concept: 'LEFT JOIN + IS NULL',
    result: '42 rows retrieved',
    sql: `SELECT u.email
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL;`,
  },
  {
    id: 'transfer',
    title: 'Prebaci 100 sa računa 1 na račun 2',
    concept: 'Transakcija',
    result: 'completed',
    sql: `BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;`,
  },
]

// Boje sintakse iz IDE Dark teme (nisu boje proizvoda).
export const SQL_COLORS = {
  plain: '#bcbec4',
  keyword: '#cf8e6d',
  string: '#6aab73',
  number: '#2aacb8',
  function: '#56a8f5',
  comment: '#7a7e85',
}

const KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'ON', 'GROUP', 'BY', 'ORDER', 'DESC',
  'LIMIT', 'AS', 'AND', 'OR', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'PRIMARY', 'KEY', 'NOT', 'NULL', 'DEFAULT', 'HAVING', 'WITH',
  'OVER', 'IS', 'INTERVAL', 'BEGIN', 'COMMIT', 'SERIAL', 'VARCHAR', 'INT',
])

/** Vrsta tokena za svaki znak upita (za bojenje sintakse znak po znak). */
export function highlight(sql) {
  const pattern = /('[^']*')|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\s+)|(\S)/g
  const kinds = []
  let match
  while ((match = pattern.exec(sql))) {
    const [text, string, number, word] = match
    let kind = 'plain'
    if (string) kind = 'string'
    else if (number) kind = 'number'
    else if (word) {
      if (KEYWORDS.has(word)) kind = 'keyword'
      else if (sql[pattern.lastIndex] === '(') kind = 'function'
    }
    for (let i = 0; i < text.length; i++) kinds.push(kind)
  }
  return kinds
}
