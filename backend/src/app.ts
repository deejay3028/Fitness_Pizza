import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Pool } from 'pg'
import { ApiError } from './errors.js'
import { services } from './services.js'

const limit = 256 * 1024
type Handler = (id: string, query: URLSearchParams, body: unknown) => Promise<unknown>
type Methods = Partial<Record<string, Handler>>

function records(service: {
  find(): Promise<unknown>
  get(id: string): Promise<unknown>
  create(body: unknown): Promise<unknown>
  update(id: string, body: unknown): Promise<unknown>
  remove(id: string): Promise<unknown>
}): [Methods, Methods] {
  return [
    { GET: () => service.find(), POST: (_id, _query, body) => service.create(body) },
    { GET: id => service.get(id), PUT: (id, _query, body) => service.update(id, body),
      DELETE: id => service.remove(id) }
  ]
}

async function readJson(request: IncomingMessage) {
  if (Number(request.headers['content-length']) > limit) throw new ApiError(413, 'Request body exceeds 256 KB')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw new ApiError(413, 'Request body exceeds 256 KB')
    chunks.push(chunk)
  }
  if (!size) return {}
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Expected application/json')
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    throw new ApiError(400, 'Malformed JSON')
  }
}

function sendJson(response: ServerResponse, code: number, body: unknown) {
  const json = JSON.stringify(body ?? null)
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(json)
}

export function createApp(pool: Pool, frontendOrigin = process.env.FRONTEND_ORIGIN) {
  const api = services(pool)
  const routes = new Map<string, [Methods, Methods]>([
    ['workouts', records(api.workouts)],
    ['routines', records(api.routines)],
    ['exercises', records(api.exercises)],
    ['goals', records(api.goals)],
    ['preferences', [{}, { GET: id => api.preferences.get(id), PUT: (id, _query, body) => api.preferences.update(id, body) }]],
    ['routine-drafts', [{}, { GET: (id, query) => api.routineDrafts.get(id, query.get('date') ?? undefined) }]],
    ['goal-progress', [{ GET: (_id, query) => api.goalProgress.find(query.get('date') ?? undefined) }, {}]],
    ['cardio-metrics', [{}, { GET: id => api.cardioMetrics.get(id) }]]
  ])

  return createServer(async (request, response) => {
    if (frontendOrigin) {
      response.setHeader('Vary', 'Origin')
      if (request.headers.origin === frontendOrigin) {
        response.setHeader('Access-Control-Allow-Origin', frontendOrigin)
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      }
    }

    try {
      const url = new URL(request.url ?? '/', 'http://localhost')
      const match = /^\/api\/([^/]+)(?:\/([^/]+))?\/?$/i.exec(url.pathname)
      if (!match) throw new ApiError(404, 'Route not found')
      const methods = routes.get(match[1].toLowerCase())?.[match[2] ? 1 : 0]
      if (!methods || !Object.keys(methods).length) throw new ApiError(404, 'Route not found')

      const allowed = [...Object.keys(methods), ...(methods.GET ? ['HEAD'] : []), 'OPTIONS'].join(', ')
      const method = request.method ?? 'GET'
      if (method === 'OPTIONS') {
        response.setHeader('Allow', allowed)
        response.setHeader('Access-Control-Allow-Methods', allowed)
        response.writeHead(204).end()
        return
      }
      const operation = method === 'HEAD' ? 'GET' : method
      const handler = Object.hasOwn(methods, operation) ? methods[operation] : undefined
      if (!handler) {
        response.setHeader('Allow', allowed)
        throw new ApiError(405, 'Method not allowed')
      }
      const id = match[2] ? decodeURIComponent(match[2]) : ''
      const body = method === 'POST' || method === 'PUT' ? await readJson(request) : undefined
      sendJson(response, method === 'POST' ? 201 : 200, await handler(id, url.searchParams, body))
    } catch (error) {
      if (!request.readableEnded) request.resume()
      if (response.destroyed) return
      const failure = error instanceof ApiError ? error : error instanceof URIError
        ? new ApiError(400, 'Malformed URL') : new ApiError(500, 'Internal server error')
      if (failure.code >= 500) console.error(error)
      if (failure.code === 413) response.setHeader('Connection', 'close')
      sendJson(response, failure.code, { name: failure.name, message: failure.message, code: failure.code })
    }
  })
}
