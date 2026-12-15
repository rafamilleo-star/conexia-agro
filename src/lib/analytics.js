// src/lib/analytics.js
// Funil da CONÉXIA no PostHog (us.i.posthog.com).
//
// O que é medido: páginas vistas, cliques (autocaptura) e os eventos do funil abaixo.
// O que NÃO é medido: gravação de sessão (desligada), e-mail, nome ou qualquer dado
// pessoal. A pessoa é identificada só pelo id interno da conta (o mesmo do Supabase).
// Dentro do app, o texto dos elementos clicados é mascarado (mask_all_text), porque a
// tela mostra nomes de contatos das pessoas; os eventos do funil têm nome próprio.
//
// Só liga no site de produção (Vercel production). Prévias e `npm run dev` ficam fora,
// para não sujar os números.
import posthog from "posthog-js";
import { Sentry } from "./sentry.js";

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY || "phc_mKDD6Mi7fhAevF62h8Zz4eGQfNQUt2Z34yKaXwCrqWL5";
const POSTHOG_HOST = "https://us.i.posthog.com";
const APP_ENV = typeof __APP_ENV__ !== "undefined" ? __APP_ENV__ : "development";

// Endereço do pagamento do PRO na Stripe (todos os botões de assinar apontam para ele).
const PRO_CHECKOUT_HOST = "buy.stripe.com";

let ligado = false;

export function initAnalytics() {
  if (!import.meta.env.PROD || APP_ENV !== "production" || !POSTHOG_KEY) return;
  try {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      capture_pageview: "history_change",
      capture_pageleave: true,
      autocapture: true,
      mask_all_text: true,
      disable_session_recording: true,
      person_profiles: "identified_only",
    });
    ligado = true;
    escutarCliquesNoPRO();
  } catch {
    // medição nunca pode atrapalhar o app
  }
}

// Evento do funil. Nunca passe e-mail, nome ou texto digitado pela pessoa em `props`.
export function track(evento, props) {
  if (!ligado) return;
  try { posthog.capture(evento, props || undefined); } catch { /* silencioso */ }
}

// Liga os eventos à conta, só pelo id interno. Vale para PostHog e Sentry.
export function identifyUser(userId) {
  if (!userId) return;
  try { Sentry.setUser({ id: String(userId) }); } catch { /* silencioso */ }
  if (!ligado) return;
  try {
    if (posthog.get_distinct_id() !== String(userId)) posthog.identify(String(userId));
  } catch { /* silencioso */ }
}

// Ao sair da conta: o próximo uso no mesmo aparelho conta como outra pessoa.
export function resetUser() {
  try { Sentry.setUser(null); } catch { /* silencioso */ }
  if (!ligado) return;
  try { posthog.reset(); } catch { /* silencioso */ }
}

// Qualquer clique num link de pagamento do PRO vira "pro_clicado", em qualquer tela.
// O botão pode dizer de onde veio com data-ph-pro="nome-do-lugar".
function escutarCliquesNoPRO() {
  if (typeof document === "undefined") return;
  document.addEventListener(
    "click",
    (e) => {
      const link = e.target?.closest?.(`a[href*="${PRO_CHECKOUT_HOST}"]`);
      if (!link) return;
      track("pro_clicado", { origem: link.getAttribute("data-ph-pro") || "app" });
    },
    true
  );
}
