// Runs migrations and loads the demo data from the command line.
import { connect, migrate } from './db.js'
import { seedDemo } from './demo-data.js'

const pool = connect()
try {
  await migrate(pool)
  await seedDemo(pool)
  console.log('Demo database is ready')
} finally {
  await pool.end()
}
