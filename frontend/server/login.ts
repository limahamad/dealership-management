// Optional login, checked here on the web server so the password never reaches the page.
// It turns on when DEALERSHIP_WEB_USERNAME and DEALERSHIP_WEB_PASSWORD are set in backend/.env.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'

const COOKIE = 'dealership_session'
const HOURS = 12

const digest = (s: string) => createHash('sha256').update(s).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 10_000) return {}
  }
  try { return JSON.parse(text) ?? {} } catch { return {} }
}

export function login(env: Record<string, string | undefined>): Plugin {
  const username = env.DEALERSHIP_WEB_USERNAME || ''
  const password = env.DEALERSHIP_WEB_PASSWORD || ''
  const required = Boolean(username || password)
  if (required && !(username && password)) throw new Error('Set both DEALERSHIP_WEB_USERNAME and DEALERSHIP_WEB_PASSWORD in backend/.env, or leave both empty to run without a login.')

  // Without SECRET_KEY a new key is made at every start, which signs everyone out on restart.
  // The password is part of the key, so changing it ends existing sessions.
  const key = createHmac('sha256', env.SECRET_KEY || randomBytes(32)).update(`${username}\n${password}`).digest()
  const sign = (expires: string) => createHmac('sha256', key).update(expires).digest('hex')

  const signedIn = (req: IncomingMessage) => {
    const value = req.headers.cookie?.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
    const [expires, signature] = value?.split('.') ?? []
    return Boolean(expires && signature && same(signature, sign(expires)) && Number(expires) > Date.now())
  }
  const setCookie = (res: ServerResponse, value: string, seconds: number) =>
    res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Strict`)

  const guard: Connect.NextHandleFunction = async (req, res, next) => {
    const url = req.url ?? ''
    if (url === '/auth/session') return reply(res, 200, { required, user: required && signedIn(req) ? username : null })
    if (url === '/auth/login' && req.method === 'POST') {
      const body = await readJson(req)
      // Compare both before deciding, so the answer doesn't show which one was wrong
      const ok = [same(String(body.username ?? ''), username), same(String(body.password ?? ''), password)].every(Boolean)
      if (!required || !ok) return reply(res, 401, { error: { message: 'That username or password is not right.' } })
      const expires = String(Date.now() + HOURS * 3_600_000)
      setCookie(res, `${expires}.${sign(expires)}`, HOURS * 3600)
      return reply(res, 200, { required, user: username })
    }
    if (url === '/auth/logout' && req.method === 'POST') {
      setCookie(res, '', 0)
      return reply(res, 200, { required, user: null })
    }
    if (required && url.startsWith('/api') && !signedIn(req)) return reply(res, 401, { error: { code: 'login_required', message: 'Please sign in.' } })
    next()
  }

  // Added before Vite's own handlers, so it runs ahead of the /api proxy
  return {
    name: 'dealership-login',
    configureServer: (server) => { server.middlewares.use(guard) },
    configurePreviewServer: (server) => { server.middlewares.use(guard) },
  }
}
