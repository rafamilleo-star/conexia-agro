import test from 'node:test';
import assert from 'node:assert/strict';
import { weeklySummaryTemplateParams, templateParam } from '../api/_lib/relationshipAssistant/messages.js';

test('resumo semanal: 4 variáveis com nomes e contagem', () => {
  const p = weeklySummaryTemplateParams({
    firstName: 'Rafael',
    weekInteractionsCount: 3,
    items: ['*Ana*: 40 dias sem contato (seu ritmo é de 30 dias)', '*Bruno Lima*: 20 dias sem contato'],
    suggestion: 'Mande uma mensagem para a Ana.',
  });
  assert.deepEqual(p, ['Rafael', '3 interações importantes registradas', 'Ana e Bruno Lima', 'Mande uma mensagem para a Ana']);
});

test('resumo semanal: semana leve não deixa variável vazia', () => {
  const p = weeklySummaryTemplateParams({ firstName: '', weekInteractionsCount: 0, items: [], suggestion: null });
  assert.equal(p.length, 4);
  for (const v of p) assert.ok(v && v.trim().length > 0);
  assert.equal(p[1], 'nenhuma interação registrada ainda');
  assert.equal(p[2], 'ninguém fora do ritmo que você definiu');
});

test('resumo semanal: corta em 5 nomes e conta o resto', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => `*${n}*: x`);
  const p = weeklySummaryTemplateParams({ firstName: 'R', weekInteractionsCount: 1, items });
  assert.equal(p[1], '1 interação importante registrada');
  assert.equal(p[2], 'A, B, C, D e E e mais 2 pessoas');
});

test('variável sem quebra de linha, tabulação ou espaços longos', () => {
  const v = templateParam('linha 1\n\tlinha     2 *negrito*.');
  assert.equal(v, 'linha 1 linha 2 negrito');
});
