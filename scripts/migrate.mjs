import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'

const config = { migrationsFolder: './drizzle' }
const legacySteps = [
  {
    after: 1797880270963,
    sql: 'ALTER TABLE tour DROP COLUMN sharingEnabledAt;',
  },
  {
    after: 1797888051926,
    sql: 'ALTER TABLE tour DROP COLUMN walkingRoute; ALTER TABLE tour DROP COLUMN walkingRouteKey;',
  },
  {
    after: 1797888566427,
    sql: 'ALTER TABLE tour ADD COLUMN shareTokenSeed text;',
  },
  {
    after: 1797894220859,
    sql: 'ALTER TABLE tour ADD COLUMN groupSize integer;',
  },
]
const filename = process.env.NUXT_DATABASE_PATH || './data/tannen-tracker.sqlite'
mkdirSync(dirname(filename), { recursive: true })
const sqlite = new Database(filename)

// Bring databases created before the current baseline up to date without
// recreating their tables.
const finishLegacyMigrations = sqlite.transaction(() => {
  const ledger = sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '__drizzle_migrations'").get()
  if (!ledger) return

  const latest = sqlite.prepare('SELECT max(created_at) AS timestamp FROM __drizzle_migrations').get().timestamp
  const start = legacySteps.findIndex(step => step.after === latest)
  if (start === -1) return

  const [baseline] = readMigrationFiles(config)
  for (const step of legacySteps.slice(start)) sqlite.exec(step.sql)
  sqlite.prepare('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)').run(baseline.hash, baseline.folderMillis)
})

try {
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  finishLegacyMigrations.immediate()
  migrate(drizzle(sqlite), config)
} finally {
  sqlite.close()
}
