// Janelas de compra de insumos por cultura, para a aba Empresa.
//
// Calendário padrão aproximado do Centro-Sul do Brasil: os meses em que o
// produtor costuma fechar a compra de insumos para a próxima safra daquela
// cultura. Serve para separar "conta esfriando que pode esperar" de "conta
// esfriando às vésperas do pedido". Cada empresa tem as próprias janelas;
// quando isso for configurável por empresa, esta tabela vira o padrão.
//
// Café e cana ficam de fora de propósito: o calendário de compra varia
// demais por região e por sistema para um padrão único.

export const JANELAS_COMPRA = [
  { chave: 'soja', termos: ['soja'], meses: [6, 7, 8, 9], rotulo: 'soja (jun–set)' },
  { chave: 'milho_safrinha', termos: ['milho'], meses: [11, 12, 1], rotulo: 'milho safrinha (nov–jan)' },
  { chave: 'milho_verao', termos: ['milho'], meses: [6, 7, 8, 9], rotulo: 'milho verão (jun–set)' },
  { chave: 'algodao', termos: ['algodão', 'algodao'], meses: [9, 10, 11, 12], rotulo: 'algodão (set–dez)' },
  { chave: 'trigo', termos: ['trigo'], meses: [3, 4, 5], rotulo: 'trigo (mar–mai)' },
  { chave: 'feijao', termos: ['feijão', 'feijao'], meses: [7, 8, 11, 12], rotulo: 'feijão (jul–ago e nov–dez)' },
];

const normaliza = (t) => String(t || '').toLowerCase();

// Mês (1 a 12) no fuso de São Paulo.
export function mesSaoPaulo(data = new Date()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(data));
}

// Para a cultura de uma conta ("soja e milho", "Algodão"...), devolve a
// janela em curso ou a que abre no mês seguinte, ou null.
// { rotulo, agora: true } → a janela está aberta neste mês.
// { rotulo, agora: false } → abre no próximo mês (30 dias de antecedência).
export function janelaDaConta(cultura, data = new Date()) {
  const c = normaliza(cultura);
  if (!c) return null;
  const mes = mesSaoPaulo(data);
  const proximo = (mes % 12) + 1;
  let emBreve = null;
  for (const j of JANELAS_COMPRA) {
    if (!j.termos.some((t) => c.includes(t))) continue;
    if (j.meses.includes(mes)) return { chave: j.chave, rotulo: j.rotulo, agora: true };
    if (!emBreve && j.meses.includes(proximo)) emBreve = { chave: j.chave, rotulo: j.rotulo, agora: false };
  }
  return emBreve;
}
