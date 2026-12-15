// src/lib/sentry.js
// Monitoramento de erros do CONÉXIA no Sentry (projeto conexia-agro, org conexia-n1).
//
// O que é enviado: erros do app (com a pilha de chamadas), uma amostra de 20% das
// navegações para medir lentidão, e os registros feitos com Sentry.logger.
// O que NÃO é enviado: IP, cookies, cabeçalhos ou dados pessoais (sendDefaultPii: false)
// e nenhuma gravação de tela (Session Replay desligado de propósito, pela privacidade
// dos usuários). Para ligar o Replay no futuro, adicionar Sentry.replayIntegration()
// em `integrations` e as taxas replaysSessionSampleRate / replaysOnErrorSampleRate.
//
// Só liga no build de produção (Vercel). Rodando local com `npm run dev`, fica desligado.
import * as Sentry from "@sentry/react";

// DSN é a chave pública de cliente: pode ficar no código. Se um dia trocar de projeto,
// basta definir VITE_SENTRY_DSN na Vercel, sem mexer aqui.
const DSN =
  import.meta.env.VITE_SENTRY_DSN ||
  "https://72293ea9a043d57404e9449254d2af1f@o4512606780260352.ingest.us.sentry.io/4512606835179520";

// Preenchidos no build pelo vite.config.js a partir das variáveis da Vercel.
const ENVIRONMENT = typeof __SENTRY_ENVIRONMENT__ !== "undefined" ? __SENTRY_ENVIRONMENT__ : "development";
const RELEASE = typeof __SENTRY_RELEASE__ !== "undefined" ? __SENTRY_RELEASE__ : undefined;

export function initSentry() {
  if (!import.meta.env.PROD || !DSN) return;

  Sentry.init({
    dsn: DSN,
    environment: ENVIRONMENT, // "production" no site, "preview" nas prévias dos PRs
    release: RELEASE || undefined,
    sendDefaultPii: false,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.2,
    enableLogs: true,
    // Ruído comum de navegador que não é erro do CONÉXIA.
    ignoreErrors: [
      "ResizeObserver loop limit exceeded",
      "ResizeObserver loop completed with undelivered notifications",
      "Non-Error promise rejection captured",
    ],
    denyUrls: [/extensions\//i, /^chrome:\/\//i, /^chrome-extension:\/\//i, /^moz-extension:\/\//i, /^safari-web-extension:\/\//i],
  });

  // Teste manual: abrir o site com #teste-sentry no fim do endereço envia um erro de
  // teste ao Sentry, sem atrapalhar quem está usando o app.
  if (typeof window !== "undefined" && window.location.hash === "#teste-sentry") {
    Sentry.captureException(new Error("Teste do Sentry no CONÉXIA (pode ignorar)"));
    Sentry.logger.info("Teste do Sentry no CONÉXIA");
  }
}

export { Sentry };
