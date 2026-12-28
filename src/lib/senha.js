// Regra de senha exigida pelo Supabase Auth neste projeto. Se a regra mudar lá,
// mude aqui também: a tela mostra estes itens para a pessoa antes do envio.
export const REGRAS_SENHA = [
  { id: "tamanho", label: "6 caracteres ou mais", ok: (s) => s.length >= 6 },
  { id: "minuscula", label: "1 letra minúscula", ok: (s) => /[a-z]/.test(s) },
  { id: "maiuscula", label: "1 letra maiúscula", ok: (s) => /[A-Z]/.test(s) },
  { id: "numero", label: "1 número", ok: (s) => /[0-9]/.test(s) },
  { id: "simbolo", label: "1 símbolo, como ! ou @", ok: (s) => /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(s) },
];

export function senhaValida(senha) {
  const s = String(senha || "");
  return REGRAS_SENHA.every((r) => r.ok(s));
}
