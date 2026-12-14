import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The API runs on :4200. Proxying /api through Vite keeps the website and the API on ONE
// origin, so the login cookies are first-party (same setup as the Vercel rewrite in production).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4200' },
  },
})
