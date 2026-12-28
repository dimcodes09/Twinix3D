/* npm run db: starts the local database and login system in Docker, and writes their keys to .env.local. */
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status) { console.error('Docker is not running. Open Docker Desktop, wait until it says it is running, then try again.'); process.exit(1) }
const run = (...a) => { const r = spawnSync('npx', ['supabase', ...a], { stdio: ['ignore', 'ignore', 'inherit'] }); if (r.status) process.exit(r.status) }
const up = execFileSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }); if (up.includes('supabase_db_twinix') && !up.includes('supabase_storage_twinix')) run('stop') // started before file storage was added. The data stays
run('start', '-x', 'realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor')
run('migration', 'up', '--local') // adds tables from newer versions, keeps your data
const s = Object.fromEntries([...execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).matchAll(/^(\w+)="?(.*?)"?$/gm)].map(m => [m[1], m[2]]))
const old = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : ''
if (old && !/SUPABASE_URL=http:\/\/(127\.0\.0\.1|localhost)/.test(old)) console.log('.env.local points to an online database, so it was left as it is.')
else {
  // your other lines, such as real Razorpay test keys, are kept. Without any, payments go to the practice bank (npm run bank)
  const mine = old.split('\n').filter(l => l.trim() && !/^SUPABASE_(URL|PUBLISHABLE_KEY|SECRET_KEY)=/.test(l)), random = () => randomBytes(24).toString('hex')
  if (!mine.some(l => l.startsWith('RAZORPAY_KEY_ID='))) mine.push('RAZORPAY_URL=http://localhost:5191', 'RAZORPAY_KEY_ID=rzp_test_practice', 'RAZORPAY_KEY_SECRET=' + random(), 'RAZORPAY_WEBHOOK_SECRET=' + random())
  // the same for the courier: without a Shiprocket account, parcels go to the practice courier that opens with the bank
  if (!mine.some(l => l.startsWith('SHIPROCKET_EMAIL='))) mine.push('SHIPROCKET_URL=http://localhost:5192', 'SHIPROCKET_EMAIL=practice@example.test', 'SHIPROCKET_PASSWORD=' + random(), 'SHIPROCKET_HOOK_TOKEN=' + random())
  // and for the 3D maker: without a Hugging Face key, every photo becomes the same practice vase (npm run maker)
  if (!mine.some(l => l.startsWith('PHOTO3D_URL='))) mine.push('PHOTO3D_URL=http://localhost:5193')
  for (const k of ['CRON_SECRET', 'LINK_SECRET']) if (!mine.some(l => l.startsWith(k + '='))) mine.push(k + '=' + random())
  writeFileSync('.env.local', [`SUPABASE_URL=${s.API_URL}`, `SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`, `SUPABASE_SECRET_KEY=${s.SECRET_KEY}`, ...mine, ''].join('\n'), { mode: 0o600 })
}
console.log('Database ready. Test emails arrive at http://localhost:54324')
