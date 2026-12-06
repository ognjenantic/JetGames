/*
 * Globalni leaderboard: Cloudflare Pages Function (ruta /api/scores) nad D1 bazom (binding DB).
 *
 *   GET  /api/scores  → { games: { [gameId]: [{ nickname, score, date }] }, overall: [{ nickname, score }] }
 *   POST /api/scores  { gameId, nickname, score } → { rank, best }
 *
 * Po igri se računa najbolji rezultat svakog nadimka (bez obzira na velika i mala slova), pa jedan
 * igrač ne može da popuni listu. Ukupno je zbir najboljih rezultata po igri.
 * Tabela se pravi sama na prvom zahtevu, pa šemu ne treba ručno pokretati.
 */
import { GAME_IDS, nicknameError, normalizeNickname, scoreError } from '../../src/features/leaderboard/rules.js'

const TOP_N = 10
const RATE_LIMIT = 10 // upisa po IP-u
const RATE_WINDOW = 60_000 // ms
const MAX_BODY = 1024 // bajtova

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY,
    game_id TEXT NOT NULL,
    nickname TEXT NOT NULL COLLATE NOCASE,
    score INTEGER NOT NULL,
    ip TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS scores_game_score ON scores (game_id, score DESC)',
  'CREATE INDEX IF NOT EXISTS scores_ip_time ON scores (ip, created_at)',
]

// Najbolji rezultat svakog nadimka u svakoj igri; uz MAX() SQLite vraća ostale kolone iz tog reda.
const BEST = `best AS (
  SELECT game_id, nickname, MAX(score) AS score, created_at
  FROM scores
  GROUP BY game_id, nickname
)`

const TOP_PER_GAME = `WITH ${BEST}, ranked AS (
  SELECT game_id, nickname, score, created_at,
    ROW_NUMBER() OVER (PARTITION BY game_id ORDER BY score DESC, created_at ASC) AS pos
  FROM best
)
SELECT game_id, nickname, score, created_at FROM ranked WHERE pos <= ?1 ORDER BY game_id, pos`

const TOP_OVERALL = `WITH ${BEST}
SELECT MAX(nickname) AS nickname, SUM(score) AS score
FROM best
GROUP BY nickname COLLATE NOCASE
ORDER BY score DESC, MIN(created_at) ASC
LIMIT ?1`

// Modul živi dok živi izolat, pa se šema proverava jednom po izolatu, a ne na svakom zahtevu.
let schemaReady = null

function ensureSchema(db) {
  schemaReady ??= db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((error) => {
    schemaReady = null
    throw error
  })
  return schemaReady
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

const fail = (status, error) => json({ error }, status)

/** IP se ne čuva u izvornom obliku, samo SHA-256 heš (dovoljan za ograničenje upisa). */
async function hashIp(ip) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`jetbrains-leaderboard:${ip}`))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function withDb(env, handler) {
  if (!env.DB) return fail(503, 'Baza leaderboard-a nije povezana (binding DB).')
  try {
    await ensureSchema(env.DB)
    return await handler(env.DB)
  } catch (error) {
    console.error('leaderboard', error)
    return fail(500, 'Greška na serveru. Pokušaj ponovo.')
  }
}

export const onRequestGet = ({ env }) =>
  withDb(env, async (db) => {
    const [perGame, overall] = await db.batch([
      db.prepare(TOP_PER_GAME).bind(TOP_N),
      db.prepare(TOP_OVERALL).bind(TOP_N),
    ])
    const games = Object.fromEntries(GAME_IDS.map((id) => [id, []]))
    for (const row of perGame.results) {
      games[row.game_id]?.push({ nickname: row.nickname, score: row.score, date: row.created_at })
    }
    return json({
      games,
      overall: overall.results.map((row) => ({ nickname: row.nickname, score: row.score })),
    })
  })

export const onRequestPost = ({ request, env }) =>
  withDb(env, async (db) => {
    const text = await request.text()
    if (text.length > MAX_BODY) return fail(400, 'Zahtev je prevelik.')
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return fail(400, 'Neispravan zahtev.')
    }
    if (!body || typeof body !== 'object') return fail(400, 'Neispravan zahtev.')

    const { gameId, score } = body
    const nickname = normalizeNickname(body.nickname)
    const invalid = scoreError(gameId, score) ?? nicknameError(nickname)
    if (invalid) return fail(400, invalid)

    const ip = await hashIp(request.headers.get('CF-Connecting-IP') ?? 'local')
    const now = Date.now()
    const recent = await db
      .prepare('SELECT COUNT(*) AS n FROM scores WHERE ip = ?1 AND created_at > ?2')
      .bind(ip, now - RATE_WINDOW)
      .first('n')
    if (recent >= RATE_LIMIT) return fail(429, 'Previše upisa za kratko vreme. Sačekaj minut pa pokušaj ponovo.')

    const [, best, better] = await db.batch([
      db
        .prepare('INSERT INTO scores (game_id, nickname, score, ip, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
        .bind(gameId, nickname, score, ip, now),
      db.prepare('SELECT MAX(score) AS best FROM scores WHERE game_id = ?1 AND nickname = ?2').bind(gameId, nickname),
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM (
            SELECT MAX(score) AS best FROM scores WHERE game_id = ?1 GROUP BY nickname
          ) WHERE best > (SELECT MAX(score) FROM scores WHERE game_id = ?1 AND nickname = ?2)`,
        )
        .bind(gameId, nickname),
    ])
    return json({ rank: better.results[0].n + 1, best: best.results[0].best })
  })
