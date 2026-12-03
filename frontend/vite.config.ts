import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiTarget = process.env.TALLEROS_API_URL ?? 'http://127.0.0.1:5000'
const proxy = { '/api': { target: apiTarget } }

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', strictPort: true, proxy },
  preview: { host: '127.0.0.1', strictPort: true, proxy },
})
