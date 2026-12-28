// Diagnóstico feito antes de criar a conta (visitante).
// As respostas ficam só no navegador da pessoa até ela criar a conta; aí o app as lê
// daqui, grava o diagnóstico no banco e apaga este registro.
export const TESTE_VISITANTE_KEY = "conexia_teste_visitante";
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

export function lerTesteVisitante(agora = Date.now()) {
  try {
    const salvo = JSON.parse(globalThis.localStorage.getItem(TESTE_VISITANTE_KEY) || "null");
    if (!salvo || typeof salvo.ts !== "number" || agora - salvo.ts > VALIDADE_MS) return null;
    if (!salvo.respostas || typeof salvo.respostas !== "object" || !Object.keys(salvo.respostas).length) return null;
    return { respostas: salvo.respostas, etapa: Number.isInteger(salvo.etapa) ? salvo.etapa : 0 };
  } catch {
    return null;
  }
}

export function salvarTesteVisitante(respostas, etapa, agora = Date.now()) {
  try {
    globalThis.localStorage.setItem(TESTE_VISITANTE_KEY, JSON.stringify({ respostas, etapa, ts: agora }));
  } catch { /* sem localStorage: o teste segue, só não retoma depois */ }
}

export function limparTesteVisitante() {
  try { globalThis.localStorage.removeItem(TESTE_VISITANTE_KEY); } catch { /* sem localStorage */ }
}
