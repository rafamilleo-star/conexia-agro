// CONÉXIA — registro de uma interação com várias pessoas pelo WhatsApp.
//
// Antes, "Hoje tive reunião com Rodolfo Albuquerque, João Paulo Marinho,
// Juliana Massoni e Agmar Assis sobre X" virava uma interação só no Rodolfo:
// a IA devolve um único contact_name e os outros nomes eram descartados sem
// aviso. Este módulo:
//   1. junta todos os nomes citados (lista da IA + nomes da rede que aparecem
//      no texto + lista de nomes depois de "com");
//   2. resolve cada nome contra a rede (acento/caixa ignorados; nome parcial
//      só com um único candidato);
//   3. grava uma interação por pessoa, todas com a mesma tag interna
//      "_grupo:<id>" (o mesmo evento) e "_wa:<message_id>" (idempotência por
//      mensagem + contato);
//   4. deixa pendente, para a próxima resposta, quem não está na rede ou tem
//      nome ambíguo. Pessoa nova só entra na rede com o "sim" do usuário.
//
// Tags começando com "_" são internas (mesma convenção de "_intent:",
// "_relates_to:"): não aparecem em nenhuma tela.

import { randomUUID } from 'node:crypto';

export const GROUP_TAG_PREFIX = '_grupo:';
export const MESSAGE_TAG_PREFIX = '_wa:';
export const GROUP_PENDING_INTENT = 'group_interaction_followup';

export function normName(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CONNECTORS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
export const tokens = (s) => normName(s).split(' ').filter(t => t && !CONNECTORS.has(t));

export function formatList(names) {
  const list = (names || []).filter(Boolean);
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
}

// ── 1. Coleta de nomes ────────────────────────────────────────

// Lista de nomes próprios logo depois de "com" ("reunião com A, B e C sobre X").
// Só aceita pedaços que começam com maiúscula, para não transformar "a equipe
// da Bayer" em pessoa. Em áudio transcrito tudo minúsculo isso não acha nada,
// e a coleta conta com a IA e com os nomes da rede encontrados no texto.
// Trechos "com ..." até a próxima palavra que muda de assunto ("sobre",
// "para", "hoje"...) ou pontuação. É onde a mensagem lista quem estava junto.
export function comSegments(text) {
  const out = [];
  const re = /\bcom\s+(.+?)(?=\s+(?:sobre|para|pra|pro|a respeito|referente|no|na|nos|nas|em|hoje|ontem|amanh[ãa]|porque|que|onde|quando)\b|[.;:!?\n(]|$)/gi;
  let m;
  while ((m = re.exec(String(text || '')))) out.push(m[1]);
  return out;
}

export function namesAfterCom(text) {
  const out = [];
  for (const segment of comSegments(text)) {
    const pieces = segment.split(/\s*,\s*|\s+e\s+/);
    for (let piece of pieces) {
      piece = piece.trim().replace(/^(?:o|a|os|as|meu|minha|seu|sua|dr\.?|dra\.?|sr\.?|sra\.?)\s+/i, '').trim();
      if (!piece) continue;
      const words = piece.split(/\s+/);
      const ok = words.every((w, i) => (CONNECTORS.has(w.toLowerCase()) && i > 0) || /^[A-ZÀ-Ý]/.test(w));
      if (ok && words.length <= 5) out.push(piece);
    }
  }
  return out;
}

// Contatos da rede cujo nome (inteiro, ou só os dois primeiros nomes) aparece
// na lista de quem estava junto ("com ..."). Cobre a IA que só devolve o
// primeiro da lista e o áudio transcrito sem vírgulas nem maiúsculas. Fora do
// trecho "com ..." não procura, para não confundir "falamos do Pedro" com
// "o Pedro estava na reunião".
function contactsNamedInText(text, contacts) {
  const segments = comSegments(text);
  if (!segments.length) return [];
  const t = ` ${segments.map(normName).join(' | ')} `;
  const found = [];
  for (const c of contacts || []) {
    const full = normName(c.name);
    const words = full.split(' ');
    if (!full || words.length < 2) continue; // primeiro nome sozinho é ambíguo demais para achar no texto
    if (t.includes(` ${full} `)) { found.push(c.name); continue; }
    if (words.length > 2 && !CONNECTORS.has(words[1]) && t.includes(` ${words[0]} ${words[1]} `)) {
      found.push(`${words[0]} ${words[1]}`);
    }
  }
  return found;
}

const sameGroup = (a, b) => {
  const ta = tokens(a), tb = tokens(b);
  return ta.length && tb.length && (ta.every(x => tb.includes(x)) || tb.every(x => ta.includes(x)));
};

// Junta tudo e remove repetições ("Rodolfo" e "Rodolfo Albuquerque" são a
// mesma pessoa). Entre as variantes de um mesmo nome, fica a que aponta para
// um único contato da rede; sem isso, a versão da IA; sem ela, a mais longa.
export function collectParticipantNames({ intentData = {}, text = '', contacts = [] }) {
  const fromAi = [
    ...(Array.isArray(intentData.contact_names) ? intentData.contact_names : []),
    intentData.contact_name,
  ].map(n => String(n || '').trim()).filter(Boolean);
  const all = [...fromAi, ...namesAfterCom(text), ...contactsNamedInText(text, contacts)];

  const groups = [];
  for (const name of all) {
    if (!tokens(name).length) continue;
    const g = groups.find(list => list.some(v => sameGroup(v, name)));
    if (g) g.push(name); else groups.push([name]);
  }
  return groups.map(variants => {
    const unique = variants.find(v => candidatesFor(v, contacts).length === 1);
    if (unique) return unique;
    const ai = variants.find(v => fromAi.includes(v));
    if (ai) return ai;
    return variants.reduce((a, b) => (tokens(b).length > tokens(a).length ? b : a));
  });
}

// ── 2. Resolução contra a rede ────────────────────────────────

export function candidatesFor(name, contacts) {
  const target = normName(name);
  if (!target) return [];
  const exact = (contacts || []).filter(c => normName(c.name) === target);
  if (exact.length) return exact;
  const tk = tokens(name);
  return (contacts || []).filter(c => {
    const ct = tokens(c.name);
    return ct.length && tk.every(x => ct.includes(x)) && ct[0] === tk[0];
  });
}

export function resolveParticipants(names, contacts) {
  const matched = [], ambiguous = [], missing = [];
  const seen = new Set();
  for (const name of names || []) {
    const cands = candidatesFor(name, contacts);
    if (cands.length === 1) {
      if (!seen.has(cands[0].id)) { seen.add(cands[0].id); matched.push(cands[0]); }
    } else if (cands.length > 1) {
      ambiguous.push({ name, candidates: cands.map(c => ({ id: c.id, name: c.name, company: c.company || null, role: c.role || null })) });
    } else {
      missing.push({ name });
    }
  }
  return { matched, ambiguous, missing };
}

// Junta ações do mesmo tipo vindas da mesma mensagem (a IA às vezes devolve
// uma por pessoa) em uma só, para gravar um evento só e mandar uma resposta só.
// Por padrão junta register_interaction; o cadastro múltiplo junta também
// register_contact.
export function mergeInteractionIntents(list, ...intents) {
  let items = Array.isArray(list) ? list : [];
  for (const intent of (intents.length ? intents : ['register_interaction'])) items = mergeSameIntent(items, intent);
  return items;
}

function mergeSameIntent(items, intent) {
  const same = items.filter(i => i?.intent === intent);
  if (same.length < 2) return items;
  const base = { ...same[0] };
  const names = [];
  for (const i of same) {
    if (Array.isArray(i.contact_names)) names.push(...i.contact_names);
    if (i.contact_name) names.push(i.contact_name);
    for (const k of ['note', 'next_action', 'next_action_date', 'interaction_type', 'sentiment', 'subject', 'category', 'how_met']) {
      if (!base[k] && i[k]) base[k] = i[k];
    }
  }
  base.contact_names = names;
  // Detalhes de cada pessoa (empresa, cargo...) para o cadastro não perder o
  // que a IA separou por nome.
  base.contact_details = same.filter(i => i.contact_name).map(i => ({
    name: i.contact_name, company: i.company || null, role: i.role || null,
    category: i.category || null, how_met: i.how_met || null,
  }));
  return items.filter(i => i?.intent !== intent || i === same[0]).map(i => (i === same[0] ? base : i));
}

// ── 3. Respostas às perguntas pendentes ───────────────────────

function plain(text) {
  return String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// "sim", "cadastra", "sim, importante", "não", "ignora".
export function parseNewPersonAnswer(text) {
  const t = plain(text);
  if (!t) return null;
  if (/^(nao|n|ignora|ignorar|deixa|dispensa|pula|nem)\b/.test(t)) return 'no';
  const yes = /^(sim|s|pode|pode sim|ok|isso|quero|claro|cadastra|cadastrar|cadastre|registra|e sim|eh sim)\b/.test(t)
    || /^(importante|e importante|eh importante|muito importante)\b/.test(t);
  if (!yes) return null;
  const important = /\bimportante\b/.test(t) && !/\bnao\s+(e\s+|eh\s+|tao\s+|muito\s+)?importante\b/.test(t);
  return important ? 'yes_important' : 'yes';
}

// Escolha entre homônimos: número da lista, parte do nome/empresa, ou "nenhum".
export function parseAmbiguousChoice(text, candidates) {
  const t = plain(text);
  if (!t) return null;
  if (/^(nenhum|nenhuma|nao|n|ignora|nao sei)\b/.test(t)) return 'none';
  const num = t.match(/^(\d{1,2})\b/);
  if (num) {
    const idx = parseInt(num[1], 10) - 1;
    return candidates[idx] ? candidates[idx] : null;
  }
  const hits = (candidates || []).filter(c => {
    const hay = ` ${normName(c.name)} ${normName(c.company)} `;
    const words = tokens(t).filter(w => w.length > 2);
    return words.length && words.every(w => hay.includes(` ${w} `) || hay.includes(` ${w}`));
  });
  return hits.length === 1 ? hits[0] : null;
}

// ── 4. Textos ─────────────────────────────────────────────────

const TYPE_LABEL = {
  reuniao: ['Reunião', 'salva'], ligacao: ['Ligação', 'salva'], mensagem: ['Conversa', 'salva'],
  email: ['E-mail', 'salvo'], evento: ['Encontro', 'salvo'], outro: ['Interação', 'salva'],
};

export function eventHeadline(type, subject) {
  const [label, salva] = TYPE_LABEL[type] || TYPE_LABEL.outro;
  return { label: subject ? `${label} sobre ${subject}` : label, salva };
}

export function questionFor(item) {
  if (item.kind === 'new') {
    return `Não encontrei *${item.name}* na sua rede. Quer que eu cadastre? É uma pessoa importante para você acompanhar?\nResponda *sim*, *sim, importante* ou *não*.`;
  }
  const opcoes = item.candidates.map((c, i) => `${i + 1}) ${c.name}${c.company ? ` (${c.company})` : c.role ? ` (${c.role})` : ''}`).join('\n');
  return `Tenho mais de um contato para *${item.name}*:\n${opcoes}\nQual deles estava junto? Responda o número, ou *nenhum*.`;
}

export function buildGroupConfirmation({ headline, registeredNames, queue }) {
  const partes = [];
  if (registeredNames.length) {
    partes.push(`✅ Registrado! ${headline.label} ${headline.salva} para: ${formatList(registeredNames)}.`);
  } else {
    partes.push(`Ainda não registrei em ninguém: preciso de uma confirmação sua antes.`);
  }
  const novos = queue.filter(q => q.kind === 'new');
  if (novos.length > 1) partes.push(`Não encontrei na sua rede: ${formatList(novos.map(n => `*${n.name}*`))}. Vou perguntar de um em um.`);
  if (queue.length) partes.push(questionFor(queue[0]));
  return partes.join('\n\n');
}

// ── 5. Gravação ───────────────────────────────────────────────

export function newGroupId() { return randomUUID(); }

export function groupTags({ groupId, messageId }) {
  return [
    ...(groupId ? [`${GROUP_TAG_PREFIX}${groupId}`] : []),
    ...(messageId ? [`${MESSAGE_TAG_PREFIX}${messageId}`] : []),
  ];
}

// Grava a interação em um contato, sem duplicar se a mesma mensagem já foi
// registrada nele antes (reentrega do WhatsApp ou reprocessamento).
export async function registerInteractionFor(sb, { userId, contactId, event }) {
  if (event.messageId) {
    const tag = `${MESSAGE_TAG_PREFIX}${event.messageId}`;
    const existing = await sb(`interactions?user_id=eq.${userId}&contact_id=eq.${contactId}&tags=cs.${encodeURIComponent(`{"${tag}"}`)}&select=id`).catch(() => []);
    if (existing?.length) return { created: false };
  }
  await sb('interactions', {
    method: 'POST',
    body: JSON.stringify({
      user_id: userId,
      contact_id: contactId,
      type: event.type || 'reuniao',
      description: event.description,
      sentiment: event.sentiment || 'positivo',
      tags: groupTags(event),
      value_generated: false,
    }),
  });
  // Mesmo efeito do registro de uma pessoa: a interação resolve a pendência
  // anterior do contato, a não ser que a mensagem traga uma nova ação.
  await sb(`contacts?id=eq.${contactId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      last_interaction_at: new Date().toISOString(),
      next_action: event.next_action || null,
      next_action_date: event.next_action_date || null,
      next_action_reminded_at: null,
    }),
  });
  return { created: true };
}

// Descrição com o contexto completo da reunião e quem estava junto.
export function eventDescription({ note, text, participantNames }) {
  const base = String(note || text || '').trim();
  const quem = participantNames.length > 1 ? `\n\nParticipantes: ${formatList(participantNames)}.` : '';
  return `${base}${quem}`.slice(0, 4000);
}

// Contagem de eventos para leituras semanais: interações com a mesma tag
// "_grupo:" contam como um evento só.
export function countInteractionEvents(rows) {
  const groups = new Set();
  let solo = 0;
  for (const r of rows || []) {
    const tag = (Array.isArray(r?.tags) ? r.tags : []).find(t => String(t).startsWith(GROUP_TAG_PREFIX));
    if (tag) groups.add(tag); else solo++;
  }
  return solo + groups.size;
}
