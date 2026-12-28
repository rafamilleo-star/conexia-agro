// Testes: cadastro de vários contatos de uma vez pelo WhatsApp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { namesFromList, collectContactNames, planContacts, parseBulkAnswer, tidyName } from '../api/_lib/bulkContactRegistration.js';

process.env.SUPABASE_SERVICE_KEY = 'bulk-test-key';
process.env.GEMINI_API_KEY = 'bulk-test-gemini';
const { handleIncomingMessage } = await import('../api/whatsapp-webhook.js');

const uid = '33333333-3333-4333-a333-333333333333';
const numero = '554399333444';

// A mensagem do print (28/12).
const LISTA = 'Cadastre\nRafa vicentini\nGraciela mongol\nEduardo Soares\nFabio abdo\nPizutti\nBordini marcon\nMarcelo Ismael\nThiago Oliveira\nJohanes\nPaulo Santos\nFabio guerra\n\nComo contatos para network';
// O que a IA fazia: uma ação, só o primeiro nome.
const GEMINI_REAL = { intent: 'register_contact', confidence: 0.9, fields: { contact_name: 'Rafa vicentini', category: 'potencial' } };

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

const nomesCriados = (st) => st.created.map(c => c.name);

test('lista do print: cadastra os nove nomes completos e pergunta sobre Pizutti e Johanes', async () => {
  const st = ambiente({ contacts: [], gemini: GEMINI_REAL });
  const resp = await enviar(st, LISTA, 'wamid.b1');
  assert.deepEqual(nomesCriados(st), ['Rafa Vicentini', 'Graciela Mongol', 'Eduardo Soares', 'Fabio Abdo', 'Bordini Marcon', 'Marcelo Ismael', 'Thiago Oliveira', 'Paulo Santos', 'Fabio Guerra']);
  assert.match(resp, /^✅ 9 contatos cadastrados na sua rede: Rafa Vicentini, Graciela Mongol, .* e Fabio Guerra\./);
  assert.match(resp, /Ficaram 2 pendentes: Pizutti e Johanes\./);
  assert.match(resp, /\*Pizutti\* veio só com um nome\. Qual é o nome completo\?/);
  assert.equal(st.pending.intent, 'bulk_contact_followup');
  assert.equal(st.replies.length, 1, 'uma resposta só');
});

test('pendentes: nome completo cadastra, "assim mesmo" cadastra como veio, depois encerra', async () => {
  const st = ambiente({ contacts: [], gemini: GEMINI_REAL });
  await enviar(st, LISTA, 'wamid.b2');
  const r1 = await enviar(st, 'Marcos Pizutti', 'wamid.b2-1');
  assert.match(r1, /✅ \*Marcos Pizutti\* entrou na sua rede\./);
  assert.match(r1, /\*Johanes\* veio só com um nome/);
  const r2 = await enviar(st, 'assim mesmo', 'wamid.b2-2');
  assert.match(r2, /✅ \*Johanes\* entrou na sua rede\./);
  assert.equal(st.created.length, 11);
  assert.equal(st.pending, null);
});

test('"pula" não cadastra o pendente', async () => {
  const st = ambiente({ contacts: [], gemini: GEMINI_REAL });
  await enviar(st, LISTA, 'wamid.b3');
  const r = await enviar(st, 'pula', 'wamid.b3-1');
  assert.match(r, /não cadastrei \*Pizutti\*/);
  assert.equal(st.created.some(c => /Pizutti/.test(c.name)), false);
  assert.equal(st.pending.data.queue[0].name, 'Johanes');
});

test('quem já está na rede não é duplicado; nome parecido com contato existente vira pergunta', async () => {
  const contacts = [
    { id: 'rafa', name: 'Rafa Vicentini', company: null },
    { id: 'edu', name: 'Eduardo Soares Lima', company: 'Bayer' },
    { id: 'joh', name: 'Johanes Klein', company: 'Corteva' },
  ];
  const st = ambiente({ contacts, gemini: GEMINI_REAL });
  const resp = await enviar(st, LISTA, 'wamid.b4');
  assert.equal(nomesCriados(st).includes('Rafa Vicentini'), false);
  assert.equal(nomesCriados(st).includes('Eduardo Soares'), false);
  assert.equal(st.created.length, 7);
  assert.match(resp, /Já estavam na sua rede, não dupliquei: Rafa Vicentini e Eduardo Soares Lima\./);
  const fila = st.pending.data.queue;
  assert.deepEqual(fila.map(q => [q.kind, q.name]), [['incomplete', 'Pizutti'], ['similar', 'Johanes']]);
  await enviar(st, 'pula', 'wamid.b4-1');
  const r = await enviar(st, '1', 'wamid.b4-2');
  assert.match(r, /\*Johanes Klein\* já está na sua rede\. Não dupliquei\./);
  assert.equal(st.created.length, 7);
  assert.equal(st.pending, null);
});

test('reenvio da mesma lista não duplica', async () => {
  const st = ambiente({ contacts: [], gemini: GEMINI_REAL });
  await enviar(st, LISTA, 'wamid.b5');
  await enviar(st, LISTA, 'wamid.b5');
  assert.equal(st.created.length, 9);
});

test('mesmo sem a tabela de mensagens processadas, a segunda vez só avisa que já estão na rede', async () => {
  const st = ambiente({ contacts: [], gemini: GEMINI_REAL, processedFails: true });
  await enviar(st, LISTA, 'wamid.b6');
  const r = await enviar(st, LISTA, 'wamid.b6');
  assert.equal(st.created.length, 9);
  assert.match(r, /Já estavam na sua rede/);
});

test('a IA devolvendo uma ação por pessoa vira um cadastro só, mantendo a empresa de cada um', async () => {
  const st = ambiente({ contacts: [], gemini: { actions: [
    { intent: 'register_contact', fields: { contact_name: 'Ana Souza', company: 'Bayer' } },
    { intent: 'register_contact', fields: { contact_name: 'Pedro Lima', company: 'Syngenta' } },
  ] } });
  const resp = await enviar(st, 'Cadastra Ana Souza, da Bayer, e Pedro Lima, da Syngenta', 'wamid.b7');
  assert.equal(st.replies.length, 1);
  assert.deepEqual(st.created.map(c => [c.name, c.company]), [['Ana Souza', 'Bayer'], ['Pedro Lima', 'Syngenta']]);
  assert.match(resp, /2 contatos cadastrados na sua rede: Ana Souza e Pedro Lima/);
});

test('uma pessoa só: cadastro de antes, sem mudança', async () => {
  const st = ambiente({ contacts: [], gemini: { intent: 'register_contact', fields: { contact_name: 'Maria', role: 'gerente comercial', company: 'Bayer' } } });
  const resp = await enviar(st, 'Cadastra a Maria, gerente comercial da Bayer', 'wamid.b8');
  assert.equal(st.created.length, 1);
  assert.equal(st.created[0].name, 'Maria');
  assert.match(resp, /^✅ \*Maria\* cadastrado na sua rede! \(gerente comercial na Bayer\)/);
});

test('mensagem que não responde a pergunta pendente segue o fluxo normal e mantém a pergunta', async () => {
  const gemini = (body) => (/O usuário enviou: "Me ajuda"/.test(body?.contents?.[0]?.parts?.[0]?.text || '') ? { intent: 'help' } : GEMINI_REAL);
  const st = ambiente({ contacts: [], gemini });
  await enviar(st, LISTA, 'wamid.b9');
  const antes = st.created.length;
  await enviar(st, 'Me ajuda', 'wamid.b9-1');
  assert.equal(st.created.length, antes, 'não cadastrou "Me ajuda"');
  assert.match(st.replies[st.replies.length - 1], /Aqui está o que eu faço/);
  assert.equal(st.pending.intent, 'bulk_contact_followup');
});

test('peças do cadastro múltiplo', () => {
  assert.deepEqual(namesFromList('Conheci o João\nEle trabalha na Bayer\nÉ gerente'), []);
  assert.deepEqual(namesFromList('Cadastra Ana Souza, Pedro Lima e Carla Dias como contatos'), ['Ana Souza', 'Pedro Lima', 'Carla Dias']);
  assert.deepEqual(namesFromList('Cadastra a Maria, gerente da Bayer'), []);
  assert.deepEqual(namesFromList('Adiciona na minha rede:\n- Ana Souza\n- Pedro Lima\n- Carla Dias'), ['Ana Souza', 'Pedro Lima', 'Carla Dias']);
  assert.deepEqual(collectContactNames({ intentData: { contact_names: ['Rafa Vicentini'] }, text: 'Cadastre\nrafa vicentini\nPaulo Santos\nok' }), ['Rafa Vicentini', 'Paulo Santos']);
  assert.equal(tidyName('bordini marcon'), 'Bordini Marcon');
  assert.equal(tidyName('maria da SILVA'), 'Maria da SILVA');
  const plan = planContacts(['Fabio abdo', 'Fabio'], [{ id: 'f1', name: 'Fabio Abdo' }, { id: 'f2', name: 'Fabio Guerra' }]);
  assert.equal(plan.existing[0].id, 'f1');
  assert.equal(plan.queue[0].kind, 'similar');
  assert.equal(plan.queue[0].candidates.length, 2);
  assert.deepEqual(parseBulkAnswer('Marcos Pizutti', { kind: 'incomplete', name: 'Pizutti' }), { action: 'create', name: 'Marcos Pizutti' });
  assert.equal(parseBulkAnswer('Me ajuda', { kind: 'incomplete', name: 'Pizutti' }), null);
  assert.deepEqual(parseBulkAnswer('novo', { kind: 'similar', name: 'Fabio', candidates: [] }), { action: 'create', name: 'Fabio' });
});
