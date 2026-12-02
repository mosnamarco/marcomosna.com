import { Pool } from 'pg'

export function createDatabasePool(connectionString: string | undefined) {
  const url = connectionString?.trim()
  if (!url) throw new Error('Database connection not configured.')

  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 5000,
    max: 5,
  })
  pool.on('error', () => {
    // Driver errors can include credentials; never log the original error.
    console.error('Database idle connection failed.')
  })
  return pool
}
