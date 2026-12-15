import { initSentry, Sentry } from './lib/sentry.js'
import { initAnalytics } from './lib/analytics.js'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorFallback from './components/ErrorFallback.jsx'

// Liga o Sentry (erros) e o PostHog (funil) antes de tudo, para pegar o que acontece desde o primeiro carregamento.
initSentry()
initAnalytics()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={({ eventId }) => <ErrorFallback eventId={eventId} />}>
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Falha ao registrar service worker:', err)
    })
  })
}
