// CONÉXIA — cadastro de vários contatos de uma vez pelo WhatsApp.
//
// Antes, uma lista como
//   Cadastre
//   Rafa vicentini
//   Graciela mongol
//   ... (11 nomes)
//   Como contatos para network
// cadastrava só o primeiro nome: a IA devolve um contact_name e o resto era
// descartado sem aviso. Este módulo junta todos os nomes (lista da IA, linhas
// da mensagem, lista separada por vírgula) e decide, nome a nome:
//   - já está na rede (nome igual, ou nome de 2+ palavras com um único
//     candidato) → não duplica, só avisa;
//   - nome de 2+ palavras sem ninguém parecido → cadastra;
//   - nome de uma palavra só ("Pizutti", "Johanes"), ou parecido com mais de
//     um contato → pergunta antes, um de cada vez.

import { normName, tokens, candidatesFor, formatList } from './multiPersonInteraction.js';

export const BULK_PENDING_INTENT = 'bulk_contact_followup';

const NAME_WORD = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'.-]*$/;
const COMMAND_WORDS = /\b(cadastr\w*|adicion\w*|inclu\w*|salv\w*|registr\w*|contatos?|network|networking|rede|pessoas|lista|seguintes?|abaixo|favor|por favor)\b/i;
const NOT_NAME_WORDS = new Set(['como', 'para', 'pra', 'meus', 'minha', 'minhas', 'meu', 'esses', 'estes', 'essas', 'estas', 'o', 'a', 'os', 'as', 'um', 'uma', 'todos', 'todas', 'obrigado', 'obrigada', 'oi', 'ola', 'ele', 'ela', 'eles', 'elas', 'eu', 'voce', 'na', 'no', 'em', 'com', 'que', 'e', 'foi', 'tem', 'sao', 'esta', 'trabalha', 'conheci', 'hoje', 'ontem', 'ok', 'sim', 'nao', 'valeu', 'abs', 'grato', 'grata', 'pf', 'pfv', 'tks', 'obg']);

export function looksLikeName(s) {
  const words = String(s || '').trim().replace(/^[-•*\d.)\s]+/, '').split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 5) return false;
  if (words.length === 1 && words[0].length < 3) return false;
  if (!words.every(w => NAME_WORD.test(w))) return false;
  return !words.some(w => NOT_NAME_WORDS.has(normName(w)));
}

const cleanLine = (s) => String(s || '').trim().replace(/^[-•*\d.)\s]+/, '').replace(/[;,.]+$/, '').trim();

// Nomes da mensagem: uma pessoa por linha, ou lista separada por vírgula
// depois do pedido de cadastro ("cadastra Ana Souza, Pedro Lima e Carla Dias").
export function namesFromList(text) {
  const raw = String(text || '');
  const lines = raw.split(/\r?\n/).map(cleanLine).filter(Boolean);
  // Só lê linha por linha quando alguma linha pede o cadastro ("Cadastre",
  // "como contatos para network"), para não tomar frases por nomes.
  if (lines.length >= 3 && lines.some(l => COMMAND_WORDS.test(l))) {
    const names = lines.filter(l => !COMMAND_WORDS.test(l) && looksLikeName(l));
    if (names.length >= 2) return names;
  }
  const m = raw.match(/\b(?:cadastr|adicion|inclu|salv)\w*\s*(?::|\s)\s*(?:os contatos|as pessoas|os seguintes|as seguintes|contatos)?\s*:?\s*(.+)/i);
  if (m) {
    const corpo = m[1].split(/\s+(?:como|para|pra|na minha|no meu)\s+/i)[0];
    if (/,/.test(corpo)) {
      const pieces = corpo.split(/\s*,\s*|\s+e\s+/).map(cleanLine).filter(Boolean);
      if (pieces.length >= 2 && pieces.every(looksLikeName)) return pieces;
    }
  }
  return [];
}

// "rafa vicentini" → "Rafa Vicentini". Só mexe em palavras todas minúsculas;
// conectores (da, de, dos) ficam como estão.
export function tidyName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').split(' ').map(w => {
    if (/^(da|de|do|das|dos|e)$/i.test(w)) return w.toLowerCase();
    return w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w;
  }).join(' ');
}

// Todos os nomes pedidos, sem repetição.
export function collectContactNames({ intentData = {}, text = '' }) {
  const all = [
    ...(Array.isArray(intentData.contact_names) ? intentData.contact_names : []),
    intentData.contact_name,
    ...namesFromList(text),
  ].map(n => cleanLine(n)).filter(Boolean);
  const out = [];
  for (const n of all) {
    const key = normName(n);
    if (!key) continue;
    const i = out.findIndex(o => normName(o) === key || (tokens(o).length > 1 && tokens(n).length > 1 && (tokens(o).every(t => tokens(n).includes(t)) || tokens(n).every(t => tokens(o).includes(t)))));
    if (i === -1) out.push(n);
    else if (tokens(n).length > tokens(out[i]).length) out[i] = n;
  }
  return out;
}

// Decide o que fazer com cada nome.
export function planContacts(names, contacts) {
  const toCreate = [], existing = [], queue = [];
  for (const name of names) {
    const target = normName(name);
    const exact = (contacts || []).find(c => normName(c.name) === target);
    if (exact) { existing.push(exact); continue; }
    const cands = candidatesFor(name, contacts).map(c => ({ id: c.id, name: c.name, company: c.company || null }));
    const multiWord = tokens(name).length > 1;
    if (multiWord && cands.length === 1) existing.push(cands[0]);
    else if (multiWord && cands.length === 0) toCreate.push(name);
    else if (cands.length) queue.push({ kind: 'similar', name, candidates: cands });
    else queue.push({ kind: 'incomplete', name });
  }
  return { toCreate, existing, queue };
}

export function bulkQuestionFor(item) {
  if (item.kind === 'incomplete') {
    return `*${item.name}* veio só com um nome. Qual é o nome completo? Se preferir, responda *assim mesmo* para cadastrar desse jeito, ou *pula*.`;
  }
  const opcoes = item.candidates.map((c, i) => `${i + 1}) ${c.name}${c.company ? ` (${c.company})` : ''}`).join('\n');
  return `*${item.name}* pode ser alguém que já está na sua rede:\n${opcoes}\nResponda o número se for essa pessoa, *novo* para cadastrar como outra pessoa, ou *pula*.`;
}

export function buildBulkConfirmation({ created, existing, queue, failed = [] }) {
  const partes = [];
  if (created.length) partes.push(`✅ ${created.length === 1 ? '1 contato cadastrado' : `${created.length} contatos cadastrados`} na sua rede: ${formatList(created)}.`);
  if (existing.length) partes.push(`Já ${existing.length === 1 ? 'estava' : 'estavam'} na sua rede, não dupliquei: ${formatList(existing)}.`);
  if (failed.length) partes.push(`Não consegui salvar: ${formatList(failed)}. Tente de novo em instantes, ou cadastre pelo app.`);
  if (queue.length) {
    partes.push(`${queue.length === 1 ? 'Ficou 1 pendente' : `Ficaram ${queue.length} pendentes`}: ${formatList(queue.map(q => q.name))}.`);
    partes.push(bulkQuestionFor(queue[0]));
  }
  return partes.join('\n\n');
}

function plain(text) {
  return String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Resposta à pergunta da vez. Devolve:
//   { action: 'skip' } | { action: 'create', name } | { action: 'existing', contact } | null (não é resposta)
export function parseBulkAnswer(text, item) {
  const t = plain(text);
  if (!t) return null;
  if (/^(pula|pular|nao|n|ignora|deixa|dispensa)\b/.test(t)) return { action: 'skip' };
  if (/^(assim mesmo|pode ser assim|cadastra assim|sim|cadastra)\b/.test(t) && item.kind === 'incomplete') return { action: 'create', name: item.name };
  if (item.kind === 'similar') {
    if (/^(novo|nova|outra pessoa|outro|cadastra|cadastrar)\b/.test(t)) return { action: 'create', name: item.name };
    const num = t.match(/^(\d{1,2})\b/);
    if (num) {
      const c = item.candidates[parseInt(num[1], 10) - 1];
      return c ? { action: 'existing', contact: c } : null;
    }
  }
  // Nome completo digitado: precisa conter o nome que veio na lista, para não
  // confundir uma mensagem nova com a resposta.
  const raw = cleanLine(text);
  const base = tokens(item.name);
  if (looksLikeName(raw) && tokens(raw).length > base.length && base.every(b => tokens(raw).includes(b))) {
    return { action: 'create', name: raw };
  }
  return null;
}
