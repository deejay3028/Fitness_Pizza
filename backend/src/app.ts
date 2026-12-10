// Creates the Node HTTP API, routes resource requests, and handles JSON and HTTP error responses.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Pool } from 'pg'
import { ApiError } from './errors.js'
import { services } from './services.js'

const limit = 256 * 1024
type Handler = (id: string, body: unknown) => Promise<unknown>
type Methods = Partial<Record<string, Handler>>
type ResourceRoutes = [collection: Methods, item: Methods]

function records(service: {
  find(): Promise<unknown>
  get(id: string): Promise<unknown>
  create(body: unknown): Promise<unknown>
  update(id: string, body: unknown): Promise<unknown>
  remove(id: string): Promise<unknown>
}): ResourceRoutes {
  return [
    { GET: () => service.find(), POST: (_id, body) => service.create(body) },
    { GET: id => service.get(id), PUT: (id, body) => service.update(id, body),
      DELETE: id => service.remove(id) }
  ]
}

async function readJson(request: IncomingMessage) {
  if (Number(request.headers['content-length']) > limit) throw new ApiError(413, 'Request body exceeds 256 KB')
  const chunks: Buffer[] = []
  let size = 0
  // Count streamed bytes too. Leaving the stream open lets us send a 413 response.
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
  // Routes handle HTTP details and delegate record operations to the services.
  const routes = new Map<string, ResourceRoutes>([
    ['workouts', records(api.workouts)],
    ['routines', records(api.routines)],
    ['exercises', records(api.exercises)],
    ['goals', records(api.goals)],
    ['preferences', [{}, {
      GET: id => api.preferences.get(id),
      PUT: (id, body) => api.preferences.update(id, body)
    }]]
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
      const encodedId = match[2]
      const id = encodedId ? decodeURIComponent(encodedId) : ''
      const body = method === 'POST' || method === 'PUT' ? await readJson(request) : undefined
      const result = await handler(id, body)
      sendJson(response, method === 'POST' ? 201 : 200, result)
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
