import test from "node:test";
import assert from "node:assert/strict";
import { lerTesteVisitante, salvarTesteVisitante, limparTesteVisitante } from "../src/lib/testeVisitante.js";
import { clearStorageKeepingOrigem } from "../src/lib/origem.js";
import { senhaValida } from "../src/lib/senha.js";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
};
globalThis.window = { localStorage: globalThis.localStorage };

test("respostas do visitante são guardadas, lidas e apagadas", () => {
  assert.equal(lerTesteVisitante(), null);
  salvarTesteVisitante({ p01: "A" }, 1);
  assert.deepEqual(lerTesteVisitante(), { respostas: { p01: "A" }, etapa: 1 });
  limparTesteVisitante();
  assert.equal(lerTesteVisitante(), null);
});

test("registro com mais de 7 dias ou corrompido é ignorado", () => {
  salvarTesteVisitante({ p01: "A" }, 1, 0);
  assert.equal(lerTesteVisitante(8 * 24 * 3600 * 1000), null);
  mem.set("conexia_teste_visitante", "{quebrado");
  assert.equal(lerTesteVisitante(), null);
});

test("limpeza sem sessão preserva o teste e a origem do anúncio", () => {
  mem.clear();
  salvarTesteVisitante({ p01: "B" }, 0);
  mem.set("conexia_origem", '{"gclid":"x"}');
  mem.set("outro", "1");
  clearStorageKeepingOrigem();
  assert.deepEqual(lerTesteVisitante()?.respostas, { p01: "B" });
  assert.equal(mem.get("conexia_origem"), '{"gclid":"x"}');
  assert.equal(mem.has("outro"), false);
});

test("senha segue a regra do Supabase", () => {
  for (const s of ["", "abc123", "Abc123", "ABC12!", "Abcde!", "Ab1! ".slice(0, 4)]) assert.equal(senhaValida(s), false, s);
  for (const s of ["Abc12!", "Campo@2026", "aB3-xy"]) assert.equal(senhaValida(s), true, s);
});
