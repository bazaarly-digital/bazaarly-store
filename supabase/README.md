# Store database

Every Bazaarly shop has its own Supabase database. This folder holds
everything needed to create one and to keep all shops up to date.

| File | What it is |
|------|-----------|
| `install.sql` | **The one file a new shop runs.** All updates below, joined together. Generated — never edit by hand. |
| `migrations/0001_baseline.sql` | Update 0001: the complete database as of December 2026. |
| `migrations/0002_…sql`, … | Later updates, one file per change. |
| `schema-additions.sql`, `security-fix.sql` | **Old — replaced by `install.sql`.** Kept for reference only. |

## New shop

1. Supabase → SQL Editor → paste the whole of `install.sql` → Run.
2. The last result lists the updates now in this database, e.g. `0001 Baseline`.

## Which updates does a shop have?

Run in that shop's Supabase → SQL Editor:

```sql
select version, name, applied_at from public.bazaarly_schema_versions order by version;
```

A shop set up before this system has no such table yet. Running
`install.sql` on it is safe: it adds only what is missing, keeps all
data and records `0001`.

## Bringing an existing shop up to date

Run, in order, each file in `migrations/` whose number is not yet in
that shop's list. (Running `install.sql` again also works: every update
is safe to repeat.)

## Writing a new update (for developers)

1. Add `migrations/NNNN_short_description.sql` with the next number
   (`0002`, `0003`, … no gaps). Never change a file that shops already have.
2. Rules for every update:
   - **Safe to run more than once** — `create table if not exists`,
     `add column if not exists`, `drop policy if exists` before `create policy`, …
   - **Never deletes shop data** unless the CEO has approved it.
   - Wrapped in `begin; … commit;` so it either fully applies or not at all.
   - New tables: turn on row level security and add access rules in the same file.
   - **Ends by recording itself:**
     ```sql
     insert into public.bazaarly_schema_versions (version, name)
     values ('0002', 'What this update does')
     on conflict (version) do nothing;
     ```
3. Rebuild the combined file: `npm run db:build`
   (`npm run db:check` fails if `install.sql` is out of date or an update breaks the rules above).
4. Test on a copy before running on any real shop.
