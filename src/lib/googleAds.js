// Medição de cadastro para o Google Ads.
// A tag do Google (GTM-NSPWRW24) é carregada no <head> do index.html e cria window.gtag.
//
// Para ligar a conversão do Google Ads: depois de criar a ação de conversão
// "Cadastro" no Google Ads, troque a string vazia abaixo pelo valor que o Google
// mostra em "send_to", no formato "AW-XXXXXXXXXX/ROTULO".
export const GOOGLE_ADS_SIGNUP_SEND_TO = "";

// Chame quando uma conta nova for criada. Nunca interrompe o cadastro.
export function trackSignupConversion(user) {
  try {
    if (typeof window === "undefined" || typeof window.gtag !== "function") return;
    // O Supabase devolve um usuário sem identidades quando o e-mail já tinha conta;
    // nesse caso não houve cadastro novo e nada é contado.
    if (Array.isArray(user?.identities) && user.identities.length === 0) return;
    window.gtag("event", "sign_up", { method: "email" });
    if (GOOGLE_ADS_SIGNUP_SEND_TO) {
      window.gtag("event", "conversion", { send_to: GOOGLE_ADS_SIGNUP_SEND_TO });
    }
  } catch {
    // a medição nunca pode atrapalhar o cadastro
  }
}
