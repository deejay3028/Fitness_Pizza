// Starts the HTTP server after preparing the database and handles shutdown.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
import { createApp } from './app.js'
import { connect, migrate } from './db.js'
import { seedDemo } from './demo-data.js'

const pool = connect()
try {
  await migrate(pool, pathToFileURL(resolve('database/migrations') + '/'))
  if (process.env.SEED_DEMO === 'true') await seedDemo(pool)
  const server = createApp(pool)
  const port = Number(process.env.PORT || 3030)
  server.listen(port, process.env.HOST || '127.0.0.1')
  await once(server, 'listening')
  console.log('Fitness Pizza API listening on port ' + port)
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, async () => {
      await server[Symbol.asyncDispose]()
      await pool.end()
    })
  }
} catch (error) {
  await pool.end()
  throw error
}
