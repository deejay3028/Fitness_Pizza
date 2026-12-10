// Sends JSON requests to the backend and turns unsuccessful HTTP responses into readable errors.
// Use the app's same-origin proxy unless a deployment supplies a separate API URL.
const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(base + '/' + path, {
    method,
    ...(data === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    })
  })
  if (!response.ok) {
    // A proxy can return an HTML error page, so fall back to the HTTP status.
    const error = await response.json().catch(() => null)
    throw new Error(error?.message || 'The server returned an error (' + response.status + ').')
  }
  return response.json()
}
