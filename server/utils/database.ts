import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '../db/schema'

function openDatabase(path: string) {
  const sqlite = new Database(path, { fileMustExist: true })
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('journal_mode = WAL')
  return drizzle(sqlite, { schema })
}

let database: ReturnType<typeof openDatabase> | undefined

export function getDatabase() {
  return database ??= openDatabase(useRuntimeConfig().databasePath)
}

export type Transaction = Parameters<Parameters<ReturnType<typeof getDatabase>['transaction']>[0]>[0]
export type TourReader = Pick<Transaction, 'select'>
