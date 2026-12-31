import test from "node:test";
import assert from "node:assert/strict";
import { computeTeamWeekDelta, suggestManagerAction, reportingSubtree } from "../shared/orgTeamStats.js";

const obs = (state) => ({ presenca_mercado: { state }, escuta_relacional: { state: "estavel" } });
const pessoa = (first_name, anterior, atual) => ({
  first_name,
  observation_history: [{ week: 1, observation: obs(anterior) }, { week: 2, observation: obs(atual) }],
  dimension_observation: obs(atual),
});

test("Conta quem melhorou e quem piorou por dimensão", () => {
  const delta = computeTeamWeekDelta([
    pessoa("Ana", "estavel", "evoluindo"),
    pessoa("Bia", "perdendo_intensidade", "estavel"),
    pessoa("Caio", "evoluindo", "perdendo_intensidade"),
    pessoa("Davi", "sem_dados", "evoluindo"),
  ]);
  assert.deepEqual(delta.melhorou, [{ dim: "presenca_mercado", count: 2 }]);
  assert.deepEqual(delta.piorou, [{ dim: "presenca_mercado", count: 1 }]);
});

test("Sugere foco quando a mesma dimensão cai para várias pessoas", () => {
  const membros = [pessoa("Ana", "estavel", "perdendo_intensidade"), pessoa("Bia", "estavel", "perdendo_intensidade")];
  assert.match(suggestManagerAction(membros, computeTeamWeekDelta(membros)), /foco da semana/);
});

test("Sugere a pauta para quem está em queda há duas semanas", () => {
  const membros = [pessoa("Ana", "perdendo_intensidade", "perdendo_intensidade"), pessoa("Bia", "estavel", "evoluindo")];
  assert.match(suggestManagerAction(membros, computeTeamWeekDelta(membros)), /Ana/);
});

test("Equipe de um gestor inclui quem responde indiretamente e resiste a ciclo", () => {
  const perfis = [
    { id: "g", org_reports_to: null },
    { id: "a", org_reports_to: "g" },
    { id: "b", org_reports_to: "a" },
    { id: "x", org_reports_to: "y" },
    { id: "y", org_reports_to: "x" },
  ];
  assert.deepEqual(reportingSubtree(perfis, "g").sort(), ["a", "b"]);
  assert.deepEqual(reportingSubtree(perfis, "x"), ["y"]);
});
