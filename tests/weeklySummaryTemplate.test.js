import test, { after } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_KEY = 'service-key-for-test';

const { weeklySummaryTemplateParams, templateParam, WEEKLY_SUMMARY_BUTTON_PAYLOAD, WEEKLY_SUMMARY_NOT_FOUND_MESSAGE } =
  await import('../api/_lib/relationshipAssistant/messages.js');
const { isWeeklySummaryButton, phoneVariants, replyToWeeklySummaryButton } =
  await import('../api/_lib/relationshipAssistant/weeklySummaryButton.js');

const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; });

test('aviso semanal: 1 variável com o primeiro nome, nunca vazia', () => {
  assert.deepEqual(weeklySummaryTemplateParams({ firstName: 'Rafael' }), ['Rafael']);
  assert.deepEqual(weeklySummaryTemplateParams({ firstName: '' }), ['tudo bem']);
});

test('variável sem quebra de linha, tabulação ou espaços longos', () => {
  assert.equal(templateParam('linha 1\n\tlinha     2 *negrito*.'), 'linha 1 linha 2 negrito');
});

test('reconhece o toque em Ver resumo pelo payload ou pelo texto', () => {
  assert.ok(isWeeklySummaryButton({ type: 'button', button: { payload: WEEKLY_SUMMARY_BUTTON_PAYLOAD, text: 'Ver resumo' } }));
  assert.ok(isWeeklySummaryButton({ type: 'button', button: { text: 'Ver resumo' } }));
  assert.ok(!isWeeklySummaryButton({ type: 'button', button: { text: 'Vale retomar' } }));
  assert.ok(!isWeeklySummaryButton({ type: 'text', text: { body: 'Ver resumo' } }));
});

test('variantes de número com e sem o 9', () => {
  const v = phoneVariants('5511988630785');
  assert.ok(v.includes('5511988630785'));
  assert.ok(v.includes('551188630785'));
});

test('toque devolve o último resumo guardado', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const body = String(url).includes('/profiles?')
      ? [{ id: 'user-1' }]
      : [{ content: 'Bom dia, Rafael!\n\nPara esta semana:\n\n1. *Ana*: 40 dias' }];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const sent = [];
  const ok = await replyToWeeklySummaryButton('5511999999999', async (to, text) => sent.push({ to, text }));
  assert.equal(ok, true);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Para esta semana/);
  assert.ok(calls.some((u) => u.includes('notification_type=eq.WEEKLY_RELATIONSHIP_SUMMARY')));
});

test('sem resumo guardado, responde com aviso gentil', async () => {
  globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
  const sent = [];
  const ok = await replyToWeeklySummaryButton('5511999999999', async (to, text) => sent.push(text));
  assert.equal(ok, false);
  assert.deepEqual(sent, [WEEKLY_SUMMARY_NOT_FOUND_MESSAGE]);
});
