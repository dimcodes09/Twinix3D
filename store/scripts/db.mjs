/* npm run db: starts the local database and login system in Docker, and writes their keys to .env.local. */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status) { console.error('Docker is not running. Open Docker Desktop, wait until it says it is running, then try again.'); process.exit(1) }
const run = (...a) => { const r = spawnSync('npx', ['supabase', ...a], { stdio: ['ignore', 'ignore', 'inherit'] }); if (r.status) process.exit(r.status) }
const up = execFileSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }); if (up.includes('supabase_db_twinix') && !up.includes('supabase_storage_twinix')) run('stop') // started before file storage was added. The data stays
run('start', '-x', 'realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor')
run('migration', 'up', '--local') // adds tables from newer versions, keeps your data
const s = Object.fromEntries([...execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).matchAll(/^(\w+)="?(.*?)"?$/gm)].map(m => [m[1], m[2]]))
const old = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : ''
if (old && !/SUPABASE_URL=http:\/\/(127\.0\.0\.1|localhost)/.test(old)) console.log('.env.local points to an online database, so it was left as it is.')
else writeFileSync('.env.local', `SUPABASE_URL=${s.API_URL}\nSUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}\nSUPABASE_SECRET_KEY=${s.SECRET_KEY}\n`, { mode: 0o600 })
console.log('Database ready. Test emails arrive at http://localhost:54324')
