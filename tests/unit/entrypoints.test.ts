// Checks server and seed startup and cleanup using mocked dependencies.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'

const mocks = vi.hoisted(() => {
  const query = vi.fn()
  const end = vi.fn()
  const migrate = vi.fn()
  const listen = vi.fn()
  const teardown = vi.fn()
  const writeGoal = vi.fn()
  const writeRoutine = vi.fn()
  const writeWorkout = vi.fn()
  return { query, end, migrate, listen, teardown, writeGoal, writeRoutine, writeWorkout }
})
vi.mock('../../backend/src/db.js', () => ({
  connect: () => ({ end: mocks.end }),
  migrate: mocks.migrate,
  transaction: (_pool: unknown, operation: (db: object) => unknown) => operation({ query: mocks.query })
}))
vi.mock('../../backend/src/app.js', () => ({
  createApp: () => Object.assign(new EventEmitter(), {
    listen: mocks.listen,
    [Symbol.asyncDispose]: mocks.teardown
  })
}))
vi.mock('../../backend/src/services.js', () => ({
  writeGoal: mocks.writeGoal, writeRoutine: mocks.writeRoutine, writeWorkout: mocks.writeWorkout
}))

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubEnv('SEED_DEMO', undefined)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(process, 'once').mockImplementation(() => process)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('entrypoints', () => {
  it('migrates, starts listening, and registers graceful shutdown', async () => {
    vi.stubEnv('PORT', undefined)
    vi.stubEnv('HOST', undefined)
    mocks.listen.mockImplementation(function (this: EventEmitter) {
      setTimeout(() => this.emit('listening'), 0)
    })
    await import('../../backend/src/server')
    expect(mocks.migrate).toHaveBeenCalledOnce()
    expect(mocks.listen).toHaveBeenCalledWith(3030, '127.0.0.1')
    expect(mocks.writeWorkout).not.toHaveBeenCalled()
    const shutdown = vi.mocked(process.once).mock.calls.find(([signal]) => signal === 'SIGTERM')?.[1]
    await shutdown?.()
    expect(mocks.teardown).toHaveBeenCalledOnce()
    expect(mocks.end).toHaveBeenCalledOnce()
  })

  it('loads the enabled demo data before the API starts listening', async () => {
    vi.stubEnv('SEED_DEMO', 'true')
    mocks.query.mockResolvedValue({ rowCount: 1 })
    mocks.listen.mockImplementation(function (this: EventEmitter) {
      expect(mocks.writeWorkout).toHaveBeenCalledTimes(6)
      expect(mocks.writeGoal).toHaveBeenCalledTimes(3)
      setTimeout(() => this.emit('listening'), 0)
    })
    await import('../../backend/src/server')
    expect(mocks.listen).toHaveBeenCalledOnce()
  })

  it('releases the pool if startup fails', async () => {
    vi.stubEnv('PORT', '9000')
    vi.stubEnv('HOST', '0.0.0.0')
    mocks.listen.mockImplementationOnce(function (this: EventEmitter) {
      setTimeout(() => this.emit('error', new Error('Cannot listen')), 0)
    })
    await expect(import('../../backend/src/server')).rejects.toThrow('Cannot listen')
    expect(mocks.listen).toHaveBeenCalledWith(9000, '0.0.0.0')
    expect(mocks.end).toHaveBeenCalledOnce()
  })

  it('seeds sample records once per database', async () => {
    mocks.query.mockResolvedValue({ rowCount: 1 })
    await import('../../backend/src/seed')
    expect(mocks.writeRoutine).toHaveBeenCalledTimes(2)
    expect(mocks.writeWorkout).toHaveBeenCalledTimes(6)
    expect(mocks.writeGoal).toHaveBeenCalledTimes(3)
    vi.resetModules()
    mocks.query.mockResolvedValue({ rowCount: 0 })
    await import('../../backend/src/seed')
    expect(mocks.writeGoal).toHaveBeenCalledTimes(3)
    expect(mocks.end).toHaveBeenCalledTimes(2)
  })
})
