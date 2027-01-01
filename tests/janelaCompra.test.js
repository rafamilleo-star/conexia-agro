import test from 'node:test';
import assert from 'node:assert/strict';
import { janelaDaConta, mesSaoPaulo } from '../shared/janelaCompra.js';

const em = (iso) => new Date(iso);

test('mês no fuso de São Paulo, não em UTC', () => {
  // 01/01 às 01h UTC ainda é 31/12 em São Paulo.
  assert.equal(mesSaoPaulo(em('2027-01-01T01:00:00Z')), 12);
  assert.equal(mesSaoPaulo(em('2027-01-01T15:00:00Z')), 1);
});

test('soja e milho em janeiro: janela do milho safrinha aberta', () => {
  const j = janelaDaConta('soja e milho', em('2027-01-10T15:00:00Z'));
  assert.equal(j.chave, 'milho_safrinha');
  assert.equal(j.agora, true);
});

test('soja pura em janeiro: fora da janela', () => {
  assert.equal(janelaDaConta('soja', em('2027-01-10T15:00:00Z')), null);
});

test('soja em maio: janela abre no mês seguinte', () => {
  const j = janelaDaConta('Soja', em('2027-05-20T15:00:00Z'));
  assert.equal(j.chave, 'soja');
  assert.equal(j.agora, false);
});

test('algodão em dezembro: janela aberta; em janeiro: fora', () => {
  assert.equal(janelaDaConta('Algodão', em('2026-12-10T15:00:00Z')).agora, true);
  assert.equal(janelaDaConta('algodão', em('2027-01-10T15:00:00Z')), null);
});

test('janela aberta tem preferência sobre a que abre no mês seguinte', () => {
  // Milho em outubro: safrinha abre em novembro; em setembro o verão está aberto.
  assert.equal(janelaDaConta('milho', em('2026-10-10T15:00:00Z')).chave, 'milho_safrinha');
  assert.equal(janelaDaConta('milho', em('2026-10-10T15:00:00Z')).agora, false);
  assert.equal(janelaDaConta('milho', em('2026-09-10T15:00:00Z')).chave, 'milho_verao');
  assert.equal(janelaDaConta('milho', em('2026-09-10T15:00:00Z')).agora, true);
});

test('cultura sem calendário padrão ou vazia: null', () => {
  assert.equal(janelaDaConta('café', em('2027-01-10T15:00:00Z')), null);
  assert.equal(janelaDaConta('leite', em('2027-01-10T15:00:00Z')), null);
  assert.equal(janelaDaConta('', em('2027-01-10T15:00:00Z')), null);
  assert.equal(janelaDaConta(null), null);
});
