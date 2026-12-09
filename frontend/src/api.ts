const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(base + '/' + path, {
    method,
    ...(data === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    })
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(error?.message || 'The server returned an error (' + response.status + ').')
  }
  return response.json()
}
