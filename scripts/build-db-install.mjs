#!/usr/bin/env node
// Builds supabase/install.sql: every file in supabase/migrations, in order,
// joined into one file a new shop runs once in Supabase → SQL Editor.
//
//   node scripts/build-db-install.mjs          rebuild install.sql
//   node scripts/build-db-install.mjs --check  fail if install.sql is out of date
//
// No packages needed: plain Node.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'supabase', 'migrations')
const out = join(root, 'supabase', 'install.sql')

const NAME = /^(\d{4})_[a-z0-9_]+\.sql$/
const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
const problems = []
const seen = new Set()

files.forEach((f, i) => {
  const m = NAME.exec(f)
  if (!m) { problems.push(`${f}: name must look like 0002_short_description.sql`); return }
  const version = m[1]
  if (seen.has(version)) problems.push(`${f}: number ${version} is used twice`)
  seen.add(version)
  const expected = String(i + 1).padStart(4, '0')
  if (version !== expected) problems.push(`${f}: expected number ${expected} (no gaps)`)
  const sql = readFileSync(join(dir, f), 'utf8')
  // Every update must record itself, with its own number.
  const record = new RegExp(
    `insert\\s+into\\s+public\\.bazaarly_schema_versions[\\s\\S]*?'${version}'[\\s\\S]*?on\\s+conflict\\s*\\(version\\)\\s*do\\s+nothing`, 'i')
  if (!record.test(sql)) problems.push(`${f}: must end by recording '${version}' in public.bazaarly_schema_versions (on conflict do nothing)`)
})

if (problems.length) {
  console.error('Migration files have problems:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const last = files.at(-1).slice(0, 4)
const header = `-- ════════════════════════════════════════════════════════════════════
-- Bazaarly online store — complete database setup (up to update ${last})
--
-- GENERATED FILE — do not edit by hand. Change or add files in
-- supabase/migrations/ and run:  node scripts/build-db-install.mjs
--
-- New shop:      paste this whole file into Supabase → SQL Editor → Run.
-- Existing shop: also safe; it adds only what is missing.
-- Check after:   select * from public.bazaarly_schema_versions order by version;
-- ════════════════════════════════════════════════════════════════════
`
const body = files.map(f =>
  `\n-- ┌──────────────────────────────────────────────────────────────────\n` +
  `-- │ ${f}\n` +
  `-- └──────────────────────────────────────────────────────────────────\n` +
  readFileSync(join(dir, f), 'utf8').trimEnd() + '\n'
).join('')
const result = header + body + `
-- Done. This shop's database updates:
select version, name, applied_at from public.bazaarly_schema_versions order by version;
`

if (process.argv.includes('--check')) {
  const current = existsSync(out) ? readFileSync(out, 'utf8') : ''
  if (current !== result) {
    console.error('supabase/install.sql is out of date. Run: node scripts/build-db-install.mjs')
    process.exit(1)
  }
  console.log(`supabase/install.sql is up to date (${files.length} update(s), latest ${last}).`)
} else {
  writeFileSync(out, result)
  console.log(`Wrote supabase/install.sql from ${files.length} update(s), latest ${last}.`)
}
