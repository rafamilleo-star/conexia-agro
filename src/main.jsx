import { initSentry, Sentry } from './lib/sentry.js'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorFallback from './components/ErrorFallback.jsx'

// Liga o Sentry antes de tudo, para pegar erros desde o primeiro carregamento.
initSentry()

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
