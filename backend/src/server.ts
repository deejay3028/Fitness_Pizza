import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
import { createApp } from './app.js'
import { connect, migrate } from './db.js'

const pool = connect()
try {
  await migrate(pool, pathToFileURL(resolve('database/migrations') + '/'))
  const app = createApp(pool)
  const port = Number(process.env.PORT || 3030)
  const server = await app.listen(port, process.env.HOST || '127.0.0.1')
  if (!server.listening) await once(server, 'listening')
  console.log('Fitness Pizza API listening on port ' + port)
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, async () => {
      await app.teardown()
      await pool.end()
    })
  }
} catch (error) {
  await pool.end()
  throw error
}
