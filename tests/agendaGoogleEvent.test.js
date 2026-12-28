import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_SERVICE_KEY = 'agenda-test-key';
const { default: handler } = await import('../api/agenda-google-event.js');
const { writeGoogleEvent } = await import('../api/_lib/googleCalendarWrite.js');

const UID = '848ebde1-dd60-4652-8f9a-3e86dd31482f';
const TASK = { id: '2aa2ccdf-bc42-4585-8019-385900d3e42b', titulo: 'Pagar mensalidade', prazo: '2026-12-29' };

function mockFetch({ user = UID, tasks = [TASK], connection = true, google = 200, refresh = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, opts });
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('/auth/v1/user')) return user ? json(200, { id: user }) : json(401, {});
    if (u.includes('/rest/v1/tasks_agenda')) {
      const uidMatch = u.match(/user_id=eq\.([^&]+)/)?.[1];
      const idMatch = u.match(/id=eq\.([^&]+)/)?.[1];
      return json(200, tasks.filter(t => t.id === idMatch && uidMatch === UID));
    }
    if (u.includes('/rest/v1/calendar_connections')) return json(200, connection ? [{ refresh_token: 'r' }] : []);
    if (u.includes('oauth2.googleapis.com')) return refresh === 200 ? json(200, { access_token: 'a' }) : json(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
    if (u.includes('googleapis.com/calendar')) return json(google, {});
    throw new Error('fetch inesperado ' + u);
  };
  return calls;
}

function call(body, auth = 'Bearer s') {
  return new Promise(resolve => {
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { resolve({ status: this.statusCode, body: b }); } };
    handler({ method: 'POST', headers: { authorization: auth }, body }, res);
  });
}

const googleBody = calls => JSON.parse(calls.find(c => c.url.includes('googleapis.com/calendar')).opts.body);

test('tarefa do app com data e hora vira evento de 1 hora no Google', async () => {
  const calls = mockFetch();
  const r = await call({ taskId: TASK.id, time: '10:00' });
  assert.deepEqual(r.body, { ok: true });
  const ev = googleBody(calls);
  assert.equal(ev.start.dateTime, '2026-12-29T10:00:00-03:00');
  assert.equal(ev.end.dateTime, '2026-12-29T14:00:00.000Z');
  assert.equal(ev.id, 'c2aa2ccdfbc4245858019385900d3e42b');
  assert.ok(calls.find(c => c.url.includes('googleapis.com/calendar')).url.includes('sendUpdates=none'));
});

test('tarefa do app só com data vira evento de dia inteiro', async () => {
  const calls = mockFetch();
  const r = await call({ taskId: TASK.id });
  assert.equal(r.body.ok, true);
  const ev = googleBody(calls);
  assert.deepEqual(ev.start, { date: '2026-12-29' });
  assert.deepEqual(ev.end, { date: '2026-12-30' });
});

test('repetir a gravação não duplica: 409 do Google conta como salvo', async () => {
  mockFetch({ google: 409 });
  assert.equal((await call({ taskId: TASK.id, time: '10:00' })).body.ok, true);
});

test('não grava tarefa de outra pessoa nem sem sessão', async () => {
  let calls = mockFetch({ user: '11111111-1111-4111-a111-111111111111' });
  let r = await call({ taskId: TASK.id });
  assert.equal(r.status, 404);
  assert.equal(calls.some(c => c.url.includes('googleapis.com/calendar')), false);
  calls = mockFetch({ user: null });
  r = await call({ taskId: TASK.id });
  assert.equal(r.status, 401);
  assert.equal(calls.some(c => c.url.includes('googleapis.com/calendar')), false);
});

test('tarefa sem data e entradas inválidas não vão ao Google', async () => {
  let calls = mockFetch({ tasks: [{ ...TASK, prazo: null }] });
  assert.equal((await call({ taskId: TASK.id })).body.reason, 'sem_data');
  assert.equal(calls.some(c => c.url.includes('googleapis.com/calendar')), false);
  mockFetch();
  assert.equal((await call({ taskId: 'x' })).status, 400);
  assert.equal((await call({ taskId: TASK.id, time: '25:00' })).status, 400);
});

test('sem conexão ou com acesso vencido, devolve o motivo certo', async () => {
  mockFetch({ connection: false });
  assert.equal((await call({ taskId: TASK.id })).body.reason, 'sem_conexao');
  mockFetch({ refresh: 400 });
  assert.equal((await call({ taskId: TASK.id })).body.reason, 'reautorizar');
  mockFetch({ google: 401 });
  assert.equal((await call({ taskId: TASK.id })).body.reason, 'reautorizar');
});

test('chamada do WhatsApp (com horário) continua igual', async () => {
  const calls = mockFetch();
  const r = await writeGoogleEvent({ userId: UID, task: TASK, title: 'x (10:00)', date: '2026-12-29', time: '10:00' });
  assert.equal(r.ok, true);
  assert.equal(googleBody(calls).description, 'Criado pela Danna no CONEXIA. Sem convites automaticos.');
  assert.equal((await writeGoogleEvent({ userId: UID, task: TASK, title: 'x', date: '2026-12-29' })).reason, 'data_hora_invalida');
});
