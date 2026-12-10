// Creates the PostgreSQL connection pool, manages transactions, and applies pending SQL migrations.
import { readdir, readFile } from 'node:fs/promises'
import { Pool, type PoolClient } from 'pg'

export function connect(url = process.env.DATABASE_URL) {
  if (!url && !process.env.PGDATABASE) throw new Error('Set DATABASE_URL or PostgreSQL connection variables')
  return new Pool({ connectionString: url })
}

export async function transaction<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const value = await operation(client)
    await client.query('COMMIT')
    return value
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function migrate(pool: Pool, folder = new URL('../../../database/migrations/', import.meta.url)) {
  await transaction(pool, async client => {
    // A server and a manual seed may start together. Let only one apply migrations at a time.
    await client.query('SELECT pg_advisory_xact_lock(420001)')
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)')
    const applied = await client.query<{name: string}>('SELECT name FROM schema_migrations')
    for (const file of (await readdir(folder)).filter(name => name.endsWith('.sql')).sort()) {
      if (applied.rows.some(row => row.name === file)) continue
      await client.query(await readFile(new URL(file, folder), 'utf8'))
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
    }
  })
}

export const sourceMigrations = new URL('../../database/migrations/', import.meta.url)
