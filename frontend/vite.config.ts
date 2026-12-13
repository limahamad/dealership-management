import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// /api goes to the Flask backend. The API key is read from backend/.env and added here, on the server side,
// so it is never part of the page.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, new URL('../backend', import.meta.url).pathname, '')
  const proxy = {
    '/api': { target: env.BACKEND_URL || 'http://127.0.0.1:5001', headers: { 'X-API-Key': env.API_KEY || '' } },
  }
  return { plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } }
})
