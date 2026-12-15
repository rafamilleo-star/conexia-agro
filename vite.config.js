import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'

// Variáveis que a Vercel expõe no build (VERCEL_ENV = production | preview | development).
const sentryEnvironment = process.env.VERCEL_ENV || 'development'
const sentryRelease = process.env.VERCEL_GIT_COMMIT_SHA || ''

// Envio dos source maps ao Sentry (deixa a pilha do erro legível, com nome de arquivo
// e linha do código original). Só liga se SENTRY_AUTH_TOKEN estiver definido na Vercel;
// sem ele, o build segue normal e nada é enviado. Os .map são apagados depois do envio,
// para não ficarem públicos no site.
const sentryUpload = Boolean(process.env.SENTRY_AUTH_TOKEN)

export default defineConfig({
  plugins: [
    react(),
    sentryUpload &&
      sentryVitePlugin({
        org: 'conexia-n1',
        project: 'conexia-agro',
        url: 'https://us.sentry.io',
        authToken: process.env.SENTRY_AUTH_TOKEN,
        release: sentryRelease ? { name: sentryRelease } : undefined,
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
        telemetry: false,
      }),
  ].filter(Boolean),
  build: {
    // Gera os mapas só quando vão ser enviados ao Sentry (e apagados em seguida).
    sourcemap: sentryUpload ? 'hidden' : false,
  },
  define: {
    __SENTRY_ENVIRONMENT__: JSON.stringify(sentryEnvironment),
    __SENTRY_RELEASE__: JSON.stringify(sentryRelease),
  },
  server: {
    allowedHosts: true,
    host: '0.0.0.0',
    port: 5173,
  },
})
