import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const box = 'supabase_db_twinix'
export const LOCAL = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres' // as seen from inside the container
export const toolsReady = () => !spawnSync('docker', ['inspect', box], { stdio: 'ignore' }).status
/* Postgres tools come from the database container, so nothing has to be installed. The password travels in the environment, where no list of programs shows it */
export function pg(tool, url, args, o = {}) {
  const u = new URL(url), e = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1), PGSSLMODE: /^(127\.0\.0\.1|localhost)$/.test(u.hostname) ? 'disable' : 'require' }
  const r = spawnSync('docker', ['exec', '-i', ...['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGSSLMODE'].flatMap(k => ['-e', k]), box, tool, ...args], { env: e, input: o.input, stdio: [o.stdin ?? 'pipe', o.stdout ?? 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1e9 })
  if (r.status) throw Error(`${tool}: ${(r.stderr || r.error?.message || 'did not start').trim().slice(0, 1500)}`); return r.stdout ?? ''
}
export const ask = (url, q) => pg('psql', url, ['-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q }).trim()
/* a practice database on this computer that looks like a new Supabase project: its login and file tables, then all of ours from the database files */
export function emptyShop(db) {
  const url = LOCAL.replace(/postgres$/, db), dir = resolve(import.meta.dirname, '../supabase/migrations'), files = readdirSync(dir).sort(); ask(LOCAL, `create database ${db}`)
  const bare = pg('pg_dump', LOCAL, ['--schema-only', '--schema=auth', '--schema=storage', '--no-owner', '--no-privileges', '--no-publications']).replace(/^CREATE POLICY[\s\S]*?;$/gm, '').replace(/^CREATE TRIGGER .*EXECUTE FUNCTION (private|public)\..*;$/gm, '')
  ask(url, 'create schema extensions; create extension pgcrypto schema extensions; create extension "uuid-ossp" schema extensions; create extension pg_stat_statements schema extensions;\n' + bare)
  for (const f of files) ask(url, 'begin;\n' + readFileSync(join(dir, f), 'utf8').replace(/^create extension if not exists pg_cron;$/m, '').replace(/^select cron\.schedule.*$/gm, '') + '\ncommit;') // the timer can only live in the main database
  return { url, files: files.length }
}
