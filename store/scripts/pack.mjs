/* Builds a copy of the shop for Cloudflare in a new folder. Never in this one: the tool packs every settings file it finds into the shop. Used by cloud.mjs (try it here) and online.mjs (put it online). */
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
export const from = resolve(import.meta.dirname, '..'), stop = s => { throw Error(s) }
export const newCopy = () => mkdtempSync(join(tmpdir(), 'twinix-cloud-')), throwAway = to => { for (const d of [to, to + '-door']) rmSync(d, { recursive: true, force: true, maxRetries: 5 }) }
export const open = to => join(to, 'node_modules/@opennextjs/cloudflare/dist/cli/index.js'), wrangler = to => join(to, 'node_modules/wrangler/bin/wrangler.js')
/* the names of all settings, as listed in .env.example */
export const names = [...new Set([...readFileSync(join(from, '.env.example'), 'utf8').matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map(m => m[1]))]
export function pack(to, env) {
  for (const n of readdirSync(from)) if (!['.next', '.next-preview', '.open-next', '.wrangler', 'tests'].includes(n) && !/^\.(env|dev\.vars)/.test(n)) execFileSync('cp', [process.platform === 'darwin' ? '-Rc' : '-R', join(from, n), to])
  console.log('Building, about half a minute.')
  const built = spawnSync(process.execPath, [open(to), 'build'], { cwd: to, env, encoding: 'utf8' }); if (built.status) stop('The shop does not build for Cloudflare:\n' + (built.stdout + built.stderr).slice(-3000))
}
/* The front door with the shop's files that never change, in a folder beside the copy: inside it, the tool would mix up the two. */
export function door(to, home, project) {
  const at = to + '-door', site = join(at, 'site'); mkdirSync(site, { recursive: true }); cpSync(join(to, '.open-next/assets'), site, { recursive: true })
  cpSync(join(from, 'front/worker.js'), join(site, '_worker.js')); cpSync(join(from, 'front/routes.json'), join(site, '_routes.json'))
  writeFileSync(join(at, 'wrangler.json'), JSON.stringify({ name: project, pages_build_output_dir: 'site', compatibility_date: '2026-12-15', vars: { HOME: home }, services: [{ binding: 'SHOP', service: 'twinix-store' }] })); return at
}
