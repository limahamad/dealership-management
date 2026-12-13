import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vite'
import { login } from './server/login.ts'

// Vite's own loadEnv would treat a $ in a password as a variable; parseEnv keeps values as written.
// Variables set in the terminal win over the file.
function backendEnv(): Record<string, string | undefined> {
  const file = new URL('../backend/.env', import.meta.url)
  return { ...(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}), ...process.env }
}

// /api goes to the Flask backend. The API key is read from backend/.env and added here, on the server side,
// so it is never part of the page.
export default defineConfig(() => {
  const env = backendEnv()
  const proxy = {
    '/api': { target: env.BACKEND_URL || 'http://127.0.0.1:5001', headers: { 'X-API-Key': env.API_KEY || '' } },
  }
  return { plugins: [login(env), react(), tailwindcss()], server: { proxy }, preview: { proxy } }
})
