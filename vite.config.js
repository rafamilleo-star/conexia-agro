import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Branch de laboratorio: inclui a pagina independente sem alterar a pagina principal.
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: true,
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    rollupOptions: {
      input: {
        app: 'index.html',
        radar: 'radar-lab.html',
      },
    },
  },
})
