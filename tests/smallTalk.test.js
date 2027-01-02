import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSmallTalk, smallTalkReply, exampleContactName } from '../api/_lib/smallTalk.js';

process.env.SUPABASE_SERVICE_KEY = 'small-talk-key';
process.env.GEMINI_API_KEY = 'small-talk-gemini';
const { handleIncomingMessage } = await import('../api/whatsapp-webhook.js');

test('reconhece mensagens sociais, inclusive as que falharam em produção', () => {
  for (const [t, k] of [
    ['Ótimo', 'confirmacao'], ['Ok', 'confirmacao'], ['👍', 'confirmacao'], ['Show de bola!', 'confirmacao'],
    ['Oi', 'saudacao'], ['Olá', 'saudacao'], ['Ola conexia', 'saudacao'], ['Bom dia!', 'saudacao'],
    ['Muito obrigado!', 'agradecimento'], ['Ótimo, valeu', 'agradecimento'],
    ['Tudo bem e você?', 'como_vai'], ['Estou bem', 'como_vai'], ['Oi, como vai?', 'como_vai'],
  ]) assert.equal(detectSmallTalk(t), k, t);
});

test('não captura pedidos reais', () => {
  for (const t of ['Ótimo, falei com a Ana hoje', 'Oi, minhas próximas ações', 'ajuda', 'Ana', 'Conexia', 'Ok, cadastra o João',
    'Falei com João', 'Saúde da minha rede', 'Episódio Podcast - ESG', 'Como devo agir com o Caio?', '', '?'])
    assert.equal(detectSmallTalk(t), null, t);
});

test('exemplo usa o contato parado há mais tempo', () => {
  const contacts = [{ name: 'Ana Souza', last_interaction_at: '2026-12-30' }, { name: 'Carlos Lima', last_interaction_at: '2026-10-01' }];
  assert.equal(exampleContactName(contacts), 'Carlos');
  assert.match(smallTalkReply('confirmacao', { contacts }), /Falei com Carlos hoje/);
  assert.match(smallTalkReply('saudacao', { contacts: [] }), /Cadastra a Maria/);
});

async function enviar(text, { pending = null, gemini = { intent: 'unknown' } } = {}) {
  const replies = []; let ia = 0; let criados = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const u = decodeURIComponent(String(url)); let data = [];
    if (u.includes('generativelanguage')) { ia++; data = { candidates: [{ content: { parts: [{ text: JSON.stringify(gemini) }] } }] }; }
    else if (u.includes('/profiles?')) data = [{ id: 'u1', first_name: 'Teste', is_pro: true, whatsapp: '554399222333' }];
    else if (u.includes('/whatsapp_pending_actions') && !options.method) data = pending ? [pending] : [];
    else if (u.includes('/contacts')) {
      if (options.method === 'POST') { criados++; data = [{ id: 'n', name: 'Bia' }]; }
      else data = [{ id: 'c1', name: 'Carlos Lima', last_interaction_at: null }];
    }
    return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try { await handleIncomingMessage('554399222333', text, async (_n, t) => { replies.push(t); }, `m-${Math.random()}`); }
  finally { globalThis.fetch = original; }
  return { replies, ia, criados };
}

test('"Ótimo" recebe resposta curta, sem "Não entendi" e sem chamar a IA', async () => {
  const r = await enviar('Ótimo');
  assert.equal(r.ia, 0); assert.equal(r.replies.length, 1);
  assert.match(r.replies[0], /^👍 .*Falei com Carlos hoje/);
});

test('"ajuda" abre o menu completo sem chamar a IA', async () => {
  for (const t of ['Ajuda', 'me ajuda', 'Menu', 'O que você faz?']) {
    const r = await enviar(t);
    assert.equal(r.ia, 0, t); assert.match(r.replies[0], /Aqui está o que eu faço/);
  }
});

test('toda resposta social ensina a abrir o menu', () => {
  for (const k of ['confirmacao', 'saudacao', 'agradecimento', 'como_vai']) assert.match(smallTalkReply(k, {}), /manda "ajuda"/);
});

test('"Ok" ainda vale como sim quando há pergunta pendente', async () => {
  const r = await enviar('Ok', { pending: { intent: 'offer_create_contact', data: { contact_name: 'Bia' }, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 6e5).toISOString() } });
  assert.equal(r.criados, 1); assert.match(r.replies[0], /Bia.*cadastrado/);
});

test('mensagem fora do escopo vai à IA e recebe saída com exemplos', async () => {
  const r = await enviar('Episódio Podcast - ESG');
  assert.equal(r.ia, 1); assert.match(r.replies[0], /Tenta assim/); assert.doesNotMatch(r.replies[0], /Não entendi/);
});
