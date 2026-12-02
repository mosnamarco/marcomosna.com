import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/client.ts'
import { createDatabasePool } from '../lib/database.ts'

export function createDb(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg(createDatabasePool(connectionString), {
      disposeExternalPool: true,
    }),
  })
}
