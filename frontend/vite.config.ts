import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
const agentProxy = {
  '/agent': {
    target: 'http://127.0.0.1:8001',
    changeOrigin: true,
  },
} as const

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { ...agentProxy },
  },
  /** `npm run preview` does not inherit `server.proxy` — repeat so `/agent` reaches FastAPI. */
  preview: {
    port: 4173,
    proxy: { ...agentProxy },
  },
})
