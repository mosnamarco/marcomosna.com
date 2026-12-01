import { betterAuth } from 'better-auth'
import { Pool } from 'pg'
import { getAuthBaseURL } from './auth-url'

const databaseURL = process.env.DATABASE_URL?.trim()

if (!databaseURL) {
  throw new Error('Database URL not configured.')
}

const baseURL = getAuthBaseURL(
  process.env.BETTER_AUTH_URL,
  process.env.NODE_ENV === 'production',
)

const database = new Pool({
  connectionString: databaseURL,
  connectionTimeoutMillis: 5000,
})

database.on('error', () => {
  // Pool errors can contain connection details; keep credentials out of logs.
  console.error('Authentication database idle connection failed.')
})

export const auth = betterAuth({
  database,
  baseURL,
})
