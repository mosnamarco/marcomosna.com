import { Pool } from 'pg'
import { logServerError } from './server-logger.server.ts'

export function createDatabasePool(connectionString: string | undefined) {
  const url = connectionString?.trim()
  if (!url) throw new Error('Database connection not configured.')

  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 5000,
    max: 5,
  })
  pool.on('error', () => {
    logServerError('database.idle')
  })
  return pool
}
