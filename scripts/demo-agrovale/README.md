# Demonstração do gestor na AgroVale (dados fictícios)

Gera a carteira e a rotina de teste da AgroVale Insumos, a empresa de
demonstração da CONÉXIA para empresas. Todos os nomes de pessoas, fazendas,
revendas e cooperativas são inventados.

O que entra, e só nas 10 contas `orgdemo.*@conexia.dev` e na organização AgroVale:

- envio por WhatsApp desligado nas 10 contas de teste;
- Marcos e Camila como gestores, cada um com 4 pessoas;
- 28 contas da empresa (25 com responsável, 3 sem dono), 43 contatos;
- cerca de 430 interações de agosto a dezembro de 2026, já marcadas com
  intenção, valor e conteúdo pessoal (o classificador não reprocessa);
- leituras semanais 45 a 52 recalculadas com a mesma função do cron
  (`shared/dimensionObservation.js`);
- plano de 4 semanas de 7 pessoas, 4 pautas de 1:1, 3 reconhecimentos,
  foco da semana dos dois gestores e metas de cobertura.

Uso:

```
node scripts/demo-agrovale/gen.mjs
```

Escreve `seed.sql` (legível), `seed_compacto.sql` (o mesmo conteúdo em
JSON, para colar no banco) e `cleanup.sql` (desfaz o que o script criou).
`old.txt` é o retrato das interações de teste que já existiam antes, usado
só para o cálculo das leituras semanais.

As datas são fixas (até 30/12/2026). Com o passar das semanas a carteira
esfria sozinha; para uma demonstração mais adiante, ajuste as datas em
`gen.mjs` e gere de novo.
