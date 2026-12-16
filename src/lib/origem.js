// Lê a origem do visitante guardada por /origem.js (carregado no <head> do app e das páginas públicas).
const KEY = "conexia_origem";
const FIELDS = ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "landing", "referrer"];

export function getOrigem() {
  try {
    if (typeof window === "undefined") return null;
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null");
    if (!saved || typeof saved !== "object") return null;
    const out = {};
    for (const k of FIELDS) {
      if (typeof saved[k] === "string" && saved[k]) out[k] = saved[k].slice(0, 200);
    }
    if (typeof saved.ts === "number") out.first_seen = new Date(saved.ts).toISOString();
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

// O app limpa o localStorage quando não há sessão (inclusive na primeira visita de quem
// chega pelo anúncio). Sem esta exceção, a origem gravada por /origem.js era apagada
// antes do cadastro, e as contas novas ficavam sem gclid, UTM e palavra-chave.
export function clearStorageKeepingOrigem() {
  let saved = null;
  try { saved = window.localStorage.getItem(KEY); } catch { saved = null; }
  try { window.localStorage.clear(); } catch { /* sem localStorage */ }
  if (saved) {
    try { window.localStorage.setItem(KEY, saved); } catch { /* sem localStorage */ }
  }
}
