import { sql } from 'drizzle-orm'
import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const tours = sqliteTable('tour', {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  plannedDate: text().notNull(),
  plannedTime: text(),
  groupSize: integer(),
  status: text({ enum: ['planned', 'active', 'finished'] }).notNull().default('planned'),
  revision: integer().notNull().default(0),
  createdAt: integer(),
  startedAt: integer(),
  finishedAt: integer(),
  shareTokenDigest: text().unique(),
  shareTokenSeed: text(),
  shareExpiresAt: integer(),
}, table => [
  uniqueIndex('one_active_tour').on(table.status).where(sql`${table.status} = 'active'`),
])

export const stops = sqliteTable('stop', {
  id: integer().primaryKey({ autoIncrement: true }),
  tourId: integer().notNull().references(() => tours.id, { onDelete: 'cascade' }),
  label: text().notNull(),
  address: text(),
  latitude: real().notNull(),
  longitude: real().notNull(),
  position: integer().notNull(),
  status: text({ enum: ['pending', 'current', 'visited', 'skipped'] }).notNull().default('pending'),
}, table => [
  uniqueIndex('stop_position').on(table.tourId, table.position),
  uniqueIndex('one_current_stop').on(table.tourId).where(sql`${table.status} = 'current'`),
])

export const liveLocations = sqliteTable('live_location', {
  tourId: integer().primaryKey().references(() => tours.id, { onDelete: 'cascade' }),
  latitude: real().notNull(),
  longitude: real().notNull(),
  accuracyMeters: real(),
  recordedAt: integer().notNull(),
})
