import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_KEY = 'service-key-for-test';
process.env.META_WHATSAPP_TOKEN = 'meta-token-for-test';
process.env.META_PHONE_NUMBER_ID = 'phone-number-id-for-test';
process.env.META_GRAPH_API_VERSION = 'v20.0';
process.env.WHATSAPP_PROVIDER = 'meta';

const originalFetch = globalThis.fetch;
const mod = await import('../api/_lib/agendaReminder.js');
const { runAgendaReminders, resumoUmaLinha, textoLivre, isAgendaButton, hojeSP, AGENDA_BUTTON_PAYLOAD } = mod;

// 11:00 UTC = 08:00 em São Paulo (fora do horário silencioso).
const NOW = new Date('2027-01-04T11:00:00.000Z');
const HOJE = hojeSP(NOW);

const profile = {
  id: 'u1', whatsapp: '+5543999999999', first_name: 'Rafael Milléo', name: 'Rafael Milléo',
  is_pro: true, plan: 'pro', timezone: 'America/Sao_Paulo',
  notifications_enabled: true, weekly_summary_enabled: true, whatsapp_opt_in: true,
};

let sc;
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });

function install({ tarefas, janela = false, jaEnviado = false } = {}) {
  sc = { calls: [], meta: [], logPosts: [] };
  globalThis.fetch = async (input, opts = {}) => {
    const url = String(input);
    const method = opts.method || 'GET';
    sc.calls.push({ url, method, opts });
    if (url.includes('/rest/v1/tasks_agenda?')) return json(tarefas);
    if (url.includes('/rest/v1/profiles?')) return json([profile]);
    if (url.includes('/rest/v1/whatsapp_processed_messages?')) return json(janela ? [{ message_id: 'x' }] : []);
    if (url.includes('/rest/v1/notification_log')) {
      if (method === 'POST') { sc.logPosts.push(JSON.parse(opts.body)); return json([{ id: 'log1' }]); }
      if (method === 'PATCH') return json([]);
      if (url.includes('idempotency_key=eq.')) return json(jaEnviado ? [{ id: 'old' }] : []);
      return json([]);
    }
    if (url.startsWith('https://graph.facebook.com/')) { sc.meta.push(JSON.parse(opts.body)); return json({ messages: [{ id: 'wamid.ok' }] }); }
    throw new Error(`fetch inesperado: ${method} ${url}`);
  };
}

const access = (p) => !!p?.whatsapp;
const falhas = [];
const onFailure = (r) => falhas.push(r);

beforeEach(() => { falhas.length = 0; });
after(() => { globalThis.fetch = originalFetch; });

test('fora da janela: envia o modelo com nome, resumo e botão', async () => {
  install({ tarefas: [
    { user_id: 'u1', titulo: 'Revisão no carro', prazo: '2026-12-28' },
    { user_id: 'u1', titulo: 'Reunião com o Márcio (10:00)', prazo: HOJE },
  ] });
  const r = await runAgendaReminders({ hasWhatsappAccess: access, onFailure, now: NOW });
  assert.deepEqual(r, { enviados: 1, porModelo: 1, porTexto: 0 });
  assert.equal(sc.meta.length, 1);
  const m = sc.meta[0];
  assert.equal(m.type, 'template');
  assert.equal(m.template.name, 'conexia_lembrete_agenda');
  const body = m.template.components.find((c) => c.type === 'body').parameters.map((p) => p.text);
  assert.deepEqual(body, ['Rafael', 'Reunião com o Márcio (10:00) (1 atrasada)']);
  const btn = m.template.components.find((c) => c.type === 'button');
  assert.equal(btn.parameters[0].payload, AGENDA_BUTTON_PAYLOAD);
  assert.equal(sc.logPosts[0].idempotency_key, `NEXT_BEST_ACTION:u1:agenda:${HOJE}`);
  // Não consulta o limite diário (o aviso da agenda não disputa a vaga do dia).
  assert.equal(sc.calls.some(({ url }) => url.includes('sent_at=gte.')), false);
});

test('janela aberta: vai como texto livre, sem modelo', async () => {
  install({ janela: true, tarefas: [{ user_id: 'u1', titulo: 'Pagar escola', prazo: HOJE }] });
  const r = await runAgendaReminders({ hasWhatsappAccess: access, onFailure, now: NOW });
  assert.deepEqual(r, { enviados: 1, porModelo: 0, porTexto: 1 });
  assert.equal(sc.meta[0].type, 'text');
  assert.match(sc.meta[0].text.body, /Hoje na sua agenda:\n• Pagar escola/);
});

test('só atrasadas: não envia nada (não repete aviso todo dia)', async () => {
  install({ tarefas: [{ user_id: 'u1', titulo: 'Revisão no carro', prazo: '2026-12-28' }] });
  const r = await runAgendaReminders({ hasWhatsappAccess: access, onFailure, now: NOW });
  assert.equal(r.enviados, 0);
  assert.equal(sc.meta.length, 0);
  assert.equal(sc.calls.some(({ url }) => url.includes('/profiles?')), false);
});

test('já enviado hoje: não manda de novo', async () => {
  install({ jaEnviado: true, tarefas: [{ user_id: 'u1', titulo: 'Pagar escola', prazo: HOJE }] });
  const r = await runAgendaReminders({ hasWhatsappAccess: access, onFailure, now: NOW });
  assert.equal(r.enviados, 0);
  assert.deepEqual(falhas, ['already_sent']);
  assert.equal(sc.meta.length, 0);
});

test('AGENDA_REMINDER_TEMPLATE_NAME=off e janela fechada: não envia', async () => {
  process.env.AGENDA_REMINDER_TEMPLATE_NAME = 'off';
  try {
    install({ tarefas: [{ user_id: 'u1', titulo: 'Pagar escola', prazo: HOJE }] });
    const r = await runAgendaReminders({ hasWhatsappAccess: access, onFailure, now: NOW });
    assert.equal(r.enviados, 0);
    assert.deepEqual(falhas, ['agenda_template_off']);
  } finally {
    delete process.env.AGENDA_REMINDER_TEMPLATE_NAME;
  }
});

test('resumo em uma linha: sem quebra, no máximo 2 títulos e contagem', () => {
  const t = (titulo) => ({ titulo });
  const s = resumoUmaLinha([t('A\nB'), t('*C*'), t('D'), t('E')], 2);
  assert.equal(s, 'A B; C e mais 2 tarefas (2 atrasadas)');
  assert.equal(s.includes('\n'), false);
  assert.ok(resumoUmaLinha([t('x'.repeat(500))], 0).length <= 240);
});

test('texto livre cita atrasadas e o comando para concluir', () => {
  const s = textoLivre('Rafael', [{ titulo: 'Pagar escola' }], 1);
  assert.match(s, /Bom dia, Rafael/);
  assert.match(s, /1 tarefa atrasada/);
  assert.match(s, /feita: parte do nome/);
});

test('botão Ver agenda é reconhecido por payload ou texto', () => {
  assert.equal(isAgendaButton({ type: 'button', button: { payload: AGENDA_BUTTON_PAYLOAD } }), true);
  assert.equal(isAgendaButton({ type: 'button', button: { text: 'Ver agenda' } }), true);
  assert.equal(isAgendaButton({ type: 'button', button: { text: 'Ver resumo' } }), false);
  assert.equal(isAgendaButton({ type: 'text' }), false);
});
