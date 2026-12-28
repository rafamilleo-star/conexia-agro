// Testes de aceite: reunião com várias pessoas registrada pelo WhatsApp.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectParticipantNames, resolveParticipants, parseNewPersonAnswer, parseAmbiguousChoice,
  mergeInteractionIntents, countInteractionEvents, namesAfterCom,
} from '../api/_lib/multiPersonInteraction.js';

process.env.SUPABASE_SERVICE_KEY = 'multi-test-key';
process.env.GEMINI_API_KEY = 'multi-test-gemini';
const { handleIncomingMessage } = await import('../api/whatsapp-webhook.js');

const uid = '22222222-2222-4222-a222-222222222222';
const numero = '554399222333';
const MSG = 'Hoje tive reunião com Rodolfo Albuquerque, João Paulo Marinho, Juliana Massoni e Agmar Assis sobre Muneo BioKit e o que podemos fazer com ele neste próximo ano, tudo isso devido a legalizar na nova reforma tributária.';

// Igual ao que a IA devolveu em produção em 28/12: uma ação, um nome só.
const GEMINI_REAL = {
  intent: 'register_interaction', confidence: 0.95,
  fields: { contact_name: 'Rodolfo Albuquerque', interaction_type: 'reuniao', note: 'Reunião sobre Muneo BioKit e o que fazer com ele no próximo ano devido a legalização na nova reforma tributária' },
};

const rede = () => [
  { id: 'rodolfo', name: 'Rodolfo Albuquerque', company: null },
  { id: 'joao', name: 'João Paulo Marinho', company: 'BASF' },
  { id: 'juliana', name: 'Juliana MASSONI HF', company: null },
  { id: 'agmar', name: 'Agmar Assis', company: 'BASF' },
];

// Supabase + Gemini falsos, com estado (interações, contatos, pendência, mensagens processadas).
function ambiente({ contacts, gemini, processedFails = false }) {
  const st = { contacts, interactions: [], pending: null, processed: new Set(), replies: [], created: [] };
  st.fetch = async (url, options = {}) => {
    const u = decodeURIComponent(String(url)), method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    let data = [];
    if (u.includes('generativelanguage')) {
      const g = typeof gemini === 'function' ? gemini(body) : gemini;
      data = { candidates: [{ content: { parts: [{ text: JSON.stringify(g) }] } }] };
    } else if (u.includes('/profiles?')) {
      data = method === 'GET' ? [{ id: uid, name: 'Dono Conta', is_pro: true, whatsapp: numero }] : [];
    } else if (u.includes('/whatsapp_pending_actions')) {
      if (method === 'POST') st.pending = body;
      else if (method === 'DELETE') st.pending = null;
      else data = st.pending ? [{ expires_at: new Date(Date.now() + 3600000).toISOString(), ...st.pending }] : [];
    } else if (u.includes('/whatsapp_processed_messages')) {
      if (processedFails) return new Response('{"message":"fora do ar"}', { status: 500 });
      const id = (u.match(/message_id=eq\.([^&]+)/) || [])[1];
      if (method === 'POST') st.processed.add(body.message_id);
      else data = st.processed.has(id) ? [{ message_id: id }] : [];
    } else if (u.includes('/whatsapp_rate_limits')) data = [];
    else if (u.includes('/whatsapp_webhook_raw')) data = [];
    else if (u.includes('/interactions')) {
      if (method === 'POST') { const row = { id: `i${st.interactions.length + 1}`, ...body }; st.interactions.push(row); data = [row]; }
      else {
        const cid = (u.match(/contact_id=eq\.([^&]+)/) || [])[1];
        const tag = (u.match(/tags=cs\.\{"([^"]+)"\}/) || [])[1];
        data = st.interactions.filter(i => (!cid || i.contact_id === cid) && (!tag || (i.tags || []).includes(tag)));
      }
    } else if (u.includes('/contacts')) {
      if (method === 'POST') {
        const row = { id: `novo-${st.created.length + 1}`, ...body };
        st.contacts.push(row); st.created.push(row); data = [row];
      } else if (method === 'PATCH') {
        const id = (u.match(/id=eq\.([^&]+)/) || [])[1];
        Object.assign(st.contacts.find(c => c.id === id) || {}, body);
      } else data = st.contacts;
    } else if (u.includes('/tasks_agenda')) data = [];
    else throw new Error('URL inesperada ' + u);
    return new Response(JSON.stringify(data));
  };
  return st;
}

async function enviar(st, text, messageId) {
  const original = global.fetch;
  global.fetch = st.fetch;
  try { await handleIncomingMessage(numero, text, async (_, t) => st.replies.push(t), messageId); }
  finally { global.fetch = original; }
  return st.replies[st.replies.length - 1];
}

const contatosComInteracao = (st) => st.interactions.map(i => i.contact_id);

test('1. quatro pessoas, todas na rede: quatro interações no mesmo grupo e confirmação com as quatro', async () => {
  const st = ambiente({ contacts: rede(), gemini: GEMINI_REAL });
  const resp = await enviar(st, MSG, 'wamid.t1');

  assert.deepEqual(contatosComInteracao(st).sort(), ['agmar', 'joao', 'juliana', 'rodolfo']);
  const grupos = new Set(st.interactions.map(i => i.tags.find(t => t.startsWith('_grupo:'))));
  assert.equal(grupos.size, 1, 'todas no mesmo evento');
  assert.ok(st.interactions.every(i => i.tags.includes('_wa:wamid.t1')));
  assert.ok(st.interactions.every(i => /Muneo BioKit/.test(i.description) && /reforma tributária/.test(i.description)), 'contexto completo');
  assert.ok(st.interactions.every(i => /Participantes: Rodolfo Albuquerque, João Paulo Marinho, Juliana MASSONI HF e Agmar Assis/.test(i.description)));
  assert.match(resp, /^✅ Registrado! Reunião salva para: Rodolfo Albuquerque, João Paulo Marinho, Juliana MASSONI HF e Agmar Assis\./);
  assert.equal(st.pending, null);
  assert.equal(countInteractionEvents(st.interactions), 1, 'leitura semanal conta um evento');
});

test('1b. a IA devolvendo os quatro nomes e o assunto também funciona', async () => {
  const st = ambiente({ contacts: rede(), gemini: { ...GEMINI_REAL, fields: { ...GEMINI_REAL.fields, contact_names: ['Rodolfo Albuquerque', 'João Paulo Marinho', 'Juliana Massoni', 'Agmar Assis'], subject: 'Muneo BioKit e reforma tributária' } } });
  const resp = await enviar(st, MSG, 'wamid.t1b');
  assert.equal(st.interactions.length, 4);
  assert.match(resp, /Reunião sobre Muneo BioKit e reforma tributária salva para:/);
});

test('1c. a IA devolvendo uma ação por pessoa vira um evento só, com uma resposta só', async () => {
  const acoes = ['Rodolfo Albuquerque', 'João Paulo Marinho', 'Juliana Massoni', 'Agmar Assis']
    .map(n => ({ intent: 'register_interaction', fields: { contact_name: n, interaction_type: 'reuniao', note: 'Muneo BioKit e reforma tributária' } }));
  const st = ambiente({ contacts: rede(), gemini: { actions: acoes } });
  await enviar(st, MSG, 'wamid.t1c');
  assert.equal(st.interactions.length, 4);
  assert.equal(st.replies.length, 1);
  assert.equal(countInteractionEvents(st.interactions), 1);
});

test('2. uma pessoa fora da rede: três registradas, pergunta sobre a quarta; "sim, importante" cadastra e registra', async () => {
  const contacts = rede().filter(c => c.id !== 'agmar');
  const st = ambiente({ contacts, gemini: GEMINI_REAL });
  const resp = await enviar(st, MSG, 'wamid.t2');

  assert.deepEqual(contatosComInteracao(st).sort(), ['joao', 'juliana', 'rodolfo']);
  assert.match(resp, /salva para: Rodolfo Albuquerque, João Paulo Marinho e Juliana MASSONI HF\./);
  assert.match(resp, /Não encontrei \*Agmar Assis\* na sua rede\. Quer que eu cadastre\? É uma pessoa importante para você acompanhar\?/);
  assert.equal(st.created.length, 0, 'não cadastra sozinho');
  assert.equal(st.pending.intent, 'group_interaction_followup');

  const r2 = await enviar(st, 'Sim, importante', 'wamid.t2-resp');
  assert.equal(st.created.length, 1);
  assert.equal(st.created[0].name, 'Agmar Assis');
  assert.equal(st.created[0].momento_atual, 10, 'marcação de importância');
  const daAgmar = st.interactions.find(i => i.contact_id === 'novo-1');
  assert.ok(daAgmar, 'interação registrada na pessoa nova');
  assert.equal(daAgmar.tags.find(t => t.startsWith('_grupo:')), st.interactions[0].tags.find(t => t.startsWith('_grupo:')), 'mesmo evento');
  assert.ok(daAgmar.tags.includes('_wa:wamid.t2'), 'ligada à mensagem original');
  assert.match(r2, /Agmar Assis\* entrou na sua rede com a marcação de importante/);
  assert.equal(st.pending, null);
  assert.equal(countInteractionEvents(st.interactions), 1);
});

test('2b. "não" para a pessoa nova: não cadastra, não registra e não pergunta de novo', async () => {
  const st = ambiente({ contacts: rede().filter(c => c.id !== 'agmar'), gemini: GEMINI_REAL });
  await enviar(st, MSG, 'wamid.t2b');
  const r = await enviar(st, 'não', 'wamid.t2b-resp');
  assert.equal(st.created.length, 0);
  assert.equal(st.interactions.length, 3);
  assert.match(r, /não cadastrei \*Agmar Assis\*/);
  assert.equal(st.pending, null);
});

test('2c. "sim" simples cadastra sem marcação de importância', async () => {
  const st = ambiente({ contacts: rede().filter(c => c.id !== 'agmar'), gemini: GEMINI_REAL });
  await enviar(st, MSG, 'wamid.t2c');
  await enviar(st, 'cadastra', 'wamid.t2c-resp');
  assert.equal(st.created.length, 1);
  assert.equal(st.created[0].momento_atual, undefined);
  assert.equal(st.interactions.length, 4);
});

test('3. uma pessoa só: comportamento de antes, sem grupo', async () => {
  const st = ambiente({ contacts: rede(), gemini: { intent: 'register_interaction', fields: { contact_name: 'Rodolfo', interaction_type: 'ligacao', note: 'Falamos do Muneo' } } });
  const resp = await enviar(st, 'Liguei pro Rodolfo hoje, falamos do Muneo', 'wamid.t3');
  assert.equal(st.interactions.length, 1);
  assert.equal(st.interactions[0].contact_id, 'rodolfo');
  assert.equal(st.interactions[0].description, 'Falamos do Muneo');
  assert.equal(st.interactions[0].tags, undefined, 'fluxo antigo intacto');
  assert.equal(resp, '✅ Registrado! Interação com *Rodolfo Albuquerque* salva na sua rede.');
});

test('4. nome ambíguo: pergunta qual é, sem registrar no errado; a escolha registra no certo', async () => {
  const contacts = [...rede(), { id: 'joao2', name: 'João Paulo Ribeiro', company: 'Syngenta' }];
  const st = ambiente({ contacts, gemini: { intent: 'register_interaction', fields: { contact_names: ['João Paulo', 'Juliana Massoni'], contact_name: 'João Paulo', interaction_type: 'reuniao', note: 'Plano de 2027' } } });
  const resp = await enviar(st, 'Reunião hoje com João Paulo e Juliana Massoni sobre o plano de 2027', 'wamid.t4');

  assert.deepEqual(contatosComInteracao(st), ['juliana']);
  assert.match(resp, /Tenho mais de um contato para \*João Paulo\*:\n1\) João Paulo Marinho \(BASF\)\n2\) João Paulo Ribeiro \(Syngenta\)/);
  const r2 = await enviar(st, '2', 'wamid.t4-resp');
  assert.deepEqual(contatosComInteracao(st).sort(), ['joao2', 'juliana']);
  assert.match(r2, /Registrado também para \*João Paulo Ribeiro\*/);
  assert.equal(st.pending, null);
});

test('4b. mensagem com uma pessoa só e nome ambíguo continua perguntando (fluxo antigo)', async () => {
  const contacts = [...rede(), { id: 'joao2', name: 'João Paulo Ribeiro', company: 'Syngenta' }];
  const st = ambiente({ contacts, gemini: { intent: 'register_interaction', fields: { contact_name: 'João Paulo' } } });
  const resp = await enviar(st, 'Falei com o João Paulo hoje', 'wamid.t4b');
  assert.equal(st.interactions.length, 0);
  assert.match(resp, /mais de um contato/);
});

test('5. reenvio da mesma mensagem não duplica', async () => {
  const st = ambiente({ contacts: rede(), gemini: GEMINI_REAL });
  await enviar(st, MSG, 'wamid.t5');
  await enviar(st, MSG, 'wamid.t5');
  assert.equal(st.interactions.length, 4);
});

test('5b. sem a tabela de mensagens processadas, a tag da mensagem ainda impede duplicar', async () => {
  const st = ambiente({ contacts: rede(), gemini: GEMINI_REAL, processedFails: true });
  await enviar(st, MSG, 'wamid.t5b');
  await enviar(st, MSG, 'wamid.t5b');
  assert.equal(st.interactions.length, 4);
});

test('6. áudio transcrito (minúsculas, sem pontuação) tem o mesmo resultado', async () => {
  const transcricao = 'hoje tive reunião com rodolfo albuquerque joão paulo marinho juliana massoni e agmar assis sobre o muneo biokit e a reforma tributária';
  const st = ambiente({ contacts: rede(), gemini: { intent: 'register_interaction', fields: { contact_name: 'rodolfo albuquerque', interaction_type: 'reuniao', note: 'Muneo BioKit e reforma tributária' } } });
  const resp = await enviar(st, transcricao, 'wamid.t6');
  assert.deepEqual(contatosComInteracao(st).sort(), ['agmar', 'joao', 'juliana', 'rodolfo']);
  assert.match(resp, /salva para: Rodolfo Albuquerque, João Paulo Marinho, Juliana MASSONI HF e Agmar Assis/);
});

test('peças: nomes, respostas e contagem', () => {
  assert.deepEqual(namesAfterCom('Almocei com Caio e a esposa dele'), ['Caio']);
  assert.deepEqual(namesAfterCom('Reunião com Ana Souza, Pedro Lima e Carla Dias sobre o orçamento'), ['Ana Souza', 'Pedro Lima', 'Carla Dias']);
  assert.deepEqual(collectParticipantNames({ intentData: { contact_name: 'Rodolfo' }, text: 'Falei com o Rodolfo hoje', contacts: rede() }), ['Rodolfo']);
  const { matched, ambiguous, missing } = resolveParticipants(['juliana massoni', 'Fulano'], rede());
  assert.equal(matched[0].id, 'juliana'); assert.equal(ambiguous.length, 0); assert.equal(missing[0].name, 'Fulano');
  assert.equal(parseNewPersonAnswer('sim'), 'yes');
  assert.equal(parseNewPersonAnswer('Sim, é importante'), 'yes_important');
  assert.equal(parseNewPersonAnswer('sim, mas não é importante'), 'yes');
  assert.equal(parseNewPersonAnswer('ignora'), 'no');
  assert.equal(parseNewPersonAnswer('me lembra amanhã'), null);
  const cands = [{ id: 'a', name: 'João Paulo Marinho', company: 'BASF' }, { id: 'b', name: 'João Paulo Ribeiro', company: 'Syngenta' }];
  assert.equal(parseAmbiguousChoice('o da Syngenta', cands).id, 'b');
  assert.equal(parseAmbiguousChoice('nenhum', cands), 'none');
  assert.equal(parseAmbiguousChoice('talvez', cands), null);
  assert.equal(mergeInteractionIntents([{ intent: 'register_interaction', contact_name: 'A' }, { intent: 'schedule_action' }, { intent: 'register_interaction', contact_name: 'B' }]).length, 2);
  assert.equal(countInteractionEvents([{ tags: ['_grupo:x'] }, { tags: ['_grupo:x'] }, { tags: null }, {}]), 3);
});

test('contato citado fora da lista de participantes não entra na reunião', () => {
  const nomes = collectParticipantNames({ intentData: { contact_name: 'Rodolfo Albuquerque' }, text: 'Reunião com Rodolfo Albuquerque sobre a indicação do Agmar Assis', contacts: rede() });
  assert.deepEqual(nomes, ['Rodolfo Albuquerque']);
});
