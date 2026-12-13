// API client for the screens. backend.ts turns these calls into requests to the Flask backend.
import { backendRequest } from './backend'
import { ApiError } from './errors'

export { ApiError }

const request = <T>(method: string, path: string, body?: unknown) => backendRequest(method, path, body) as Promise<T>

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = unknown>(path: string, body?: unknown) => request<T>('PUT', path, body),
  del: <T = unknown>(path: string) => request<T>('DELETE', path),
}

/** Build "?a=1&b=2", skipping empty values */
export function qs(params: Record<string, string | number | null | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])
  const s = new URLSearchParams(entries).toString()
  return s ? `?${s}` : ''
}
