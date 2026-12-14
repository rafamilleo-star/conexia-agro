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
