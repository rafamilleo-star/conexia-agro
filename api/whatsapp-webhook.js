// api/whatsapp-webhook.js - VERSÃO CORRIGIDA COM TWILIO (sem secrets hardcoded)
// Recebe mensagens do WhatsApp via webhook (Evolution API ou Twilio)
// Analisa intenção com Gemini, grava no Supabase, responde via Twilio

import { relationshipMomentum } from '../shared/priorityEngine.js';
import { answerDannaReadIntent, DANNA_READ_INTENTS } from './_lib/dannaKnowledge.js';
import { loadCaptureContacts, signedProposal, saveCapture, extractPhotoContent, exportGoogleContact, escolhaConversa } from './_lib/contactCapture.js';
import { detectSmallTalk, isHelpRequest, smallTalkReply, notUnderstoodReply } from './_lib/smallTalk.js';
import { handleAgendaCommand, registrarCompromisso } from './_lib/agendaWhatsapp.js';
import {
  GROUP_PENDING_INTENT, collectParticipantNames, resolveParticipants, mergeInteractionIntents,
  parseNewPersonAnswer, parseAmbiguousChoice, questionFor, buildGroupConfirmation, eventHeadline,
  eventDescription, registerInteractionFor, newGroupId,
} from './_lib/multiPersonInteraction.js';
import {
  BULK_PENDING_INTENT, collectContactNames, planContacts, buildBulkConfirmation, bulkQuestionFor, parseBulkAnswer, tidyName,
} from './_lib/bulkContactRegistration.js';

function photoProposalMessage(item) {
  const c = item.candidate;
  const details = [c.name, c.contact_email, c.whatsapp, c.company, c.role].filter(Boolean).join('\n');
  if (!c.name && !item.matches.length) return `Encontrei estes dados:\n${details}\n\nQual é o nome? Responda "nome: Nome Completo". Nada foi salvo.`;
  const matches = item.matches.map((m, i) => `${i + 1}. ${m.name}${m.company ? ' — ' + m.company : ''}`).join('\n');
  return `Encontrei estes dados:\n${details}\n\n${item.matches.length ? `Possível cadastro existente:\n${matches}\nÉ a mesma pessoa? Responda ${item.matches.length === 1 ? 'MESMA' : 'o número da pessoa'}. Vou preencher somente campos vazios.` : 'Essa pessoa é relevante para sua rede? Responda SIM para cadastrar.'}\n${item.reason !== 'email_telefone' && item.matches.length ? 'Se é outra pessoa, responda NOVA.\n' : ''}Responda NÃO para ignorar. Acrescente GOOGLE para salvar também nos Contatos do Google. Nada foi salvo ainda.`;
}
async function storePhotoQueue(uid, queue) {
  if (!queue.length) return clearPendingAction(uid);
  await sb('whatsapp_pending_actions?on_conflict=user_id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: uid, intent: 'capture_photo', data: { queue }, expires_at: new Date(Date.now() + 1800000).toISOString() }),
  });
}
export async function handleIncomingPhoto(number, download, sendReply, messageId) {
  try {
    const normalized = normalizePhone(number);
    if (!normalized) return;
    const profiles = await sb(`profiles?whatsapp=in.(${waVariants(normalized).join(',')})&select=id,is_pro,plan,pro_expires_at`);
    if (profiles?.length !== 1) return sendReply(number, 'Não identifiquei uma conta única para este WhatsApp. Confira seu perfil no Conexia.');
    const p = profiles[0];
    if (!(p.is_pro || (p.plan === 'pro' && (!p.pro_expires_at || new Date(p.pro_expires_at) > new Date())))) return sendReply(number, 'Cadastro por foto é um recurso PRO.');
    const pending = await getPendingAction(p.id);
    if (pending) return sendReply(number, 'Conclua ou cancele a confirmação pendente antes de enviar outra foto.');
    if (await alreadyProcessedMessage(messageId, p.id)) return;
    if (!(await checkRateLimit(p.id))) return sendReply(number, 'Limite de mensagens atingido. Tente mais tarde.');
    const { buffer, mimeType } = await download();
    const contacts = await loadCaptureContacts(p.id);
    const { contacts: candidates, conversa } = await extractPhotoContent(buffer, mimeType);
    const all = candidates.map(c => signedProposal(p.id, c, contacts, 'foto WhatsApp'));
    const queue = all.filter(p => p.kind !== 'known');
    // Conversa só é oferecida quando a imagem tem uma única pessoa — com várias, não dá pra saber de quem é.
    if (conversa && all.length === 1) {
      if (queue.length === 1) queue[0].conversa = conversa;
      else if (all[0].matches.length === 1) {
        // Pessoa já cadastrada com os mesmos dados: não há cadastro a confirmar, então a pergunta sobre a conversa vem direto.
        const m = all[0].matches[0];
        await storePhotoConversation(p.id, { queue: [], contact_id: m.id, contact_name: m.name, conversa });
        return sendReply(number, `*${m.name}* já está na sua rede.\n\nEssa conversa vira *interação* ou *tarefa* na agenda? Responda INTERAÇÃO, TAREFA ou NÃO.\n\n"${conversa}"`);
      }
    }
    if (!queue.length) return sendReply(number, 'Não encontrei contato novo ou complemento legível na foto. Você pode mandar uma imagem mais nítida.');
    await storePhotoQueue(p.id, queue);
    await sendReply(number, photoProposalMessage(queue[0]));
  } catch (e) { await sendReply(number, e.message || 'Não consegui ler a foto agora.'); }
}
async function handlePhotoConfirmation(uid, pending, text, number, sendReply) {
  const queue = pending.data?.queue || [], item = queue[0];
  if (!item) { await clearPendingAction(uid); return; }
  const answer = text.trim().toLowerCase();
  if (/^nome:\s*\S/.test(answer)) {
    const candidate = { ...item.candidate, name: text.replace(/^nome:\s*/i, '').trim() };
    queue[0] = signedProposal(uid, candidate, await loadCaptureContacts(uid), 'foto WhatsApp');
    await storePhotoQueue(uid, queue); await sendReply(number, photoProposalMessage(queue[0])); return;
  }
  if (/^(n[aã]o|cancelar|ignorar)$/.test(answer)) {
    if (answer === 'cancelar') queue.length = 0; else queue.shift();
    await storePhotoQueue(uid, queue); await sendReply(number, queue.length ? photoProposalMessage(queue[0]) : 'Combinado. Nada mais foi cadastrado.'); return;
  }
  const command = answer.replace(/\s+google$/, '');
  const selected = /^\d+$/.test(command) ? item.matches[Number(command) - 1] : command === 'mesma' && item.matches.length === 1 ? item.matches[0] : null;
  if (!(selected || (!item.matches.length && command === 'sim') || command === 'nova')) { await sendReply(number, photoProposalMessage(item)); return; }
  try {
    const saved = await saveCapture(uid, { token: item.token, targetId: selected?.id, newPerson: command === 'nova' });
    queue.shift();
    let receipt = saved.action === 'created' ? `${saved.contact.name} cadastrado na sua rede.` : `${saved.contact.name}: cadastro conferido, apenas campos vazios completados.`;
    if (answer.endsWith(' google')) {
      try { receipt += ' ' + (await exportGoogleContact(uid, saved.contact.id)).message; }
      catch (e) { receipt += ' Salvo no Conexia. Google: ' + e.message; }
    }
    if (item.conversa && saved.contact?.id) {
      // A conversa do print não vai pro cadastro: antes de gravar, pergunta se é interação ou tarefa.
      await storePhotoConversation(uid, { queue, contact_id: saved.contact.id, contact_name: saved.contact.name, conversa: item.conversa });
      await sendReply(number, `${receipt}\n\nEssa conversa com *${saved.contact.name}* vira *interação* ou *tarefa* na agenda? Responda INTERAÇÃO, TAREFA ou NÃO.\n\n"${item.conversa}"`);
      return;
    }
    await storePhotoQueue(uid, queue);
    await sendReply(number, receipt + (queue.length ? '\n\n' + photoProposalMessage(queue[0]) : ''));
  } catch (e) { await sendReply(number, e.message); }
}

async function storePhotoConversation(uid, data) {
  await sb('whatsapp_pending_actions?on_conflict=user_id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: uid, intent: 'photo_conversation_choice', data, expires_at: new Date(Date.now() + 1800000).toISOString() }),
  });
}
async function handlePhotoConversationChoice(uid, pending, text, number, sendReply) {
  const { queue = [], contact_id, contact_name, conversa } = pending.data || {};
  const escolha = escolhaConversa(text);
  if (!escolha) {
    await sendReply(number, `Responda INTERAÇÃO para registrar a conversa com *${contact_name}*, TAREFA para anotar na agenda, ou NÃO para ignorar.`);
    return;
  }
  let feedback = 'Conversa ignorada.';
  if (escolha === 'interacao') {
    await sb('interactions', {
      method: 'POST',
      body: JSON.stringify({ user_id: uid, contact_id, type: 'mensagem', description: conversa, sentiment: 'positivo', value_generated: false }),
    });
    await sb(`contacts?id=eq.${contact_id}`, { method: 'PATCH', body: JSON.stringify({ last_interaction_at: new Date().toISOString(), next_action_reminded_at: null }) });
    feedback = `✅ Interação com *${contact_name}* registrada a partir do print.`;
  } else if (escolha === 'tarefa') {
    const titulo = `Conversa com ${contact_name}: ${conversa}`.slice(0, 200);
    await sb('tasks_agenda', {
      method: 'POST',
      body: JSON.stringify({ user_id: uid, titulo, prazo: null, status: 'pendente', origem: 'whatsapp' }),
    });
    feedback = `✅ Anotado na sua agenda: *${titulo}*.`;
  }
  await storePhotoQueue(uid, queue);
  await sendReply(number, feedback + (queue.length ? '\n\n' + photoProposalMessage(queue[0]) : ''));
}

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://goopogicgwqqovmphqrj.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

// TWILIO CREDENTIALS — vêm SEMPRE das variáveis de ambiente (sem fallback hardcoded)
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER || 'whatsapp:+14155238886';

// EVOLUTION API CREDENTIALS — canal antigo, mantido em paralelo ao Twilio
const EVO_URL = (process.env.EVOLUTION_API_URL || 'https://evolution-api-production-0c6a.up.railway.app').replace(/\/$/, '');
const EVO_KEY = process.env.EVOLUTION_API_KEY;
const EVO_INSTANCE = process.env.EVOLUTION_INSTANCE || 'conexia';

// ── Supabase (REST direto, sem SDK) ──────────────────────────
async function sb(path, opts = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: opts.prefer || 'return=representation',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

// ── Gemini ────────────────────────────────────────────────────
async function geminiTextRaw(prompt, maxTokens = 400) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.5, thinkingConfig: { thinkingBudget: 0 } },
      }),
    });
    const data = await res.json().catch(() => null);
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { text, status: res.status, ok: res.ok, raw: data };
  } catch (e) {
    return { text: '', status: 0, ok: false, raw: { fetchError: e.message } };
  }
}

async function geminiText(prompt, maxTokens = 400) {
  const r = await geminiTextRaw(prompt, maxTokens);
  return r.text;
}

// ── Debug: grava um registro em whatsapp_webhook_raw pra diagnóstico ──
async function logDebug(payload) {
  try {
    await sb('whatsapp_webhook_raw', {
      method: 'POST',
      body: JSON.stringify({ raw_payload: payload }),
    });
  } catch (e) {
    console.error('[whatsapp-webhook] falha ao logar debug:', e.message);
  }
}

// ── Monta um bloco de texto com os dados reais dos contatos, pra usar como
// contexto grounded em prompts de consulta (evita a IA inventar informação
// que não está cadastrada) ──
function buildContactsDataBlock(contacts) {
  return (contacts || []).map(c => {
    const partes = [
      `Nome: ${c.name}`,
      c.category ? `categoria: ${c.category}` : null,
      c.company ? `empresa: ${c.company}` : null,
      c.role ? `cargo: ${c.role}` : null,
      c.how_met ? `como conheceu: ${c.how_met}` : null,
      c.hobbies ? `hobby: ${c.hobbies}` : null,
      c.birthday ? `aniversário: ${new Date(c.birthday + 'T00:00:00').toLocaleDateString('pt-BR')}` : null,
      c.last_interaction_at ? `última interação: ${new Date(c.last_interaction_at).toLocaleDateString('pt-BR')}` : 'última interação: nenhuma registrada',
      c.next_action ? `próxima ação: ${c.next_action}${c.next_action_date ? ` (${new Date(c.next_action_date + 'T00:00:00').toLocaleDateString('pt-BR')})` : ''}` : null,
    ].filter(Boolean).join(', ');
    return `- ${partes}`;
  }).join('\n');
}

async function analyzeIntent(message, contacts, focusContact) {
  const contactList = contacts.map(c => `- ${c.name}`).join('\n') || '(nenhum contato ainda)';
  const now = new Date();
  const hojeISO = now.toISOString().slice(0, 10);
  const diaSemana = now.toLocaleDateString('pt-BR', { weekday: 'long' });
  const contextoFoco = focusContact
    ? `\nCONTEXTO DA CONVERSA: nas últimas mensagens o usuário estava falando sobre "${focusContact.name}". Se a mensagem atual não citar nenhum nome mas continuar claramente no mesmo assunto (pronomes como "ele"/"ela", ou perguntas de acompanhamento tipo "como devo agir", "que assunto eu puxo", "como continuo essa conversa", "qual foi o assunto da última interação", "sobre o que foi"), assuma que contact_name = "${focusContact.name}". Se a mensagem citar outro nome ou mudar de assunto, ignore este contexto.\n`
    : '';
  const prompt = `Você é o assistente do Conéxia, um CRM de inteligência relacional via WhatsApp.

Hoje é ${diaSemana}, ${hojeISO} (use isso como referência pra calcular datas relativas como "segunda que vem", "sexta", "daqui 2 semanas" etc.).

O usuário enviou: "${message}"
${contextoFoco}
Contatos já cadastrados na rede dele:
${contactList}

SUA TAREFA NÃO É PROCURAR COMANDOS OU PALAVRAS-CHAVE. Sua tarefa é responder: "o que esse usuário quer
realizar?" — não importa como ele escreveu, mesmo que a frase seja informal, incompleta, indireta ou não
siga nenhum padrão fixo. O usuário pode escrever naturalmente, do jeito que quiser.

Exemplos do tipo de frase natural que você deve entender (a lista é só ilustrativa, não exaustiva — o
entendimento tem que funcionar mesmo pra frases que não estão aqui):
- "Ganhei o contato de um produtor." → register_contact
- "Conheci uma gerente da BASF." → register_contact
- "Recebi um WhatsApp interessante, é de um novo contato." → register_contact
- "Conversei com o João hoje." → register_interaction
- "Falei com João hoje." → register_interaction
- "Preciso ligar para ele semana que vem." → schedule_action
- "Ligar para ele sexta." → schedule_action
- "Tenho reunião amanhã com o Carlos." → briefing
- "Me prepara pra falar com a Ana." → briefing
- "Como devo agir com o Caio?" / "Como puxo essa conversa?" → contact_coaching
- "Qual foi o assunto da última interação com o Caio?" / "Sobre o que a gente conversou da última vez?" → query_last_interaction
- "Faça um resumo de tudo que a gente já falou com a Ana." / "Como está a história das nossas conversas com o Caio até hoje?" → relationship_history_summary
- "Quantos contatos eu tenho que são aliados e pontes?" / "Quem trabalha na Bayer?" → query_data_simple
- "Quais contatos eu deveria priorizar essa semana?" → query_data_analysis
- "Quem faz tempo que não vejo?" / "Quem faz tempo que não converso?" → query_health
- "O que tenho para fazer hoje?" → query_next_actions
- "Me ajuda." → help

Um CRM de verdade não só registra o que já aconteceu — também precisa capturar o que ainda vai acontecer,
com prazo. Por isso existem duas intenções distintas para isso, e é essencial não confundi-las:

REGISTER_INTERACTION — use quando o usuário está relatando/registrando algo que JÁ ACONTECEU ou que ele já
sabe sobre um contato (passado ou fato presente, não uma tarefa futura). Vale tanto pra relatos
("liguei pro André, foi ótimo") quanto pra comandos diretos ("cadastra que o André foi promovido",
"anota que falei com a Bia sobre o projeto X"). Se o usuário mencionar um contato + alguma informação/
novidade/assunto sobre ele, é register_interaction — mesmo sem palavras como "liguei" ou "conversei".
Preencha fields.note resumindo a informação central (tema, produto, próximo passo — não só o nome).

VÁRIAS PESSOAS NO MESMO ENCONTRO — se a mensagem citar mais de uma pessoa que participou da mesma
reunião/conversa (ex.: "reunião com Ana Souza, Pedro Lima e Carla Dias sobre o projeto X"), retorne UMA
única ação register_interaction (nunca uma por pessoa), com fields.contact_names = lista com TODAS as pessoas
citadas, cada uma escrita como veio na mensagem (só pessoas: nada de empresa, produto, lugar ou o próprio
usuário), e fields.contact_name = a primeira da lista. Vale também para pessoas que não estão na lista de
contatos acima — o sistema pergunta depois. Preencha fields.subject com o assunto do encontro em até 8
palavras (ex.: "projeto X e orçamento 2027"), ou null.

SCHEDULE_ACTION — use quando o usuário está pedindo pra ANOTAR/AGENDAR/MARCAR/LEMBRAR algo que ELE AINDA
PRECISA FAZER no futuro em relação a um contato, com ou sem prazo. Isso vale tanto pra relatos em 1ª pessoa
("preciso mandar a proposta pro Carlos até sexta", "tenho que ligar pra Ana semana que vem") quanto pra
COMANDOS DIRETOS/IMPERATIVOS ("agenda uma ligação para o Caio na segunda", "marca uma reunião com a Bia pra
quinta"). O sinal é a ação estar no futuro (ainda não aconteceu), não a pessoa gramatical do verbo. Preencha
fields.next_action (o que precisa ser feito, resumido) e fields.next_action_date (formato YYYY-MM-DD, calculado
a partir de hoje). Datas explícitas DD/MM ou DD/MM/AAAA são sempre dia/mês (padrão brasileiro, nunca mês/dia).
Se vier só DD/MM sem ano, assuma o ano corrente ou o próximo se a data já passou este ano.

Regra de desambiguação: algo que JÁ ACONTECEU ou é um fato já conhecido → register_interaction. Algo que
ainda VAI acontecer (data futura, compromisso, tarefa a fazer) → schedule_action, mesmo que a frase comece
com um verbo de comando como "agenda", "cadastra" ou "marca".

RELATIONSHIP_NARRATIVE — use SÓ quando a mensagem, além de contar algo que já aconteceu com um contato,
também propõe CONECTAR/APRESENTAR/INDICAR esse contato para OUTRA PESSOA (uma terceira pessoa diferente,
que ainda não é o contato principal da mensagem). Não é o mesmo que só mencionar duas pessoas na mesma
frase — o sinal específico é a intenção de ligar as duas pontas ("apresentar X pra Y", "conectar X com Y",
"indicar Y pro X", "falar de Y pro X"). Exemplo: "Encontrei o Pedro. Ele assumiu a área comercial. Falamos
sobre o projeto X. Combinei de apresentar o João pra ele semana que vem." → contact_name: "Pedro",
role_change: "assumiu a área comercial", topics: ["projeto X"], next_action: "Apresentar o João pro Pedro",
next_action_date calculado a partir de "semana que vem", possible_person_relationship: { with_person: "João",
note: "Pedro conheceria João, indicação de Rafael" }. Se a mensagem contar um fato normal sobre um contato
SEM propor conectar com um terceiro, é register_interaction normal, não relationship_narrative — não force
esta intenção à toa. fields.topics é um array de até 4 assuntos curtos (2-4 palavras cada), só o que foi
dito explicitamente — nunca invente assunto que não está no texto. fields.role_change só quando houver uma
mudança de cargo/posição/empresa explícita — null caso contrário (isso NUNCA sobrescreve o campo de cargo
já cadastrado automaticamente; fica só registrado como contexto da interação, pra reduzir risco de o
sistema corrigir um dado cadastral estruturado com base numa inferência de texto livre).

REGISTER_CONTACT — use quando o usuário quer adicionar uma pessoa NOVA à rede dele, mesmo sem dizer
explicitamente "cadastra" ou "contato" — o sinal é ele mencionar ter conhecido, ganho o contato de, ou
recebido a indicação de alguém que ainda não está na lista de contatos já cadastrados acima. Preencha o
que conseguir em fields: contact_name, company, role, how_met, e category (chute entre "mentor", "aliado",
"ponte", "potencial", "dormindo" pelo contexto — null se não der pra saber). Se a mensagem não trouxer o
nome da pessoa, contact_name fica ausente — NÃO responda unknown por causa disso, responda register_contact
mesmo assim e liste "contact_name" em missing_fields. O sistema pergunta o nome depois.
Se o usuário pedir para cadastrar VÁRIAS pessoas de uma vez (lista com um nome por linha, ou nomes separados
por vírgula), retorne UMA única ação register_contact com fields.contact_names = TODOS os nomes da lista, cada
um escrito como veio (inclusive os que vieram só com um nome), e fields.contact_name = o primeiro. Nunca
devolva só o primeiro da lista.

fields.how_met é SÓ a circunstância do encontro — onde/como/através de quem os dois se conheceram (ex.:
"pedalando num grupo de ciclismo", "indicação do Carlos", "evento da Bayer em 2023"). NUNCA inclua nesse
campo um hobby, interesse ou gosto pessoal da pessoa, mesmo que a mesma frase mencione os dois — isso é
fields.hobbies (definido abaixo), campo separado. Exemplo: "conheci o Nahin pedalando, ele curte jogos tipo
Legendários" → how_met: "Pedalando" (ou "Grupo de ciclismo"), hobbies: "Jogos tipo Legendários". Os dois
campos NUNCA devem repetir a mesma palavra ou expressão.

CAPTURA PASSIVA (hobbies e aniversário) — vale tanto pra register_contact quanto pra register_interaction.
NUNCA pergunte ativamente por isso — só preencha fields.hobbies e/ou fields.birthday se o usuário JÁ
mencionou espontaneamente algo do tipo (ex.: "ele pesca nos fins de semana", "gosta de corrida", "aniversário
dele é dia 15/03", "faz aniversário mês que vem dia 4"). fields.hobbies é um texto curto livre descrevendo
gosto/interesse pessoal — nunca a circunstância de como vocês se conheceram (isso é how_met, ver acima).
fields.birthday é "YYYY-MM-DD" — se o ano não for dado (o mais comum), use 1900 como ano-placeholder (ex.:
"15/03" vira "1900-03-15"); nunca invente o ano. Se nada foi mencionado, deixe os dois de fora — não é
obrigatório em nenhuma intenção.

BRIEFING — o usuário quer os DADOS objetivos que já estão cadastrados sobre alguém antes de falar com essa
pessoa (empresa, cargo, categoria, como conheceu, última interação, próxima ação). É um pedido de "me
lembra quem é essa pessoa e onde paramos". Preencha fields.contact_name com o nome mais parecido possível
com algum da lista de contatos já cadastrados acima (sem artigos como "o"/"a", sem palavras de tempo como
"hoje"/"amanhã" — só o nome).

CONTACT_COACHING — o usuário já sabe quem é a pessoa e quer CONSELHO/ESTRATÉGIA sobre como agir, abordar ou
conduzir a relação com ela — não os dados brutos. Sinais: "como devo agir com...", "como puxo essa
conversa", "que assunto eu levo pra reunião com...", "como me aproximo de...", "vale a pena eu falar de X
com ele?", "me dá um insight/dica sobre [nome de um contato]". Qualquer pedido de insight, dica ou análise
que nomeie um contato específico é contact_coaching, não query_insights — a palavra "insight" sozinha não
define a intenção, o que define é se tem um nome de contato junto. Preencha fields.contact_name (mesma
regra do briefing) e, se der pra identificar, fields.note com
o ângulo específico da dúvida (ex.: "quer saber que assunto puxar", "quer saber se deve pedir apresentação
pra outra pessoa") — deixe null se a pergunta for genérica tipo "como devo agir".

Diferença prática entre os dois: "me prepara pra falar com o Caio" =
briefing. "como devo agir com o Caio" / "como puxo a conversa" = contact_coaching.

QUERY_LAST_INTERACTION — o usuário quer saber O CONTEÚDO/ASSUNTO da conversa MAIS RECENTE (singular) já
registrada com um contato — não os dados cadastrais, não a data, e não a relação como um todo. Sinais:
"qual foi o assunto da última interação", "sobre o que foi a última conversa com...", "o que eu falei com
ele da última vez", "do que a gente tratou [na última vez]". O sinal chave é o pedido apontar pra UM
momento específico (a última vez), não pro conjunto de toda a relação. Preencha fields.contact_name
(mesma regra do briefing).

RELATIONSHIP_HISTORY_SUMMARY — o usuário quer um RESUMO AGREGADO de TUDO (ou de boa parte) do que já
aconteceu com um contato ao longo do tempo — a relação como um todo, não um momento específico. Sinais:
"resumo de tudo que a gente já falou", "história das nossas conversas", "me atualiza sobre a relação com
ele", "como está essa relação desde que a gente se conheceu", "resume o que já rolou com ela até hoje".
A diferença pra query_last_interaction é escopo: se a pergunta aponta pra UMA conversa específica (a
última), é query_last_interaction; se aponta pro HISTÓRICO INTEIRO ou usa palavras como "tudo", "toda a
história", "desde o início", "até hoje" no sentido de somar o passado inteiro, é
relationship_history_summary. Preencha fields.contact_name (mesma regra do briefing).

QUERY_DATA_SIMPLE — o usuário pede um FATO OBJETIVO sobre os dados já cadastrados na rede dele: contagem,
filtro ou lista, sem precisar de interpretação/opinião. Cobre qualquer campo cadastrado (categoria, empresa,
cargo, como conheceu, hobby, aniversário, próxima ação) que NÃO seja "quem não fala há tempo" (isso continua
sendo query_contacts) nem a saúde geral da rede (isso continua sendo query_health). Sinais: "quantos
contatos eu tenho que são X", "quem trabalha na empresa Y", "quantos aliados eu tenho", "lista meus
mentores", "quem faz aniversário em março". Preencha fields.note com a pergunta original, resumida, pra o
sistema usar como base da resposta.

QUERY_DATA_ANALYSIS — o usuário pede uma INTERPRETAÇÃO ou RACIOCÍNIO sobre os dados cadastrados — não um
fato pronto, mas uma conclusão que exige analisar/comparar/priorizar os dados. Diferente de contact_coaching
(que é sobre 1 contato específico nomeado) e de query_insights (pedido aberto de dica sem uma pergunta
específica) — aqui o usuário faz uma PERGUNTA ANALÍTICA CONCRETA sobre o conjunto de dados. Sinais: "quais
contatos eu deveria priorizar", "por que minha rede está esfriando", "quais categorias eu tenho descuidado".
Preencha fields.note com a pergunta original, resumida.

Outras intenções:
- query_contacts: especificamente "quem ele não fala há tempo" ou pedido de lista geral de contatos sem nenhum filtro específico. Qualquer filtro por categoria, empresa, cargo, hobby ou aniversário é query_data_simple, não query_contacts.
- query_next_actions: perguntas sobre tarefas/próximos passos pendentes já cadastrados.
- query_health: especificamente sobre a saúde/estatística geral da rede como um todo (total de contatos, quantos esfriando) — não sobre um filtro específico como categoria (isso é query_data_simple).
- query_insights: pedidos ABERTOS de insight, dica, análise geral SOBRE A REDE COMO UM TODO, sem uma pergunta analítica concreta e sem nomear um contato específico (ex.: "me dê insights", "alguma dica pra essa semana"). Se o usuário nomear um contato, é contact_coaching. Se o usuário fizer uma pergunta analítica concreta sobre os dados (não um pedido aberto), é query_data_analysis.
- help: pede ajuda, não sabe o que o assistente faz.
- query_app: pergunta sobre diagnóstico pessoal, arquétipo, dimensões, plano, progresso, metas, integrações, notificações ou recursos do CONÉXIA. Não é unknown. Pedido de ensaio também usa query_app para orientar a abrir a Danna do aplicativo.
- unknown: só use se a mensagem realmente não tiver relação nenhuma com networking/contatos (ex: só "oi", saudação vazia sem contexto) — nunca use unknown só porque faltou um dado, veja a regra do register_contact acima.

Se a mensagem contiver MAIS DE UMA intenção ao mesmo tempo (ex.: "Conheci um produtor e preciso ligar pra
ele sexta" = register_contact + schedule_action), retorne as duas no formato de múltiplas ações (formato 2
abaixo), na ordem em que fazem sentido acontecer.

Retorne APENAS JSON, sem markdown, sem texto fora do JSON, em UM dos dois formatos:

FORMATO 1 — uma intenção só:
{
  "intent": "register_interaction" | "schedule_action" | "relationship_narrative" | "register_contact" | "briefing" | "contact_coaching" | "query_last_interaction" | "relationship_history_summary" | "query_data_simple" | "query_data_analysis" | "query_contacts" | "query_next_actions" | "query_health" | "query_insights" | "query_app" | "help" | "unknown",
  "confidence": 0.0 a 1.0,
  "fields": {
    "contact_name": string ou null,
    "contact_names": ["todas as pessoas citadas no mesmo encontro"] ou null,
    "subject": string ou null,
    "sentiment": "positivo" | "neutro" | "negativo" | null,
    "note": string ou null,
    "next_action": string ou null,
    "next_action_date": "YYYY-MM-DD" ou null,
    "interaction_type": "ligacao" | "mensagem" | "reuniao" | "email" | "evento" | "outro" | null,
    "company": string ou null,
    "role": string ou null,
    "category": "mentor" | "aliado" | "ponte" | "potencial" | "dormindo" | null,
    "how_met": string ou null,
    "hobbies": string ou null,
    "birthday": "YYYY-MM-DD ou null (use 1900 como ano se não foi informado)",
    "role_change": string ou null,
    "topics": ["assunto 1", "assunto 2"] ou null,
    "possible_person_relationship": { "with_person": string, "note": string } ou null
  },
  "missing_fields": ["nome dos campos de fields que faltam e são necessários pra essa intenção, ou array vazio"],
  "reasoning": "1 frase curta explicando por que você entendeu essa intenção"
}

FORMATO 2 — mais de uma intenção na mesma mensagem:
{
  "actions": [ { ...um objeto no formato 1 para cada intenção... } ]
}

Omita campos de "fields" que não se aplicam à intenção identificada (não precisa preencher tudo, só o relevante).`;

  const g = await geminiTextRaw(prompt, 700);
  const flatten = (item) => ({
    intent: item?.intent || 'unknown',
    confidence: item?.confidence ?? null,
    missing_fields: item?.missing_fields || [],
    reasoning: item?.reasoning || null,
    ...(item?.fields || {}),
  });
  try {
    if (!g.ok) throw new Error(`Gemini HTTP ${g.status}: ${JSON.stringify(g.raw).slice(0, 500)}`);
    const cleaned = g.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    if (!cleaned) throw new Error('Gemini retornou texto vazio');
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed.actions) ? parsed.actions.map(flatten) : [flatten(parsed)];
    await logDebug({
      debug: 'analyzeIntent_ok', message,
      intents: list.map(i => i.intent), confidences: list.map(i => i.confidence),
      missingFields: list.map(i => i.missing_fields), reasonings: list.map(i => i.reasoning),
    });
    return list;
  } catch (e) {
    await logDebug({ debug: 'analyzeIntent_fail', message, error: e.message, geminiStatus: g.status, geminiRawText: g.text?.slice(0, 800), geminiRawResponse: g.raw });
    return [{ intent: 'unknown' }];
  }
}

// ── TWILIO: enviar resposta ───────────────────────────────────
async function sendWhatsappTwilio(number, text) {
  try {
    if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN) {
      console.error('[whatsapp-webhook] Twilio não configurado (faltam TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN).');
      await logDebug({ debug: 'send_whatsapp_no_config', channel: 'twilio', number, textPreview: text?.slice(0, 120) });
      return;
    }
    const auth = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          From: TWILIO_WHATSAPP_NUMBER,
          To: `whatsapp:${number}`,
          Body: text,
        }).toString(),
      }
    );
    const data = await res.json();
    await logDebug({
      debug: res.ok ? 'send_whatsapp_ok' : 'send_whatsapp_fail',
      channel: 'twilio',
      number,
      httpStatus: res.status,
      messageSid: data.sid || null,
      error: data.message || null,
      textPreview: text?.slice(0, 120),
    });
    if (!res.ok) {
      console.error('[whatsapp-webhook] falha ao enviar resposta:', res.status, data.message);
    }
  } catch (e) {
    await logDebug({ debug: 'send_whatsapp_error', channel: 'twilio', number, error: e.message, textPreview: text?.slice(0, 120) });
    console.error('[whatsapp-webhook] erro ao enviar resposta:', e.message);
  }
}

// ── EVOLUTION API: enviar resposta (canal antigo, mantido em paralelo) ──
async function sendWhatsappEvolution(number, text) {
  try {
    if (!EVO_KEY) {
      console.error('[whatsapp-webhook] Evolution API não configurada (falta EVOLUTION_API_KEY).');
      await logDebug({ debug: 'send_whatsapp_no_config', channel: 'evolution', number, textPreview: text?.slice(0, 120) });
      return;
    }
    const res = await fetch(`${EVO_URL}/message/sendText/${EVO_INSTANCE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: EVO_KEY },
      body: JSON.stringify({ number, text }),
    });
    const bodyText = await res.text().catch(() => '');
    await logDebug({
      debug: res.ok ? 'send_whatsapp_ok' : 'send_whatsapp_fail',
      channel: 'evolution',
      number,
      httpStatus: res.status,
      error: res.ok ? null : bodyText?.slice(0, 300),
      textPreview: text?.slice(0, 120),
    });
    if (!res.ok) {
      console.error('[whatsapp-webhook] evolution: falha ao enviar resposta:', res.status, bodyText);
    }
  } catch (e) {
    await logDebug({ debug: 'send_whatsapp_error', channel: 'evolution', number, error: e.message, textPreview: text?.slice(0, 120) });
    console.error('[whatsapp-webhook] evolution: erro ao enviar resposta:', e.message);
  }
}

// Normaliza o número pra dígitos puros — remove o prefixo "whatsapp:" (Evolution
// já não vem com isso, mas não custa cobrir) e qualquer caractere que não seja
// dígito, incluindo o "+" do formato E.164 que o Twilio manda em `From`.
// Sem isso, um número como "+554391557894" quebrava o waVariants (que assume
// dígitos puros), e a busca no profiles nunca encontrava ninguém.
function normalizePhone(phone) {
  if (!phone) return null;
  return String(phone)
    .replace(/^whatsapp:/i, '')
    .replace(/\D/g, '');
}

// Gera as variações possíveis do número (com/sem o 9º dígito, comum no Brasil).
// A heurística do 9º dígito só se aplica a números com DDI 55 (Brasil) — pra
// não gerar variante incorreta em número internacional. Fixo não entra aqui
// na prática: WhatsApp exige número móvel, então todo número que chega por
// este webhook já é celular por definição do próprio provedor.
function waVariants(num) {
  const cc = num.slice(0, 2), ddd = num.slice(2, 4), rest = num.slice(4);
  const set = new Set([num]);
  if (cc === '55') {
    if (rest.length === 9 && rest[0] === '9') set.add(cc + ddd + rest.slice(1));
    if (rest.length === 8) set.add(cc + ddd + '9' + rest);
  }
  return [...set];
}

// ── Idempotência: nunca processar a mesma mensagem duas vezes ──────
// Twilio e Evolution podem reentregar a mesma mensagem (retry de rede,
// timeout na resposta, etc.) — sem isso, cada reentrega vira uma interação
// duplicada, um segundo cadastro de contato, etc.
async function alreadyProcessedMessage(messageId, userId) {
  if (!messageId) return false; // sem id (não deveria acontecer) — deixa passar em vez de bloquear tudo
  try {
    const existing = await sb(`whatsapp_processed_messages?message_id=eq.${encodeURIComponent(messageId)}&select=message_id`);
    if (existing?.length) return true;
    await sb('whatsapp_processed_messages', {
      method: 'POST',
      body: JSON.stringify({ message_id: messageId, user_id: userId || null }),
    });
    return false;
  } catch (e) {
    // Falha ao checar/gravar não deve travar o atendimento — loga e segue.
    console.error('[whatsapp-webhook] falha na checagem de idempotência:', e.message);
    return false;
  }
}

// ── Rate limit: no máximo N mensagens processadas por usuário por hora ──
// Usa a tabela whatsapp_rate_limits, que já existia no schema mas nunca
// tinha sido conectada a nenhuma lógica real.
const RATE_LIMIT_PER_HOUR = 30;
export async function checkRateLimit(userId) {
  const hourBucket = new Date();
  hourBucket.setMinutes(0, 0, 0);
  const hourISO = hourBucket.toISOString();
  try {
    const rows = await sb(`whatsapp_rate_limits?user_id=eq.${userId}&hour=eq.${encodeURIComponent(hourISO)}&select=id,message_count`);
    if (rows?.length) {
      const row = rows[0];
      if (row.message_count >= RATE_LIMIT_PER_HOUR) return false;
      await sb(`whatsapp_rate_limits?id=eq.${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ message_count: row.message_count + 1 }),
      });
    } else {
      await sb('whatsapp_rate_limits', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, hour: hourISO, message_count: 1 }),
      });
    }
    return true;
  } catch (e) {
    console.error('[whatsapp-webhook] falha no rate limit:', e.message);
    return true; // falha na checagem não deve bloquear o usuário
  }
}

// ── Ação pendente: no máximo 1 pergunta em aberto por usuário ──────
// Usada hoje só pelo fluxo de cadastro de contato (quando falta o nome).
async function getPendingAction(userId) {
  try {
    const rows = await sb(`whatsapp_pending_actions?user_id=eq.${userId}&select=intent,data,expires_at`);
    const pending = rows?.[0];
    if (!pending) return null;
    if (new Date(pending.expires_at) < new Date()) {
      await clearPendingAction(userId);
      return null;
    }
    return pending;
  } catch (e) {
    console.error('[whatsapp-webhook] falha ao buscar ação pendente:', e.message);
    return null;
  }
}
async function setPendingAction(userId, intent, data) {
  await sb(`whatsapp_pending_actions?user_id=eq.${userId}`, { method: 'DELETE' }).catch(() => {});
  await sb('whatsapp_pending_actions', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, intent, data: data || {}, ...(intent === 'meeting_followup' ? { expires_at: new Date(Date.now() + 72 * 3600000).toISOString() } : (intent === GROUP_PENDING_INTENT || intent === BULK_PENDING_INTENT) ? { expires_at: new Date(Date.now() + 24 * 3600000).toISOString() } : {}) }),
  }).catch((e) => console.error('[whatsapp-webhook] falha ao gravar ação pendente:', e.message));
}
async function clearPendingAction(userId) {
  await sb(`whatsapp_pending_actions?user_id=eq.${userId}`, { method: 'DELETE' }).catch(() => {});
}

// Frase curta usada depois de todo cadastro de contato pelo WhatsApp — não
// pergunta hobby/aniversário aqui (quebraria a rapidez do canal), só lembra
// de completar no app, incluindo as 4 perguntas de relevância do contato.
const APP_ENRICHMENT_NUDGE = '\n\n💡 Cadastro feito por aqui é só o essencial. Pra melhor experiência, completa no app as outras informações (aniversário, hobby, cidade...) e as 4 perguntas de relevância do contato.';

// Match exato (case-insensitive) por nome — usado pra não duplicar contato
// quando o mesmo nome é cadastrado de novo (por mensagem ou por vCard).
function findExistingContactByName(contacts, name) {
  const target = (name || '').trim().toLowerCase();
  if (!target) return null;
  return (contacts || []).find(c => (c.name || '').trim().toLowerCase() === target) || null;
}

// Baixa o anexo de mídia do Twilio (contato compartilhado, áudio, etc.) —
// exige autenticação básica com as mesmas credenciais usadas pra enviar.
async function downloadTwilioMedia(url) {
  const auth = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
  const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
  if (!res.ok) throw new Error(`Twilio media ${res.status}`);
  return await res.text();
}

// Parser simples de vCard (formato que o WhatsApp usa ao compartilhar um
// contato da agenda). Cobre os campos que interessam pro cadastro: nome,
// telefone e empresa. Não tenta ser um parser de vCard completo.
function parseVCard(raw) {
  const lines = String(raw || '').split(/\r?\n/);
  let name = null, phone = null, org = null;
  for (const line of lines) {
    const sep = line.indexOf(':');
    if (sep === -1) continue;
    const rawKey = line.slice(0, sep);
    const value = line.slice(sep + 1).trim();
    const key = rawKey.split(';')[0].toUpperCase();
    if (key === 'FN' && !name) name = value;
    if (key === 'N' && !name) {
      // Formato N:Sobrenome;Nome;Nome do meio;;
      const parts = value.split(';').filter(Boolean);
      if (parts.length) name = parts.reverse().join(' ').trim();
    }
    if (key === 'TEL' && !phone) phone = value.replace(/[^\d+]/g, '');
    if (key === 'ORG' && !org) org = value.split(';')[0].trim() || null;
  }
  return { name, phone, org };
}

// Fluxo completo pra quando alguém compartilha um contato da agenda pelo
// WhatsApp: identifica o usuário, baixa o vCard, extrai os dados e cadastra
// direto na rede — mesmo caminho de dados do register_contact por texto.
export async function handleSharedContact(number, mediaUrl, sendReply) {
  if (!SUPABASE_SERVICE_KEY) {
    await sendReply(number, '⚠️ Assistente ainda não configurado (falta chave do servidor). Avise o admin do CONÉXIA.');
    return;
  }
  const normalized = normalizePhone(number);
  const variants = waVariants(normalized);
  const profiles = await sb(`profiles?whatsapp=in.(${variants.join(',')})&select=id,name,first_name,is_pro,plan,pro_expires_at,created_at,whatsapp,whatsapp_trial_started_at`);
  const profile = profiles?.[0];
  if (!profile) {
    await sendReply(number, '👋 Olá! Sou o assistente do Conéxia.\n\nNão encontrei sua conta vinculada a este número.\n\nAcesse conexia-agro-chi.vercel.app e cadastre seu WhatsApp no perfil para usar o assistente. 🚀');
    return;
  }
  const userIdProfile = profile.id;

  if (!(await checkRateLimit(userIdProfile))) {
    await sendReply(number, `⏳ Você mandou muitas mensagens na última hora. Dá uma pausa e tenta de novo daqui a pouco — isso é só uma proteção contra uso excessivo, não é permanente.`);
    return;
  }

  const isPro = !!profile.is_pro || (profile.plan === 'pro' && (!profile.pro_expires_at || new Date(profile.pro_expires_at) > new Date()));
  if (!isPro) {
    // Trial conta a partir do cadastro do número (whatsapp_trial_started_at),
    // não da criação da conta — alinhado com a regra do app (10 dias).
    const diasDeTrial = profile.whatsapp_trial_started_at ? (Date.now() - new Date(profile.whatsapp_trial_started_at).getTime()) / (1000 * 60 * 60 * 24) : 0;
    if (diasDeTrial > 10) {
      await sendReply(number, `👋 Seu período gratuito do assistente de WhatsApp (10 dias) terminou.\n\nPra continuar usando o CONÉXIA por aqui, faça upgrade pro PRO: acesse conexia-agro-chi.vercel.app. 🚀`);
      return;
    }
  }

  let vcardRaw;
  try {
    vcardRaw = await downloadTwilioMedia(mediaUrl);
  } catch (e) {
    await logDebug({ debug: 'vcard_download_fail', error: e.message, mediaUrl });
    await sendReply(number, 'Recebi o contato, mas não consegui abrir o arquivo. Me manda o nome (e telefone, se quiser) em texto que eu cadastro.');
    return;
  }

  const { name, phone, org } = parseVCard(vcardRaw);
  await logDebug({ debug: 'vcard_parsed', name, phone: phone ? '***' + phone.slice(-4) : null, org });
  if (!name) {
    await sendReply(number, 'Recebi o contato, mas não consegui ler o nome dele no arquivo. Me manda o nome em texto?');
    return;
  }

  const contacts = await sb(`contacts?user_id=eq.${userIdProfile}&select=id,name,whatsapp`);
  const phoneNorm = normalizePhone(phone);
  const dup = findExistingForShared(contacts, name, phoneNorm);
  if (dup) {
    if (phoneNorm && !dup.whatsapp) {
      await sb(`contacts?id=eq.${dup.id}`, { method: 'PATCH', body: JSON.stringify({ whatsapp: phoneNorm }) });
      await sendReply(number, `📞 Número de *${dup.name}* salvo na sua rede: ${phone}.`);
    } else if (phoneNorm && !samePhone(dup.whatsapp, phoneNorm)) {
      await setPendingAction(userIdProfile, 'shared_phone_update', { updates: [{ contact_id: dup.id, name: dup.name, current: dup.whatsapp, phone: phoneNorm }] });
      await sendReply(number, `Você já tem *${dup.name}* com outro número (${dup.whatsapp}). Quer trocar pelo ${phone}? Responde *sim* ou *não*.`);
    } else {
      await sendReply(number, `Você já tem *${dup.name}* cadastrado na sua rede. Se quiser registrar uma conversa com ele, manda "conversei com ${dup.name.split(' ')[0]} hoje" que eu já registro.`);
    }
    return;
  }

  const created = await createContactFromWhatsapp(userIdProfile, {
    contact_name: name,
    company: org,
    role: null,
    category: null,
    how_met: 'Contato compartilhado via WhatsApp',
    // normalizePhone() é a mesma régua usada pro número do próprio usuário
    // (profiles.whatsapp) — evita salvar aqui num formato diferente (com
    // "+", com espaço) do resto do sistema.
    whatsapp: normalizePhone(phone),
  });
  if (!created) {
    await sendReply(number, 'Deu um problema salvando o contato. Tenta de novo em instantes, ou cadastra pelo app.');
    return;
  }
  const tel = phone ? `\n📞 ${phone}` : '';
  await sendReply(number, `✅ *${created.name}* cadastrado na sua rede a partir do contato compartilhado!${org ? ` (${org})` : ''}${tel}\n\nPróximo passo: manda "conversei com ${created.name.split(' ')[0]} hoje" quando tiver a primeira interação, que eu já registro.${APP_ENRICHMENT_NUDGE}`);
}

// =========================================================
// CONTATO COMPARTILHADO — META CLOUD API
// =========================================================

export async function handleSharedContactData(
  number,
  sharedContacts,
  sendReply,
  messageId = null
) {

  if (!SUPABASE_SERVICE_KEY) {

    await sendReply(
      number,
      '⚠️ Assistente ainda não configurado.'
    );

    return;
  }

  const normalized =
    normalizePhone(number);

  const variants =
    waVariants(normalized);

  const profiles =
    await sb(
      `profiles?whatsapp=in.(${variants.join(',')})&select=id,name,first_name,is_pro,plan,pro_expires_at,whatsapp,whatsapp_trial_started_at`
    );

  const profile =
    profiles?.[0];

  if (!profile) {

    await sendReply(
      number,
      '👋 Não encontrei sua conta vinculada a este número. Cadastre seu WhatsApp no CONÉXIA.'
    );

    return;
  }

  const userId =
    profile.id;

  if (
    await alreadyProcessedMessage(
      messageId,
      userId
    )
  ) {
    return;
  }

  if (
    !(await checkRateLimit(userId))
  ) {

    await sendReply(
      number,
      '⏳ Muitas mensagens foram enviadas. Tente novamente daqui a pouco.'
    );

    return;
  }

  const isPro =
    !!profile.is_pro ||
    (
      profile.plan === 'pro' &&
      (
        !profile.pro_expires_at ||
        new Date(
          profile.pro_expires_at
        ) >
        new Date()
      )
    );

  if (!isPro) {

    const days =
      profile
        .whatsapp_trial_started_at

        ? (
            Date.now() -
            new Date(
              profile.whatsapp_trial_started_at
            ).getTime()
          ) /
          86400000

        : 0;

    if (days > 10) {

      await sendReply(
        number,
        'Seu período gratuito do WhatsApp terminou. Ative o PRO para continuar.'
      );

      return;
    }
  }

  const incoming =
    Array.isArray(
      sharedContacts
    )
      ? sharedContacts
      : [];

  const existing =
    await sb(
      `contacts?user_id=eq.${userId}&select=id,name,whatsapp`
    );

  const added = [];
  const duplicates = [];
  const filled = [];
  const conflicts = [];

  for (
    const raw of incoming
  ) {

    const name =

      raw
        ?.name
        ?.formatted_name

      ||

      [
        raw?.name?.first_name,
        raw?.name?.middle_name,
        raw?.name?.last_name,
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

    const phoneEntry =

      (raw?.phones || [])
        .find(
          p => p?.wa_id
        )

      ||

      raw?.phones?.[0];

    const phone =
      normalizePhone(
        phoneEntry?.wa_id ||
        phoneEntry?.phone ||
        ''
      );

    const company =
      raw?.org?.company ||
      null;

    const role =
      raw?.org?.title ||
      null;

    const email =
      raw
        ?.emails
        ?.[0]
        ?.email ||
      null;

    if (!name) {
      continue;
    }

    const duplicate =
      findExistingForShared(existing, name, phone);

    if (duplicate) {
      duplicates.push(duplicate.name || name);
      if (phone && !duplicate.whatsapp) {
        await sb(`contacts?id=eq.${duplicate.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ whatsapp: phone }),
        });
        duplicate.whatsapp = phone;
        filled.push({ name: duplicate.name });
      } else if (phone && !samePhone(duplicate.whatsapp, phone)) {
        conflicts.push({ contact_id: duplicate.id, name: duplicate.name, current: duplicate.whatsapp, phone });
      }
      continue;
    }

    const created =
      await createContactFromWhatsapp(
        userId,
        {

          contact_name:
            name,

          company,

          role,

          how_met:
            'Contato compartilhado via WhatsApp',

          contact_email:
            email,

          whatsapp:
            phone || null,
        }
      );

    if (!created) {
      continue;
    }

    existing.push({
      id:
        created.id,

      name:
        created.name,

      whatsapp:
        phone,
    });

    added.push({
      name:
        created.name,

      phone,

      company,

      role,
    });
  }

  if (conflicts.length) {
    await setPendingAction(userId, 'shared_phone_update', { updates: conflicts });
  }

  const lines = [];

  if (filled.length) {
    lines.push(`📞 Número salvo para: ${filled.map(f => f.name).join(', ')}.`);
  }

  if (conflicts.length) {
    lines.push(`Já tenho estes com outro número: ${conflicts.map(c => `${c.name} (atual ${c.current}, novo ${c.phone})`).join('; ')}. Quer que eu troque? Responde *sim* ou *não*.`);
  }

  if (
    added.length === 1
  ) {

    const item =
      added[0];

    const details =
      [
        item.role,
        item.company,
      ]
        .filter(Boolean)
        .join(' na ');

    lines.push(
      `✅ *${item.name}* cadastrado na sua rede.`
    );

    if (details) {

      lines.push(
        `${details}`
      );
    }

    if (
      item.phone
    ) {

      lines.push(
        `📞 ${item.phone}`
      );
    }
  }

  if (
    added.length > 1
  ) {

    lines.push(
      `✅ ${added.length} contatos cadastrados na sua rede.`
    );

    added.forEach(
      item => {

        lines.push(
          `• ${item.name}`
        );
      }
    );
  }

  if (
    duplicates.length
  ) {

    lines.push(
      `ℹ️ Já estava(m) cadastrado(s): ${duplicates.join(', ')}`
    );
  }

  if (
    !added.length &&
    !duplicates.length
  ) {

    lines.push(
      'Recebi o contato, mas não encontrei dados suficientes para cadastrar.'
    );
  }

  if (
    added.length
  ) {

    lines.push(
      '',
      'Quando conversar com essa pessoa, é só me contar por aqui que eu registro a interação.'
    );
  }

  await sendReply(
    number,
    lines.join('\n')
  );
}

// Cria o contato de fato — reaproveitado tanto no cadastro direto (1 mensagem
// com dados suficientes) quanto no fluxo de esclarecimento (nome veio depois).
async function createContactFromWhatsapp(userId, { contact_name, company, role, category, how_met, hobbies, birthday, contact_email, whatsapp, momento_atual }) {
  const contact = await sb('contacts', {
    method: 'POST',
    body: JSON.stringify({
      user_id: userId,
      name: contact_name.trim(),
      company: company || null,
      role: role || null,
      category: ['mentor', 'aliado', 'ponte', 'potencial', 'dormindo'].includes(category) ? category : 'potencial',
      proximity: 3,
      ideal_frequency_days: 30,
      how_met: how_met || 'Cadastrado via WhatsApp',
      hobbies: hobbies || null,
      birthday: birthday || null,
      contact_email: contact_email || null,
      // Correção (ago/2026): contato compartilhado por vCard tinha o
      // telefone extraído certo por parseVCard() e até mostrado na
      // mensagem de confirmação ("📞 ..."), mas nunca era passado pra cá —
      // ficava sempre null no banco. Os outros dois chamadores desta
      // função (register_contact por texto, sugestão de calendário) nunca
      // têm telefone disponível, então simplesmente não passam este campo
      // — comportamento deles não muda.
      whatsapp: whatsapp || null,
      // "É importante para você acompanhar?" respondido com sim: marca a
      // pergunta de relevância "Faz sentido para meu momento atual?" com 10.
      // As outras três ficam para o usuário preencher no app.
      ...(Number.isFinite(momento_atual) ? { momento_atual } : {}),
    }),
  });
  return contact?.[0] || null;
}

// ── Lógica de negócio compartilhada ───────────────────────────
// Usada tanto pelo Twilio quanto pela Evolution API — só muda a função de envio.
export async function handleIncomingMessage(number, text, sendReply, messageId) {
  if (!SUPABASE_SERVICE_KEY) {
    await sendReply(number, '⚠️ Assistente ainda não configurado (falta chave do servidor). Avise o admin do CONÉXIA.');
    return;
  }

  // Normaliza pra dígitos puros só pra buscar o perfil — 'number' (original,
  // com "+" se vier do Twilio) continua intacto pra usar no envio da resposta.
  const normalized = normalizePhone(number);
  const variants = waVariants(normalized);

  // 1. Localiza o perfil pelo WhatsApp
  const profiles = await sb(`profiles?whatsapp=in.(${variants.join(',')})&select=id,name,first_name,is_pro,plan,pro_expires_at,created_at,whatsapp,whatsapp_trial_started_at,last_discussed_contact_id,last_discussed_contact_at`);
  const profile = profiles?.[0];
  console.log({ from: number, normalized, profileWhatsapp: profile?.whatsapp || null }); // TEMPORÁRIO — remover depois do diagnóstico
  // Log seguro e permanente (sem número completo): só dispara quando o match
  // não foi pelo número exato, e sim por uma das variantes geradas — nunca
  // grava nem sobrescreve profiles.whatsapp, é só pra visibilidade.
  if (profile && normalized !== profile.whatsapp) {
    console.log('telefone identificado por compatibilidade brasileira', '****' + String(profile.whatsapp || '').slice(-4));
  }
  if (!profile) {
    await sendReply(number,
      '👋 Olá! Sou o assistente do Conéxia.\n\nNão encontrei sua conta vinculada a este número.\n\nAcesse conexia-agro-chi.vercel.app e cadastre seu WhatsApp no perfil para usar o assistente. 🚀');
    return;
  }
  const userIdProfile = profile.id;
  const firstName = (profile.first_name || profile.name || '').split(' ')[0] || '';

  // 1.0 Idempotência — se essa mensagem já foi processada antes (reentrega do
  // provedor), não faz nada de novo. Silencioso de propósito: não é erro.
  if (await alreadyProcessedMessage(messageId, userIdProfile)) {
    return;
  }

  // 1.05 Rate limit — protege contra custo de IA descontrolado (spam, loop, etc.)
  if (!(await checkRateLimit(userIdProfile))) {
    await sendReply(number, `⏳ Você mandou muitas mensagens na última hora. Dá uma pausa e tenta de novo daqui a pouco — isso é só uma proteção contra uso excessivo, não é permanente.`);
    return;
  }

  // 1.1 Checa se é PRO
  const isPro = !!profile.is_pro || (profile.plan === 'pro' && (!profile.pro_expires_at || new Date(profile.pro_expires_at) > new Date()));

  // 1.2 Usuário Free: assistente liberado só nos primeiros 10 dias após
  // cadastrar o WhatsApp (whatsapp_trial_started_at) — não da criação da conta.
  if (!isPro) {
    const diasDeTrial = profile.whatsapp_trial_started_at
      ? (Date.now() - new Date(profile.whatsapp_trial_started_at).getTime()) / (1000 * 60 * 60 * 24)
      : 0;
    if (diasDeTrial > 10) {
      await sendReply(number,
        `👋 Oi${firstName ? ' ' + firstName : ''}! Seu período gratuito do assistente de WhatsApp (10 dias) terminou.\n\nPra continuar usando o CONÉXIA por aqui, faça upgrade pro PRO (R$39,90/mês): acesse conexia-agro-chi.vercel.app e ative seu plano. 🚀`);
      return;
    }
  }

  // 2. Busca os contatos do usuário
  const contacts = await sb(`contacts?user_id=eq.${userIdProfile}&select=id,name,company,role,category,how_met,last_interaction_at,next_action,next_action_date,hobbies,birthday`);

  // 2.1 Contato "em foco" na conversa — se o usuário falou de alguém há pouco
  // (últimos 30 min) e a próxima mensagem não repete o nome, é provável que
  // ainda seja sobre a mesma pessoa (ex.: "como devo puxar a conversa" logo
  // depois de "como devo agir com o Caio"). Passado como contexto pro Gemini
  // decidir, nunca aplicado de forma cega.
  let focusContact = null;
  if (profile.last_discussed_contact_id && profile.last_discussed_contact_at) {
    const minutosDesde = (Date.now() - new Date(profile.last_discussed_contact_at).getTime()) / 60000;
    if (minutosDesde <= 30) {
      focusContact = (contacts || []).find(c => c.id === profile.last_discussed_contact_id) || null;
    }
  }

  // 2.5 Havia uma pergunta em aberto pra este usuário? (hoje só usado pelo
  // cadastro de contato quando falta o nome) Se sim, esta mensagem é a
  // resposta a ela — não passa pelo analyzeIntent normal.
  const pending = await getPendingAction(userIdProfile);
  if (pending?.intent === 'capture_photo') {
    await handlePhotoConfirmation(userIdProfile, pending, text, number, sendReply);
    return;
  }
  if (pending?.intent === 'photo_conversation_choice') {
    try { await handlePhotoConversationChoice(userIdProfile, pending, text, number, sendReply); }
    catch (e) { await sendReply(number, 'Não consegui registrar agora. Tente de novo em instantes.'); }
    return;
  }
  if (pending?.intent === 'offer_create_contact') {
    const resp = String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const nome = pending.data?.contact_name;
    if (/^(sim|s|pode|pode sim|ok|isso|quero|claro)\b/.test(resp)) {
      await clearPendingAction(userIdProfile);
      const created = await createContactFromWhatsapp(userIdProfile, { contact_name: nome });
      await sendReply(number, `✅ *${created.name}* cadastrado na sua rede!${APP_ENRICHMENT_NUDGE}`);
      return;
    }
    if (/^(nao|n)\b/.test(resp)) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, `Certo, não cadastrei *${nome}*.`);
      return;
    }
    await sendReply(number, `Responde *sim* ou *não*: quer que eu cadastre *${nome}* nos seus contatos?`);
    return;
  }
  if (pending?.intent === 'register_contact_missing_name') {
    const name = text.trim();
    if (!name) {
      await sendReply(number, 'Não peguei o nome. Qual é o nome do contato?');
      return;
    }
    const dupContact = findExistingContactByName(contacts, name);
    if (dupContact) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, `Você já tem *${dupContact.name}* cadastrado na sua rede. Se quiser registrar uma conversa com ele, manda "conversei com ${dupContact.name.split(' ')[0]} hoje" que eu já registro.`);
      return;
    }
    const created = await createContactFromWhatsapp(userIdProfile, { contact_name: name, ...pending.data });
    await clearPendingAction(userIdProfile);
    if (!created) {
      await sendReply(number, `Deu um problema salvando o contato. Tenta de novo em instantes, ou cadastra pelo app.`);
      return;
    }
    await sendReply(number, `✅ *${created.name}* cadastrado na sua rede!${pending.data?.company ? ` (${pending.data.company})` : ''}\n\nPróximo passo: manda uma mensagem tipo "conversei com ${created.name.split(' ')[0]} hoje" quando tiver a primeira interação, que eu já registro.${APP_ENRICHMENT_NUDGE}`);
    return;
  }

  // 2.5a Troca de número de contato já cadastrado (vindo de contato compartilhado).
  if (pending?.intent === 'shared_phone_update') {
    const resposta = text.trim().toLowerCase();
    const afirmativo = /^(sim|s|yes|claro|pode|ok|isso|atualiz|troca)/.test(resposta);
    const negativo = /^(n[aã]o|n|nunca|not)(\s|$|[.!,])/.test(resposta);
    if (afirmativo) {
      await clearPendingAction(userIdProfile);
      const updates = pending.data?.updates || [];
      for (const u of updates) {
        await sb(`contacts?id=eq.${u.contact_id}`, { method: 'PATCH', body: JSON.stringify({ whatsapp: normalizePhone(u.phone) }) });
      }
      await sendReply(number, `✅ Número atualizado em ${updates.length} contato${updates.length > 1 ? 's' : ''}.`);
      return;
    }
    if (negativo) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, 'Combinado, mantive os números atuais. 👍');
      return;
    }
  }


// CONEXIA: acompanhamento de compromissos vencidos.
// Nunca presume que uma reuniao aconteceu.
if (pending?.intent === 'meeting_followup') {
  const d = pending.data || {};
  const answer = String(text || '').trim();
  const norm = answer.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cid = d.contact_id;

  const rows = await sb(
    `contacts?id=eq.${cid}&user_id=eq.${userIdProfile}&select=id,name,next_action,next_action_date&limit=1`
  );
  const contato = rows?.[0];

  if (!contato) {
    await clearPendingAction(userIdProfile);
    await sendReply(number, 'Não encontrei esse contato na sua rede. Nenhum registro foi alterado.');
    return;
  }

  const sameTask =
    contato.next_action === d.event_title &&
    contato.next_action_date === d.event_date;

  if (d.stage === 'question') {
    if (/^(sim|s|aconteceu|realizada|realizado|foi)\b/.test(norm)) {
      await setPendingAction(userIdProfile, 'meeting_followup', {
        ...d, stage: 'notes'
      });
      await sendReply(number,
        `Ótimo. O que foi discutido com *${contato.name}*? Pode contar decisões, outros participantes e próximos passos. Se preferir, responda *SEM DETALHES*.`
      );
      return;
    }

    if (/^(adiada|adiado|remarcada|remarcado|nao aconteceu|nao ocorreu)\b/.test(norm)) {
      await setPendingAction(userIdProfile, 'meeting_followup', {
        ...d, stage: 'new_date'
      });
      await sendReply(number,
        'Para qual data foi remarcada? Responda *DD/MM/AAAA*.'
      );
      return;
    }

    if (/^(cancelada|cancelado|cancelar)\b/.test(norm)) {
      if (!sameTask) {
        await clearPendingAction(userIdProfile);
        await sendReply(number,
          'Esse compromisso já foi alterado no aplicativo. Não modifiquei os dados.'
        );
        return;
      }

      await sb(`contacts?id=eq.${cid}&user_id=eq.${userIdProfile}`, {
        method: 'PATCH',
        body: JSON.stringify({
          next_action: null,
          next_action_date: null,
          next_action_reminded_at: null
        }),
      });

      await clearPendingAction(userIdProfile);
      await sendReply(number,
        '✅ Compromisso cancelado e pendência encerrada. Não registrei interação.'
      );
      return;
    }

    await sendReply(number,
      'A reunião aconteceu? Responda *SIM*, *ADIADA* ou *CANCELADA*.'
    );
    return;
  }

  if (d.stage === 'new_date') {
    const m = answer.match(/^([0-3]\d)\/([01]\d)\/(20\d{2})$/);
    const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : '';
    const date = iso ? new Date(`${iso}T12:00:00Z`) : null;

    if (
      !date ||
      date.toISOString().slice(0, 10) !== iso ||
      iso < new Date().toLocaleDateString('en-CA', {
        timeZone: 'America/Sao_Paulo'
      })
    ) {
      await sendReply(number,
        'Informe uma data válida, de hoje em diante, no formato *DD/MM/AAAA*.'
      );
      return;
    }

    if (!sameTask) {
      await clearPendingAction(userIdProfile);
      await sendReply(number,
        'A ação original já mudou no aplicativo; não sobrescrevi a nova data.'
      );
      return;
    }

    await sb(`contacts?id=eq.${cid}&user_id=eq.${userIdProfile}`, {
      method: 'PATCH',
      body: JSON.stringify({
        next_action_date: iso,
        next_action_reminded_at: null
      }),
    });

    await clearPendingAction(userIdProfile);
    await sendReply(number,
      `✅ Reagendado para *${answer}*. A nova data está salva na sua rede CONÉXIA.`
    );
    return;
  }

  if (d.stage === 'notes') {
    if (/^(cancelar|voltar)\b/.test(norm)) {
      await clearPendingAction(userIdProfile);
      await sendReply(number,
        'Combinado. Não registrei a interação.'
      );
      return;
    }

    const semDetalhes = /^(sem detalhes|nada a acrescentar)$/.test(norm);
    const note = semDetalhes ? '' : answer.slice(0, 4000);

    if (!note && !semDetalhes) {
      await sendReply(number,
        'Conte brevemente o que aconteceu ou responda *SEM DETALHES*.'
      );
      return;
    }

    const description =
      `${d.event_title} (${d.event_date})` +
      (note ? ` — ${note}` : ' — realização confirmada pelo usuário');

    await sb('interactions', {
      method: 'POST',
      body: JSON.stringify({
        user_id: userIdProfile,
        contact_id: cid,
        type: 'reuniao',
        description,
        sentiment: 'neutro',
        value_generated: false
      }),
    });

    if (sameTask) {
      await sb(`contacts?id=eq.${cid}&user_id=eq.${userIdProfile}`, {
        method: 'PATCH',
        body: JSON.stringify({
          last_interaction_at: new Date().toISOString(),
          next_action: null,
          next_action_date: null,
          next_action_reminded_at: null
        }),
      });
    } else {
      await sb(`contacts?id=eq.${cid}&user_id=eq.${userIdProfile}`, {
        method: 'PATCH',
        body: JSON.stringify({
          last_interaction_at: new Date().toISOString()
        }),
      });
    }

    await clearPendingAction(userIdProfile);
    await setFocusContact(userIdProfile, cid);
    await sendReply(number,
      `✅ Interação com *${contato.name}* registrada. Se quiser criar uma próxima ação ou vincular outros participantes, me diga os nomes e os encaminhamentos.`
    );
    return;
  }
}

  // 2.5b Pendência de parabéns (aniversário de hoje): "sim" registra a conversa, "não" só fecha.
  if (pending?.intent === 'birthday_congrats_suggestion') {
    const resposta = text.trim().toLowerCase();
    const afirmativo = /^(sim|s|yes|claro|pode|ok|isso|já|ja)(\s|$|[.!,])/.test(resposta);
    const negativo = /^(n[aã]o|n|nunca|not|ainda n[aã]o)(\s|$|[.!,])/.test(resposta);
    if (afirmativo) {
      await clearPendingAction(userIdProfile);
      const cid = pending.data.contact_id;
      if (await congratsAlreadyLoggedToday(userIdProfile, cid)) {
        await sendReply(number, `Já tinha registrado os parabéns de hoje pro *${pending.data.contact_name}*. 👍`);
        return;
      }
      await sb('interactions', {
        method: 'POST',
        body: JSON.stringify({
          user_id: userIdProfile,
          contact_id: cid,
          type: 'mensagem',
          description: CONGRATS_DESCRIPTION,
          sentiment: 'positivo',
          value_generated: false,
        }),
      });
      await sb(`contacts?id=eq.${cid}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_interaction_at: new Date().toISOString(), next_action_reminded_at: null }),
      });
      await sendReply(number, `✅ Registrado! Parabéns pro *${pending.data.contact_name}* salvo na sua rede.`);
      await setFocusContact(userIdProfile, cid);
      return;
    }
    if (negativo) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, 'Combinado. Quando mandar, me fala que eu registro. 👍');
      return;
    }
    // Resposta ambígua: deixa cair no fluxo normal.
  }

  // 2.6 Havia uma sugestão de calendário em aberto (Bloco 2 — Captura
  // Passiva)? Reconhece sim/não por palavra-chave, sem precisar do Gemini —
  // mais rápido e mais confiável pra uma resposta binária simples.
  if (pending?.intent === 'calendar_interaction_suggestion') {
    const resposta = text.trim().toLowerCase();
    const afirmativo = /^(sim|s|yes|claro|pode|ok|isso)\b/.test(resposta);
    const negativo = /^(n[aã]o|n|nunca|not)\b/.test(resposta);

    if (afirmativo) {
      await sb('interactions', {
        method: 'POST',
        body: JSON.stringify({
          user_id: userIdProfile,
          contact_id: pending.data.contact_id,
          type: 'reuniao',
          description: pending.data.event_summary || 'Reunião registrada via calendário',
          sentiment: 'positivo',
          value_generated: false,
        }),
      });
      await sb(`contacts?id=eq.${pending.data.contact_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_interaction_at: new Date().toISOString(), next_action_reminded_at: null }),
      });
      await clearPendingAction(userIdProfile);
      await sendReply(number, `✅ Registrado! Interação com *${pending.data.contact_name}* salva na sua rede.`);
      await setFocusContact(userIdProfile, pending.data.contact_id);
      return;
    }
    if (negativo) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, 'Combinado, não registrei. 👍');
      return;
    }
    // Resposta ambígua: não limpa a pending action, mas também não trava o
    // resto do fluxo — deixa cair no analyzeIntent normal (a pessoa pode ter
    // ignorado a pergunta e mandado outra coisa completamente diferente).
  }

  // 2.7 Sugestão de CONTATO NOVO encontrado no calendário (convidado sem
  // match em nenhum contato existente). "Sim" cria o contato e já registra
  // a interação — mesma função de criação usada pelo cadastro por texto.
  if (pending?.intent === 'calendar_new_contact_suggestion') {
    const resposta = text.trim().toLowerCase();
    const afirmativo = /^(sim|s|yes|claro|pode|ok|isso)\b/.test(resposta);
    const negativo = /^(n[aã]o|n|nunca|not)\b/.test(resposta);

    if (afirmativo) {
      const created = await createContactFromWhatsapp(userIdProfile, {
        contact_name: pending.data.contact_name,
        contact_email: pending.data.contact_email || null,
        how_met: 'Encontrado via sincronização de calendário',
      });
      if (!created) {
        await clearPendingAction(userIdProfile);
        await sendReply(number, 'Deu um problema cadastrando. Tenta de novo em instantes, ou cadastra pelo app.');
        return;
      }
      await sb('interactions', {
        method: 'POST',
        body: JSON.stringify({
          user_id: userIdProfile,
          contact_id: created.id,
          type: 'reuniao',
          description: pending.data.event_summary || 'Reunião registrada via calendário',
          sentiment: 'positivo',
          value_generated: false,
        }),
      });
      await sb(`contacts?id=eq.${created.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_interaction_at: new Date().toISOString() }),
      });
      await clearPendingAction(userIdProfile);
      await sendReply(number, `✅ *${created.name}* cadastrado na sua rede e a conversa de hoje já foi registrada!${APP_ENRICHMENT_NUDGE}`);
      await setFocusContact(userIdProfile, created.id);
      return;
    }
    if (negativo) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, 'Combinado, não cadastrei. 👍');
      return;
    }
    // Ambíguo: mesma lógica do bloco anterior, cai no fluxo normal.
  }

  // 2.8 Confirmação pendente de uma narrativa pós-interação (Fase 1, item 7)
  // — mensagem que trazia fato(s) + possível conexão pessoa-pessoa. Só grava
  // depois do "sim" explícito; nunca a partir da extração sozinha.
  if (pending?.intent === 'confirm_relationship_narrative') {
    const resposta = text.trim().toLowerCase();
    const afirmativo = /^(sim|s|yes|claro|pode|ok|isso)\b/.test(resposta);
    const negativo = /^(n[aã]o|n|nunca|not)\b/.test(resposta);

    if (afirmativo) {
      const d = pending.data;
      const notePartes = [d.role_change, ...(d.topics || [])].filter(Boolean);
      const description = notePartes.length ? notePartes.join(' — ') : d.original_text;

      // Tags: assuntos como tags "normais" (mesmo campo que o usuário já
      // pode editar, hoje só ainda não renderizado de volta em tela nenhuma)
      // + uma tag interna "_relates_to:" só quando há possível conexão
      // pessoa-pessoa — mesma convenção de prefixo "_" já usada por
      // api/interaction-intent-classifier-cron.js. Não cria tabela nova;
      // isso é só uma pista, não uma aresta de grafo (ver seção 10/19 da
      // vistoria — Teia continua fora de escopo aqui).
      const tags = [...(d.topics || [])];
      if (d.possible_person_relationship?.with_person) {
        tags.push(`_relates_to:${d.possible_person_relationship.with_person}`);
      }

      await sb('interactions', {
        method: 'POST',
        body: JSON.stringify({
          user_id: userIdProfile, contact_id: d.contact_id, type: 'mensagem',
          description, sentiment: 'neutro', tags, value_generated: false,
        }),
      });
      await sb(`contacts?id=eq.${d.contact_id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          last_interaction_at: new Date().toISOString(),
          next_action: d.next_action || null,
          next_action_date: d.next_action_date || null,
          next_action_reminded_at: null,
        }),
      });
      await clearPendingAction(userIdProfile);
      const notaConexao = d.possible_person_relationship?.with_person
        ? `\n\nGuardei a pista de que isso pode envolver *${d.possible_person_relationship.with_person}* também — ainda não crio conexões automáticas na Teia, mas isso fica registrado pra quando essa parte existir.`
        : '';
      await sendReply(number, `✅ Registrado! Interação com *${d.contact_name}* salva na sua rede.${notaConexao}`);
      await setFocusContact(userIdProfile, d.contact_id);
      return;
    }
    if (negativo) {
      await clearPendingAction(userIdProfile);
      await sendReply(number, 'Combinado, não registrei. 👍');
      return;
    }
    // Ambíguo: mesma lógica dos blocos de calendário acima, cai no fluxo normal.
  }

  // 2.85 Perguntas que sobraram de uma interação com várias pessoas: quem não
  // está na rede (cadastrar?) ou tem nome ambíguo (qual deles?). Resposta
  // fora do esperado cai no fluxo normal, sem apagar a pergunta.
  if (pending?.intent === GROUP_PENDING_INTENT) {
    const handled = await handleGroupFollowup(userIdProfile, pending.data || {}, text, contacts || [], number, sendReply);
    if (handled) return;
  }

  // 2.86 Nomes que ficaram pendentes de um cadastro de vários contatos.
  if (pending?.intent === BULK_PENDING_INTENT) {
    const handled = await handleBulkFollowup(userIdProfile, pending.data || {}, text, contacts || [], number, sendReply);
    if (handled) return;
  }

  // 2.9 Comandos da Agenda (tarefa:, tarefas, feita:) — determinísticos, sem IA
  if (await handleAgendaCommand({ userId: userIdProfile, text, sendReply, number })) return;

  // 2.95 Conversa social ("Oi", "Ótimo", "Obrigado", 👍): responde curto e mostra
  // o próximo passo. Fica depois das pendências, para "ok"/"sim" ainda valerem como resposta.
  if (isHelpRequest(text)) {
    await executeIntent({ intent: 'help' }, { userIdProfile, contacts, number, sendReply, text, firstName, isPro, messageId });
    return;
  }
  const social = detectSmallTalk(text);
  if (social) {
    await sendReply(number, smallTalkReply(social, { firstName, contacts: contacts || [] }));
    return;
  }

  // 3. Entende a intenção da mensagem (pode haver mais de uma ação na mesma mensagem)
  // A IA às vezes devolve uma register_interaction por pessoa do mesmo
  // encontro: junta em uma só para gravar um evento e mandar uma resposta.
  const intentDataList = mergeInteractionIntents(await analyzeIntent(text, contacts || [], focusContact), 'register_interaction', 'register_contact');

  // 4. Executa cada ação identificada, na ordem em que vieram
  for (const intentData of intentDataList) {
    await executeIntent(intentData, { userIdProfile, contacts, number, sendReply, text, firstName, isPro, messageId });
  }
}

// ── Interação com várias pessoas ──────────────────────────────
// Grava uma interação por pessoa encontrada na rede, todas no mesmo grupo,
// e deixa pendente quem não está na rede ou tem nome ambíguo.
async function registerGroupInteraction(intentData, names, { userIdProfile, contacts, number, sendReply, text, messageId }) {
  const { matched, ambiguous, missing } = resolveParticipants(names, contacts);
  const byName = new Map();
  for (const n of names) {
    const amb = ambiguous.find(a => a.name === n);
    if (amb) { byName.set(n, { kind: 'ambiguous', name: n, candidates: amb.candidates }); continue; }
    if (missing.find(m => m.name === n)) byName.set(n, { kind: 'new', name: n });
  }
  const queue = names.map(n => byName.get(n)).filter(Boolean);
  const participantNames = names.map(n => resolveParticipants([n], contacts).matched[0]?.name || n);

  const event = {
    groupId: newGroupId(),
    messageId: messageId || null,
    type: intentData.interaction_type || 'reuniao',
    sentiment: intentData.sentiment || 'positivo',
    description: eventDescription({ note: intentData.note, text, participantNames }),
    next_action: intentData.next_action || null,
    next_action_date: intentData.next_action_date || null,
  };
  const headline = eventHeadline(event.type, intentData.subject || null);

  const registered = [];
  for (const c of matched) {
    try {
      await registerInteractionFor(sb, { userId: userIdProfile, contactId: c.id, event });
      registered.push(c.name);
    } catch (e) {
      console.error('[whatsapp-webhook] falha ao registrar interação em grupo:', e.message);
    }
  }

  if (queue.length) {
    await setPendingAction(userIdProfile, GROUP_PENDING_INTENT, { event, headline, registered, queue });
  }
  if (matched.length === 1 && !queue.length) await setFocusContact(userIdProfile, matched[0].id);
  await sendReply(number, buildGroupConfirmation({ headline, registeredNames: registered, queue }));
}

// Resposta à pergunta da vez. Devolve false quando a resposta não é sobre
// ela (a mensagem segue o fluxo normal).
async function handleGroupFollowup(userIdProfile, data, text, contacts, number, sendReply) {
  const queue = Array.isArray(data.queue) ? [...data.queue] : [];
  const item = queue[0];
  const event = data.event || {};
  if (!item) { await clearPendingAction(userIdProfile); return false; }

  let resposta;
  if (item.kind === 'new') {
    const ans = parseNewPersonAnswer(text);
    if (!ans) return false;
    if (ans === 'no') {
      resposta = `Combinado, não cadastrei *${item.name}*. A reunião fica registrada só para os outros.`;
    } else {
      const important = ans === 'yes_important';
      let contato = findExistingContactByName(contacts, item.name);
      if (!contato) {
        contato = await createContactFromWhatsapp(userIdProfile, {
          contact_name: item.name,
          how_met: 'Cadastrado via WhatsApp (reunião registrada)',
          ...(important ? { momento_atual: 10 } : {}),
        });
      }
      if (!contato) {
        await sendReply(number, `Deu um problema cadastrando *${item.name}*. Tente de novo em instantes, ou cadastre pelo app.`);
        return true;
      }
      await registerInteractionFor(sb, { userId: userIdProfile, contactId: contato.id, event });
      resposta = `✅ *${contato.name}* entrou na sua rede${important ? ' com a marcação de importante para acompanhar,' : ''} e a reunião foi registrada também.${APP_ENRICHMENT_NUDGE}`;
    }
  } else {
    const choice = parseAmbiguousChoice(text, item.candidates || []);
    if (!choice) return false;
    if (choice === 'none') {
      resposta = `Combinado, não registrei para *${item.name}*.`;
    } else {
      await registerInteractionFor(sb, { userId: userIdProfile, contactId: choice.id, event });
      resposta = `✅ Registrado também para *${choice.name}*.`;
    }
  }

  queue.shift();
  if (queue.length) {
    await setPendingAction(userIdProfile, GROUP_PENDING_INTENT, { ...data, queue });
    resposta += `\n\n${questionFor(queue[0])}`;
  } else {
    await clearPendingAction(userIdProfile);
  }
  await sendReply(number, resposta);
  return true;
}

// ── Cadastro de vários contatos de uma vez ────────────────────
async function registerBulkContacts(intentData, names, { userIdProfile, contacts, number, sendReply }) {
  const { toCreate, existing, queue } = planContacts(names, contacts);
  const created = [], failed = [];
  for (const name of toCreate) {
    try {
      const det = (intentData.contact_details || []).find(d => normName(d.name) === normName(name)) || {};
      const c = await createContactFromWhatsapp(userIdProfile, {
        contact_name: tidyName(name),
        company: det.company,
        role: det.role,
        category: det.category || intentData.category,
        how_met: det.how_met || intentData.how_met,
      });
      if (c) { created.push(c.name); contacts.push(c); } else failed.push(name);
    } catch (e) {
      console.error('[whatsapp-webhook] falha no cadastro múltiplo:', e.message);
      failed.push(name);
    }
  }
  if (queue.length) {
    await setPendingAction(userIdProfile, BULK_PENDING_INTENT, {
      queue, category: intentData.category || null, how_met: intentData.how_met || null,
    });
  }
  let msg = buildBulkConfirmation({ created, existing: existing.map(c => c.name), queue, failed });
  if (created.length) msg += APP_ENRICHMENT_NUDGE;
  await sendReply(number, msg);
}

async function handleBulkFollowup(userIdProfile, data, text, contacts, number, sendReply) {
  const queue = Array.isArray(data.queue) ? [...data.queue] : [];
  const item = queue[0];
  if (!item) { await clearPendingAction(userIdProfile); return false; }
  const ans = parseBulkAnswer(text, item);
  if (!ans) return false;

  let resposta;
  if (ans.action === 'skip') {
    resposta = `Combinado, não cadastrei *${item.name}*.`;
  } else if (ans.action === 'existing') {
    resposta = `Certo, *${ans.contact.name}* já está na sua rede. Não dupliquei.`;
  } else {
    const nome = tidyName(ans.name);
    const dup = findExistingContactByName(contacts, nome);
    if (dup) {
      resposta = `*${dup.name}* já está na sua rede. Não dupliquei.`;
    } else {
      const c = await createContactFromWhatsapp(userIdProfile, { contact_name: nome, category: data.category, how_met: data.how_met });
      if (!c) {
        await sendReply(number, `Deu um problema cadastrando *${nome}*. Tente de novo em instantes, ou cadastre pelo app.`);
        return true;
      }
      resposta = `✅ *${c.name}* entrou na sua rede.`;
    }
  }

  queue.shift();
  if (queue.length) {
    await setPendingAction(userIdProfile, BULK_PENDING_INTENT, { ...data, queue });
    resposta += `\n\n${bulkQuestionFor(queue[0])}`;
  } else {
    await clearPendingAction(userIdProfile);
  }
  await sendReply(number, resposta);
  return true;
}

// Atualiza qual contato está "em foco" na conversa — chamado sempre que uma
// intenção referente a um contato específico é resolvida com sucesso, pra
// que perguntas de acompanhamento sem repetir o nome continuem funcionando.
async function setFocusContact(userIdProfile, contactId) {
  try {
    await sb(`profiles?id=eq.${userIdProfile}`, {
      method: 'PATCH',
      body: JSON.stringify({ last_discussed_contact_id: contactId, last_discussed_contact_at: new Date().toISOString() }),
    });
  } catch (e) {
    console.error('[whatsapp-webhook] falha ao gravar foco de contato:', e.message);
  }
}

// ── Dispatch de uma única ação identificada ───────────────────
// Reaproveitado tanto pra mensagens com 1 intenção quanto pra mensagens com
// várias (chamado uma vez por ação, na ordem). O corpo de cada `if` abaixo é
// EXATAMENTE o mesmo que já existia — só foi movido pra uma função separada
// pra poder ser chamado em loop sem duplicar nenhuma lógica de handler.
// Helpers para atualização explícita de aniversário e desambiguação de contato.
function findContactCandidates(contacts, name) {
  if (!name) return [];
  const n = name.toLowerCase().trim();
  const exact = (contacts || []).filter(c => c.name.toLowerCase().trim() === n);
  if (exact.length) return exact;
  return (contacts || []).filter(c => c.name.toLowerCase().includes(n));
}

function isBirthdayUpdateRequest(text) {
  const t = (text || '').toLowerCase();
  return /anivers|faz anos/.test(t) && /atualiz|adicion|adiciona|salv|coloc|troc|mud|perfil/.test(t);
}

// Aceita "27/10" ou "hoje" (data de hoje em São Paulo). Ano placeholder 1900, como no prompt.
function parseBirthdayFromText(text) {
  const t = (text || '').toLowerCase();
  const m = t.match(/(\d{1,2})\/(\d{1,2})/);
  if (m) {
    const day = parseInt(m[1], 10), month = parseInt(m[2], 10);
    if (day < 1 || day > 31 || month < 1 || month > 12) return null;
    return `1900-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  if (/\bhoje\b/.test(t)) {
    const iso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    return `1900-${iso.slice(5)}`;
  }
  return null;
}

function formatBirthdayDM(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

// ── Contato compartilhado: achar quem já existe e completar o telefone ──
function samePhone(a, b) {
  const x = normalizePhone(a), y = normalizePhone(b);
  if (!x || !y) return false;
  return waVariants(x).includes(y) || waVariants(y).includes(x);
}

function normName(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Ordem: telefone igual → nome igual → nome que começa igual e tem um único candidato
// ("Jorgiete" x "Jorgiete de Paula"). Evita criar cópia quando a agenda tem o nome completo.
function findExistingForShared(contacts, name, phone) {
  if (phone) {
    const byPhone = (contacts || []).find(c => c.whatsapp && samePhone(c.whatsapp, phone));
    if (byPhone) return byPhone;
  }
  const target = normName(name);
  if (!target) return null;
  const exact = (contacts || []).find(c => normName(c.name) === target);
  if (exact) return exact;
  const first = target.split(' ')[0];
  const candidates = (contacts || []).filter(c => {
    const other = normName(c.name);
    if (!other || other.split(' ')[0] !== first) return false;
    return other.startsWith(target + ' ') || target.startsWith(other + ' ');
  });
  return candidates.length === 1 ? candidates[0] : null;
}

const CONGRATS_DESCRIPTION = 'Parabéns pelo aniversário';

function todaySPISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

// Já existe um registro de parabéns hoje para este contato? Evita duplicar.
async function congratsAlreadyLoggedToday(userId, contactId) {
  try {
    const start = `${todaySPISO()}T00:00:00-03:00`;
    const rows = await sb(`interactions?user_id=eq.${userId}&contact_id=eq.${contactId}&description=eq.${encodeURIComponent(CONGRATS_DESCRIPTION)}&created_at=gte.${encodeURIComponent(start)}&select=id`);
    return (rows || []).length > 0;
  } catch (e) {
    console.error('[whatsapp-webhook] falha ao checar parabéns de hoje:', e.message);
    return false;
  }
}

// Pergunta, uma vez, se o usuário já mandou os parabéns. Fica como pendência até responder.
async function askBirthdayCongrats(userId, contact, number, sendReply) {
  await setPendingAction(userId, 'birthday_congrats_suggestion', { contact_id: contact.id, contact_name: contact.name });
  await sendReply(number, `🎂 Hoje é aniversário do *${contact.name}*. Você já mandou os parabéns? Responde *sim* que eu registro essa conversa, ou *não* se ainda não mandou.`);
}

export async function executeIntent(intentData, { userIdProfile, contacts, number, sendReply, text, firstName, isPro, messageId }) {
  if (DANNA_READ_INTENTS.has(intentData.intent)) {
    try {
      const result = await answerDannaReadIntent(intentData, {
        userId: userIdProfile, question: text, isPro, generate: geminiText,
      });
      await sendReply(number, result.answer);
      if (result.contactId) await setFocusContact(userIdProfile, result.contactId);
    } catch {
      await sendReply(number, 'Não consegui consultar o contexto completo do CONÉXIA agora. Tente novamente; seus registros continuam preservados.');
    }
    return;
  }
  if (intentData.intent === 'register_contact') {
    // Lista de pessoas na mesma mensagem: cadastra todas (antes, só a primeira).
    const nomesLista = collectContactNames({ intentData, text });
    if (nomesLista.length > 1) {
      await registerBulkContacts(intentData, nomesLista, { userIdProfile, contacts: contacts || [], number, sendReply });
      return;
    }
    if (!intentData.contact_name) {
      await setPendingAction(userIdProfile, 'register_contact_missing_name', {
        company: intentData.company || null,
        role: intentData.role || null,
        category: intentData.category || null,
        how_met: intentData.how_met || null,
        hobbies: intentData.hobbies || null,
        birthday: intentData.birthday || null,
      });
      await sendReply(number, 'Qual é o nome do contato?');
      return;
    }
    const dupContact = findExistingContactByName(contacts, intentData.contact_name);
    if (dupContact) {
      await sendReply(number, `Você já tem *${dupContact.name}* cadastrado na sua rede. Se quiser registrar uma conversa com ele, manda "conversei com ${dupContact.name.split(' ')[0]} hoje" que eu já registro.`);
      return;
    }
    const created = await createContactFromWhatsapp(userIdProfile, {
      contact_name: intentData.contact_name,
      company: intentData.company,
      role: intentData.role,
      category: intentData.category,
      how_met: intentData.how_met,
      hobbies: intentData.hobbies,
      birthday: intentData.birthday,
    });
    if (!created) {
      await sendReply(number, `Deu um problema salvando o contato. Tenta de novo em instantes, ou cadastra pelo app.`);
      return;
    }
    const detalhes = [intentData.role, intentData.company].filter(Boolean).join(' na ');
    await sendReply(number, `✅ *${created.name}* cadastrado na sua rede!${detalhes ? ` (${detalhes})` : ''}\n\nPróximo passo: manda uma mensagem tipo "conversei com ${created.name.split(' ')[0]} hoje" quando tiver a primeira interação, que eu já registro.${APP_ENRICHMENT_NUDGE}`);
    return;
  }

  if (intentData.intent === 'register_interaction') {
    // Mais de uma pessoa no mesmo encontro: registra em todas (antes, só a
    // primeira recebia a interação e as outras eram ignoradas sem aviso).
    const participantes = collectParticipantNames({ intentData, text, contacts: contacts || [] });
    if (participantes.length > 1 && !isBirthdayUpdateRequest(text)) {
      await registerGroupInteraction(intentData, participantes, { userIdProfile, contacts: contacts || [], number, sendReply, text, messageId });
      return;
    }
    const candidates = findContactCandidates(contacts, intentData.contact_name);
    if (candidates.length === 0) {
      await sendReply(number, `Não encontrei "${intentData.contact_name || 'esse contato'}" na sua rede. Confere o nome ou cadastra ele primeiro pelo app.`);
      return;
    }
    if (candidates.length > 1) {
      const nomes = candidates.map(c => c.name).join(', ');
      await sendReply(number, `Encontrei mais de um contato com esse nome: ${nomes}. Qual deles? Escreve o nome completo.`);
      return;
    }
    const match = candidates[0];

    // Pedido explícito de aniversário: grava no campo do contato e NÃO registra interação.
    // Antes, esse pedido caía no registro de interação e a confirmação dava a falsa impressão de que o dado tinha sido salvo.
    if (isBirthdayUpdateRequest(text)) {
      const bdayIso = intentData.birthday || parseBirthdayFromText(text);
      if (!bdayIso) {
        await sendReply(number, `Não consegui identificar a data. Me manda dia e mês, tipo "aniversário do ${match.name} é 27/10".`);
        return;
      }
      await sb(`contacts?id=eq.${match.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ birthday: bdayIso }),
      });
      await sendReply(number, `✅ Aniversário do *${match.name}* salvo no perfil: ${formatBirthdayDM(bdayIso)}.`);
      await setFocusContact(userIdProfile, match.id);
      if (bdayIso.slice(5) === todaySPISO().slice(5)) {
        await askBirthdayCongrats(userIdProfile, match, number, sendReply);
      }
      return;
    }
    await sb('interactions', {
      method: 'POST',
      body: JSON.stringify({
        user_id: userIdProfile,
        contact_id: match.id,
        type: intentData.interaction_type || 'mensagem',
        description: intentData.note || text,
        sentiment: intentData.sentiment || 'positivo',
        value_generated: false,
      }),
    });
    // Registrar uma interação com o contato resolve a pendência anterior dele —
    // por isso sempre limpamos next_action aqui, a não ser que esta mesma
    // mensagem já defina uma nova ação. Antes disso, a ação ficava presa pra
    // sempre porque nada nunca limpava o campo.
    await sb(`contacts?id=eq.${match.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        last_interaction_at: new Date().toISOString(),
        next_action: intentData.next_action || null,
        next_action_date: intentData.next_action_date || null,
        next_action_reminded_at: null,
        // Só sobrescreve se a mensagem trouxe algo novo — nunca apaga o que já tinha.
        ...(intentData.hobbies ? { hobbies: intentData.hobbies } : {}),
        ...(intentData.birthday ? { birthday: intentData.birthday } : {}),
      }),
    });
    await sendReply(number, `✅ Registrado! Interação com *${match.name}* salva na sua rede.`);
    await setFocusContact(userIdProfile, match.id);
    return;
  }

  if (intentData.intent === 'schedule_action') {
    const match = (contacts || []).find(c =>
      intentData.contact_name && c.name.toLowerCase().includes(intentData.contact_name.toLowerCase())
    );
    if (!match) {
      // Compromisso com pessoa fora da rede: anota na agenda e pergunta se deve cadastrar a pessoa.
      const anotado = await registrarCompromisso({ userId: userIdProfile, texto: text, fallbackDate: intentData.next_action_date }).catch((e) => {
        console.error('[whatsapp-webhook] falha ao anotar compromisso:', e.message);
        return null;
      });
      if (anotado && intentData.contact_name) {
        await setPendingAction(userIdProfile, 'offer_create_contact', { contact_name: intentData.contact_name });
        await sendReply(number, `${anotado.resumo}\n\nQuer que eu cadastre *${intentData.contact_name}* nos seus contatos? Responda *sim* ou *não*.`);
      } else if (anotado) {
        await sendReply(number, anotado.resumo);
      } else {
        await sendReply(number, `Não encontrei "${intentData.contact_name || 'esse contato'}" na sua rede. Confere o nome ou cadastra ele primeiro pelo app.`);
      }
      return;
    }
    if (!intentData.next_action) {
      await sendReply(number, 'Entendi que é uma ação futura, mas não peguei o que precisa ser feito. Pode reformular? Ex: "Preciso enviar a proposta pro Carlos até sexta".');
      return;
    }
    await sb(`contacts?id=eq.${match.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        next_action: intentData.next_action,
        next_action_date: intentData.next_action_date || null,
        next_action_reminded_at: null,
      }),
    });
    const prazo = intentData.next_action_date
      ? ` até *${new Date(intentData.next_action_date + 'T00:00:00').toLocaleDateString('pt-BR')}*`
      : '';
let googleInfo = '';
if (/(agend|marc|reuni|encontro|visita|compromisso)/i.test(text) && /\b([01]?\d|2[0-3])(?::|h)[0-5]\d?\b/i.test(text)) {
  const calendarTask = await registrarCompromisso({ userId: userIdProfile, texto: text, fallbackDate: intentData.next_action_date }).catch(() => null);
  googleInfo = calendarTask ? `\n\n${calendarTask.resumo}` : '';
}
await sendReply(number, `🗓️ Anotado! Próxima ação com *${match.name}*: ${intentData.next_action}${prazo}.${intentData.next_action_date ? '\n\nTe aviso por aqui quando chegar o dia.' : ''}${googleInfo}`);
    await setFocusContact(userIdProfile, match.id);
    return;
  }

  if (intentData.intent === 'relationship_narrative') {
    const match = (contacts || []).find(c =>
      intentData.contact_name && c.name.toLowerCase().includes(intentData.contact_name.toLowerCase())
    );
    if (!match) {
      await sendReply(number, `Não encontrei "${intentData.contact_name || 'esse contato'}" na sua rede. Confere o nome ou cadastra ele primeiro pelo app.`);
      return;
    }

    // FASE 1, item 7: mensagem narra vários fatos de uma vez, incluindo uma
    // possível conexão com um terceiro (pessoa-pessoa) — território novo,
    // sem modelo de dado próprio ainda (ver vistoria: Teia é só visual hoje,
    // sem arestas). Por isso NUNCA grava direto: sempre confirma antes,
    // igual ao padrão já usado pra sugestão de calendário.
    const bullets = [];
    if (intentData.role_change) bullets.push(`${match.name}: ${intentData.role_change}`);
    for (const t of (intentData.topics || []).slice(0, 4)) bullets.push(`Assunto: ${t}`);
    if (intentData.possible_person_relationship?.with_person) {
      bullets.push(`Possível conexão: ${match.name} ↔ ${intentData.possible_person_relationship.with_person}`);
    }
    if (intentData.next_action) {
      const prazo = intentData.next_action_date ? ` (${new Date(intentData.next_action_date + 'T00:00:00').toLocaleDateString('pt-BR')})` : '';
      bullets.push(`Combinado: ${intentData.next_action}${prazo}`);
    }

    if (!bullets.length) {
      // Sem nada de concreto pra confirmar (extração fraca) — não trava o
      // usuário numa confirmação vazia, cai pro registro simples de sempre.
      await sb('interactions', {
        method: 'POST',
        body: JSON.stringify({
          user_id: userIdProfile, contact_id: match.id, type: 'mensagem',
          description: intentData.note || text, sentiment: intentData.sentiment || 'neutro',
          value_generated: false,
        }),
      });
      await sb(`contacts?id=eq.${match.id}`, { method: 'PATCH', body: JSON.stringify({ last_interaction_at: new Date().toISOString() }) });
      await sendReply(number, `✅ Registrado! Interação com *${match.name}* salva na sua rede.`);
      await setFocusContact(userIdProfile, match.id);
      return;
    }

    await setPendingAction(userIdProfile, 'confirm_relationship_narrative', {
      contact_id: match.id,
      contact_name: match.name,
      original_text: text,
      role_change: intentData.role_change || null,
      topics: (intentData.topics || []).slice(0, 4),
      next_action: intentData.next_action || null,
      next_action_date: intentData.next_action_date || null,
      possible_person_relationship: intentData.possible_person_relationship || null,
    });
    await sendReply(number, `Entendi isso:\n${bullets.map(b => `• ${b}`).join('\n')}\n\nRegistrar? Responde *sim* ou *não*.`);
    return;
  }

  if (intentData.intent === 'help') {
    await sendReply(number,
      `👋 Oi${firstName ? ', ' + firstName : ''}! Aqui está o que eu faço:\n\n👤 *Cadastrar contato*: "Cadastra a Maria, gerente comercial da Bayer"\n📇 *Cadastrar vários de uma vez*: "Cadastra" e um nome por linha\n📝 *Registrar interação*: "Liguei para o André hoje, foi positivo"\n🗓️ *Agendar ação futura*: "Preciso enviar a proposta pro André até sexta" (te lembro no dia)\n👥 *Consultar contatos*: "Quem eu não contato há mais tempo?"\n📋 *Próximas ações*: "Minhas próximas ações"\n💚 *Saúde da rede*: "Saúde da minha rede"\n📊 *Perguntas sobre seus dados*: "Quantos contatos são aliados e pontes?", "Quem trabalha na Bayer?"\n\n🔒 *No PRO*:\n🧭 *Briefing antes de uma conversa*: "Me prepara pra falar com a Ana"\n💬 *Assunto da última interação*: "Sobre o que foi minha última conversa com o Caio?"\n🎯 *Como agir com alguém*: "Como devo puxar a conversa com o Caio?"\n🧠 *Insights e recomendações*: "Me dê insights"\n🔍 *Análises sobre sua rede*: "Quais contatos eu deveria priorizar essa semana?"\n\n🎙️ Pode mandar tudo isso por áudio também, funciona igual.`);
    return;
  }

  await sendReply(number, notUnderstoodReply({ contacts: contacts || [] }));
}

// ── Handler ────────────────────────────────────────────────────
async function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(200).json({ ok: true });
    let body = req.body;
    const contentType = req.headers?.['content-type'] || '';

    // Fallback: se a Vercel não populou req.body (ex.: mismatch de content-type),
    // lê e parseia o corpo bruto na mão em vez de falhar em silêncio.
    if (!body || (typeof body === 'object' && Object.keys(body).length === 0)) {
      try {
        const raw = await readRawBody(req);
        if (raw) {
          body = contentType.includes('application/json')
            ? JSON.parse(raw)
            : Object.fromEntries(new URLSearchParams(raw));
        } else {
          body = {};
        }
      } catch (e) {
        console.error('[whatsapp-webhook] fallback body parse falhou:', e.message);
        body = body || {};
      }
    }

    // Suporte para Twilio
    const fromNumber = body.From?.replace('whatsapp:', '') || '';
    const messageText = body.Body || '';

    // Contato compartilhado da agenda chega como mídia (Body vazio), não como
    // texto. Varre os anexos procurando um vCard antes de decidir a rota.
    const numMedia = parseInt(body.NumMedia || '0', 10) || 0;
    let sharedContactUrl = null;
    for (let i = 0; i < numMedia; i++) {
      const ct = (body[`MediaContentType${i}`] || '').toLowerCase();
      if (ct.includes('vcard') || ct.includes('x-vcard') || ct === 'text/directory') {
        sharedContactUrl = body[`MediaUrl${i}`];
        break;
      }
    }

    // Log incondicional de todo request recebido — sem isso, um mismatch de
    // parsing derruba a mensagem em silêncio (retorna 200 sem processar nada).
    await logDebug({
      debug: 'incoming_request',
      contentType,
      bodyKeys: Object.keys(body || {}),
      fromPresent: !!fromNumber,
      messagePresent: !!messageText,
    });

    // Canal Twilio — contato compartilhado (vCard)
    if (fromNumber && sharedContactUrl) {
      await handleSharedContact(fromNumber, sharedContactUrl, sendWhatsappTwilio);
      return res.status(200).json({ ok: true });
    }

    // Canal Twilio — mensagem de texto normal
    if (fromNumber && messageText) {
      console.log("FROM:", fromNumber); // TEMPORÁRIO — remover depois do diagnóstico
      const messageId = body.MessageSid ? `twilio:${body.MessageSid}` : null;
      await handleIncomingMessage(fromNumber, messageText, sendWhatsappTwilio, messageId);
      return res.status(200).json({ ok: true });
    }

    // Canal Evolution API (compatibilidade com o número antigo, mantido em paralelo)
    if (body.event === 'messages.upsert') {
      const data = body.data || {};
      if (data.key?.fromMe) return res.status(200).json({ ok: true }); // ignora mensagens enviadas pelo próprio bot

      const text = data.message?.conversation || data.message?.extendedTextMessage?.text || '';
      if (!text.trim()) return res.status(200).json({ ok: true }); // por enquanto só processa texto (áudio fica pra depois)

      const jid = (data.key?.remoteJidAlt && data.key.remoteJidAlt.endsWith('@s.whatsapp.net'))
        ? data.key.remoteJidAlt
        : data.key?.remoteJid || '';
      const number = jid.replace(/\D/g, '');
      if (!number) return res.status(200).json({ ok: true });

      console.log("FROM:", number); // TEMPORÁRIO — remover depois do diagnóstico
      const messageId = data.key?.id ? `evolution:${data.key.id}` : null;
      await handleIncomingMessage(number, text, sendWhatsappEvolution, messageId);
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[whatsapp-webhook] erro:', err);
    return res.status(200).json({ ok: true, error: true });
  }
}
