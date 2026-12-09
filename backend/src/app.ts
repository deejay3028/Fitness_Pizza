import { createRequire } from 'node:module'
import { feathers } from '@feathersjs/feathers'
import type { Pool } from 'pg'
import { services } from './services.js'

const { default: express, cors, errorHandler, json, notFound, rest } =
  createRequire(import.meta.url)('@feathersjs/express') as typeof import('@feathersjs/express')

export function createApp(pool: Pool, frontendOrigin = process.env.FRONTEND_ORIGIN) {
  const app = express(feathers())
  if (frontendOrigin) app.use(cors({ origin: frontendOrigin }))
  app.use(json({ limit: '256kb' }))
  app.configure(rest())
  const api = services(pool)
  app.use('api/workouts', api.workouts)
  app.use('api/routines', api.routines)
  app.use('api/exercises', api.exercises)
  app.use('api/goals', api.goals)
  app.use('api/preferences', api.preferences)
  app.use('api/routine-drafts', api.routineDrafts)
  app.use('api/goal-progress', api.goalProgress)
  app.use('api/cardio-metrics', api.cardioMetrics)
  app.use(notFound())
  app.use(errorHandler())
  return app
}
