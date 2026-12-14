// Medição de cadastro para o Google Ads.
// O <head> do index.html carrega a tag do Google (GTM-NSPWRW24), que cria window.gtag,
// e a tag do Google Ads (gtag.js com config AW-18635196131), que recebe a conversão.
//
// Ação de conversão "Cadastro CONÉXIA" no Google Ads (send_to copiado do trecho do Google).
export const GOOGLE_ADS_SIGNUP_SEND_TO = "AW-18635196131/wgxJCLSUv8wdEOON-rVF";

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
